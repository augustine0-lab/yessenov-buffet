import express from "express";
import dotenv from "dotenv";
import path from "path";
import fs from "fs";
import crypto from "crypto";
import { fileURLToPath } from "url";
import { GoogleGenAI, ThinkingLevel, Type } from "@google/genai";
import {
  ALLERGEN_FILTER_RULES,
  CATEGORIES,
  DELIVERY_STEPS,
  FREE_DELIVERY_THRESHOLD,
  MENU_ITEMS,
  STANDARD_DELIVERY_FEE,
  STUDENT_COMBOS,
  calculateComboSavings,
  getDefaultMenuOption,
  getEffectiveDishPrice,
} from "./src/data/menu.ts";
import { LOYALTY_EARN_RATE, LOYALTY_MAX_SHARE } from "./src/data/menu.ts";
import { isValidBreakSlot } from "./src/data/hours.ts";
import type {
  AllergenKey,
  BoardOrderEntry,
  PromoCode,
  Review,
  DeliveryStatus,
  DiningSeat,
  DishAnalysisResult,
  FreshBatchAlert,
  MealGoal,
  MealPlanItem,
  MealPlanResponse,
  MealPlanSuggestion,
  MenuItem,
  Order,
  OrderItem,
  ServiceMode,
  VenueName,
} from "./src/data/menu.ts";

dotenv.config({ path: [".env.local", ".env"] });

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const HERO_IMAGE_FALLBACK =
  "/assets/aistudio/WhatsApp_Image_2026-11-25_at_09.46.06__3__e9ef166d.jpeg";
const PORT = Number(process.env.PORT || 3000);
const ALLOWED_MIME_TYPES = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
]);
const STATUS_SEQUENCE: DeliveryStatus[] = [
  "received",
  "preparing",
  "packing",
  "delivering",
  "delivered",
];

function formatTime(date: Date): string {
  return date.toLocaleTimeString("kk-KZ", {
    hour: "2-digit",
    minute: "2-digit",
  });
}

// Models are tried in order; GEMINI_MODEL (env) goes first. A model that does
// not exist for the user's API key is skipped automatically.
const GEMINI_MODELS = [
  ...(process.env.GEMINI_MODEL ? [process.env.GEMINI_MODEL] : []),
  "gemini-4-hydrogen",
  "gemini-2.5-flash",
  "gemini-2.0-flash",
];

function isModelMissingError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return /\b404\b|not found|not supported|is not available|unknown model/i.test(msg);
}

function friendlyAiError(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err);
  if (/API key|API_KEY|\b401\b|\b403\b|permission|PERMISSION_DENIED/i.test(msg)) {
    return "Gemini API кілті жарамсыз немесе рұқсат жоқ. Кілтті тексеріңіз (aistudio.google.com/apikey).";
  }
  if (/\b429\b|quota|RESOURCE_EXHAUSTED|rate/i.test(msg)) {
    return "Gemini сұраныс лимиті уақытша аяқталды. Бір минуттан кейін қайталаңыз.";
  }
  return `Тағамды анықтау мүмкін болмады: ${msg.slice(0, 200)}`;
}

function getAiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
}

function extractJsonText(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.startsWith("```")) {
    return trimmed
      .replace(/^```(?:json)?\s*/i, "")
      .replace(/\s*```$/, "")
      .trim();
  }
  return trimmed;
}

// ---------- Menu Freshness & Batch Store ----------
const menuStore = new Map<string, MenuItem>();
const freshAlerts: FreshBatchAlert[] = [];
let batchCounter = 105;

function seedMenuAndFreshness() {
  const now = Date.now();
  for (const item of MENU_ITEMS) {
    const preparedMs = now - item.preparedMinutesAgo * 60 * 1000;
    const expiresMs = preparedMs + item.shelfLifeMinutes * 60 * 1000;
    menuStore.set(item.id, {
      ...item,
      preparedAt: new Date(preparedMs).toISOString(),
      expiresAt: new Date(expiresMs).toISOString(),
      batchCode: item.isMadeToOrder ? "LIVE" : `B-${batchCounter++}`,
      stockCount: item.isMadeToOrder ? 99 : 14,
    });
  }

  const samsa = menuStore.get("canteen-samsa");
  const croissant = menuStore.get("canteen-croissant");
  if (croissant) {
    freshAlerts.push({
      id: "alert-1",
      dishId: croissant.id,
      dishName: croissant.name,
      venue: croissant.venue,
      announcedAt: croissant.preparedAt || new Date(now - 12 * 60000).toISOString(),
      message: `Жаңа піскен партия: ${croissant.name} (${croissant.stockCount} дана) — CANTEEN сөресінде!`,
      quantity: croissant.stockCount || 14,
    });
  }
  if (samsa) {
    freshAlerts.push({
      id: "alert-2",
      dishId: samsa.id,
      dishName: samsa.name,
      venue: samsa.venue,
      announcedAt: samsa.preparedAt || new Date(now - 18 * 60000).toISOString(),
      message: `Жаңа ғана пештен шықты: ${samsa.name} — микротолқында жылыту қолжетімді.`,
      quantity: samsa.stockCount || 14,
    });
  }
}

seedMenuAndFreshness();

// ---------- 2nd Floor Yessenov University Dining Hall Seats ----------
const seatsStore = new Map<string, DiningSeat>();

function seedSeats() {
  const now = Date.now();
  const initialSeats: DiningSeat[] = [
    {
      id: "T-01",
      label: "Үстел №01",
      zone: "URBO диван аймағы",
      capacity: 2,
      maxMinutes: 45,
      status: "free",
      bookedBy: null,
      groupOrPhone: null,
      guests: 0,
      durationMinutes: 0,
      bookedAt: null,
      expiresAt: null,
      leavingReleaseAt: null,
      sensorState: "empty",
    },
    {
      id: "T-02",
      label: "Үстел №02",
      zone: "URBO диван аймағы",
      capacity: 4,
      maxMinutes: 45,
      status: "occupied",
      bookedBy: "Айбек Төлегенов",
      groupOrPhone: "ИС-23-1",
      guests: 2,
      durationMinutes: 30,
      bookedAt: new Date(now - 12 * 60 * 1000).toISOString(),
      expiresAt: new Date(now + 18 * 60 * 1000).toISOString(),
      leavingReleaseAt: null,
      sensorState: "seated",
    },
    {
      id: "T-03",
      label: "Үстел №03",
      zone: "URBO диван аймағы",
      capacity: 4,
      maxMinutes: 45,
      status: "free",
      bookedBy: null,
      groupOrPhone: null,
      guests: 0,
      durationMinutes: 0,
      bookedAt: null,
      expiresAt: null,
      leavingReleaseAt: null,
      sensorState: "empty",
    },
    {
      id: "T-04",
      label: "Үстел №04",
      zone: "Атриум балюстрадасы",
      capacity: 4,
      maxMinutes: 45,
      status: "free",
      bookedBy: null,
      groupOrPhone: null,
      guests: 0,
      durationMinutes: 0,
      bookedAt: null,
      expiresAt: null,
      leavingReleaseAt: null,
      sensorState: "empty",
    },
    {
      id: "T-05",
      label: "Үстел №05",
      zone: "Атриум балюстрадасы",
      capacity: 4,
      maxMinutes: 45,
      status: "occupied",
      bookedBy: "Мәдина Сапарова",
      groupOrPhone: "НД-22-2",
      guests: 3,
      durationMinutes: 45,
      bookedAt: new Date(now - 28 * 60 * 1000).toISOString(),
      expiresAt: new Date(now + 17 * 60 * 1000).toISOString(),
      leavingReleaseAt: null,
      sensorState: "seated",
    },
    {
      id: "T-06",
      label: "Үстел №06",
      zone: "Атриум балюстрадасы",
      capacity: 4,
      maxMinutes: 45,
      status: "free",
      bookedBy: null,
      groupOrPhone: null,
      guests: 0,
      durationMinutes: 0,
      bookedAt: null,
      expiresAt: null,
      leavingReleaseAt: null,
      sensorState: "empty",
    },
    {
      id: "T-07",
      label: "Бар №07",
      zone: "Терезе & микротолқын",
      capacity: 2,
      maxMinutes: 25,
      status: "free",
      bookedBy: null,
      groupOrPhone: null,
      guests: 0,
      durationMinutes: 0,
      bookedAt: null,
      expiresAt: null,
      leavingReleaseAt: null,
      sensorState: "empty",
    },
    {
      id: "T-08",
      label: "Бар №08",
      zone: "Терезе & микротолқын",
      capacity: 2,
      maxMinutes: 25,
      status: "free",
      bookedBy: null,
      groupOrPhone: null,
      guests: 0,
      durationMinutes: 0,
      bookedAt: null,
      expiresAt: null,
      leavingReleaseAt: null,
      sensorState: "empty",
    },
    {
      id: "T-09",
      label: "Үстел №09",
      zone: "Терезе & микротолқын",
      capacity: 4,
      maxMinutes: 45,
      status: "free",
      bookedBy: null,
      groupOrPhone: null,
      guests: 0,
      durationMinutes: 0,
      bookedAt: null,
      expiresAt: null,
      leavingReleaseAt: null,
      sensorState: "empty",
    },
    {
      id: "T-10",
      label: "Үстел №10",
      zone: "YoGood аймағы",
      capacity: 2,
      maxMinutes: 25,
      status: "occupied",
      bookedBy: "Ерасыл Мәйтжан",
      groupOrPhone: "ВТ-24-1",
      guests: 1,
      durationMinutes: 20,
      bookedAt: new Date(now - 14 * 60 * 1000).toISOString(),
      expiresAt: new Date(now + 6 * 60 * 1000).toISOString(),
      leavingReleaseAt: null,
      sensorState: "seated",
    },
    {
      id: "T-11",
      label: "Үстел №11",
      zone: "YoGood аймағы",
      capacity: 2,
      maxMinutes: 25,
      status: "free",
      bookedBy: null,
      groupOrPhone: null,
      guests: 0,
      durationMinutes: 0,
      bookedAt: null,
      expiresAt: null,
      leavingReleaseAt: null,
      sensorState: "empty",
    },
    {
      id: "T-12",
      label: "Үстел №12",
      zone: "YoGood аймағы",
      capacity: 4,
      maxMinutes: 30,
      status: "free",
      bookedBy: null,
      groupOrPhone: null,
      guests: 0,
      durationMinutes: 0,
      bookedAt: null,
      expiresAt: null,
      leavingReleaseAt: null,
      sensorState: "empty",
    },
  ];

  for (const seat of initialSeats) {
    seatsStore.set(seat.id, seat);
  }
}

