// Интеграционные тесты API: запускают настоящий сервер на свободном порту
// с пустой временной папкой данных. Запуск: npm test
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { spawn, type ChildProcess } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { createStore, sha256Hex } from "../server/store.ts";

const PORT = 3900 + Math.floor(Math.random() * 90);
const BASE = `http://localhost:${PORT}`;
let server: ChildProcess;
let dataDir: string;
let token = "";

const json = (body: unknown) => ({
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
});
const auth = () => ({ Authorization: `Bearer ${token}` });

before(async () => {
  dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "buffet-test-"));
  server = spawn(process.execPath, ["--import", "tsx", "server.ts"], {
    env: { ...process.env, PORT: String(PORT), DATA_DIR: dataDir, ADMIN_PASSWORD: "test-pass", NODE_ENV: "development" },
    stdio: "ignore",
  });
  for (let i = 0; i < 60; i++) {
    try {
      if ((await fetch(`${BASE}/api/menu`)).ok) return;
    } catch {
      /* server not up yet */
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error("server did not start");
});

after(async () => {
  if (server && server.exitCode === null) {
    const exited = new Promise((r) => server.once("exit", r));
    server.kill();
    await Promise.race([exited, new Promise((r) => setTimeout(r, 3000))]);
  }
  fs.rmSync(dataDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
});

test("меню отдаёт товары", async () => {
  const data = await (await fetch(`${BASE}/api/menu`)).json();
  assert.ok(data.items.length >= 20);
});

test("заказ: валидация и создание", async () => {
  const bad = await fetch(`${BASE}/api/orders`, json({ customerName: "", items: [] }));
  assert.equal(bad.status, 400);
  const ok = await fetch(
    `${BASE}/api/orders`,
    json({ customerName: "Тест", phone: "+77011234567", address: "Зал", items: [{ dishId: "canteen-samsa", quantity: 2 }] })
  );
  assert.equal(ok.status, 201);
  const { order } = await ok.json();
  assert.match(order.id, /^YU-\d+$/);
  assert.match(order.phone, /\*\*\*/, "телефон должен быть скрыт в публичном ответе");
});

test("список всех заказов недоступен публично", async () => {
  const res = await fetch(`${BASE}/api/admin/orders`);
  assert.equal(res.status, 401);
});

test("админ: неверный пароль отклоняется, верный даёт токен", async () => {
  assert.equal((await fetch(`${BASE}/api/admin/login`, json({ password: "nope" }))).status, 401);
  const res = await fetch(`${BASE}/api/admin/login`, json({ password: "test-pass" }));
  assert.equal(res.status, 200);
  token = (await res.json()).token;
  assert.ok(token.length > 20);
});

test("админ: правка цены сохраняется в SQLite", async () => {
  const res = await fetch(`${BASE}/api/admin/menu/canteen-samsa`, {
    method: "PUT",
    headers: { "Content-Type": "application/json", ...auth() },
    body: JSON.stringify({ price: 777 }),
  });
  assert.equal(res.status, 200);
  const db = new DatabaseSync(path.join(dataDir, "buffet.sqlite"), {
    readOnly: true,
  });
  try {
    const row = db
      .prepare("SELECT price FROM menu_items WHERE id = ?")
      .get("canteen-samsa") as { price: number } | undefined;
    assert.equal(row?.price, 777);
  } finally {
    db.close();
  }
});

test("товар «нет в наличии» нельзя заказать", async () => {
  await fetch(`${BASE}/api/admin/menu/canteen-samsa`, {
    method: "PUT",
    headers: { "Content-Type": "application/json", ...auth() },
    body: JSON.stringify({ available: false }),
  });
  const res = await fetch(
    `${BASE}/api/orders`,
    json({ customerName: "Тест", phone: "+77011234567", address: "Зал", items: [{ dishId: "canteen-samsa", quantity: 1 }] })
  );
  assert.equal(res.status, 409);
});

test("админ: смена статуса заказа и статистика", async () => {
  const lookup = await (await fetch(`${BASE}/api/orders/lookup`, json({ ids: ["YU-1043"] }))).json();
  assert.equal(lookup.orders.length, 1);
  const res = await fetch(`${BASE}/api/admin/orders/YU-1043/status`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...auth() },
    body: JSON.stringify({ status: "delivered" }),
  });
  assert.equal((await res.json()).order.status, "delivered");
  const stats = await (await fetch(`${BASE}/api/admin/stats`, { headers: auth() })).json();
  assert.ok(stats.totalOrders >= 2 && stats.revenue > 0);
});

test("отзывы: добавление, валидация и средний рейтинг", async () => {
  const bad = await fetch(`${BASE}/api/menu/canteen-croissant/reviews`, json({ author: "А", rating: 9 }));
  assert.equal(bad.status, 400);
  const ok = await fetch(`${BASE}/api/menu/canteen-croissant/reviews`, json({ author: "Дана", rating: 5, text: "Вкусно" }));
  assert.equal(ok.status, 201);
  const menu = await (await fetch(`${BASE}/api/menu`)).json();
  const item = menu.items.find((i: { id: string }) => i.id === "canteen-croissant");
  assert.deepEqual(item.rating, { avg: 5, count: 1 });
});

