import fs from "fs";
import path from "path";
import { DatabaseSync } from "node:sqlite";
import { MENU_ITEMS, VENUE_CANTEEN_IMAGE } from "../src/data/menu.ts";
import type {
  DiningSeat,
  FreshBatchAlert,
  MenuItem,
  Order,
  PromoCode,
  Review,
} from "../src/data/menu.ts";

export function formatTime(date: Date): string {
  return date.toLocaleTimeString("kk-KZ", {
    hour: "2-digit",
    minute: "2-digit",
  });
}

export const SEED_PROMOS: PromoCode[] = [
  { code: "STUDENT10", percent: 10, amount: null, minTotal: 0, active: true },
  { code: "WELCOME", percent: null, amount: 300, minTotal: 1500, active: true },
  { code: "LUCKY5", percent: 5, amount: null, minTotal: 0, active: true },
  { code: "YUSIK7", percent: 7, amount: null, minTotal: 0, active: true },
];

export function buildSeedMenuItems(nowMs: number = Date.now()): {
  items: MenuItem[];
  alerts: FreshBatchAlert[];
  nextBatchCounter: number;
} {
  let batchCounter = 105;
  const items: MenuItem[] = MENU_ITEMS.map((item) => {
    const preparedMs = nowMs - item.preparedMinutesAgo * 60 * 1000;
    const expiresMs = preparedMs + item.shelfLifeMinutes * 60 * 1000;
    return {
      ...item,
      preparedAt: new Date(preparedMs).toISOString(),
      expiresAt: new Date(expiresMs).toISOString(),
      batchCode: item.isMadeToOrder ? "LIVE" : `B-${batchCounter++}`,
      stockCount: item.isMadeToOrder ? 99 : 14,
    };
  });

  const alerts: FreshBatchAlert[] = [];
  const croissant = items.find((i) => i.id === "canteen-croissant");
  const samsa = items.find((i) => i.id === "canteen-samsa");

  if (croissant) {
    alerts.push({
      id: "alert-1",
      dishId: croissant.id,
      dishName: croissant.name,
      venue: croissant.venue,
      announcedAt:
        croissant.preparedAt || new Date(nowMs - 12 * 60000).toISOString(),
      message: `Жаңа піскен партия: ${croissant.name} (${croissant.stockCount} дана) — CANTEEN сөресінде!`,
      quantity: croissant.stockCount || 14,
    });
  }
  if (samsa) {
    alerts.push({
      id: "alert-2",
      dishId: samsa.id,
      dishName: samsa.name,
      venue: samsa.venue,
      announcedAt:
        samsa.preparedAt || new Date(nowMs - 18 * 60000).toISOString(),
      message: `Жаңа ғана пештен шықты: ${samsa.name} — микротолқында жылыту қолжетімді.`,
      quantity: samsa.stockCount || 14,
    });
  }

  return { items, alerts, nextBatchCounter: batchCounter };
}