function resetSeatToFree(seat: DiningSeat) {
  seat.status = "free";
  seat.bookedBy = null;
  seat.groupOrPhone = null;
  seat.guests = 0;
  seat.durationMinutes = 0;
  seat.bookedAt = null;
  seat.expiresAt = null;
  seat.leavingReleaseAt = null;
  seat.sensorState = "empty";
}

function sweepExpiredSeats(): boolean {
  const now = Date.now();
  let changed = false;
  for (const seat of seatsStore.values()) {
    if (seat.status === "free") continue;
    const expired = seat.expiresAt && new Date(seat.expiresAt).getTime() <= now;
    const departedTimeout =
      seat.status === "leaving" &&
      seat.leavingReleaseAt &&
      new Date(seat.leavingReleaseAt).getTime() <= now;

    if (expired || departedTimeout) {
      resetSeatToFree(seat);
      changed = true;
    }
  }
  return changed;
}

seedSeats();

// ---------- Reviews, promo codes, loyalty points ----------
const reviewsStore: Review[] = [];
const promoStore = new Map<string, PromoCode>([
  ["STUDENT10", { code: "STUDENT10", percent: 10, amount: null, minTotal: 0, active: true }],
  ["WELCOME", { code: "WELCOME", percent: null, amount: 300, minTotal: 1500, active: true }],
]);
const loyaltyStore = new Map<string, number>(); // phone key -> points

function phoneKey(phone: string): string {
  return phone.replace(/\D/g, "").slice(-10);
}

function ratingOf(dishId: string): { avg: number; count: number } | undefined {
  const list = reviewsStore.filter((r) => r.dishId === dishId);
  if (list.length === 0) return undefined;
  const sum = list.reduce((a, r) => a + r.rating, 0);
  return { avg: Math.round((sum / list.length) * 10) / 10, count: list.length };
}

function calcPromoDiscount(promo: PromoCode, subtotal: number): number {
  if (!promo.active || subtotal < promo.minTotal) return 0;
  const raw = promo.percent !== null ? Math.round((subtotal * promo.percent) / 100) : promo.amount ?? 0;
  return Math.min(subtotal, Math.max(0, raw));
}

// ---------- Orders Store ----------
const ordersStore = new Map<string, Order>();

function seedInitialOrder() {
  const now = Date.now();
  const created = new Date(now - 10 * 60 * 1000);
  const preparingAt = new Date(now - 7 * 60 * 1000);
  const packingAt = new Date(now - 3 * 60 * 1000);
  const deliveringAt = new Date(now - 1 * 60 * 1000);

  const sampleOrder: Order = {
    id: "YU-1042",
    customerName: "Айгерім Нұрланова",
    phone: "+7 701 555 24 19",
    address: "Yessenov University, 2-қабат · Атриум балюстрадасы · Үстел №05",
    serviceMode: "dine_in",
    paymentMethod: "online",
    comment: "Самсаны микротолқында сәл жылытып беріңіз",
    items: [
      {
        dishId: "canteen-samsa",
        name: "Сиыр етімен самса",
        price: 450,
        quantity: 2,
        image: "/src/assets/images/canteen_samsa_pastry_1795582286061.jpg",
      },
      {
        dishId: "urbo-cappuccino",
        name: "URBO Капучино (0.3 л)",
        price: 1190,
        quantity: 1,
        image: "/src/assets/images/urbo_cappuccino_cup_1795582286473.jpg",
      },
    ],
    subtotal: 2090,
    deliveryFee: 0,
    total: 2090,
    status: "delivering",
    courierName: "2-қабат CANTEEN & URBO қызметі",
    courierPhone: "+7 (7292) 78-87-88",
    estimatedMinutes: 3,
    createdAt: created.toISOString(),
    timeline: [
      {
        status: "received",
        timestamp: formatTime(created),
        note: "Тапсырыс жүйеде тіркелді",
      },
      {
        status: "preparing",
        timestamp: formatTime(preparingAt),
        note: "URBO кофе дайындалды, самса оралды",
      },
      {
        status: "packing",
        timestamp: formatTime(packingAt),
        note: "Сөреде дайын тұр",
      },
      {
        status: "delivering",
        timestamp: formatTime(deliveringAt),
        note: "Үстел №05-ке апарылуда",
      },
    ],
  };

  ordersStore.set(sampleOrder.id, sampleOrder);
}

seedInitialOrder();

let orderCounter = 1043;

function advanceOrderStatus(order: Order): Order {
  const currentIdx = STATUS_SEQUENCE.indexOf(order.status);
  if (currentIdx === -1 || currentIdx >= STATUS_SEQUENCE.length - 1) {
    return order;
  }

  const nextStatus = STATUS_SEQUENCE[currentIdx + 1];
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
  if (nextStatus === "delivered" && order.pointsEarned === undefined) {
    const earned = Math.floor(order.total * LOYALTY_EARN_RATE);
    order.pointsEarned = earned;
    const key = phoneKey(order.phone);
    if (key.length >= 7 && earned > 0) {
      loyaltyStore.set(key, (loyaltyStore.get(key) ?? 0) + earned);
    }
  }
  order.timeline.push({
    status: nextStatus,
    timestamp: formatTime(new Date()),
    note: stepMeta ? stepMeta.title : nextStatus,
  });

  return order;
}

// ---------- Real-time SSE & Pickup Board Helpers ----------
const sseClients = new Set<express.Response>();

function broadcastEvent(event: string, data: unknown) {
  if (sseClients.size === 0) return;
  const payload = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
  for (const client of Array.from(sseClients)) {
    try {
      client.write(payload);
    } catch {
      sseClients.delete(client);
    }
  }
}

const sseHeartbeatTimer = setInterval(() => {
  if (sseClients.size === 0) return;
  for (const client of Array.from(sseClients)) {
    try {
      client.write(": ping\n\n");
    } catch {
      sseClients.delete(client);
    }
  }
}, 25000);
sseHeartbeatTimer.unref();

function getOrderVenues(order: Order): VenueName[] {
  const seen = new Set<VenueName>();
  for (const item of order.items) {
    const menu = menuStore.get(item.dishId);
    if (menu) seen.add(menu.venue);
  }
  return seen.size > 0 ? Array.from(seen) : ["CANTEEN"];
}

function toBoardOrder(order: Order): BoardOrderEntry {
  return {
    id: order.id,
    status: order.status as Exclude<DeliveryStatus, "delivered">,
    serviceMode: order.serviceMode,
    ...(order.pickupSlot ? { pickupSlot: order.pickupSlot } : {}),
    venues: getOrderVenues(order),
    updatedAt: order.updatedAt || order.createdAt,
  };
}

function broadcastSeats(reason: string) {
  broadcastEvent("seats", { reason, seats: Array.from(seatsStore.values()) });
}

function broadcastMenu(reason: string, alert?: FreshBatchAlert) {
  broadcastEvent("menu", { reason, ...(alert ? { alert } : {}) });
}

function broadcastOrder(order: Order) {
  broadcastEvent("order", {
    id: order.id,
    status: order.status,
    serviceMode: order.serviceMode,
    ...(order.pickupSlot ? { pickupSlot: order.pickupSlot } : {}),
    venues: getOrderVenues(order),
    updatedAt: order.updatedAt || order.createdAt,
  });
}

setInterval(() => {
  if (sweepExpiredSeats()) {
    broadcastSeats("expire");
  }
}, 1000).unref();

// ---------- Persistence (JSON file) ----------
// Menu edits, orders and announcements survive server restarts.
const DATA_DIR = process.env.DATA_DIR || path.resolve(__dirname, "data");
const STORE_FILE = path.join(DATA_DIR, "store.json");
let saveTimer: NodeJS.Timeout | null = null;
// Menu items the staff deleted: they must not come back from the built-in seed.
const deletedMenuIds = new Set<string>();

function saveStoreNow() {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    const payload = {
      savedAt: new Date().toISOString(),
      orderCounter,
      batchCounter,
      menu: Array.from(menuStore.values()),
      deletedMenuIds: Array.from(deletedMenuIds),
      orders: Array.from(ordersStore.values()),
      freshAlerts,
      reviews: reviewsStore,
      promos: Array.from(promoStore.values()),
      loyalty: Object.fromEntries(loyaltyStore),
    };
    const tmp = STORE_FILE + ".tmp";
    fs.writeFileSync(tmp, JSON.stringify(payload, null, 2), "utf8");
    fs.renameSync(tmp, STORE_FILE);
  } catch (err) {
    console.error("Failed to save store:", err);
  }
}

/** Debounced save: many quick changes produce a single disk write. */
function scheduleSave() {
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(saveStoreNow, 300);
}

function loadStore() {
  try {
    if (!fs.existsSync(STORE_FILE)) return;
    const data = JSON.parse(fs.readFileSync(STORE_FILE, "utf8"));
    if (Array.isArray(data.menu) && data.menu.length > 0) {
      const seeded = new Map(menuStore); // built-in menu (may contain newer items)
      menuStore.clear();
      for (const item of data.menu as MenuItem[]) menuStore.set(item.id, item);
      if (Array.isArray(data.deletedMenuIds)) {
        for (const id of data.deletedMenuIds as string[]) deletedMenuIds.add(id);
      }
      // Items added to the built-in menu after the data file was saved
      for (const [id, item] of seeded) {
        if (!menuStore.has(id) && !deletedMenuIds.has(id)) menuStore.set(id, item);
      }
    }
    if (Array.isArray(data.orders)) {
      ordersStore.clear();
      for (const o of data.orders as Order[]) ordersStore.set(o.id, o);
    }
    if (Array.isArray(data.freshAlerts)) {
      freshAlerts.length = 0;
      freshAlerts.push(...(data.freshAlerts as FreshBatchAlert[]));
    }
    if (Array.isArray(data.reviews)) {
      reviewsStore.length = 0;
      reviewsStore.push(...(data.reviews as Review[]));
    }
    if (Array.isArray(data.promos)) {
      promoStore.clear();
      for (const pr of data.promos as PromoCode[]) promoStore.set(pr.code, pr);
    }
    if (data.loyalty && typeof data.loyalty === "object") {
      loyaltyStore.clear();
      for (const [k, v] of Object.entries(data.loyalty)) loyaltyStore.set(k, Number(v));
    }
    if (Number.isFinite(data.orderCounter)) orderCounter = data.orderCounter;
    if (Number.isFinite(data.batchCounter)) batchCounter = data.batchCounter;
    console.log(`Loaded saved data from ${STORE_FILE}`);
  } catch (err) {
    console.error("Failed to load saved data, using defaults:", err);
  }
}