test("промокод: проверка и применение в заказе", async () => {
  const missing = await fetch(`${BASE}/api/promo/validate`, json({ code: "NOPE", subtotal: 2000 }));
  assert.equal(missing.status, 404);
  const tooSmall = await fetch(`${BASE}/api/promo/validate`, json({ code: "WELCOME", subtotal: 500 }));
  assert.equal(tooSmall.status, 400);
  const ok = await (await fetch(`${BASE}/api/promo/validate`, json({ code: "student10", subtotal: 1000 }))).json();
  assert.equal(ok.discount, 100);
  const res = await fetch(
    `${BASE}/api/orders`,
    json({ customerName: "Тест", phone: "+77015550000", address: "Зал", promoCode: "STUDENT10", items: [{ dishId: "canteen-croissant", quantity: 2 }] })
  );
  const { order } = await res.json();
  assert.equal(order.subtotal, 900);
  assert.equal(order.discount, 90);
  assert.equal(order.total, 810);
});

test("баллы: начисляются при выдаче и списываются (до 30%)", async () => {
  const phone = "+7 702 000 11 22";
  const create = async (usePoints: boolean) =>
    (await (await fetch(`${BASE}/api/orders`, json({
      customerName: "Баллы", phone, address: "Зал", usePoints,
      items: [{ dishId: "canteen-croissant", quantity: 4 }],
    }))).json()).order;
  const first = await create(false); // 4 × 450 = 1800
  await fetch(`${BASE}/api/admin/orders/${first.id}/status`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...auth() },
    body: JSON.stringify({ status: "delivered" }),
  });
  const bal = await (await fetch(`${BASE}/api/loyalty?phone=${encodeURIComponent(phone)}`)).json();
  assert.equal(bal.points, 90); // 5% от 1800
  const second = await create(true);
  assert.equal(second.pointsUsed, 90);
  assert.equal(second.total, 1800 - 90);
  const after = await (await fetch(`${BASE}/api/loyalty?phone=${encodeURIComponent(phone)}`)).json();
  assert.equal(after.points, 0);
});

test("блюдо дня: скидка применяется к цене в заказе", async () => {
  await fetch(`${BASE}/api/admin/menu/canteen-croissant`, {
    method: "PUT",
    headers: { "Content-Type": "application/json", ...auth() },
    body: JSON.stringify({ dailyDiscountPercent: 20 }),
  });
  const res = await fetch(
    `${BASE}/api/orders`,
    json({ customerName: "Тест", phone: "+77015551111", address: "Зал", items: [{ dishId: "canteen-croissant", quantity: 1 }] })
  );
  const { order } = await res.json();
  assert.equal(order.items[0].price, 360); // 450 − 20%
});

test("опции блюда: валидация optionLabel и цена выбранного варианта", async () => {
  const bad = await fetch(
    `${BASE}/api/orders`,
    json({
      customerName: "Опции",
      phone: "+77015552222",
      address: "Зал",
      items: [{ dishId: "urbo-cappuccino", quantity: 1, optionLabel: "9.9 л" }],
    })
  );
  assert.equal(bad.status, 400);

  const ok = await fetch(
    `${BASE}/api/orders`,
    json({
      customerName: "Опции",
      phone: "+77015552222",
      address: "Зал",
      items: [{ dishId: "urbo-cappuccino", quantity: 1, optionLabel: "0.4 л" }],
    })
  );
  assert.equal(ok.status, 201);
  const { order } = await ok.json();
  assert.equal(order.items[0].optionLabel, "0.4 л");
  assert.equal(order.items[0].price, 1290);
  assert.equal(order.total, 1290);
});

test("остатки: списание stockCount, автоотключение при 0 и возврат после fresh-batch", async () => {
  const orderBurger = (qty: number) =>
    fetch(
      `${BASE}/api/orders`,
      json({
        customerName: "Остаток",
        phone: "+77015553333",
        address: "Зал",
        items: [{ dishId: "canteen-burger", quantity: qty }],
      })
    );

  // Стартовый остаток canteen-burger = 14
  assert.equal((await orderBurger(10)).status, 201);
  let menu = await (await fetch(`${BASE}/api/menu`)).json();
  let burger = menu.items.find((i: { id: string }) => i.id === "canteen-burger");
  assert.equal(burger.stockCount, 4);

  // Нельзя заказать больше остатка
  assert.equal((await orderBurger(5)).status, 409);

  // Забираем последние 4 -> остаток 0 и available = false
  assert.equal((await orderBurger(4)).status, 201);
  menu = await (await fetch(`${BASE}/api/menu`)).json();
  burger = menu.items.find((i: { id: string }) => i.id === "canteen-burger");
  assert.equal(burger.stockCount, 0);
  assert.equal(burger.available, false);

  // При остатке 0 заказ отклонён
  assert.equal((await orderBurger(1)).status, 409);

  // Новая партия возвращает товар в продажу
  const batchRes = await fetch(`${BASE}/api/menu/canteen-burger/fresh-batch`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...auth() },
    body: JSON.stringify({ quantity: 12 }),
  });
  assert.equal(batchRes.status, 201);
  const batchData = await batchRes.json();
  assert.equal(batchData.item.stockCount, 12);
  assert.equal(batchData.item.available, true);

  assert.equal((await orderBurger(1)).status, 201);
});

let breakOrderId = "";