export function buildSeedSeats(nowMs: number = Date.now()): DiningSeat[] {
  return [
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
      bookedAt: new Date(nowMs - 12 * 60 * 1000).toISOString(),
      expiresAt: new Date(nowMs + 18 * 60 * 1000).toISOString(),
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
      bookedAt: new Date(nowMs - 28 * 60 * 1000).toISOString(),
      expiresAt: new Date(nowMs + 17 * 60 * 1000).toISOString(),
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
      bookedAt: new Date(nowMs - 14 * 60 * 1000).toISOString(),
      expiresAt: new Date(nowMs + 6 * 60 * 1000).toISOString(),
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
}

export function buildSeedInitialOrder(nowMs: number = Date.now()): Order {
  const created = new Date(nowMs - 10 * 60 * 1000);
  const preparingAt = new Date(nowMs - 7 * 60 * 1000);
  const packingAt = new Date(nowMs - 3 * 60 * 1000);
  const deliveringAt = new Date(nowMs - 1 * 60 * 1000);

  return {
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
        image: "/assets/menu/urbo/urbo_cappuccino.jpg",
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
    updatedAt: deliveringAt.toISOString(),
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
}

export function openDatabase(dataDir: string): DatabaseSync {
  fs.mkdirSync(dataDir, { recursive: true });
  const dbPath = path.join(dataDir, "buffet.sqlite");
  const db = new DatabaseSync(dbPath);

  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA synchronous = NORMAL;
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS meta (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS menu_items (
      id TEXT PRIMARY KEY,
      venue TEXT NOT NULL,
      name TEXT NOT NULL,
      category TEXT NOT NULL,
      price INTEGER NOT NULL,
      available INTEGER NOT NULL DEFAULT 1,
      stock_count INTEGER,
      sort_order INTEGER NOT NULL DEFAULT 0,
      data_json TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS deleted_menu_ids (
      id TEXT PRIMARY KEY
    );

    CREATE TABLE IF NOT EXISTS fresh_alerts (
      id TEXT PRIMARY KEY,
      dish_id TEXT NOT NULL,
      venue TEXT NOT NULL,
      announced_at TEXT NOT NULL,
      data_json TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS seats (
      id TEXT PRIMARY KEY,
      label TEXT NOT NULL,
      zone TEXT NOT NULL,
      status TEXT NOT NULL,
      booked_by TEXT,
      expires_at TEXT,
      sort_order INTEGER NOT NULL DEFAULT 0,
      data_json TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS orders (
      id TEXT PRIMARY KEY,
      status TEXT NOT NULL,
      customer_name TEXT NOT NULL,
      phone TEXT NOT NULL,
      service_mode TEXT NOT NULL,
      pickup_slot TEXT,
      total INTEGER NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      data_json TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS reviews (
      id TEXT PRIMARY KEY,
      dish_id TEXT NOT NULL,
      author TEXT NOT NULL,
      rating INTEGER NOT NULL,
      text TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS promos (
      code TEXT PRIMARY KEY,
      percent INTEGER,
      amount INTEGER,
      min_total INTEGER NOT NULL,
      active INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS loyalty (
      phone_key TEXT PRIMARY KEY,
      points INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS admin_sessions (
      token_hash TEXT PRIMARY KEY,
      expires_at INTEGER NOT NULL,
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS push_subscriptions (
      endpoint TEXT PRIMARY KEY,
      p256dh TEXT,
      auth TEXT,
      topics TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS telegram_logs (
      id TEXT PRIMARY KEY,
      event_type TEXT NOT NULL,
      target TEXT NOT NULL,
      status TEXT NOT NULL,
      message TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_orders_created_at ON orders(created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status);
    CREATE INDEX IF NOT EXISTS idx_reviews_dish_id ON reviews(dish_id);
    CREATE INDEX IF NOT EXISTS idx_fresh_alerts_announced ON fresh_alerts(announced_at DESC);
    CREATE INDEX IF NOT EXISTS idx_telegram_logs_created ON telegram_logs(created_at DESC);
  `);

  const insertMeta = db.prepare(
    "INSERT OR REPLACE INTO meta (key, value) VALUES (?, ?)"
  );
  const insertMenu = db.prepare(
    `INSERT OR REPLACE INTO menu_items
     (id, venue, name, category, price, available, stock_count, sort_order, data_json)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  const insertDeleted = db.prepare(
    "INSERT OR IGNORE INTO deleted_menu_ids (id) VALUES (?)"
  );
  const insertAlert = db.prepare(
    `INSERT OR REPLACE INTO fresh_alerts
     (id, dish_id, venue, announced_at, data_json)
     VALUES (?, ?, ?, ?, ?)`
  );
  const insertSeat = db.prepare(
    `INSERT OR REPLACE INTO seats
     (id, label, zone, status, booked_by, expires_at, sort_order, data_json)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  );
  const insertOrder = db.prepare(
    `INSERT OR REPLACE INTO orders
     (id, status, customer_name, phone, service_mode, pickup_slot, total, created_at, updated_at, data_json)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  const insertReview = db.prepare(
    `INSERT OR REPLACE INTO reviews
     (id, dish_id, author, rating, text, created_at)
     VALUES (?, ?, ?, ?, ?, ?)`
  );
  const insertPromo = db.prepare(
    `INSERT OR REPLACE INTO promos
     (code, percent, amount, min_total, active)
     VALUES (?, ?, ?, ?, ?)`
  );
  const insertLoyalty = db.prepare(
    "INSERT OR REPLACE INTO loyalty (phone_key, points) VALUES (?, ?)"
  );

  const nowMs = Date.now();
  const initRow = db
    .prepare("SELECT value FROM meta WHERE key = 'initialized'")
    .get() as { value: string } | undefined;

  if (!initRow || initRow.value !== "1") {
    const legacyPath = path.join(dataDir, "store.json");
    let legacyData: Record<string, unknown> | null = null;
    if (fs.existsSync(legacyPath)) {
      try {
        const parsed = JSON.parse(fs.readFileSync(legacyPath, "utf8"));
        if (parsed && typeof parsed === "object") {
          legacyData = parsed as Record<string, unknown>;
        }
      } catch (err) {
        console.error("Failed to parse legacy store.json, seeding defaults:", err);
      }
    }

    const seed = buildSeedMenuItems(nowMs);
    db.exec("BEGIN IMMEDIATE");
    try {
      if (legacyData) {
        const deletedIds = new Set<string>();
        if (Array.isArray(legacyData.deletedMenuIds)) {
          for (const id of legacyData.deletedMenuIds) {
            if (typeof id === "string") {
              deletedIds.add(id);
              insertDeleted.run(id);
            }
          }
        }

        const existingIds = new Set<string>();
        let nextOrder = 0;
        if (Array.isArray(legacyData.menu) && legacyData.menu.length > 0) {
          for (const item of legacyData.menu as MenuItem[]) {
            if (!item || typeof item.id !== "string") continue;
            existingIds.add(item.id);
            insertMenu.run(
              item.id,
              item.venue,
              item.name,
              item.category,
              Math.round(item.price),
              item.available === false ? 0 : 1,
              typeof item.stockCount === "number" ? item.stockCount : null,
              nextOrder++,
              JSON.stringify(item)
            );
          }
        }
        for (const seedItem of seed.items) {
          if (!existingIds.has(seedItem.id) && !deletedIds.has(seedItem.id)) {
            insertMenu.run(
              seedItem.id,
              seedItem.venue,
              seedItem.name,
              seedItem.category,
              Math.round(seedItem.price),
              seedItem.available === false ? 0 : 1,
              typeof seedItem.stockCount === "number" ? seedItem.stockCount : null,
              nextOrder++,
              JSON.stringify(seedItem)
            );
          }
        }

        const alertsToWrite = Array.isArray(legacyData.freshAlerts)
          ? (legacyData.freshAlerts as FreshBatchAlert[])
          : seed.alerts;
        for (const al of alertsToWrite) {
          insertAlert.run(
            al.id,
            al.dishId,
            al.venue,
            al.announcedAt,
            JSON.stringify(al)
          );
        }

        if (Array.isArray(legacyData.orders)) {
          for (const o of legacyData.orders as Order[]) {
            const updatedAt = o.updatedAt || o.createdAt;
            insertOrder.run(
              o.id,
              o.status,
              o.customerName,
              o.phone,
              o.serviceMode,
              o.pickupSlot ?? null,
              Math.round(o.total),
              o.createdAt,
              updatedAt,
              JSON.stringify({ ...o, updatedAt })
            );
          }
        } else {
          const sample = buildSeedInitialOrder(nowMs);
          insertOrder.run(
            sample.id,
            sample.status,
            sample.customerName,
            sample.phone,
            sample.serviceMode,
            sample.pickupSlot ?? null,
            Math.round(sample.total),
            sample.createdAt,
            sample.updatedAt || sample.createdAt,
            JSON.stringify(sample)
          );
        }

        if (Array.isArray(legacyData.reviews)) {
          for (const r of legacyData.reviews as Review[]) {
            insertReview.run(r.id, r.dishId, r.author, r.rating, r.text, r.createdAt);
          }
        }

        const promosToWrite = Array.isArray(legacyData.promos)
          ? (legacyData.promos as PromoCode[])
          : SEED_PROMOS;
        for (const p of promosToWrite) {
          insertPromo.run(
            p.code,
            p.percent ?? null,
            p.amount ?? null,
            p.minTotal,
            p.active ? 1 : 0
          );
        }

        if (legacyData.loyalty && typeof legacyData.loyalty === "object") {
          for (const [k, v] of Object.entries(legacyData.loyalty)) {
            insertLoyalty.run(k, Math.max(0, Math.round(Number(v) || 0)));
          }
        }

        const seats = buildSeedSeats(nowMs);
        seats.forEach((seat, idx) => {
          insertSeat.run(
            seat.id,
            seat.label,
            seat.zone,
            seat.status,
            seat.bookedBy,
            seat.expiresAt,
            idx,
            JSON.stringify(seat)
          );
        });

        const orderCounter = Number.isFinite(Number(legacyData.orderCounter))
          ? Number(legacyData.orderCounter)
          : 1043;
        const batchCounter = Number.isFinite(Number(legacyData.batchCounter))
          ? Number(legacyData.batchCounter)
          : seed.nextBatchCounter;

        insertMeta.run("orderCounter", String(orderCounter));
        insertMeta.run("batchCounter", String(batchCounter));
        insertMeta.run("migratedFromJson", "1");
        insertMeta.run("initialized", "1");
        console.log(`Migrated legacy data from ${legacyPath} to ${dbPath}`);
      } else {
        seed.items.forEach((item, idx) => {
          insertMenu.run(
            item.id,
            item.venue,
            item.name,
            item.category,
            Math.round(item.price),
            item.available === false ? 0 : 1,
            typeof item.stockCount === "number" ? item.stockCount : null,
            idx,
            JSON.stringify(item)
          );
        });

        for (const al of seed.alerts) {
          insertAlert.run(
            al.id,
            al.dishId,
            al.venue,
            al.announcedAt,
            JSON.stringify(al)
          );
        }

        const seats = buildSeedSeats(nowMs);
        seats.forEach((seat, idx) => {
          insertSeat.run(
            seat.id,
            seat.label,
            seat.zone,
            seat.status,
            seat.bookedBy,
            seat.expiresAt,
            idx,
            JSON.stringify(seat)
          );
        });

        const sample = buildSeedInitialOrder(nowMs);
        insertOrder.run(
          sample.id,
          sample.status,
          sample.customerName,
          sample.phone,
          sample.serviceMode,
          sample.pickupSlot ?? null,
          Math.round(sample.total),
          sample.createdAt,
          sample.updatedAt || sample.createdAt,
          JSON.stringify(sample)
        );

        for (const p of SEED_PROMOS) {
          insertPromo.run(
            p.code,
            p.percent ?? null,
            p.amount ?? null,
            p.minTotal,
            p.active ? 1 : 0
          );
        }

        insertMeta.run("orderCounter", "1043");
        insertMeta.run("batchCounter", String(seed.nextBatchCounter));
        insertMeta.run("initialized", "1");
        insertMeta.run("urboYogoodSplitV1", "1");
      }
      db.exec("COMMIT");
    } catch (err) {
      try {
        db.exec("ROLLBACK");
      } catch {
        // ignore rollback error
      }
      throw err;
    }
  } else {
    // Backfill newly added seed menu items on subsequent startups
    const seed = buildSeedMenuItems(nowMs);
    const existingRows = db
      .prepare("SELECT id FROM menu_items")
      .all() as Array<{ id: string }>;
    const deletedRows = db
      .prepare("SELECT id FROM deleted_menu_ids")
      .all() as Array<{ id: string }>;
    const existingSet = new Set(existingRows.map((r) => r.id));
    const deletedSet = new Set(deletedRows.map((r) => r.id));
    const maxOrderRow = db
      .prepare("SELECT COALESCE(MAX(sort_order), -1) AS max_order FROM menu_items")
      .get() as { max_order: number };
    let nextOrder = Number(maxOrderRow?.max_order ?? -1) + 1;
    const splitMeta = db
      .prepare("SELECT value FROM meta WHERE key = 'urboYogoodSplitV1'")
      .get() as { value: string } | undefined;

    db.exec("BEGIN IMMEDIATE");
    try {
      if (!splitMeta || splitMeta.value !== "1") {
        const legacyGroupedIds = [
          "urbo-flat-white-mocha",
          "urbo-cocoa-chocolate",
          "urbo-mocha-cup",
          "urbo-latte-art",
          "urbo-ice-coffee",
          "urbo-frappuccino-bumble",
          "urbo-fresh-smoothie",
          "urbo-milkshake",
          "urbo-author-tea",
          "yogood-cone",
          "yogood-alatau-sundae",
          "yogood-natural-yogurt",
          "yogood-iced-yogurt",
          "yogood-fruit-tea",
          "yogood-milk-tea",
          "yogood-snowy-alatau",
          "yogood-softserve-cone",
          "yogood-passion-tapioca",
          "yogood-berry-smoothie",
          "yogood-pineapple-smoothie",
        ];
        const deleteLegacyMenu = db.prepare(
          "DELETE FROM menu_items WHERE id = ?"
        );
        for (const legacyId of legacyGroupedIds) {
          deleteLegacyMenu.run(legacyId);
          existingSet.delete(legacyId);
        }

        const retainedUrboIds = new Set([
          "urbo-espresso",
          "urbo-americano",
          "urbo-cappuccino",
          "urbo-latte",
          "urbo-raf",
        ]);
        const updateRetainedMenu = db.prepare(
          `UPDATE menu_items
           SET venue = ?, name = ?, category = ?, price = ?, available = ?, stock_count = ?, data_json = ?
           WHERE id = ?`
        );
        for (const item of seed.items) {
          if (
            retainedUrboIds.has(item.id) &&
            existingSet.has(item.id) &&
            !deletedSet.has(item.id)
          ) {
            updateRetainedMenu.run(
              item.venue,
              item.name,
              item.category,
              Math.round(item.price),
              item.available === false ? 0 : 1,
              typeof item.stockCount === "number" ? item.stockCount : null,
              JSON.stringify(item),
              item.id
            );
          }
        }

        insertMeta.run("urboYogoodSplitV1", "1");
      }

      for (const item of seed.items) {
        if (!existingSet.has(item.id) && !deletedSet.has(item.id)) {
          insertMenu.run(
            item.id,
            item.venue,
            item.name,
            item.category,
            Math.round(item.price),
            item.available === false ? 0 : 1,
            typeof item.stockCount === "number" ? item.stockCount : null,
            nextOrder++,
            JSON.stringify(item)
          );
        }
      }

      const seedById = new Map(seed.items.map((item) => [item.id, item]));
      const allMenuRows = db
        .prepare("SELECT id, data_json FROM menu_items")
        .all() as Array<{ id: string; data_json: string }>;
      const updateMenuJson = db.prepare(
        "UPDATE menu_items SET data_json = ? WHERE id = ?"
      );
      for (const row of allMenuRows) {
        const seedItem = seedById.get(row.id);
        if (!seedItem || seedItem.image === VENUE_CANTEEN_IMAGE) continue;
        try {
          const parsed = JSON.parse(row.data_json) as MenuItem;
          if (parsed && parsed.image === VENUE_CANTEEN_IMAGE) {
            updateMenuJson.run(
              JSON.stringify({ ...parsed, image: seedItem.image }),
              row.id
            );
          }
        } catch {
          // ignore malformed legacy row
        }
      }

      const seatsCount = db
        .prepare("SELECT COUNT(*) AS cnt FROM seats")
        .get() as { cnt: number };
      if (Number(seatsCount?.cnt ?? 0) === 0) {
        const seats = buildSeedSeats(nowMs);
        seats.forEach((seat, idx) => {
          insertSeat.run(
            seat.id,
            seat.label,
            seat.zone,
            seat.status,
            seat.bookedBy,
            seat.expiresAt,
            idx,
            JSON.stringify(seat)
          );
        });
      }

      const insertPromoIfMissing = db.prepare(
        `INSERT OR IGNORE INTO promos (code, percent, amount, min_total, active)
         VALUES (?, ?, ?, ?, ?)`
      );
      for (const p of SEED_PROMOS) {
        insertPromoIfMissing.run(
          p.code,
          p.percent ?? null,
          p.amount ?? null,
          p.minTotal,
          p.active ? 1 : 0
        );
      }

      db.prepare("DELETE FROM admin_sessions WHERE expires_at < ?").run(nowMs);
      db.exec("COMMIT");
    } catch (err) {
      try {
        db.exec("ROLLBACK");
      } catch {
        // ignore rollback error
      }
      throw err;
    }
  }

  return db;
}
