import crypto from "crypto";
import type { DatabaseSync } from "node:sqlite";
import { DELIVERY_STEPS, LOYALTY_EARN_RATE } from "../src/data/menu.ts";
import type {
  DeliveryStatus,
  DiningSeat,
  FreshBatchAlert,
  MenuItem,
  Order,
  PromoCode,
  Review,
  TelegramLogEntry,
  VenueName,
} from "../src/data/menu.ts";
import { formatTime, openDatabase } from "./db.ts";

export const STATUS_SEQUENCE: DeliveryStatus[] = [
  "received",
  "preparing",
  "packing",
  "delivering",
  "delivered",
];

export function phoneKey(phone: string): string {
  return phone.replace(/\D/g, "").slice(-10);
}

export function maskPhone(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  if (digits.length < 7) return "***";
  return `+${digits.slice(0, 1)} ${digits.slice(1, 4)} *** ** ${digits.slice(-2)}`;
}

export function publicOrder(order: Order): Order {
  return { ...order, phone: maskPhone(order.phone) };
}

export function calcPromoDiscount(promo: PromoCode, subtotal: number): number {
  if (!promo.active || subtotal < promo.minTotal) return 0;
  const raw =
    promo.percent !== null
      ? Math.round((subtotal * promo.percent) / 100)
      : promo.amount ?? 0;
  return Math.min(subtotal, Math.max(0, raw));
}

export function sha256Hex(value: string): string {
  return crypto.createHash("sha256").update(value).digest("hex");
}

function parseJson<T>(raw: string): T {
  return JSON.parse(raw) as T;
}

export class BuffetStore {
  readonly db: DatabaseSync;
  private closed = false;
  private txDepth = 0;

  constructor(dataDir: string) {
    this.db = openDatabase(dataDir);
  }

  isClosed(): boolean {
    return this.closed;
  }

  close(): void {
    if (this.closed) return;
    this.closed = true;
    try {
      this.db.close();
    } catch {
      // ignore close errors
    }
  }

  runInTransaction<T>(fn: () => T): T {
    if (this.txDepth > 0) {
      return fn();
    }
    this.txDepth += 1;
    this.db.exec("BEGIN IMMEDIATE");
    try {
      const result = fn();
      this.db.exec("COMMIT");
      return result;
    } catch (err) {
      try {
        this.db.exec("ROLLBACK");
      } catch {
        // ignore rollback failure
      }
      throw err;
    } finally {
      this.txDepth -= 1;
    }
  }

  // ---------- Counters / Meta ----------
  private nextCounterValue(key: string, fallback: number): number {
    return this.runInTransaction(() => {
      const row = this.db
        .prepare("SELECT value FROM meta WHERE key = ?")
        .get(key) as { value: string } | undefined;
      const current =
        row && Number.isFinite(Number(row.value))
          ? Number(row.value)
          : fallback;
      this.db
        .prepare("INSERT OR REPLACE INTO meta (key, value) VALUES (?, ?)")
        .run(key, String(current + 1));
      return current;
    });
  }

  nextOrderId(): string {
    return `YU-${this.nextCounterValue("orderCounter", 1043)}`;
  }

  nextBatchCode(): string {
    return `B-${this.nextCounterValue("batchCounter", 120)}`;
  }

  // ---------- Menu & Fresh Batches ----------
  listMenu(): MenuItem[] {
    const rows = this.db
      .prepare("SELECT data_json FROM menu_items ORDER BY sort_order ASC")
      .all() as Array<{ data_json: string }>;
    return rows.map((r) => parseJson<MenuItem>(r.data_json));
  }

  listMenuWithRatings(): MenuItem[] {
    const ratings = new Map<string, { avg: number; count: number }>();
    const ratingRows = this.db
      .prepare(
        "SELECT dish_id, AVG(rating) AS avg_r, COUNT(*) AS cnt FROM reviews GROUP BY dish_id"
      )
      .all() as Array<{ dish_id: string; avg_r: number; cnt: number }>;

    for (const r of ratingRows) {
      const cnt = Number(r.cnt);
      if (cnt > 0) {
        ratings.set(r.dish_id, {
          avg: Math.round(Number(r.avg_r) * 10) / 10,
          count: cnt,
        });
      }
    }

    return this.listMenu().map((item) => ({
      ...item,
      rating: ratings.get(item.id),
    }));
  }