test("предзаказ к перемене: валидация и сохранение pickupSlot", async () => {
  const bad = await fetch(
    `${BASE}/api/orders`,
    json({
      customerName: "Үзіліс",
      phone: "+77015554444",
      address: "Зал",
      pickupSlot: "99:99",
      items: [{ dishId: "urbo-cappuccino", quantity: 1, optionLabel: "0.3 л" }],
    })
  );
  assert.equal(bad.status, 400);

  const ok = await fetch(
    `${BASE}/api/orders`,
    json({
      customerName: "Үзіліс",
      phone: "+77015554444",
      address: "Стойка",
      serviceMode: "pickup",
      pickupSlot: "13:00",
      items: [{ dishId: "urbo-cappuccino", quantity: 1, optionLabel: "0.3 л" }],
    })
  );
  assert.equal(ok.status, 201);
  const { order } = await ok.json();
  assert.equal(order.pickupSlot, "13:00");
  breakOrderId = order.id;
});

test("комбо: автоматическая скидка применяется при совпадении набора", async () => {
  const res = await fetch(
    `${BASE}/api/orders`,
    json({
      customerName: "Комбо",
      phone: "+77015556666",
      address: "Зал",
      items: [
        { dishId: "canteen-croissant", quantity: 1 },
        { dishId: "urbo-cappuccino", quantity: 1, optionLabel: "0.3 л" },
      ],
    })
  );
  assert.equal(res.status, 201);
  const { order } = await res.json();
  assert.equal(order.comboDiscount, 200);
  assert.ok(Array.isArray(order.appliedCombos) && order.appliedCombos.includes("combo-morning"));
  assert.equal(order.total, order.subtotal - 200);
});

test("табло выдачи /api/board: активные заказы без персональных данных", async () => {
  const res = await fetch(`${BASE}/api/board`);
  assert.equal(res.status, 200);
  const data = await res.json();
  assert.equal(typeof data.freeSeats, "number");
  assert.equal(typeof data.totalSeats, "number");
  const entry = data.orders.find((o: { id: string }) => o.id === breakOrderId);
  assert.ok(entry, "табло должно содержать созданный заказ");
  assert.equal(entry.pickupSlot, "13:00");
  assert.ok(Array.isArray(entry.venues) && entry.venues.includes("URBO coffee"));
  for (const o of data.orders as Record<string, unknown>[]) {
    assert.equal(o.phone, undefined);
    assert.equal(o.customerName, undefined);
    assert.equal(o.address, undefined);
    assert.equal(o.comment, undefined);
    assert.equal(o.total, undefined);
    assert.equal(o.items, undefined);
  }
});

test("SSE /api/events: доставляет connected, seats и order без PII", async () => {
  const ac = new AbortController();
  const res = await fetch(`${BASE}/api/events`, { signal: ac.signal });
  assert.equal(res.status, 200);
  const reader = res.body?.getReader();
  assert.ok(reader, "SSE stream body must exist");

  const decoder = new TextDecoder();
  let buffer = "";

  async function waitForMatch(predicate: (buf: string) => boolean) {
    const deadline = Date.now() + 5000;
    while (!predicate(buffer)) {
      if (Date.now() > deadline) {
        throw new Error(`SSE timeout. Received so far:\n${buffer}`);
      }
      const remaining = Math.max(50, deadline - Date.now());
      const chunk = await Promise.race([
        reader!.read(),
        new Promise<never>((_, rej) =>
          setTimeout(() => rej(new Error("SSE read timeout")), remaining)
        ),
      ]);
      if (chunk.done) break;
      buffer += decoder.decode(chunk.value, { stream: true });
    }
  }

  try {
    await waitForMatch((b) => b.includes("event: connected"));

    const seatRes = await fetch(
      `${BASE}/api/seats/T-01/book`,
      json({
        bookedBy: "Секретный Студент",
        groupOrPhone: "ИС-24-1",
        guests: 2,
        durationMinutes: 25,
      })
    );
    assert.equal(seatRes.status, 201);

    const advRes = await fetch(`${BASE}/api/orders/${breakOrderId}/advance`, {
      method: "POST",
    });
    assert.equal(advRes.status, 200);

    await waitForMatch(
      (b) =>
        b.includes("event: seats") &&
        b.includes("event: order") &&
        b.includes(breakOrderId)
    );

    const orderEventBlock = buffer
      .split("\n\n")
      .find((blk) => blk.includes("event: order") && blk.includes(breakOrderId));
    assert.ok(orderEventBlock, "должно прийти событие order");
    assert.ok(!orderEventBlock.includes("77015554444"));
    assert.ok(!orderEventBlock.includes("Үзіліс"));
  } finally {
    ac.abort();
    await reader.cancel().catch(() => {});
  }
});