loadStore();
function closeAllSseClients() {
  for (const client of sseClients) {
    try {
      client.end();
    } catch {
      // ignore
    }
  }
  sseClients.clear();
}
process.on("SIGINT", () => {
  closeAllSseClients();
  saveStoreNow();
  process.exit(0);
});
process.on("SIGTERM", () => {
  closeAllSseClients();
  saveStoreNow();
  process.exit(0);
});

// ---------- Admin authentication ----------
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || "admin123";
const adminTokens = new Map<string, number>(); // token -> expiry (ms)
const ADMIN_TOKEN_TTL_MS = 8 * 60 * 60 * 1000;
const loginAttempts = new Map<string, { count: number; resetAt: number }>();

function safeEqual(a: string, b: string): boolean {
  const ha = crypto.createHash("sha256").update(a).digest();
  const hb = crypto.createHash("sha256").update(b).digest();
  return crypto.timingSafeEqual(ha, hb);
}

function requireAdmin(
  req: express.Request,
  res: express.Response,
  next: express.NextFunction
) {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : "";
  const expiry = token ? adminTokens.get(token) : undefined;
  if (!expiry || expiry < Date.now()) {
    res.status(401).json({ error: "Әкімші құқығы қажет. Қайта кіріңіз." });
    return;
  }
  next();
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: "12mb" }));

  // Real-time Server-Sent Events stream (strictly without customer PII)
  app.get("/api/events", (req, res) => {
    res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
    res.setHeader("Cache-Control", "no-cache, no-transform");
    res.setHeader("Connection", "keep-alive");
    res.setHeader("X-Accel-Buffering", "no");
    res.flushHeaders?.();

    sseClients.add(res);
    try {
      res.write(`event: connected\ndata: ${JSON.stringify({ ok: true })}\n\n`);
    } catch {
      sseClients.delete(res);
    }

    const cleanup = () => {
      sseClients.delete(res);
    };
    req.on("close", cleanup);
    res.on("close", cleanup);
  });

  // Public pickup display board (zero PII: only order IDs, statuses, venues, break slot, free seats)
  app.get("/api/board", (_req, res) => {
    sweepExpiredSeats();
    const orders = Array.from(ordersStore.values())
      .filter((o) => o.status !== "delivered")
      .sort(
        (a, b) =>
          new Date(b.updatedAt || b.createdAt).getTime() -
          new Date(a.updatedAt || a.createdAt).getTime()
      )
      .map(toBoardOrder);
    const allSeats = Array.from(seatsStore.values());
    const freeSeats = allSeats.filter((s) => s.status === "free").length;
    res.json({
      orders,
      freshAlerts: freshAlerts.slice(0, 3),
      freeSeats,
      totalSeats: allSeats.length,
    });
  });

  // Menu & Freshness Endpoints
  app.get("/api/menu", (_req, res) => {
    res.json({
      items: Array.from(menuStore.values()).map((item) => ({
        ...item,
        rating: ratingOf(item.id),
      })),
      freshAlerts: freshAlerts.slice(0, 6),
    });
  });

  // Staff / Bakery endpoint: Announce a freshly baked batch & reset shelf life
  app.post("/api/menu/:id/fresh-batch", requireAdmin, (req, res) => {
    const item = menuStore.get(req.params.id);
    if (!item) {
      res.status(404).json({ error: "Өнім табылмады." });
      return;
    }

    const now = Date.now();
    const quantity = Math.min(
      50,
      Math.max(4, Number(req.body?.quantity) || 16)
    );
    const preparedAt = new Date(now).toISOString();
    const expiresAt = new Date(
      now + item.shelfLifeMinutes * 60 * 1000
    ).toISOString();

    item.preparedMinutesAgo = 0;
    item.preparedAt = preparedAt;
    item.expiresAt = expiresAt;
    item.batchCode = `B-${batchCounter++}`;
    item.stockCount = quantity;
    item.available = true;

    const newAlert: FreshBatchAlert = {
      id: `alert-${now}`,
      dishId: item.id,
      dishName: item.name,
      venue: item.venue,
      announcedAt: preparedAt,
      message: `Жаңа піскен өнім: ${item.name} (${quantity} дана) — ${item.venue} сөресіне жаңа қойылды!`,
      quantity,
    };
    freshAlerts.unshift(newAlert);
    if (freshAlerts.length > 10) {
      freshAlerts.length = 10;
    }
    scheduleSave();
    broadcastMenu("fresh-batch", newAlert);

    res.status(201).json({ item, alert: newAlert });
  });

  // -------- Seat Booking & Auto-Release Endpoints --------
  app.get("/api/seats", (_req, res) => {
    sweepExpiredSeats();
    res.json({ seats: Array.from(seatsStore.values()) });
  });

  app.post("/api/seats/:id/book", (req, res) => {
    sweepExpiredSeats();
    const seat = seatsStore.get(req.params.id);
    if (!seat) {
      res.status(404).json({ error: "Орын табылмады." });
      return;
    }

    if (seat.status !== "free") {
      res.status(409).json({
        error: "Бұл орын қазір бос емес. Басқа бос үстелді таңдаңыз.",
      });
      return;
    }

    const { bookedBy, groupOrPhone, guests, durationMinutes } = req.body ?? {};

    if (typeof bookedBy !== "string" || bookedBy.trim().length < 2) {
      res.status(400).json({ error: "Аты-жөніңізді енгізіңіз." });
      return;
    }

    const parsedGuests = Number(guests);
    if (
      !Number.isInteger(parsedGuests) ||
      parsedGuests < 1 ||
      parsedGuests > seat.capacity
    ) {
      res.status(400).json({
        error: `Қонақ саны 1-ден ${seat.capacity}-ге дейін болуы керек.`,
      });
      return;
    }

    const parsedDuration = Number(durationMinutes);
    if (
      !Number.isFinite(parsedDuration) ||
      parsedDuration < 1 ||
      parsedDuration > seat.maxMinutes
    ) {
      res.status(400).json({
        error: `Бұл орынның максималды отыру уақыты — ${seat.maxMinutes} минут.`,
      });
      return;
    }

    const now = Date.now();
    const expiresAt = new Date(now + parsedDuration * 60 * 1000).toISOString();

    seat.status = "occupied";
    seat.bookedBy = bookedBy.trim().slice(0, 80);
    seat.groupOrPhone =
      typeof groupOrPhone === "string" && groupOrPhone.trim()
        ? groupOrPhone.trim().slice(0, 40)
        : "Студент";
    seat.guests = parsedGuests;
    seat.durationMinutes = parsedDuration;
    seat.bookedAt = new Date(now).toISOString();
    seat.expiresAt = expiresAt;
    seat.leavingReleaseAt = null;
    seat.sensorState = "seated";

    broadcastSeats("book");
    res.status(201).json({ seat });
  });

  app.post("/api/seats/:id/leave", (req, res) => {
    sweepExpiredSeats();
    const seat = seatsStore.get(req.params.id);
    if (!seat) {
      res.status(404).json({ error: "Орын табылмады." });
      return;
    }

    if (seat.status === "free") {
      res.json({ seat });
      return;
    }

    const immediate = Boolean(req.body?.immediate);
    if (immediate) {
      resetSeatToFree(seat);
      broadcastSeats("leave");
      res.json({ seat });
      return;
    }

    seat.status = "leaving";
    seat.sensorState = "departed";
    seat.leavingReleaseAt = new Date(Date.now() + 10 * 1000).toISOString();
    broadcastSeats("leaving");
    res.json({ seat });
  });

  app.post("/api/seats/:id/stay", (req, res) => {
    sweepExpiredSeats();
    const seat = seatsStore.get(req.params.id);
    if (!seat) {
      res.status(404).json({ error: "Орын табылмады." });
      return;
    }
    if (seat.status === "leaving") {
      seat.status = "occupied";
      seat.sensorState = "seated";
      seat.leavingReleaseAt = null;
      broadcastSeats("stay");
    }
    res.json({ seat });
  });

  app.get("/api/ai-status", (_req, res) => {
    res.json({ configured: Boolean(process.env.GEMINI_API_KEY) });
  });

  // -------- AI Dish Photo Analysis (Gemini Vision) --------
  app.post("/api/analyze-dish", async (req, res) => {
    try {
      const { imageBase64, mimeType } = req.body ?? {};

      if (typeof imageBase64 !== "string" || imageBase64.length === 0) {
        res.status(400).json({ error: "Тағам фотосы жіберілмеді." });
        return;
      }

      let detectedMime = "image/jpeg";
      const dataUrlMatch = /^data:(image\/[a-zA-Z0-9.+-]+);base64,/.exec(
        imageBase64
      );
      if (dataUrlMatch) {
        detectedMime = dataUrlMatch[1].toLowerCase();
      } else if (typeof mimeType === "string" && mimeType.trim()) {
        detectedMime = mimeType.trim().toLowerCase();
      }
      if (detectedMime === "image/jpg") {
        detectedMime = "image/jpeg";
      }
      const normalizedMime = ALLOWED_MIME_TYPES.has(detectedMime)
        ? detectedMime
        : "image/jpeg";

      const cleanBase64 = imageBase64.includes(",")
        ? imageBase64.split(",")[1].trim()
        : imageBase64.trim();

      if (!cleanBase64 || cleanBase64.length > 9_000_000) {
        res.status(400).json({ error: "Сурет көлемі тым үлкен (ең көбі 6 МБ)." });
        return;
      }

      const ai = getAiClient();
      // Demo mode (no API key): the built-in sample photos still work because
      // the client tells us which menu item the sample belongs to.
      const sampleId = typeof req.body?.sampleDishId === "string" ? req.body.sampleDishId : "";
      if (!ai && sampleId && menuStore.has(sampleId)) {
        const dish = menuStore.get(sampleId)!;
        const priced = getEffectiveDishPrice(dish);
        const demo: DishAnalysisResult = {
          isFromMenu: true,
          matchedDish: dish,
          suggestedAlternative: null,
          confidence: 96,
          detectedName: dish.name,
          cookingMethod: "Демо-режим: өнім мәзір деректерінен алынды",
          dietaryTags: [],
          estimatedIngredients: dish.ingredients,
          estimatedAllergens: dish.allergens,
          estimatedNutrition: dish.nutrition,
          estimatedWeight: dish.weight,
          estimatedPriceNote: `${priced.price.toLocaleString("ru-RU")} ₸`,
          culinaryNote:
            "Бұл демо-нәтиже: Gemini кілті қосылмаған, сондықтан үлгі сурет мәзір деректерімен салыстырылды.",
        };
        res.json(demo);
        return;
      }
      if (!ai) {
        res.status(503).json({
          error:
            "Серверде Gemini API кілті бапталмаған. Жоба папкасындағы .env.local файлына GEMINI_API_KEY=... жазып, серверді қайта іске қосыңыз.",
        });
        return;
      }

      const currentMenu = Array.from(menuStore.values());
      const menuCatalogSummary = currentMenu.map((item) => ({
        id: item.id,
        venue: item.venue,
        name: item.name,
        category: item.category,
        price: item.price,
        weight: item.weight,
        calories: item.nutrition.calories,
        ingredients: item.ingredients,
        visualKeywords: item.visualKeywords,
      }));

      const prompt = `Сіз Yessenov University 2-қабатындағы CANTEEN буфеті, URBO Coffee кофеханасы және YoGood балмұздақ-йогурт бөлімінің жасанды интеллект (ЖИ) нутрициологиялық сарапшысысыз.
Ескерту: Бұл қабатта ыстық мейрамхана тағамдары жоқ — негізінен пісірмелер (самса, круассан, бәліш), сэндвичтер, кофе, шай, балмұздақ, йогурт және жеңіл тіскебасарлар сатылады.

Төменде 2-қабат мәзірі берілген:
${JSON.stringify(menuCatalogSummary, null, 2)}

Суретті мұқият талдап, келесі ережелерді орындаңыз:
1. Егер суреттегі тағам немесе сусын біздің мәзірдегі өнімдердің біріне ұқсаса немесе сәйкес келсе, isFromMenu = true, matchedMenuId өрісіне сол өнімнің нақты id мәнін жазыңыз.
2. Егер суреттегі тағам мәзірде жоқ басқа өнім болса (мыс: басқа бәліш, пицца тілімі, салат, шоколад, кола, жеміс), isFromMenu = false, matchedMenuId = "" деп қойып, суреттегі тағамды дәл анықтап, оның құрамын (estimatedIngredients), аллергендерін (estimatedAllergens), калориясын, ақуыз/май/көмірсу мөлшерін, салмағын және біздің 2-қабат мәзірінен ең жақын баламаның id-ін (closestMenuId) көрсетіңіз.
3. Егер суретте мүлдем тағам немесе сусын болмаса (бос үстел, адам, ғимарат), detectedName өрісінде "Тағам анықталмады" деп көрсетіп, калорияны 0 қылыңыз.
4. Барлық мәтіндер тек табиғи, сауатты қазақ тілінде болсын.`;

      let rawText: string | undefined;
      let lastError: unknown;
      outer: for (const model of GEMINI_MODELS) {
       for (let attempt = 0; attempt < 3; attempt++) {
        try {
          const response = await ai.models.generateContent({
            model,
            contents: {
              parts: [
                {
                  inlineData: {
                    mimeType: normalizedMime,
                    data: cleanBase64,
                  },
                },
                { text: prompt },
              ],
            },
            config: {
              ...(/^gemini-(3|4)/.test(model)
                ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
                : {}),
              responseMimeType: "application/json",
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  isFromMenu: {
                    type: Type.BOOLEAN,
                    description:
                      "True if the photo matches one of the items in the 2nd-floor catalog.",
                  },
                  matchedMenuId: {
                    type: Type.STRING,
                    description:
                      "Exact id of matched item or empty string if not in catalog.",
                  },
                  closestMenuId: {
                    type: Type.STRING,
                    description:
                      "Closest catalog item id as an alternative if not in catalog.",
                  },
                  confidence: {
                    type: Type.INTEGER,
                    description: "Confidence percentage from 0 to 100.",
                  },
                  detectedName: {
                    type: Type.STRING,
                    description: "Name of the food or drink in Kazakh.",
                  },
                  cookingMethod: {
                    type: Type.STRING,
                    description: "Preparation or serving style in Kazakh.",
                  },
                  dietaryTags: {
                    type: Type.ARRAY,
                    items: { type: Type.STRING },
                    description: "2-3 short tags in Kazakh.",
                  },
                  estimatedIngredients: {
                    type: Type.ARRAY,
                    items: { type: Type.STRING },
                    description: "Ingredients list in Kazakh.",
                  },
                  estimatedAllergens: {
                    type: Type.ARRAY,
                    items: { type: Type.STRING },
                    description: "Allergens in Kazakh (empty array if none).",
                  },
                  estimatedWeight: {
                    type: Type.STRING,
                    description: "Portion weight/volume (e.g. '140 г' or '300 мл').",
                  },
                  calories: {
                    type: Type.INTEGER,
                    description: "Calories in kcal.",
                  },
                  protein: {
                    type: Type.INTEGER,
                    description: "Protein in grams.",
                  },
                  fat: {
                    type: Type.INTEGER,
                    description: "Fat in grams.",
                  },
                  carbs: {
                    type: Type.INTEGER,
                    description: "Carbohydrates in grams.",
                  },
                  culinaryNote: {
                    type: Type.STRING,
                    description:
                      "Short helpful nutritional/freshness note in Kazakh.",
                  },
                },
                required: [
                  "isFromMenu",
                  "matchedMenuId",
                  "closestMenuId",
                  "confidence",
                  "detectedName",
                  "cookingMethod",
                  "dietaryTags",
                  "estimatedIngredients",
                  "estimatedAllergens",
                  "estimatedWeight",
                  "calories",
                  "protein",
                  "fat",
                  "carbs",
                  "culinaryNote",
                ],
              },
            },
          });
          rawText = response.text;
          if (rawText) break outer;
        } catch (err) {
          lastError = err;
          if (isModelMissingError(err)) continue outer; // try the next model
          if (attempt < 2) {
            await new Promise((r) => setTimeout(r, 600 * (attempt + 1)));
          }
        }
       }
      }

      if (!rawText) {
        if (lastError) throw lastError;
        res.status(502).json({ error: "Тағамды тану кезінде бос жауап алынды." });
        return;
      }

      const parsed = JSON.parse(extractJsonText(rawText)) as {
        isFromMenu: boolean;
        matchedMenuId: string;
        closestMenuId: string;
        confidence: number;
        detectedName: string;
        cookingMethod: string;
        dietaryTags: string[];
        estimatedIngredients: string[];
        estimatedAllergens: string[];
        estimatedWeight: string;
        calories: number;
        protein: number;
        fat: number;
        carbs: number;
        culinaryNote: string;
      };

      const matchedDish =
        parsed.isFromMenu && parsed.matchedMenuId
          ? menuStore.get(parsed.matchedMenuId) ?? null
          : null;

      const suggestedAlternative =
        !matchedDish && parsed.closestMenuId
          ? menuStore.get(parsed.closestMenuId) ?? null
          : null;

      const effectiveMatch = matchedDish
        ? getEffectiveDishPrice(matchedDish)
        : null;

      const result: DishAnalysisResult = {
        isFromMenu: Boolean(matchedDish),
        matchedDish,
        suggestedAlternative,
        confidence: Math.max(0, Math.min(100, Number(parsed.confidence) || 85)),
        detectedName: matchedDish ? matchedDish.name : parsed.detectedName,
        cookingMethod: parsed.cookingMethod || "Буфеттік / Кофехана өнімі",
        dietaryTags: Array.isArray(parsed.dietaryTags)
          ? parsed.dietaryTags.slice(0, 3)
          : [],
        estimatedIngredients: matchedDish
          ? matchedDish.ingredients
          : parsed.estimatedIngredients || [],
        estimatedAllergens: matchedDish
          ? matchedDish.allergens
          : parsed.estimatedAllergens ?? [],
        estimatedNutrition: matchedDish
          ? matchedDish.nutrition
          : {
              calories: Math.max(0, Number(parsed.calories) || 0),
              protein: Math.max(0, Number(parsed.protein) || 0),
              fat: Math.max(0, Number(parsed.fat) || 0),
              carbs: Math.max(0, Number(parsed.carbs) || 0),
            },
        estimatedWeight: matchedDish
          ? matchedDish.weight
          : parsed.estimatedWeight || "—",
        estimatedPriceNote:
          matchedDish && effectiveMatch
            ? `${effectiveMatch.price.toLocaleString("ru-RU")} ₸`
            : "2-қабат мәзірінде жоқ",
        culinaryNote: parsed.culinaryNote,
      };

      res.json(result);
    } catch (error) {
      console.error("Dish analysis error:", error);
      const message =
        error instanceof Error
          ? error.message
          : "Суретті талдау кезінде сервер қатесі орын алды.";
      res.status(500).json({
        error: error instanceof Error ? friendlyAiError(error) : message,
      });
    }
  });

  // Orders are private: the public API never lists everybody's orders.
  // A client asks only for the order numbers it knows about (and the phone
  // number is masked). Staff see everything through /api/admin/orders.
  function maskPhone(phone: string): string {
    const digits = phone.replace(/\D/g, "");
    if (digits.length < 7) return "***";
    return `+${digits.slice(0, 1)} ${digits.slice(1, 4)} *** ** ${digits.slice(-2)}`;
  }
  function publicOrder(order: Order): Order {
    return { ...order, phone: maskPhone(order.phone) };
  }

  app.post("/api/orders/lookup", (req, res) => {
    const ids: unknown = req.body?.ids;
    if (!Array.isArray(ids)) {
      res.status(400).json({ error: "Тапсырыс нөмірлері қате." });
      return;
    }
    const orders = ids
      .slice(0, 30)
      .map((id) => ordersStore.get(String(id).toUpperCase().replace(/^#/, "")))
      .filter((o): o is Order => Boolean(o))
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .map(publicOrder);
    res.json({ orders });
  });

  app.get("/api/admin/orders", requireAdmin, (_req, res) => {
    const list = Array.from(ordersStore.values()).sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
    res.json({ orders: list });
  });

  app.get("/api/orders/:id", (req, res) => {
    const id = req.params.id.toUpperCase().replace(/^#/, "");
    const order = ordersStore.get(id);
    if (!order) {
      res.status(404).json({ error: "Мұндай нөмірлі тапсырыс табылмады." });
      return;
    }
    res.json({ order: publicOrder(order) });
  });

  app.post("/api/orders", (req, res) => {
    const {
      customerName,
      phone,
      address,
      serviceMode,
      paymentMethod,
      comment,
      pickupSlot,
      items,
      promoCode,
      usePoints,
    } = req.body ?? {};

    if (
      typeof customerName !== "string" ||
      customerName.trim().length < 2 ||
      typeof phone !== "string" ||
      phone.trim().length < 6 ||
      typeof address !== "string" ||
      address.trim().length < 3
    ) {
      res.status(400).json({
        error: "Аты-жөніңізді, телефон нөміріңізді және орын/жеткізу орнын толық енгізіңіз.",
      });
      return;
    }

    if (
      pickupSlot !== undefined &&
      pickupSlot !== null &&
      typeof pickupSlot !== "string"
    ) {
      res.status(400).json({ error: "Үзіліс уақыты қате таңдалды." });
      return;
    }
    const rawPickupSlot =
      typeof pickupSlot === "string" ? pickupSlot.trim() : "";
    let resolvedPickupSlot: string | undefined;
    if (rawPickupSlot && rawPickupSlot.toLowerCase() !== "asap") {
      if (!isValidBreakSlot(rawPickupSlot)) {
        res.status(400).json({ error: "Үзіліс уақыты қате таңдалды." });
        return;
      }
      resolvedPickupSlot = rawPickupSlot;
    }

    if (!Array.isArray(items) || items.length === 0) {
      res.status(400).json({ error: "Себет бос. Кемінде бір өнім таңдаңыз." });
      return;
    }

    const validatedItems: OrderItem[] = [];
    const requestedByDish = new Map<string, number>();
    let subtotal = 0;

    for (const rawItem of items) {
      const dish = menuStore.get(rawItem?.dishId);
      const qty = Number(rawItem?.quantity);
      if (!dish || !Number.isInteger(qty) || qty < 1 || qty > 50) {
        res.status(400).json({ error: "Тапсырыс құрамында қате деректер бар." });
        return;
      }
      if (dish.available === false) {
        res.status(409).json({
          error: `«${dish.name}» қазір қолжетімсіз. Себеттен алып тастаңыз.`,
        });
        return;
      }

      const rawOptionLabel = rawItem?.optionLabel;
      if (
        rawOptionLabel !== undefined &&
        rawOptionLabel !== null &&
        typeof rawOptionLabel !== "string"
      ) {
        res.status(400).json({ error: "Таңдалған нұсқа табылмады." });
        return;
      }
      const trimmedOptionLabel =
        typeof rawOptionLabel === "string" ? rawOptionLabel.trim() : "";

      let price: number;
      let resolvedOptionLabel: string | undefined;
      if (trimmedOptionLabel) {
        const matchedOption = dish.options?.find(
          (o) => o.label === trimmedOptionLabel
        );
        if (!matchedOption) {
          res.status(400).json({ error: "Таңдалған нұсқа табылмады." });
          return;
        }
        price = getEffectiveDishPrice(dish, Date.now(), matchedOption.price).price;
        resolvedOptionLabel = matchedOption.label;
      } else {
        price = getEffectiveDishPrice(dish).price;
      }

      subtotal += price * qty;
      requestedByDish.set(dish.id, (requestedByDish.get(dish.id) ?? 0) + qty);
      validatedItems.push({
        dishId: dish.id,
        name: dish.name,
        ...(resolvedOptionLabel ? { optionLabel: resolvedOptionLabel } : {}),
        price,
        quantity: qty,
        image: dish.image,
      });
    }

    for (const [dishId, totalQty] of requestedByDish) {
      const dish = menuStore.get(dishId)!;
      if (!dish.isMadeToOrder && typeof dish.stockCount === "number") {
        if (dish.stockCount <= 0) {
          res.status(409).json({
            error: `«${dish.name}» қазір қолжетімсіз. Себеттен алып тастаңыз.`,
            dishId: dish.id,
            availableStock: 0,
          });
          return;
        }
        if (totalQty > dish.stockCount) {
          res.status(409).json({
            error: "Тауар қалдығы жеткіліксіз.",
            dishId: dish.id,
            availableStock: dish.stockCount,
          });
          return;
        }
      }
    }

    const validServiceMode: ServiceMode =
      serviceMode === "dine_in" ||
      serviceMode === "pickup" ||
      serviceMode === "delivery"
        ? serviceMode
        : "dine_in";

    const isDineInOrPickup =
      validServiceMode === "dine_in" || validServiceMode === "pickup";
    const deliveryFee =
      isDineInOrPickup || subtotal >= FREE_DELIVERY_THRESHOLD
        ? 0
        : STANDARD_DELIVERY_FEE;

    const { discount: comboDiscount, appliedCombos } =
      calculateComboSavings(validatedItems);
    const afterCombo = Math.max(0, subtotal - comboDiscount);

    // Promo code
    let discount = 0;
    let appliedPromo: string | undefined;
    if (typeof promoCode === "string" && promoCode.trim()) {
      const promo = promoStore.get(promoCode.trim().toUpperCase());
      if (!promo || !promo.active) {
        res.status(400).json({ error: "Промокод табылмады немесе жарамсыз." });
        return;
      }
      if (subtotal < promo.minTotal) {
        res.status(400).json({
          error: `Бұл промокод ${promo.minTotal} ₸-ден жоғары тапсырысқа жарайды.`,
        });
        return;
      }
      discount = Math.min(afterCombo, calcPromoDiscount(promo, subtotal));
      appliedPromo = promo.code;
    }

    // Loyalty points (1 point = 1 ₸, at most 30% of the discounted subtotal)
    let pointsUsed = 0;
    const loyaltyKey = phoneKey(phone);
    if (usePoints && loyaltyKey.length >= 7) {
      const balance = loyaltyStore.get(loyaltyKey) ?? 0;
      pointsUsed = Math.max(
        0,
        Math.min(
          balance,
          Math.floor((afterCombo - discount) * LOYALTY_MAX_SHARE)
        )
      );
      if (pointsUsed > 0) loyaltyStore.set(loyaltyKey, balance - pointsUsed);
    }

    const total = Math.max(0, afterCombo - discount - pointsUsed) + deliveryFee;
    const id = `YU-${orderCounter++}`;
    const now = new Date();

    const validPayment =
      paymentMethod === "online" ||
      paymentMethod === "cash" ||
      paymentMethod === "card_courier"
        ? paymentMethod
        : "online";

    const newOrder: Order = {
      id,
      customerName: customerName.trim().slice(0, 120),
      phone: phone.trim().slice(0, 40),
      address: address.trim().slice(0, 240),
      serviceMode: validServiceMode,
      paymentMethod: validPayment,
      comment: typeof comment === "string" ? comment.trim().slice(0, 300) : "",
      ...(resolvedPickupSlot ? { pickupSlot: resolvedPickupSlot } : {}),
      items: validatedItems,
      subtotal,
      deliveryFee,
      total,
      ...(comboDiscount > 0 ? { comboDiscount, appliedCombos } : {}),
      discount,
      promoCode: appliedPromo,
      pointsUsed,
      status: "received",
      courierName: isDineInOrPickup
        ? "2-қабат CANTEEN · URBO · YoGood"
        : "Кампус курьері",
      courierPhone: "+7 (7292) 78-87-88",
      estimatedMinutes: isDineInOrPickup ? 6 : 15,
      createdAt: now.toISOString(),
      updatedAt: now.toISOString(),
      timeline: [
        {
          status: "received",
          timestamp: formatTime(now),
          note: resolvedPickupSlot
            ? `Тапсырыс қабылданды (${resolvedPickupSlot} үзілісіне дайындалады)`
            : "Тапсырыс қабылданды, 2-қабат сөресіне берілді",
        },
      ],
    };

    for (const [dishId, totalQty] of requestedByDish) {
      const dish = menuStore.get(dishId)!;
      if (!dish.isMadeToOrder && typeof dish.stockCount === "number") {
        dish.stockCount = Math.max(0, dish.stockCount - totalQty);
        if (dish.stockCount === 0) {
          dish.available = false;
        }
      }
    }

    ordersStore.set(id, newOrder);
    scheduleSave();
    broadcastOrder(newOrder);
    broadcastMenu("stock");

    setTimeout(() => {
      const existing = ordersStore.get(id);
      if (existing && existing.status === "received") {
        advanceOrderStatus(existing);
        scheduleSave();
        broadcastOrder(existing);
      }
    }, 6000);

    res.status(201).json({ order: publicOrder(newOrder) });
  });

  app.post("/api/orders/:id/advance", (req, res) => {
    const id = req.params.id.toUpperCase().replace(/^#/, "");
    const order = ordersStore.get(id);
    if (!order) {
      res.status(404).json({ error: "Тапсырыс табылмады." });
      return;
    }
    const prevStatus = order.status;
    advanceOrderStatus(order);
    scheduleSave();
    if (order.status !== prevStatus) {
      broadcastOrder(order);
    }
    res.json({ order: publicOrder(order) });
  });

  // -------- AI / Smart Meal Planner (Budget + Nutrition) --------
  app.post("/api/meal-planner", async (req, res) => {
    const {
      budget,
      goal,
      excludeAllergens,
      venue,
      maxCalories,
      note,
      lang,
    } = req.body ?? {};

    const numericBudget = Number(budget);
    if (!Number.isFinite(numericBudget) || numericBudget < 250 || numericBudget > 20000) {
      res.status(400).json({
        error: "Бюджет 250–20 000 ₸ аралығында болуы керек.",
      });
      return;
    }

    const validGoals: MealGoal[] = [
      "filling",
      "protein",
      "light",
      "coffee_break",
      "sweet",
    ];
    const validGoal: MealGoal = validGoals.includes(goal) ? goal : "filling";
    const uiLang: "kk" | "ru" = lang === "ru" ? "ru" : "kk";
    const excludeKeys: AllergenKey[] = Array.isArray(excludeAllergens)
      ? excludeAllergens.filter((k): k is AllergenKey =>
          ALLERGEN_FILTER_RULES.some((r) => r.key === k)
        )
      : [];
    const venueFilter =
      venue === "CANTEEN" || venue === "URBO coffee" || venue === "YoGood"
        ? (venue as VenueName)
        : null;
    const calorieCap =
      maxCalories !== undefined &&
      maxCalories !== null &&
      maxCalories !== "" &&
      Number.isFinite(Number(maxCalories)) &&
      Number(maxCalories) > 0
        ? Math.round(Number(maxCalories))
        : null;
    const noteText = typeof note === "string" ? note.trim().toLowerCase() : "";

    const nowMs = Date.now();
    const availableItems = Array.from(menuStore.values()).filter((item) => {
      if (item.available === false) return false;
      if (
        !item.isMadeToOrder &&
        typeof item.stockCount === "number" &&
        item.stockCount <= 0
      ) {
        return false;
      }
      if (venueFilter && item.venue !== venueFilter) return false;
      for (const key of excludeKeys) {
        const rule = ALLERGEN_FILTER_RULES.find((r) => r.key === key);
        if (rule && item.allergens.some((a) => rule.pattern.test(a))) {
          return false;
        }
      }
      return true;
    });

    if (availableItems.length === 0) {
      res.json({ source: "smart", suggestions: [] } satisfies MealPlanResponse);
      return;
    }

    const availableById = new Map(availableItems.map((i) => [i.id, i]));

    function buildSuggestion(
      id: string,
      title: string,
      rationale: string,
      rawItems: Array<{ dishId: string; optionLabel?: string; quantity: number }>
    ): MealPlanSuggestion | null {
      if (!Array.isArray(rawItems) || rawItems.length === 0) return null;
      const mergedQty = new Map<string, number>();
      const planItems: MealPlanItem[] = [];
      let basePrice = 0;
      const nutrition = { calories: 0, protein: 0, fat: 0, carbs: 0 };

      for (const raw of rawItems) {
        const dish = availableById.get(raw.dishId);
        const qty = Number(raw.quantity) || 1;
        if (!dish || !Number.isInteger(qty) || qty < 1 || qty > 5) return null;

        const nextDishTotal = (mergedQty.get(dish.id) ?? 0) + qty;
        if (
          !dish.isMadeToOrder &&
          typeof dish.stockCount === "number" &&
          nextDishTotal > dish.stockCount
        ) {
          return null;
        }
        mergedQty.set(dish.id, nextDishTotal);

        const opt =
          (raw.optionLabel
            ? dish.options?.find((o) => o.label === raw.optionLabel)
            : undefined) ?? getDefaultMenuOption(dish);
        const unitPrice = getEffectiveDishPrice(dish, nowMs, opt?.price).price;

        basePrice += unitPrice * qty;
        nutrition.calories += dish.nutrition.calories * qty;
        nutrition.protein += dish.nutrition.protein * qty;
        nutrition.fat += dish.nutrition.fat * qty;
        nutrition.carbs += dish.nutrition.carbs * qty;

        planItems.push({
          dishId: dish.id,
          name: dish.name,
          venue: dish.venue,
          ...(opt ? { optionLabel: opt.label } : {}),
          price: unitPrice,
          quantity: qty,
          image: dish.image,
          calories: dish.nutrition.calories,
        });
      }

      const { discount: comboDiscount, appliedCombos } =
        calculateComboSavings(planItems);
      const totalPrice = Math.max(0, basePrice - comboDiscount);
      if (totalPrice > numericBudget) return null;
      if (calorieCap !== null && nutrition.calories > calorieCap) return null;

      return {
        id,
        title,
        rationale,
        items: planItems,
        basePrice,
        comboDiscount,
        totalPrice,
        nutrition,
        appliedCombos,
      };
    }

    function isDrinkItem(item: MenuItem): boolean {
      return (
        item.id === "canteen-cold-drinks" ||
        item.id === "canteen-askhana-americano" ||
        item.category.includes("Кофе") ||
        item.category.includes("шай") ||
        item.category.includes("Смузи")
      );
    }

    function isSweetItem(item: MenuItem): boolean {
      return (
        item.venue === "YoGood" ||
        item.id === "canteen-croissant" ||
        item.id === "canteen-snacks" ||
        item.category.includes("Милкшейк")
      );
    }

    function isCoffeeBreakItem(item: MenuItem): boolean {
      return (
        item.venue === "URBO coffee" ||
        item.id === "canteen-askhana-americano" ||
        item.id === "canteen-croissant" ||
        item.category.includes("шай")
      );
    }

    function scoreDish(item: MenuItem, price: number): number {
      let score = 0;
      const n = item.nutrition;
      if (validGoal === "filling") {
        score = n.calories * 0.55 + n.protein * 9 + (isDrinkItem(item) ? 10 : 65);
      } else if (validGoal === "protein") {
        score = n.protein * 26 - n.carbs * 0.4 + (n.calories <= 600 ? 30 : 0);
      } else if (validGoal === "light") {
        score = n.protein * 8 - n.calories * 0.3 + (n.calories <= 350 ? 60 : 0);
      } else if (validGoal === "coffee_break") {
        score =
          (isCoffeeBreakItem(item) ? 140 : 20) +
          (item.id === "canteen-croissant" || item.id === "canteen-samsa" ? 50 : 0);
      } else if (validGoal === "sweet") {
        score = (isSweetItem(item) ? 150 : 10) + n.protein * 4;
      }

      if (noteText) {
        const hay = `${item.name} ${item.description} ${item.venue}`.toLowerCase();
        for (const word of noteText.split(/\s+/)) {
          if (word.length >= 3 && hay.includes(word)) score += 90;
        }
      }
      score -= price * 0.02;
      return score;
    }

    function scorePlan(plan: MealPlanSuggestion): number {
      let s = 0;
      const n = plan.nutrition;
      if (validGoal === "filling") {
        s = n.calories * 0.45 + n.protein * 8;
      } else if (validGoal === "protein") {
        s = n.protein * 28 - n.fat * 1.5;
      } else if (validGoal === "light") {
        s = 400 - n.calories * 0.45 + n.protein * 10;
      } else if (validGoal === "coffee_break") {
        s = plan.items.reduce((acc, it) => {
          const item = availableById.get(it.dishId);
          return acc + (item && isCoffeeBreakItem(item) ? 120 : 20);
        }, 0);
      } else if (validGoal === "sweet") {
        s = plan.items.reduce((acc, it) => {
          const item = availableById.get(it.dishId);
          return acc + (item && isSweetItem(item) ? 120 : 10);
        }, 0);
      }

      const venuesCount = new Set(plan.items.map((i) => i.venue)).size;
      const hasDrink = plan.items.some((i) => {
        const item = availableById.get(i.dishId);
        return item ? isDrinkItem(item) : false;
      });
      const hasFood = plan.items.some((i) => {
        const item = availableById.get(i.dishId);
        return item ? !isDrinkItem(item) : false;
      });
      if (hasDrink && hasFood) s += 95;
      if (venuesCount > 1) s += 35;
      s += plan.comboDiscount * 0.8;
      s += (plan.totalPrice / Math.max(numericBudget, 1)) * 45;
      if (noteText) {
        const hay = plan.items
          .map((i) => availableById.get(i.dishId))
          .filter(Boolean)
          .map((d) => `${d!.name} ${d!.description} ${d!.venue}`)
          .join(" ")
          .toLowerCase();
        for (const word of noteText.split(/\s+/)) {
          if (word.length >= 3 && hay.includes(word)) s += 110;
        }
      }
      return s;
    }

    function generateSmartMealPlans(): MealPlanSuggestion[] {
      const candidates: MealPlanSuggestion[] = [];
      const seenSigs = new Set<string>();

      const pushCandidate = (plan: MealPlanSuggestion | null) => {
        if (!plan) return;
        const sig = plan.items
          .map((i) => `${i.dishId}:${i.optionLabel ?? ""}:${i.quantity}`)
          .sort()
          .join("|");
        if (seenSigs.has(sig)) return;
        seenSigs.add(sig);
        candidates.push(plan);
      };

      const comboRuNames: Record<string, string> = {
        "combo-morning": "Комбо «Утренняя бодрость»",
        "combo-break": "Комбо «Большая перемена»",
        "combo-budget": "Комбо «Студенческий эконом»",
        "combo-sweet": "Комбо «Сладкий перерыв»",
      };

      // 1. Check built-in Student Combos first
      for (const combo of STUDENT_COMBOS) {
        const title =
          uiLang === "ru"
            ? comboRuNames[combo.id] || combo.name
            : `Комбо «${combo.name}»`;
        const rationale =
          uiLang === "ru"
            ? `Готовое студенческое комбо со скидкой −${combo.discount} ₸.`
            : `Дайын студенттік комбо (−${combo.discount} ₸ үнемдеу).`;
        pushCandidate(
          buildSuggestion(`plan-${combo.id}`, title, rationale, combo.items)
        );
      }

      // 2. Pick top food & drink options for combination search
      type DishPick = {
        item: MenuItem;
        optionLabel?: string;
        price: number;
        score: number;
        isDrink: boolean;
      };
      const picks: DishPick[] = [];
      for (const item of availableItems) {
        const opts =
          item.options && item.options.length > 0
            ? [
                getDefaultMenuOption(item)!,
                [...item.options].sort((a, b) => a.price - b.price)[0],
              ].filter(
                (v, i, arr) =>
                  v && arr.findIndex((x) => x.label === v.label) === i
              )
            : [undefined];

        for (const opt of opts) {
          const price = getEffectiveDishPrice(item, nowMs, opt?.price).price;
          if (price > numericBudget) continue;
          if (calorieCap !== null && item.nutrition.calories > calorieCap) {
            continue;
          }
          picks.push({
            item,
            optionLabel: opt?.label,
            price,
            score: scoreDish(item, price),
            isDrink: isDrinkItem(item),
          });
        }
      }

      const topFoods = picks
        .filter((p) => !p.isDrink)
        .sort((a, b) => b.score - a.score)
        .slice(0, 10);
      const topDrinks = picks
        .filter((p) => p.isDrink)
        .sort((a, b) => b.score - a.score)
        .slice(0, 10);
      const topAll = [...picks].sort((a, b) => b.score - a.score).slice(0, 10);

      let counter = 1;
      const makeSummaryRationale = (
        hasCombo: boolean,
        itemsCount: number
      ): string => {
        if (uiLang === "ru") {
          return hasCombo
            ? `Набор из ${itemsCount} поз. с автоматической комбо-скидкой под ваш запрос.`
            : `Сбалансированный набор из ${itemsCount} поз. в пределах бюджета ${numericBudget.toLocaleString("ru-RU")} ₸.`;
        }
        return hasCombo
          ? `Комбо-жеңілдігі бар ${itemsCount} өнімнен тұратын тиімді жиынтық.`
          : `${numericBudget.toLocaleString("ru-RU")} ₸ бюджетіне сай ${itemsCount} өнімдік теңгерімді таңдау.`;
      };

      const pairTitle = (idx: number) => {
        if (uiLang === "ru") {
          return idx === 1
            ? "Оптимальный набор по бюджету"
            : `Вариант #${idx} на перерыв`;
        }
        return idx === 1
          ? "Бюджетке сай оңтайлы жиынтық"
          : `Үзіліске #${idx}-нұсқа`;
      };

      // Food + Drink pairs
      for (const f of topFoods) {
        for (const d of topDrinks) {
          if (f.item.id === d.item.id) continue;
          const comboCheck = calculateComboSavings([
            { dishId: f.item.id, quantity: 1 },
            { dishId: d.item.id, quantity: 1 },
          ]);
          const plan = buildSuggestion(
            `smart-${counter++}`,
            pairTitle(counter),
            makeSummaryRationale(comboCheck.discount > 0, 2),
            [
              {
                dishId: f.item.id,
                ...(f.optionLabel ? { optionLabel: f.optionLabel } : {}),
                quantity: 1,
              },
              {
                dishId: d.item.id,
                ...(d.optionLabel ? { optionLabel: d.optionLabel } : {}),
                quantity: 1,
              },
            ]
          );
          pushCandidate(plan);
        }
      }

      // Single item fallback (e.g. tight budget 300-600 ₸)
      for (const p of topAll.slice(0, 5)) {
        const title =
          uiLang === "ru"
            ? "Лёгкий перекус в бюджет"
            : "Бюджетке шақ жеңіл таңдау";
        const rationale =
          uiLang === "ru"
            ? "Оптимальная позиция по вашим параметрам и бюджету."
            : "Талаптарыңыз бен бюджетке сай ең тиімді өнім.";
        pushCandidate(
          buildSuggestion(`single-${counter++}`, title, rationale, [
            {
              dishId: p.item.id,
              ...(p.optionLabel ? { optionLabel: p.optionLabel } : {}),
              quantity: 1,
            },
          ])
        );
      }

      // Triple combos if budget allows
      if (numericBudget >= 1400 && topFoods.length >= 2 && topDrinks.length >= 1) {
        for (let i = 0; i < Math.min(3, topFoods.length); i++) {
          for (let j = i + 1; j < Math.min(4, topFoods.length); j++) {
            const f1 = topFoods[i];
            const f2 = topFoods[j];
            const d = topDrinks[0];
            if (f1.item.id === f2.item.id) continue;
            const title =
              uiLang === "ru"
                ? "Сытный сет на большую перемену"
                : "Үлкен үзіліске толық сет";
            const rationale =
              uiLang === "ru"
                ? "Два блюда и напиток в рамках заданного бюджета."
                : "Көрсетілген бюджет аясында екі тағам мен сусын.";
            pushCandidate(
              buildSuggestion(`triple-${counter++}`, title, rationale, [
                {
                  dishId: f1.item.id,
                  ...(f1.optionLabel ? { optionLabel: f1.optionLabel } : {}),
                  quantity: 1,
                },
                {
                  dishId: f2.item.id,
                  ...(f2.optionLabel ? { optionLabel: f2.optionLabel } : {}),
                  quantity: 1,
                },
                {
                  dishId: d.item.id,
                  ...(d.optionLabel ? { optionLabel: d.optionLabel } : {}),
                  quantity: 1,
                },
              ])
            );
          }
        }
      }

      candidates.sort((a, b) => scorePlan(b) - scorePlan(a));

      // Prefer 3 distinct sets that don't repeat the exact same dishId set
      const chosen: MealPlanSuggestion[] = [];
      const dishSets = new Set<string>();
      for (const cand of candidates) {
        const key = cand.items
          .map((i) => i.dishId)
          .sort()
          .join("+");
        if (dishSets.has(key)) continue;
        dishSets.add(key);
        chosen.push(cand);
        if (chosen.length >= 3) break;
      }
      return chosen;
    }

    const ai = getAiClient();
    if (ai) {
      try {
        const catalogSummary = availableItems.map((i) => ({
          id: i.id,
          venue: i.venue,
          name: i.name,
          price: getEffectiveDishPrice(i, nowMs).price,
          options: i.options?.map((o) => ({
            label: o.label,
            price: getEffectiveDishPrice(i, nowMs, o.price).price,
          })),
          calories: i.nutrition.calories,
          protein: i.nutrition.protein,
          fat: i.nutrition.fat,
          carbs: i.nutrition.carbs,
        }));

        const aiPrompt = `You are a student meal planner for Yessenov University 2nd floor buffet (CANTEEN, URBO coffee, YoGood).
Select up to 3 meal plans (1-3 items each) from the catalog below.
Constraints:
- Max total price: ${numericBudget} KZT (combo discounts in combos: combo-morning=200, combo-break=200, combo-budget=150, combo-sweet=180 may lower total).
- Student goal: ${validGoal}
- Max calories: ${calorieCap ?? "no limit"}
- Student note: ${noteText || "none"}
- Output title and rationale strictly in ${uiLang === "ru" ? "Russian" : "Kazakh"}.
Catalog:
${JSON.stringify(catalogSummary)}`;

        for (const model of GEMINI_MODELS) {
          try {
            const response = await ai.models.generateContent({
              model,
              contents: aiPrompt,
              config: {
                ...(/^gemini-(3|4)/.test(model)
                  ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
                  : {}),
                responseMimeType: "application/json",
                responseSchema: {
                  type: Type.OBJECT,
                  properties: {
                    plans: {
                      type: Type.ARRAY,
                      items: {
                        type: Type.OBJECT,
                        properties: {
                          title: { type: Type.STRING },
                          rationale: { type: Type.STRING },
                          items: {
                            type: Type.ARRAY,
                            items: {
                              type: Type.OBJECT,
                              properties: {
                                dishId: { type: Type.STRING },
                                optionLabel: { type: Type.STRING },
                                quantity: { type: Type.INTEGER },
                              },
                              required: ["dishId", "quantity"],
                            },
                          },
                        },
                        required: ["title", "rationale", "items"],
                      },
                    },
                  },
                  required: ["plans"],
                },
              },
            });

            if (response.text) {
              const parsed = JSON.parse(extractJsonText(response.text)) as {
                plans?: Array<{
                  title: string;
                  rationale: string;
                  items: Array<{
                    dishId: string;
                    optionLabel?: string;
                    quantity: number;
                  }>;
                }>;
              };
              const validPlans = (parsed.plans ?? [])
                .map((p, idx) =>
                  buildSuggestion(
                    `ai-${idx + 1}`,
                    String(p.title || "").trim().slice(0, 80) ||
                      (uiLang === "ru" ? "Подбор Gemini" : "Gemini таңдауы"),
                    String(p.rationale || "").trim().slice(0, 220),
                    p.items
                  )
                )
                .filter((p): p is MealPlanSuggestion => Boolean(p))
                .slice(0, 3);
              if (validPlans.length > 0) {
                res.json({
                  source: "gemini",
                  suggestions: validPlans,
                } satisfies MealPlanResponse);
                return;
              }
            }
          } catch (err) {
            if (isModelMissingError(err)) continue;
            break;
          }
        }
      } catch {
        // Fallback smoothly to deterministic smart planner
      }
    }

    res.json({
      source: "smart",
      suggestions: generateSmartMealPlans(),
    } satisfies MealPlanResponse);
  });

  // -------- Reviews --------
  const reviewHits = new Map<string, number[]>();
  app.get("/api/menu/:id/reviews", (req, res) => {
    const list = reviewsStore
      .filter((r) => r.dishId === req.params.id)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, 50);
    res.json({ reviews: list, rating: ratingOf(req.params.id) ?? null });
  });

  app.post("/api/menu/:id/reviews", (req, res) => {
    if (!menuStore.has(req.params.id)) {
      res.status(404).json({ error: "Өнім табылмады." });
      return;
    }
    const ip = req.ip || "unknown";
    const now = Date.now();
    const hits = (reviewHits.get(ip) ?? []).filter((t0) => now - t0 < 60_000);
    if (hits.length >= 3) {
      res.status(429).json({ error: "Пікірлер тым жиі жіберілуде. Бір минуттан кейін қайталаңыз." });
      return;
    }
    const { author, rating, text } = req.body ?? {};
    const stars = Number(rating);
    if (typeof author !== "string" || author.trim().length < 2) {
      res.status(400).json({ error: "Атыңызды енгізіңіз." });
      return;
    }
    if (!Number.isInteger(stars) || stars < 1 || stars > 5) {
      res.status(400).json({ error: "Бағаны 1-ден 5-ке дейін таңдаңыз." });
      return;
    }
    hits.push(now);
    reviewHits.set(ip, hits);
    const review: Review = {
      id: `rv-${now.toString(36)}${Math.floor(Math.random() * 1000)}`,
      dishId: req.params.id,
      author: author.trim().slice(0, 40),
      rating: stars,
      text: typeof text === "string" ? text.trim().slice(0, 300) : "",
      createdAt: new Date(now).toISOString(),
    };
    reviewsStore.push(review);
    scheduleSave();
    broadcastMenu("review");
    res.status(201).json({ review, rating: ratingOf(req.params.id) });
  });

  // -------- Promo codes & loyalty --------
  app.post("/api/promo/validate", (req, res) => {
    const code = String(req.body?.code ?? "").trim().toUpperCase();
    const subtotal = Number(req.body?.subtotal) || 0;
    const promo = promoStore.get(code);
    if (!promo || !promo.active) {
      res.status(404).json({ error: "Промокод табылмады немесе жарамсыз." });
      return;
    }
    if (subtotal < promo.minTotal) {
      res.status(400).json({
        error: `Бұл промокод ${promo.minTotal} ₸-ден жоғары тапсырысқа жарайды.`,
      });
      return;
    }
    res.json({ code: promo.code, discount: calcPromoDiscount(promo, subtotal) });
  });

  app.get("/api/loyalty", (req, res) => {
    const key = phoneKey(String(req.query.phone ?? ""));
    res.json({ points: key.length >= 7 ? loyaltyStore.get(key) ?? 0 : 0 });
  });

  // -------- Admin API (password protected) --------
  app.get("/api/admin/promos", requireAdmin, (_req, res) => {
    res.json({ promos: Array.from(promoStore.values()) });
  });

  app.post("/api/admin/promos", requireAdmin, (req, res) => {
    const code = String(req.body?.code ?? "").trim().toUpperCase();
    const percent = req.body?.percent === null || req.body?.percent === "" ? null : Number(req.body?.percent);
    const amount = req.body?.amount === null || req.body?.amount === "" ? null : Number(req.body?.amount);
    const minTotal = Number(req.body?.minTotal) || 0;
    if (!/^[A-Z0-9_-]{3,20}$/.test(code)) {
      res.status(400).json({ error: "Код 3–20 таңба: латын әріптері мен сандар." });
      return;
    }
    const validPercent = percent !== null && Number.isFinite(percent) && percent > 0 && percent <= 90;
    const validAmount = amount !== null && Number.isFinite(amount) && amount > 0 && amount <= 100000;
    if (validPercent === validAmount) {
      res.status(400).json({ error: "Пайызды немесе соманы көрсетіңіз (біреуін ғана)." });
      return;
    }
    const promo: PromoCode = {
      code,
      percent: validPercent ? Math.round(percent as number) : null,
      amount: validAmount ? Math.round(amount as number) : null,
      minTotal: Math.max(0, Math.round(minTotal)),
      active: true,
    };
    promoStore.set(code, promo);
    scheduleSave();
    res.status(201).json({ promo });
  });

  app.put("/api/admin/promos/:code", requireAdmin, (req, res) => {
    const promo = promoStore.get(req.params.code.toUpperCase());
    if (!promo) {
      res.status(404).json({ error: "Промокод табылмады." });
      return;
    }
    promo.active = Boolean(req.body?.active);
    scheduleSave();
    res.json({ promo });
  });

  app.delete("/api/admin/promos/:code", requireAdmin, (req, res) => {
    if (!promoStore.delete(req.params.code.toUpperCase())) {
      res.status(404).json({ error: "Промокод табылмады." });
      return;
    }
    scheduleSave();
    res.json({ ok: true });
  });

  app.get("/api/admin/reviews", requireAdmin, (_req, res) => {
    const list = [...reviewsStore].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 200);
    res.json({
      reviews: list.map((r) => ({ ...r, dishName: menuStore.get(r.dishId)?.name ?? r.dishId })),
    });
  });

  app.delete("/api/admin/reviews/:id", requireAdmin, (req, res) => {
    const idx = reviewsStore.findIndex((r) => r.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: "Пікір табылмады." });
      return;
    }
    reviewsStore.splice(idx, 1);
    scheduleSave();
    res.json({ ok: true });
  });


  app.post("/api/admin/login", (req, res) => {
    const ip = req.ip || "unknown";
    const now = Date.now();
    const rec = loginAttempts.get(ip);
    if (rec && rec.resetAt > now && rec.count >= 5) {
      res.status(429).json({ error: "Тым көп әрекет. 5 минуттан кейін қайталаңыз." });
      return;
    }
    const password = typeof req.body?.password === "string" ? req.body.password : "";
    if (!safeEqual(password, ADMIN_PASSWORD)) {
      const fresh = rec && rec.resetAt > now ? rec : { count: 0, resetAt: now + 5 * 60 * 1000 };
      fresh.count += 1;
      loginAttempts.set(ip, fresh);
      res.status(401).json({ error: "Құпия сөз қате." });
      return;
    }
    loginAttempts.delete(ip);
    const token = crypto.randomBytes(24).toString("hex");
    adminTokens.set(token, now + ADMIN_TOKEN_TTL_MS);
    res.json({ token });
  });

  app.post("/api/admin/logout", requireAdmin, (req, res) => {
    const header = req.headers.authorization || "";
    adminTokens.delete(header.slice(7));
    res.json({ ok: true });
  });

  app.get("/api/admin/check", requireAdmin, (_req, res) => {
    res.json({ ok: true });
  });

  const VENUE_VALUES = ["CANTEEN", "URBO coffee", "YoGood"];
  const CATEGORY_VALUES = CATEGORIES.filter((c) => c !== "Барлығы");

  function applyMenuFields(
    item: MenuItem,
    body: Record<string, unknown>
  ): string | null {
    if (body.name !== undefined) {
      if (typeof body.name !== "string" || body.name.trim().length < 2)
        return "Атауы кемінде 2 таңба болуы керек.";
      item.name = body.name.trim().slice(0, 120);
    }
    if (body.description !== undefined) {
      if (typeof body.description !== "string") return "Сипаттама қате.";
      item.description = body.description.trim().slice(0, 600);
    }
    if (body.price !== undefined) {
      const price = Number(body.price);
      if (!Number.isFinite(price) || price < 0 || price > 100000)
        return "Баға 0-ден 100 000 ₸-ге дейін болуы керек.";
      item.price = Math.round(price);
    }
    if (body.weight !== undefined && typeof body.weight === "string") {
      item.weight = body.weight.trim().slice(0, 40);
    }
    if (body.venue !== undefined) {
      if (!VENUE_VALUES.includes(String(body.venue))) return "Бөлім қате.";
      item.venue = body.venue as MenuItem["venue"];
    }
    if (body.category !== undefined) {
      if (!CATEGORY_VALUES.includes(body.category as never)) return "Санат қате.";
      item.category = body.category as MenuItem["category"];
    }
    if (body.dailyDiscountPercent !== undefined) {
      const n = Number(body.dailyDiscountPercent);
      if (!Number.isFinite(n) || n < 0 || n > 50) return "Күн жеңілдігі 0–50% аралығында болуы керек.";
      item.dailyDiscountPercent = Math.round(n);
    }
    if (body.available !== undefined) item.available = Boolean(body.available);
    if (body.canMicrowave !== undefined) item.canMicrowave = Boolean(body.canMicrowave);
    if (body.isMadeToOrder !== undefined) item.isMadeToOrder = Boolean(body.isMadeToOrder);
    if (body.stockCount !== undefined) {
      const n = Number(body.stockCount);
      if (!Number.isFinite(n) || n < 0 || n > 999) return "Қалдық саны қате.";
      item.stockCount = Math.round(n);
    }
    if (body.shelfLifeMinutes !== undefined) {
      const n = Number(body.shelfLifeMinutes);
      if (!Number.isFinite(n) || n < 5 || n > 24 * 60) return "Жарамдылық мерзімі қате.";
      item.shelfLifeMinutes = Math.round(n);
    }
    if (body.calories !== undefined) {
      const n = Number(body.calories);
      if (!Number.isFinite(n) || n < 0 || n > 5000) return "Калория қате.";
      item.nutrition = { ...item.nutrition, calories: Math.round(n) };
    }
    if (body.image !== undefined && typeof body.image === "string" && body.image.trim()) {
      const img = body.image.trim();
      if (!/^(\/|https?:\/\/)/.test(img)) return "Сурет сілтемесі қате.";
      item.image = img.slice(0, 500);
    }
    return null;
  }

  app.post("/api/admin/menu", requireAdmin, (req, res) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const now = Date.now();
    const item: MenuItem = {
      id: `custom-${now.toString(36)}`,
      venue: "CANTEEN",
      name: "",
      category: "Пісірмелер & Сэндвичтер",
      price: 0,
      weight: "",
      description: "",
      ingredients: [],
      allergens: [],
      nutrition: { calories: 0, protein: 0, fat: 0, carbs: 0 },
      prepMinutes: 5,
      image: HERO_IMAGE_FALLBACK,
      visualKeywords: [],
      shelfLifeMinutes: 240,
      preparedMinutesAgo: 0,
      preparedAt: new Date(now).toISOString(),
      expiresAt: new Date(now + 240 * 60000).toISOString(),
      batchCode: `B-${batchCounter++}`,
      stockCount: 10,
      available: true,
    };
    if (typeof body.name !== "string" || typeof body.price === "undefined") {
      res.status(400).json({ error: "Атауы мен бағасын енгізіңіз." });
      return;
    }
    const err = applyMenuFields(item, body);
    if (err) {
      res.status(400).json({ error: err });
      return;
    }
    const life = item.shelfLifeMinutes * 60000;
    item.expiresAt = new Date(now + life).toISOString();
    menuStore.set(item.id, item);
    scheduleSave();
    broadcastMenu("menu-edit");
    res.status(201).json({ item });
  });

  app.put("/api/admin/menu/:id", requireAdmin, (req, res) => {
    const item = menuStore.get(req.params.id);
    if (!item) {
      res.status(404).json({ error: "Өнім табылмады." });
      return;
    }
    const err = applyMenuFields(item, (req.body ?? {}) as Record<string, unknown>);
    if (err) {
      res.status(400).json({ error: err });
      return;
    }
    if (item.preparedAt && !item.isMadeToOrder) {
      item.expiresAt = new Date(
        new Date(item.preparedAt).getTime() + item.shelfLifeMinutes * 60000
      ).toISOString();
    }
    scheduleSave();
    broadcastMenu("menu-edit");
    res.json({ item });
  });

  app.delete("/api/admin/menu/:id", requireAdmin, (req, res) => {
    if (!menuStore.delete(req.params.id)) {
      res.status(404).json({ error: "Өнім табылмады." });
      return;
    }
    deletedMenuIds.add(req.params.id);
    scheduleSave();
    broadcastMenu("menu-edit");
    res.json({ ok: true });
  });

  app.post("/api/admin/orders/:id/status", requireAdmin, (req, res) => {
    const id = req.params.id.toUpperCase().replace(/^#/, "");
    const order = ordersStore.get(id);
    if (!order) {
      res.status(404).json({ error: "Тапсырыс табылмады." });
      return;
    }
    const target = STATUS_SEQUENCE.indexOf(req.body?.status);
    if (target === -1) {
      res.status(400).json({ error: "Мәртебе қате." });
      return;
    }
    const prevStatus = order.status;
    while (STATUS_SEQUENCE.indexOf(order.status) < target) {
      advanceOrderStatus(order);
    }
    scheduleSave();
    if (order.status !== prevStatus) {
      broadcastOrder(order);
    }
    res.json({ order });
  });

  app.get("/api/admin/stats", requireAdmin, (_req, res) => {
    const orders = Array.from(ordersStore.values());
    const revenue = orders.reduce((sum, o) => sum + o.total, 0);
    const byStatus: Record<string, number> = {};
    const byVenue: Record<string, number> = {};
    const dishTotals = new Map<string, { name: string; quantity: number; revenue: number }>();
    for (const o of orders) {
      byStatus[o.status] = (byStatus[o.status] || 0) + 1;
      for (const it of o.items) {
        const venue = menuStore.get(it.dishId)?.venue ?? "—";
        byVenue[venue] = (byVenue[venue] || 0) + it.price * it.quantity;
        const cur = dishTotals.get(it.dishId) ?? { name: it.name, quantity: 0, revenue: 0 };
        cur.quantity += it.quantity;
        cur.revenue += it.price * it.quantity;
        dishTotals.set(it.dishId, cur);
      }
    }
    const topDishes = Array.from(dishTotals.entries())
      .map(([dishId, v]) => ({ dishId, ...v }))
      .sort((a, b) => b.quantity - a.quantity)
      .slice(0, 5);
    res.json({
      totalOrders: orders.length,
      revenue,
      avgCheck: orders.length ? Math.round(revenue / orders.length) : 0,
      byStatus,
      byVenue,
      topDishes,
    });
  });

  if (process.env.NODE_ENV !== "production") {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, "dist");
    app.use(express.static(distPath));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(
      `Yessenov University 2nd-floor URBO / CANTEEN / YoGood server listening on http://localhost:${PORT}`
    );
  });
}

startServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