  getMenuItem(id: string): MenuItem | null {
    const row = this.db
      .prepare("SELECT data_json FROM menu_items WHERE id = ?")
      .get(id) as { data_json: string } | undefined;
    return row ? parseJson<MenuItem>(row.data_json) : null;
  }

  upsertMenuItem(item: MenuItem): void {
    this.runInTransaction(() => {
      const existing = this.db
        .prepare("SELECT sort_order FROM menu_items WHERE id = ?")
        .get(item.id) as { sort_order: number } | undefined;

      let sortOrder: number;
      if (existing) {
        sortOrder = Number(existing.sort_order);
      } else {
        const maxRow = this.db
          .prepare(
            "SELECT COALESCE(MAX(sort_order), -1) AS max_order FROM menu_items"
          )
          .get() as { max_order: number };
        sortOrder = Number(maxRow?.max_order ?? -1) + 1;
        this.db.prepare("DELETE FROM deleted_menu_ids WHERE id = ?").run(item.id);
      }

      this.db
        .prepare(
          `INSERT OR REPLACE INTO menu_items
           (id, venue, name, category, price, available, stock_count, sort_order, data_json)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          item.id,
          item.venue,
          item.name,
          item.category,
          Math.round(item.price),
          item.available === false ? 0 : 1,
          typeof item.stockCount === "number" ? item.stockCount : null,
          sortOrder,
          JSON.stringify(item)
        );
    });
  }

  deleteMenuItem(id: string): boolean {
    return this.runInTransaction(() => {
      const res = this.db.prepare("DELETE FROM menu_items WHERE id = ?").run(id);
      if (Number(res.changes) === 0) return false;
      this.db
        .prepare("INSERT OR IGNORE INTO deleted_menu_ids (id) VALUES (?)")
        .run(id);
      return true;
    });
  }

  listFreshAlerts(limit = 6): FreshBatchAlert[] {
    const rows = this.db
      .prepare(
        "SELECT data_json FROM fresh_alerts ORDER BY announced_at DESC LIMIT ?"
      )
      .all(limit) as Array<{ data_json: string }>;
    return rows.map((r) => parseJson<FreshBatchAlert>(r.data_json));
  }

  announceFreshBatch(
    dishId: string,
    requestedQuantity: number
  ): { item: MenuItem; alert: FreshBatchAlert } | null {
    return this.runInTransaction(() => {
      const item = this.getMenuItem(dishId);
      if (!item) return null;

      const now = Date.now();
      const quantity = Math.min(50, Math.max(4, Number(requestedQuantity) || 16));
      const preparedAt = new Date(now).toISOString();
      const expiresAt = new Date(
        now + item.shelfLifeMinutes * 60 * 1000
      ).toISOString();

      item.preparedMinutesAgo = 0;
      item.preparedAt = preparedAt;
      item.expiresAt = expiresAt;
      item.batchCode = this.nextBatchCode();
      item.stockCount = quantity;
      item.available = true;
      this.upsertMenuItem(item);

      const newAlert: FreshBatchAlert = {
        id: `alert-${now}`,
        dishId: item.id,
        dishName: item.name,
        venue: item.venue,
        announcedAt: preparedAt,
        message: `Жаңа піскен өнім: ${item.name} (${quantity} дана) — ${item.venue} сөресіне жаңа қойылды!`,
        quantity,
      };

      this.db
        .prepare(
          `INSERT OR REPLACE INTO fresh_alerts
           (id, dish_id, venue, announced_at, data_json)
           VALUES (?, ?, ?, ?, ?)`
        )
        .run(
          newAlert.id,
          newAlert.dishId,
          newAlert.venue,
          newAlert.announcedAt,
          JSON.stringify(newAlert)
        );

      this.db
        .prepare(
          `DELETE FROM fresh_alerts
           WHERE id NOT IN (
             SELECT id FROM fresh_alerts ORDER BY announced_at DESC LIMIT 10
           )`
        )
        .run();

      return { item, alert: newAlert };
    });
  }

  // ---------- Seats ----------
  listSeats(): DiningSeat[] {
    const rows = this.db
      .prepare("SELECT data_json FROM seats ORDER BY sort_order ASC")
      .all() as Array<{ data_json: string }>;
    return rows.map((r) => parseJson<DiningSeat>(r.data_json));
  }

  getSeat(id: string): DiningSeat | null {
    const row = this.db
      .prepare("SELECT data_json FROM seats WHERE id = ?")
      .get(id) as { data_json: string } | undefined;
    return row ? parseJson<DiningSeat>(row.data_json) : null;
  }

  saveSeat(seat: DiningSeat): void {
    this.runInTransaction(() => {
      const existing = this.db
        .prepare("SELECT sort_order FROM seats WHERE id = ?")
        .get(seat.id) as { sort_order: number } | undefined;
      const sortOrder = existing ? Number(existing.sort_order) : 99;
      this.db
        .prepare(
          `INSERT OR REPLACE INTO seats
           (id, label, zone, status, booked_by, expires_at, sort_order, data_json)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          seat.id,
          seat.label,
          seat.zone,
          seat.status,
          seat.bookedBy,
          seat.expiresAt,
          sortOrder,
          JSON.stringify(seat)
        );
    });
  }