test("подбор рациона /api/meal-planner: валидация бюджета и ограничения", async () => {
  const bad = await fetch(
    `${BASE}/api/meal-planner`,
    json({ budget: 50, goal: "filling" })
  );
  assert.equal(bad.status, 400);

  const res = await fetch(
    `${BASE}/api/meal-planner`,
    json({
      budget: 1600,
      goal: "coffee_break",
      excludeAllergens: ["nuts"],
      lang: "ru",
    })
  );
  assert.equal(res.status, 200);
  const data = await res.json();
  assert.ok(Array.isArray(data.suggestions) && data.suggestions.length >= 1);

  const menu = await (await fetch(`${BASE}/api/menu`)).json();
  const menuMap = new Map(
    (menu.items as Array<{ id: string; allergens: string[] }>).map((m) => [m.id, m])
  );
  for (const s of data.suggestions) {
    assert.ok(s.totalPrice <= 1600, "цена набора должна вписываться в бюджет");
    assert.ok(s.items.length >= 1);
    for (const item of s.items) {
      const m = menuMap.get(item.dishId);
      assert.ok(m, `товар ${item.dishId} должен существовать в меню`);
      assert.ok(!m.allergens.some((a) => /жаңғақ/i.test(a)));
    }
  }
});

test("healthcheck /api/health возвращает статус SQLite", async () => {
  const res = await fetch(`${BASE}/api/health`);
  assert.equal(res.status, 200);
  const data = await res.json();
  assert.equal(data.ok, true);
  assert.equal(data.db, "sqlite");
  assert.equal(typeof data.uptimeSec, "number");
});

test("SQLite хранит занятость столов и хешированные админ-сессии", () => {
  const db = new DatabaseSync(path.join(dataDir, "buffet.sqlite"), {
    readOnly: true,
  });
  try {
    const seatRow = db
      .prepare("SELECT status, booked_by FROM seats WHERE id = ?")
      .get("T-01") as { status: string; booked_by: string | null } | undefined;
    assert.ok(seatRow);
    assert.equal(seatRow.status, "occupied");
    assert.equal(seatRow.booked_by, "Секретный Студент");

    const rawMatch = db
      .prepare("SELECT token_hash FROM admin_sessions WHERE token_hash = ?")
      .get(token);
    assert.equal(rawMatch, undefined, "открытый токен не должен храниться в БД");

    const hashMatch = db
      .prepare("SELECT expires_at FROM admin_sessions WHERE token_hash = ?")
      .get(sha256Hex(token)) as { expires_at: number } | undefined;
    assert.ok(hashMatch, "SHA-256 хеш админ-токена должен быть сохранён в SQLite");
    assert.ok(Number(hashMatch.expires_at) > Date.now());
  } finally {
    db.close();
  }
});

test("миграция legacy store.json в SQLite и сохранение брони столов/сессий при перезапуске", () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "buffet-migrate-"));
  let store1: ReturnType<typeof createStore> | null = null;
  let store2: ReturnType<typeof createStore> | null = null;
  try {
    const nowIso = new Date().toISOString();
    fs.writeFileSync(
      path.join(tmpDir, "store.json"),
      JSON.stringify({
        orderCounter: 2001,
        batchCounter: 150,
        menu: [
          {
            id: "canteen-samsa",
            venue: "CANTEEN",
            name: "Сиыр етімен самса",
            category: "Пісірмелер & Сэндвичтер",
            price: 555,
            weight: "140 г",
            description: "Тест миграции",
            ingredients: ["Сиыр еті"],
            allergens: [],
            nutrition: { calories: 360, protein: 14, fat: 19, carbs: 33 },
            prepMinutes: 3,
            image: "/src/assets/images/canteen_samsa_pastry_1795582286061.jpg",
            visualKeywords: ["samsa"],
            shelfLifeMinutes: 240,
            preparedMinutesAgo: 10,
            preparedAt: nowIso,
            expiresAt: new Date(Date.now() + 200 * 60000).toISOString(),
            batchCode: "B-150",
            stockCount: 9,
            available: true,
          },
        ],
        deletedMenuIds: [],
        orders: [
          {
            id: "YU-2000",
            customerName: "Мирас",
            phone: "+7 701 000 11 22",
            address: "Зал",
            serviceMode: "pickup",
            paymentMethod: "online",
            comment: "",
            items: [
              {
                dishId: "canteen-samsa",
                name: "Сиыр етімен самса",
                price: 555,
                quantity: 1,
                image: "/src/assets/images/canteen_samsa_pastry_1795582286061.jpg",
              },
            ],
            subtotal: 555,
            deliveryFee: 0,
            total: 555,
            status: "received",
            courierName: "2-қабат CANTEEN",
            courierPhone: "+7 (7292) 78-87-88",
            estimatedMinutes: 6,
            createdAt: nowIso,
            timeline: [],
          },
        ],
        freshAlerts: [],
        reviews: [],
        promos: [],
        loyalty: { "7010001122": 120 },
      }),
      "utf8"
    );

    store1 = createStore(tmpDir);
    assert.ok(fs.existsSync(path.join(tmpDir, "buffet.sqlite")));
    assert.equal(store1.getMenuItem("canteen-samsa")?.price, 555);
    assert.equal(store1.getOrder("YU-2000")?.total, 555);
    assert.equal(store1.getLoyaltyPoints("+7 701 000 11 22"), 120);
    assert.ok(store1.listMenu().length >= 20, "новые позиции seed-меню должны долиться");

    const seat = store1.getSeat("T-03");
    assert.ok(seat);
    seat.status = "occupied";
    seat.bookedBy = "Мирас";
    seat.expiresAt = new Date(Date.now() + 20 * 60000).toISOString();
    seat.sensorState = "seated";
    store1.saveSeat(seat);

    const sessionToken = store1.createAdminSession(60_000);
    store1.close();
    store1 = null;

    // Имитируем перезапуск сервера на той же базе SQLite
    store2 = createStore(tmpDir);
    assert.equal(store2.getMenuItem("canteen-samsa")?.price, 555);
    assert.equal(store2.getOrder("YU-2000")?.total, 555);
    assert.equal(store2.getSeat("T-03")?.status, "occupied");
    assert.equal(store2.getSeat("T-03")?.bookedBy, "Мирас");
    assert.equal(store2.isValidAdminToken(sessionToken), true);
  } finally {
    store1?.close();
    store2?.close();
    fs.rmSync(tmpDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
});

test("кампус: 5 официальных точек питания с расписанием и залом 2-го этажа", async () => {
  const res = await fetch(`${BASE}/api/campus`);
  assert.equal(res.status, 200);
  const data = await res.json();
  assert.equal(data.locations.length, 5);

  const floor2 = data.locations.find((l: { id: string }) => l.id === "floor2-buffet");
  assert.ok(floor2);
  assert.equal(floor2.onlineOrder, true);
  assert.equal(typeof floor2.freeSeats, "number");
  assert.ok(floor2.totalSeats > 0);
  assert.ok(floor2.menuItemsCount >= 20);

  for (const loc of data.locations) {
    assert.equal(typeof loc.openStatus?.isOpen, "boolean");
  }
});

test("Kaspi QR: генерация, валидация кода, подтверждение оплаты и отсутствие PII на табло", async () => {
  const createRes = await fetch(
    `${BASE}/api/orders`,
    json({
      customerName: "Самат",
      phone: "+77021112233",
      address: "Аудитория 305",
      serviceMode: "delivery",
      paymentMethod: "online",
      telegramHandle: "@student_test",
      items: [{ dishId: "urbo-americano", quantity: 1 }],
    })
  );
  assert.equal(createRes.status, 201);
  const { order } = await createRes.json();
  assert.equal(order.paymentStatus, "pending");
  assert.match(order.kaspiRef, /^KP-/);

  const qrRes = await fetch(`${BASE}/api/orders/${order.id}/kaspi-qr`);
  assert.equal(qrRes.status, 200);
  const qr = await qrRes.json();
  assert.equal(qr.orderId, order.id);
  assert.equal(qr.kaspiRef, order.kaspiRef);
  assert.equal(qr.amount, order.total);
  assert.equal(qr.paymentStatus, "pending");
  assert.ok(qr.payUrl.includes(order.kaspiRef));

  const badConfirm = await fetch(
    `${BASE}/api/orders/${order.id}/confirm-payment`,
    json({ kaspiRef: "KP-WRONG" })
  );
  assert.equal(badConfirm.status, 400);

  const okConfirm = await fetch(
    `${BASE}/api/orders/${order.id}/confirm-payment`,
    json({ kaspiRef: order.kaspiRef })
  );
  assert.equal(okConfirm.status, 200);
  const confirmed = await okConfirm.json();
  assert.equal(confirmed.order.paymentStatus, "paid");
  assert.ok(confirmed.order.paidAt);

  const boardRes = await fetch(`${BASE}/api/board`);
  assert.equal(boardRes.status, 200);
  const board = await boardRes.json();
  const entry = board.orders.find((e: { id: string }) => e.id === order.id);
  assert.ok(entry);
  assert.equal("kaspiRef" in entry, false);
  assert.equal("paymentStatus" in entry, false);
  assert.equal("telegramHandle" in entry, false);
  assert.equal("customerName" in entry, false);
  assert.equal("phone" in entry, false);
});

test("PWA Push: подписка, валидация endpoint, счётчик и отписка", async () => {
  const badSub = await fetch(
    `${BASE}/api/push/subscribe`,
    json({ endpoint: "javascript:alert(1)" })
  );
  assert.equal(badSub.status, 400);

  const endpoint = "http://localhost:3000/push-client/test-sub-1";
  const okSub = await fetch(
    `${BASE}/api/push/subscribe`,
    json({ endpoint, topics: ["orders", "fresh-batch"] })
  );
  assert.equal(okSub.status, 201);
  const subData = await okSub.json();
  assert.ok(subData.subscriptionsCount >= 1);

  const statusRes = await fetch(`${BASE}/api/push/status`);
  assert.equal(statusRes.status, 200);
  const statusData = await statusRes.json();
  assert.equal(statusData.supported, true);
  assert.ok(statusData.subscriptionsCount >= 1);

  const unsubRes = await fetch(
    `${BASE}/api/push/unsubscribe`,
    json({ endpoint })
  );
  assert.equal(unsubRes.status, 200);
  const unsubData = await unsubRes.json();
  assert.equal(unsubData.subscriptionsCount, 0);
});

test("Telegram: публичный bot-info, защита admin-статуса и демо-журнал тест-уведомления", async () => {
  const infoRes = await fetch(`${BASE}/api/telegram/bot-info`);
  assert.equal(infoRes.status, 200);
  const info = await infoRes.json();
  assert.equal(info.configured, false);
  assert.equal(info.botUsername, null);

  assert.equal((await fetch(`${BASE}/api/admin/telegram/status`)).status, 401);
  assert.equal(
    (await fetch(`${BASE}/api/admin/telegram/test`, { method: "POST" })).status,
    401
  );

  const testRes = await fetch(`${BASE}/api/admin/telegram/test`, {
    method: "POST",
    headers: auth(),
  });
  assert.equal(testRes.status, 200);
  const testData = await testRes.json();
  assert.equal(testData.ok, true);
  assert.equal(testData.entry.status, "demo");

  const statusRes = await fetch(`${BASE}/api/admin/telegram/status`, {
    headers: auth(),
  });
  assert.equal(statusRes.status, 200);
  const statusData = await statusRes.json();
  assert.equal(statusData.configured, false);
  assert.ok(Array.isArray(statusData.logs));
  assert.ok(statusData.logs.some((l: { id: string }) => l.id === testData.entry.id));
});