  resetSeatToFree(seat: DiningSeat): DiningSeat {
    seat.status = "free";
    seat.bookedBy = null;
    seat.groupOrPhone = null;
    seat.guests = 0;
    seat.durationMinutes = 0;
    seat.bookedAt = null;
    seat.expiresAt = null;
    seat.leavingReleaseAt = null;
    seat.sensorState = "empty";
    return seat;
  }

  sweepExpiredSeats(): boolean {
    if (this.closed) return false;
    return this.runInTransaction(() => {
      const now = Date.now();
      const rows = this.db
        .prepare("SELECT data_json FROM seats WHERE status != 'free'")
        .all() as Array<{ data_json: string }>;
      let changed = false;
      for (const row of rows) {
        const seat = parseJson<DiningSeat>(row.data_json);
        const expired =
          seat.expiresAt && new Date(seat.expiresAt).getTime() <= now;
        const departedTimeout =
          seat.status === "leaving" &&
          seat.leavingReleaseAt &&
          new Date(seat.leavingReleaseAt).getTime() <= now;

        if (expired || departedTimeout) {
          this.resetSeatToFree(seat);
          this.saveSeat(seat);
          changed = true;
        }
      }
      return changed;
    });
  }

  // ---------- Orders ----------
  listOrders(): Order[] {
    const rows = this.db
      .prepare("SELECT data_json FROM orders ORDER BY created_at DESC")
      .all() as Array<{ data_json: string }>;
    return rows.map((r) => parseJson<Order>(r.data_json));
  }