test("Service Worker: src/sw.ts компилируется в TypeScript и отдаётся по /sw.js", async () => {
  const res = await fetch(`${BASE}/sw.js`);
  assert.equal(res.status, 200);
  const contentType = res.headers.get("content-type") ?? "";
  assert.ok(contentType.includes("javascript"));
  const body = await res.text();
  assert.ok(body.includes("yessenov-buffet-v1"));
  assert.ok(body.includes("/api/"));
});

test("WeDrink: все 45 позиций с отдельными фото, выбор объёма и отображение в /api/campus", async () => {
  const menuRes = await fetch(`${BASE}/api/menu`);
  assert.equal(menuRes.status, 200);
  const menuData = await menuRes.json();
  const wedrinkItems = menuData.items.filter(
    (i: { venue: string }) => i.venue === "WeDrink"
  ) as Array<{ id: string; venue: string; image: string }>;
  assert.equal(wedrinkItems.length, 45);

  const seenImages = new Set<string>();
  for (const item of wedrinkItems) {
    assert.ok(
      item.image.startsWith("/assets/menu/wedrink/"),
      `Unexpected image path for ${item.id}: ${item.image}`
    );
    assert.equal(
      seenImages.has(item.image),
      false,
      `Duplicate image ${item.image}`
    );
    seenImages.add(item.image);
    const diskPath = path.join(
      process.cwd(),
      "public",
      item.image.replace(/^\/+/, "")
    );
    assert.equal(fs.existsSync(diskPath), true, `Missing disk image ${diskPath}`);
  }

  const orderRes = await fetch(
    `${BASE}/api/orders`,
    json({
      customerName: "Аружан",
      phone: "+77051112233",
      address: "Зал",
      serviceMode: "pickup",
      items: [
        { dishId: "wedrink-milk-trio", quantity: 1, optionLabel: "500 мл" },
      ],
    })
  );
  assert.equal(orderRes.status, 201);
  const { order } = await orderRes.json();
  assert.equal(order.subtotal, 750);
  assert.equal(order.courierName, "3-қабат WeDrink сөресі");

  const campusRes = await fetch(`${BASE}/api/campus`);
  assert.equal(campusRes.status, 200);
  const campusData = await campusRes.json();
  const wedrinkLoc = campusData.locations.find(
    (l: { id: string }) => l.id === "wedrink"
  );
  assert.ok(wedrinkLoc);
  assert.equal(wedrinkLoc.onlineOrder, true);
  assert.equal(wedrinkLoc.menuItemsCount, 45);
});

test("URBO coffee: все 29 позиций с отдельными фото, выбор объёма и заказ авторских напитков", async () => {
  const menuRes = await fetch(`${BASE}/api/menu`);
  assert.equal(menuRes.status, 200);
  const menuData = await menuRes.json();
  const urboItems = menuData.items.filter(
    (i: { venue: string }) => i.venue === "URBO coffee"
  ) as Array<{ id: string; venue: string; image: string }>;
  assert.equal(urboItems.length, 29);

  const seenImages = new Set<string>();
  for (const item of urboItems) {
    assert.ok(
      item.image.startsWith("/assets/menu/urbo/"),
      `Unexpected image path for ${item.id}: ${item.image}`
    );
    assert.equal(
      seenImages.has(item.image),
      false,
      `Duplicate image ${item.image}`
    );
    seenImages.add(item.image);
    const diskPath = path.join(
      process.cwd(),
      "public",
      item.image.replace(/^\/+/, "")
    );
    assert.equal(fs.existsSync(diskPath), true, `Missing disk image ${diskPath}`);
  }

  const orderRes = await fetch(
    `${BASE}/api/orders`,
    json({
      customerName: "Нұрлан",
      phone: "+77052223344",
      address: "Зал",
      serviceMode: "pickup",
      items: [
        { dishId: "urbo-raf", quantity: 1, optionLabel: "0.4 л" },
        { dishId: "urbo-ice-fury-urbech", quantity: 1 },
      ],
    })
  );
  assert.equal(orderRes.status, 201);
  const { order } = await orderRes.json();
  assert.equal(order.subtotal, 4180);
});

test("YoGood: все 40 позиций с отдельными фото, выбор размера S/M и комбо Тәтті үзіліс", async () => {
  const menuRes = await fetch(`${BASE}/api/menu`);
  assert.equal(menuRes.status, 200);
  const menuData = await menuRes.json();
  const yogoodItems = menuData.items.filter(
    (i: { venue: string }) => i.venue === "YoGood"
  ) as Array<{ id: string; venue: string; image: string }>;
  assert.equal(yogoodItems.length, 40);

  const seenImages = new Set<string>();
  for (const item of yogoodItems) {
    assert.ok(
      item.image.startsWith("/assets/menu/yogood/"),
      `Unexpected image path for ${item.id}: ${item.image}`
    );
    assert.equal(
      seenImages.has(item.image),
      false,
      `Duplicate image ${item.image}`
    );
    seenImages.add(item.image);
    const diskPath = path.join(
      process.cwd(),
      "public",
      item.image.replace(/^\/+/, "")
    );
    assert.equal(fs.existsSync(diskPath), true, `Missing disk image ${diskPath}`);
  }

  const sizeOrderRes = await fetch(
    `${BASE}/api/orders`,
    json({
      customerName: "Динара",
      phone: "+77053334455",
      address: "Зал",
      serviceMode: "pickup",
      items: [
        { dishId: "yogood-iced-yogurt-mango", quantity: 1, optionLabel: "M (500 мл)" },
      ],
    })
  );
  assert.equal(sizeOrderRes.status, 201);
  const { order: sizeOrder } = await sizeOrderRes.json();
  assert.equal(sizeOrder.subtotal, 1290);

  const comboRes = await fetch(
    `${BASE}/api/orders`,
    json({
      customerName: "Айбек",
      phone: "+77054445566",
      address: "Зал",
      serviceMode: "pickup",
      items: [
        { dishId: "canteen-croissant", quantity: 1 },
        { dishId: "yogood-yogurt-strawberry", quantity: 1 },
      ],
    })
  );
  assert.equal(comboRes.status, 201);
  const { order: comboOrder } = await comboRes.json();
  assert.equal(comboOrder.comboDiscount, 180);
  assert.ok(
    Array.isArray(comboOrder.appliedCombos) &&
      comboOrder.appliedCombos.includes("combo-sweet")
  );
});

test("Cache-Control: динамический API отключает кэш CDN, а SSE сохраняет no-transform", async () => {
  const healthRes = await fetch(`${BASE}/api/health`);
  assert.equal(healthRes.status, 200);
  assert.equal(healthRes.headers.get("cache-control"), "private, no-store");

  const menuRes = await fetch(`${BASE}/api/menu`);
  assert.equal(menuRes.status, 200);
  assert.equal(menuRes.headers.get("cache-control"), "private, no-store");

  const controller = new AbortController();
  const sseRes = await fetch(`${BASE}/api/events`, { signal: controller.signal });
  assert.equal(sseRes.status, 200);
  assert.equal(sseRes.headers.get("cache-control"), "no-cache, no-transform");
  controller.abort();
  await sseRes.body?.cancel().catch(() => undefined);
});

test("CANTEEN и все 123 позиции меню: уникальные фото на диске без заглушек aistudio", async () => {
  const res = await fetch(`${BASE}/api/menu`);
  assert.equal(res.status, 200);
  const { items } = (await res.json()) as {
    items: Array<{ id: string; venue: string; image: string }>;
  };
  assert.equal(items.length, 123);

  const canteenItems = items.filter((i) => i.venue === "CANTEEN");
  assert.equal(canteenItems.length, 9);

  const seenImages = new Set<string>();
  for (const item of items) {
    assert.ok(item.image, `Missing image field for ${item.id}`);
    assert.equal(
      item.image.startsWith("/assets/aistudio/"),
      false,
      `Legacy aistudio placeholder on dish ${item.id}: ${item.image}`
    );
    assert.equal(
      seenImages.has(item.image),
      false,
      `Duplicate image across menu: ${item.image} (${item.id})`
    );
    seenImages.add(item.image);

    const diskPath = item.image.startsWith("/src/")
      ? path.join(process.cwd(), item.image.replace(/^\/+/, ""))
      : path.join(process.cwd(), "public", item.image.replace(/^\/+/, ""));
    assert.equal(fs.existsSync(diskPath), true, `Missing disk image ${diskPath}`);
  }
});