  getOrder(id: string): Order | null {
    const normalized = id.toUpperCase().replace(/^#/, "");
    const row = this.db
      .prepare("SELECT data_json FROM orders WHERE id = ?")
      .get(normalized) as { data_json: string } | undefined;
    return row ? parseJson<Order>(row.data_json) : null;
  }

  getOrdersByIds(ids: unknown[]): Order[] {
    const unique = Array.from(
      new Set(
        ids
          .slice(0, 30)
          .map((id) => String(id).toUpperCase().replace(/^#/, ""))
          .filter(Boolean)
      )
    );
    if (unique.length === 0) return [];
    const placeholders = unique.map(() => "?").join(", ");
    const rows = this.db
      .prepare(
        `SELECT data_json FROM orders WHERE id IN (${placeholders}) ORDER BY created_at DESC`
      )
      .all(...unique) as Array<{ data_json: string }>;
    return rows.map((r) => parseJson<Order>(r.data_json));
  }

  listActiveBoardOrders(): Order[] {
    const rows = this.db
      .prepare(
        "SELECT data_json FROM orders WHERE status != 'delivered' ORDER BY updated_at DESC"
      )
      .all() as Array<{ data_json: string }>;
    return rows.map((r) => parseJson<Order>(r.data_json));
  }

  saveOrder(order: Order): void {
    const updatedAt = order.updatedAt || order.createdAt;
    this.db
      .prepare(
        `INSERT OR REPLACE INTO orders
         (id, status, customer_name, phone, service_mode, pickup_slot, total, created_at, updated_at, data_json)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        order.id,
        order.status,
        order.customerName,
        order.phone,
        order.serviceMode,
        order.pickupSlot ?? null,
        Math.round(order.total),
        order.createdAt,
        updatedAt,
        JSON.stringify({ ...order, updatedAt })
      );
  }

  private advanceOrderInMemory(order: Order): boolean {
    const currentIdx = STATUS_SEQUENCE.indexOf(order.status);
    if (currentIdx === -1 || currentIdx >= STATUS_SEQUENCE.length - 1) {
      return false;
    }

    const nextStatus = STATUS_SEQUENCE[currentIdx + 1];
    if (!nextStatus) return false;
    const stepMeta = DELIVERY_STEPS.find((s) => s.key === nextStatus);
    const etaByStatus: Record<DeliveryStatus, number> = {
      received: 12,
      preparing: 8,
      packing: 4,
      delivering: 2,
      delivered: 0,
    };

    order.status = nextStatus;
    order.estimatedMinutes = etaByStatus[nextStatus];
    order.updatedAt = new Date().toISOString();

    if (nextStatus === "delivered") {
      if (order.paymentStatus !== "paid") {
        order.paymentStatus = "paid";
        order.paidAt = order.updatedAt;
      }
      if (order.pointsEarned === undefined) {
        const earned = Math.floor(order.total * LOYALTY_EARN_RATE);
        order.pointsEarned = earned;
        const key = phoneKey(order.phone);
        if (key.length >= 7 && earned > 0) {
          this.setLoyaltyPoints(key, this.getLoyaltyPointsByKey(key) + earned);
        }
      }
    }

    order.timeline.push({
      status: nextStatus,
      timestamp: formatTime(new Date()),
      note: stepMeta ? stepMeta.title : nextStatus,
    });
    return true;
  }

  advanceOrder(id: string): { order: Order; changed: boolean } | null {
    return this.runInTransaction(() => {
      const order = this.getOrder(id);
      if (!order) return null;
      const changed = this.advanceOrderInMemory(order);
      if (changed) this.saveOrder(order);
      return { order, changed };
    });
  }

  advanceOrderIfReceived(id: string): { order: Order; changed: boolean } | null {
    if (this.closed) return null;
    return this.runInTransaction(() => {
      const order = this.getOrder(id);
      if (!order || order.status !== "received") return null;
      const changed = this.advanceOrderInMemory(order);
      if (changed) this.saveOrder(order);
      return { order, changed };
    });
  }

  setOrderStatusTo(
    id: string,
    targetStatus: DeliveryStatus
  ): { order: Order; changed: boolean } | null {
    const target = STATUS_SEQUENCE.indexOf(targetStatus);
    if (target === -1) return null;
    return this.runInTransaction(() => {
      const order = this.getOrder(id);
      if (!order) return null;
      let changed = false;
      while (STATUS_SEQUENCE.indexOf(order.status) < target) {
        if (!this.advanceOrderInMemory(order)) break;
        changed = true;
      }
      if (changed) this.saveOrder(order);
      return { order, changed };
    });
  }

  confirmOrderPayment(
    id: string,
    kaspiRefInput: string
  ):
    | { ok: true; order: Order; alreadyPaid: boolean }
    | { ok: false; status: 400 | 404; error: string } {
    return this.runInTransaction(() => {
      const order = this.getOrder(id);
      if (!order) {
        return { ok: false, status: 404, error: "Тапсырыс табылмады." };
      }
      if (order.paymentMethod !== "online") {
        return {
          ok: false,
          status: 400,
          error: "Бұл тапсырыс онлайн-төлемге арналмаған.",
        };
      }
      const expectedRef =
        order.kaspiRef || `KP-${order.id.replace("-", "")}`;
      if (kaspiRefInput.trim() !== expectedRef) {
        return {
          ok: false,
          status: 400,
          error: "Төлем коды сәйкес келмейді.",
        };
      }
      if (order.paymentStatus === "paid") {
        return { ok: true, order, alreadyPaid: true };
      }

      const now = new Date();
      order.kaspiRef = expectedRef;
      order.paymentStatus = "paid";
      order.paidAt = now.toISOString();
      order.updatedAt = now.toISOString();
      order.timeline.push({
        status: order.status,
        timestamp: formatTime(now),
        note: `Kaspi QR төлемі расталды (${order.total.toLocaleString("ru-RU")} ₸)`,
      });
      this.saveOrder(order);
      return { ok: true, order, alreadyPaid: false };
    });
  }

  assignOrderCourier(
    id: string,
    runner: {
      runnerName: string;
      runnerPhone?: string;
      runnerId?: string;
      startDelivering?: boolean;
    }
  ):
    | { ok: true; order: Order }
    | { ok: false; status: 400 | 404 | 409; error: string } {
    return this.runInTransaction(() => {
      const order = this.getOrder(id);
      if (!order) {
        return { ok: false, status: 404, error: "Тапсырыс табылмады." };
      }
      if (order.serviceMode !== "delivery") {
        return {
          ok: false,
          status: 400,
          error: "Бұл тапсырыс аудиторияға жеткізуге жатпайды.",
        };
      }
      if (order.status === "delivered") {
        return {
          ok: false,
          status: 409,
          error: "Бұл тапсырыс әлдеқашан тапсырылған.",
        };
      }
      const runnerName = runner.runnerName.trim().slice(0, 80);
      if (runnerName.length < 2) {
        return { ok: false, status: 400, error: "Курьер атын енгізіңіз." };
      }

      order.courierName = runnerName;
      if (runner.runnerPhone && runner.runnerPhone.trim()) {
        order.courierPhone = runner.runnerPhone.trim().slice(0, 40);
      }
      if (order.classroomDelivery) {
        order.classroomDelivery.runnerName = runnerName;
        if (runner.runnerId && runner.runnerId.trim()) {
          order.classroomDelivery.runnerId = runner.runnerId.trim().slice(0, 40);
        }
      }

      const deliveringIdx = STATUS_SEQUENCE.indexOf("delivering");
      if (
        runner.startDelivering &&
        STATUS_SEQUENCE.indexOf(order.status) < deliveringIdx
      ) {
        while (STATUS_SEQUENCE.indexOf(order.status) < deliveringIdx) {
          if (!this.advanceOrderInMemory(order)) break;
        }
        const last = order.timeline[order.timeline.length - 1];
        if (last && last.status === "delivering") {
          last.note = `Курьер ${runnerName} аудиторияға жолға шықты`;
        }
      } else {
        const now = new Date();
        order.updatedAt = now.toISOString();
        order.timeline.push({
          status: order.status,
          timestamp: formatTime(now),
          note: `Курьер тағайындалды: ${runnerName}`,
        });
      }

      this.saveOrder(order);
      return { ok: true, order };
    });
  }

  completeClassroomDelivery(
    id: string,
    opts: { handoffCode?: string; bypassPin?: boolean; runnerName?: string }
  ):
    | { ok: true; order: Order }
    | { ok: false; status: 400 | 404; error: string } {
    return this.runInTransaction(() => {
      const order = this.getOrder(id);
      if (!order) {
        return { ok: false, status: 404, error: "Тапсырыс табылмады." };
      }
      const expectedPin = order.classroomDelivery?.handoffCode;
      const enteredPin =
        typeof opts.handoffCode === "string" ? opts.handoffCode.trim() : "";
      if (expectedPin && !opts.bypassPin) {
        if (!enteredPin) {
          return {
            ok: false,
            status: 400,
            error: "4 таңбалы PIN-кодты енгізіңіз.",
          };
        }
        if (enteredPin !== expectedPin) {
          return {
            ok: false,
            status: 400,
            error:
              "PIN-код сәйкес келмейді. Студенттің экранындағы 4 таңбалы кодты тексеріңіз.",
          };
        }
      }

      const cleanRunner =
        typeof opts.runnerName === "string" ? opts.runnerName.trim() : "";
      if (
        cleanRunner.length >= 2 &&
        (!order.courierName || order.courierName === "Кампус курьері")
      ) {
        order.courierName = cleanRunner.slice(0, 80);
        if (order.classroomDelivery) {
          order.classroomDelivery.runnerName = cleanRunner.slice(0, 80);
        }
      }

      if (order.classroomDelivery) {
        order.classroomDelivery.deliveredMode = opts.bypassPin
          ? "silent_door"
          : "pin";
      }

      const deliveredIdx = STATUS_SEQUENCE.indexOf("delivered");
      while (STATUS_SEQUENCE.indexOf(order.status) < deliveredIdx) {
        if (!this.advanceOrderInMemory(order)) break;
      }

      const last = order.timeline[order.timeline.length - 1];
      if (last && last.status === "delivered") {
        last.note = opts.bypassPin
          ? "Тапсырыс есік алдына үнсіз қойылды (PIN-сіз)"
          : "PIN-код расталды · Аудиторияға сәтті тапсырылды";
      }

      this.saveOrder(order);
      return { ok: true, order };
    });
  }

  getOrderVenues(order: Order): VenueName[] {
    const dishIds = Array.from(new Set(order.items.map((i) => i.dishId)));
    if (dishIds.length === 0) return ["CANTEEN"];
    const placeholders = dishIds.map(() => "?").join(", ");
    const rows = this.db
      .prepare(`SELECT id, venue FROM menu_items WHERE id IN (${placeholders})`)
      .all(...dishIds) as Array<{ id: string; venue: VenueName }>;
    const byId = new Map(rows.map((r) => [r.id, r.venue]));
    const seen = new Set<VenueName>();
    for (const item of order.items) {
      const venue = byId.get(item.dishId);
      if (venue) seen.add(venue);
    }
    return seen.size > 0 ? Array.from(seen) : ["CANTEEN"];
  }

  // ---------- Reviews ----------
  getRating(dishId: string): { avg: number; count: number } | undefined {
    const row = this.db
      .prepare(
        "SELECT AVG(rating) AS avg_r, COUNT(*) AS cnt FROM reviews WHERE dish_id = ?"
      )
      .get(dishId) as { avg_r: number | null; cnt: number };
    const cnt = Number(row?.cnt ?? 0);
    if (cnt === 0 || row?.avg_r === null) return undefined;
    return { avg: Math.round(Number(row.avg_r) * 10) / 10, count: cnt };
  }

  listReviews(dishId: string): Review[] {
    const rows = this.db
      .prepare(
        `SELECT id, dish_id, author, rating, text, created_at
         FROM reviews WHERE dish_id = ? ORDER BY created_at DESC LIMIT 50`
      )
      .all(dishId) as Array<{
      id: string;
      dish_id: string;
      author: string;
      rating: number;
      text: string;
      created_at: string;
    }>;
    return rows.map((r) => ({
      id: r.id,
      dishId: r.dish_id,
      author: r.author,
      rating: Number(r.rating),
      text: r.text,
      createdAt: r.created_at,
    }));
  }

  listAllReviews(limit = 200): Array<Review & { dishName: string }> {
    const rows = this.db
      .prepare(
        `SELECT r.id, r.dish_id, r.author, r.rating, r.text, r.created_at,
                COALESCE(m.name, r.dish_id) AS dish_name
         FROM reviews r
         LEFT JOIN menu_items m ON m.id = r.dish_id
         ORDER BY r.created_at DESC LIMIT ?`
      )
      .all(limit) as Array<{
      id: string;
      dish_id: string;
      author: string;
      rating: number;
      text: string;
      created_at: string;
      dish_name: string;
    }>;
    return rows.map((r) => ({
      id: r.id,
      dishId: r.dish_id,
      author: r.author,
      rating: Number(r.rating),
      text: r.text,
      createdAt: r.created_at,
      dishName: r.dish_name,
    }));
  }

  addReview(review: Review): {
    review: Review;
    rating: { avg: number; count: number } | undefined;
  } {
    return this.runInTransaction(() => {
      this.db
        .prepare(
          `INSERT INTO reviews (id, dish_id, author, rating, text, created_at)
           VALUES (?, ?, ?, ?, ?, ?)`
        )
        .run(
          review.id,
          review.dishId,
          review.author,
          review.rating,
          review.text,
          review.createdAt
        );
      return { review, rating: this.getRating(review.dishId) };
    });
  }

  deleteReview(id: string): boolean {
    const res = this.db.prepare("DELETE FROM reviews WHERE id = ?").run(id);
    return Number(res.changes) > 0;
  }

  // ---------- Promos ----------
  listPromos(): PromoCode[] {
    const rows = this.db
      .prepare("SELECT code, percent, amount, min_total, active FROM promos")
      .all() as Array<{
      code: string;
      percent: number | null;
      amount: number | null;
      min_total: number;
      active: number;
    }>;
    return rows.map((r) => ({
      code: r.code,
      percent: r.percent === null ? null : Number(r.percent),
      amount: r.amount === null ? null : Number(r.amount),
      minTotal: Number(r.min_total),
      active: Number(r.active) === 1,
    }));
  }

  getPromo(code: string): PromoCode | null {
    const normalized = code.trim().toUpperCase();
    const row = this.db
      .prepare(
        "SELECT code, percent, amount, min_total, active FROM promos WHERE code = ?"
      )
      .get(normalized) as
      | {
          code: string;
          percent: number | null;
          amount: number | null;
          min_total: number;
          active: number;
        }
      | undefined;
    if (!row) return null;
    return {
      code: row.code,
      percent: row.percent === null ? null : Number(row.percent),
      amount: row.amount === null ? null : Number(row.amount),
      minTotal: Number(row.min_total),
      active: Number(row.active) === 1,
    };
  }

  savePromo(promo: PromoCode): void {
    this.db
      .prepare(
        `INSERT OR REPLACE INTO promos (code, percent, amount, min_total, active)
         VALUES (?, ?, ?, ?, ?)`
      )
      .run(
        promo.code,
        promo.percent ?? null,
        promo.amount ?? null,
        promo.minTotal,
        promo.active ? 1 : 0
      );
  }

  deletePromo(code: string): boolean {
    const res = this.db
      .prepare("DELETE FROM promos WHERE code = ?")
      .run(code.toUpperCase());
    return Number(res.changes) > 0;
  }

  // ---------- Loyalty ----------
  getLoyaltyPointsByKey(key: string): number {
    if (key.length < 7) return 0;
    const row = this.db
      .prepare("SELECT points FROM loyalty WHERE phone_key = ?")
      .get(key) as { points: number } | undefined;
    return row ? Number(row.points) : 0;
  }

  getLoyaltyPoints(phone: string): number {
    return this.getLoyaltyPointsByKey(phoneKey(phone));
  }

  setLoyaltyPoints(key: string, points: number): void {
    this.db
      .prepare("INSERT OR REPLACE INTO loyalty (phone_key, points) VALUES (?, ?)")
      .run(key, Math.max(0, Math.round(points)));
  }

  // ---------- Admin Stats ----------
  getAdminStats() {
    const orders = this.listOrders();
    const menuById = new Map(this.listMenu().map((m) => [m.id, m]));
    const revenue = orders.reduce((sum, o) => sum + o.total, 0);
    const byStatus: Record<string, number> = {};
    const byVenue: Record<string, number> = {};
    const dishTotals = new Map<
      string,
      { name: string; quantity: number; revenue: number }
    >();

    for (const o of orders) {
      byStatus[o.status] = (byStatus[o.status] || 0) + 1;
      for (const it of o.items) {
        const venue = menuById.get(it.dishId)?.venue ?? "—";
        byVenue[venue] = (byVenue[venue] || 0) + it.price * it.quantity;
        const cur = dishTotals.get(it.dishId) ?? {
          name: it.name,
          quantity: 0,
          revenue: 0,
        };
        cur.quantity += it.quantity;
        cur.revenue += it.price * it.quantity;
        dishTotals.set(it.dishId, cur);
      }
    }

    const topDishes = Array.from(dishTotals.entries())
      .map(([dishId, v]) => ({ dishId, ...v }))
      .sort((a, b) => b.quantity - a.quantity)
      .slice(0, 5);

    return {
      totalOrders: orders.length,
      revenue,
      avgCheck: orders.length ? Math.round(revenue / orders.length) : 0,
      byStatus,
      byVenue,
      topDishes,
    };
  }

  // ---------- Admin Sessions ----------
  createAdminSession(ttlMs: number): string {
    const token = crypto.randomBytes(24).toString("hex");
    const tokenHash = sha256Hex(token);
    const now = Date.now();
    this.db
      .prepare(
        `INSERT INTO admin_sessions (token_hash, expires_at, created_at)
         VALUES (?, ?, ?)`
      )
      .run(tokenHash, now + ttlMs, now);
    return token;
  }

  isValidAdminToken(token: string): boolean {
    if (!token) return false;
    const tokenHash = sha256Hex(token);
    const row = this.db
      .prepare("SELECT expires_at FROM admin_sessions WHERE token_hash = ?")
      .get(tokenHash) as { expires_at: number } | undefined;
    if (!row) return false;
    if (Number(row.expires_at) < Date.now()) {
      this.db
        .prepare("DELETE FROM admin_sessions WHERE token_hash = ?")
        .run(tokenHash);
      return false;
    }
    return true;
  }

  deleteAdminSession(token: string): void {
    if (!token) return;
    this.db
      .prepare("DELETE FROM admin_sessions WHERE token_hash = ?")
      .run(sha256Hex(token));
  }

  // ---------- Push Subscriptions ----------
  savePushSubscription(sub: {
    endpoint: string;
    p256dh?: string | null;
    auth?: string | null;
    topics: string[];
  }): number {
    this.db
      .prepare(
        `INSERT OR REPLACE INTO push_subscriptions
         (endpoint, p256dh, auth, topics, created_at)
         VALUES (?, ?, ?, ?, ?)`
      )
      .run(
        sub.endpoint,
        sub.p256dh ?? null,
        sub.auth ?? null,
        JSON.stringify(sub.topics),
        new Date().toISOString()
      );
    return this.countPushSubscriptions();
  }

  deletePushSubscription(endpoint: string): number {
    this.db
      .prepare("DELETE FROM push_subscriptions WHERE endpoint = ?")
      .run(endpoint);
    return this.countPushSubscriptions();
  }

  countPushSubscriptions(): number {
    const row = this.db
      .prepare("SELECT COUNT(*) AS cnt FROM push_subscriptions")
      .get() as { cnt: number };
    return Number(row?.cnt ?? 0);
  }

  // ---------- Telegram Notification Logs ----------
  addTelegramLog(entry: TelegramLogEntry): void {
    this.runInTransaction(() => {
      this.db
        .prepare(
          `INSERT OR REPLACE INTO telegram_logs
           (id, event_type, target, status, message, created_at)
           VALUES (?, ?, ?, ?, ?, ?)`
        )
        .run(
          entry.id,
          entry.eventType,
          entry.target,
          entry.status,
          entry.message,
          entry.createdAt
        );
      this.db
        .prepare(
          `DELETE FROM telegram_logs
           WHERE id NOT IN (
             SELECT id FROM telegram_logs ORDER BY created_at DESC LIMIT 50
           )`
        )
        .run();
    });
  }

  listTelegramLogs(limit = 20): TelegramLogEntry[] {
    const rows = this.db
      .prepare(
        `SELECT id, event_type, target, status, message, created_at
         FROM telegram_logs ORDER BY created_at DESC LIMIT ?`
      )
      .all(limit) as Array<{
      id: string;
      event_type: string;
      target: string;
      status: TelegramLogEntry["status"];
      message: string;
      created_at: string;
    }>;
    return rows.map((r) => ({
      id: r.id,
      eventType: r.event_type,
      target: r.target,
      status: r.status,
      message: r.message,
      createdAt: r.created_at,
    }));
  }
}

export function createStore(dataDir: string): BuffetStore {
  return new BuffetStore(dataDir);
}