test("Доставка в учебные аудитории: тариф, PIN, /api/board без PII, назначение курьера и выдача", async () => {
  const createRes = await fetch(
    `${BASE}/api/orders`,
    json({
      customerName: "Дамир",
      phone: "+77015556677",
      address: "",
      serviceMode: "delivery",
      classroomDelivery: {
        buildingId: "main",
        floor: 3,
        room: "314",
        dropoffMode: "silent_door",
      },
      paymentMethod: "online",
      items: [{ dishId: "urbo-cappuccino", quantity: 1, optionLabel: "0.3 л" }],
    })
  );
  assert.equal(createRes.status, 201);
  const { order } = await createRes.json();
  assert.equal(order.serviceMode, "delivery");
  assert.equal(order.deliveryFee, 150);
  assert.equal(order.address, "Бас корпус, 3-қабат, 314-аудитория");
  assert.ok(order.classroomDelivery);
  assert.equal(order.classroomDelivery.buildingId, "main");
  assert.equal(order.classroomDelivery.floor, 3);
  assert.equal(order.classroomDelivery.room, "314");
  assert.match(order.classroomDelivery.handoffCode, /^\d{4}$/);

  const boardRes = await fetch(`${BASE}/api/board`);
  assert.equal(boardRes.status, 200);
  const board = await boardRes.json();
  const boardEntry = board.orders.find((e: { id: string }) => e.id === order.id);
  assert.ok(boardEntry);
  assert.equal("classroomDelivery" in boardEntry, false);
  assert.equal("address" in boardEntry, false);
  assert.equal("handoffCode" in boardEntry, false);

  const unauthAssign = await fetch(
    `${BASE}/api/admin/orders/${order.id}/assign-courier`,
    json({ runnerName: "Нұрлан · ИС-23", startDelivering: true })
  );
  assert.equal(unauthAssign.status, 401);

  const unauthDeliver = await fetch(
    `${BASE}/api/admin/orders/${order.id}/deliver`,
    json({ handoffCode: order.classroomDelivery.handoffCode })
  );
  assert.equal(unauthDeliver.status, 401);

  const assignRes = await fetch(
    `${BASE}/api/admin/orders/${order.id}/assign-courier`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json", ...auth() },
      body: JSON.stringify({
        runnerId: "runner-1",
        runnerName: "Нұрлан · ИС-23",
        runnerPhone: "+7 701 412 08 19",
        startDelivering: true,
      }),
    }
  );
  assert.equal(assignRes.status, 200);
  const assignedBody = await assignRes.json();
  assert.equal(assignedBody.order.status, "delivering");
  assert.equal(assignedBody.order.courierName, "Нұрлан · ИС-23");
  assert.equal(assignedBody.order.classroomDelivery.runnerName, "Нұрлан · ИС-23");

  const wrongPinRes = await fetch(
    `${BASE}/api/admin/orders/${order.id}/deliver`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json", ...auth() },
      body: JSON.stringify({ handoffCode: "0000" }),
    }
  );
  assert.equal(wrongPinRes.status, 400);

  const deliverRes = await fetch(
    `${BASE}/api/admin/orders/${order.id}/deliver`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json", ...auth() },
      body: JSON.stringify({
        handoffCode: order.classroomDelivery.handoffCode,
        runnerName: "Нұрлан · ИС-23",
      }),
    }
  );
  assert.equal(deliverRes.status, 200);
  const deliveredBody = await deliverRes.json();
  assert.equal(deliveredBody.order.status, "delivered");
  assert.equal(deliveredBody.order.paymentStatus, "paid");
  assert.equal(deliveredBody.order.classroomDelivery.deliveredMode, "pin");
  assert.ok((deliveredBody.order.pointsEarned ?? 0) > 0);
});

test("Авторский напиток (customDrink) + промокод LUCKY5 (−5%) на сервере Express", async () => {
  const promoCheck = await fetch(
    `${BASE}/api/promo/validate`,
    json({ code: "LUCKY5", subtotal: 1000 })
  );
  assert.equal(promoCheck.status, 200);
  const promoData = await promoCheck.json();
  assert.equal(promoData.code, "LUCKY5");
  assert.equal(promoData.discount, 50);

  const badDrinkRes = await fetch(
    `${BASE}/api/orders`,
    json({
      customerName: "Дана",
      phone: "+77019998877",
      address: "2-қабат стойкасы",
      serviceMode: "pickup",
      paymentMethod: "online",
      items: [
        {
          dishId: "urbo-latte",
          quantity: 1,
          customDrink: {
            baseId: "coffee_latte",
            milkId: "unknown_milk",
            syrupId: "none",
            toppingIds: [],
            iceLevel: "normal",
            sweetness: 75,
            customName: "",
          },
        },
      ],
    })
  );
  assert.equal(badDrinkRes.status, 400);
  const badDrinkBody = await badDrinkRes.json();
  assert.match(badDrinkBody.error, /Сүт түрі/);

  const menuRes = await fetch(`${BASE}/api/menu`);
  const menuBody = (await menuRes.json()) as {
    items: Array<{ id: string; price: number; options?: Array<{ label: string; price: number }> }>;
  };
  const latte = menuBody.items.find((m) => m.id === "urbo-latte");
  assert.ok(latte);
  const opt = latte.options?.find((o) => o.label === "0.3 л");
  const baseUnitPrice = opt ? opt.price : latte.price;

  const okRes = await fetch(
    `${BASE}/api/orders`,
    json({
      customerName: "Дана",
      phone: "+77019998877",
      address: "2-қабат стойкасы",
      serviceMode: "pickup",
      paymentMethod: "online",
      promoCode: "LUCKY5",
      items: [
        {
          dishId: "urbo-latte",
          optionLabel: opt?.label,
          quantity: 1,
          customDrink: {
            baseId: "coffee_latte",
            milkId: "oat",
            syrupId: "caramel",
            toppingIds: ["tapioca", "cheese_foam"],
            iceLevel: "normal",
            sweetness: 75,
            customName: "Сессия құтқарушы",
          },
        },
      ],
    })
  );
  assert.equal(okRes.status, 201);
  const created = await okRes.json();
  assert.equal(created.order.items.length, 1);
  const expectedUnit = baseUnitPrice + 200 + 150 + 200 + 200;
  assert.equal(created.order.items[0].price, expectedUnit);
  assert.equal(created.order.items[0].customDrink?.customName, "Сессия құтқарушы");
  assert.equal(created.order.items[0].customDrink?.extraPrice, 750);
  assert.equal(created.order.promoCode, "LUCKY5");
  assert.equal(created.order.discount, Math.round(expectedUnit * 0.05));
  assert.equal(created.order.total, expectedUnit - Math.round(expectedUnit * 0.05));
});
