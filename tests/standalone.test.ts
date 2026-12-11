import { test } from "node:test";
import assert from "node:assert/strict";
import {
  STANDALONE_STORAGE_KEY,
  createStandaloneHandler,
  type StandaloneLiveEvent,
  type StorageLike,
} from "../src/lib/standaloneApi.ts";
import { MENU_ITEMS, VENUE_CANTEEN_IMAGE } from "../src/data/menu.ts";

function createMemoryStorage(): StorageLike & { store: Map<string, string> } {
  const store = new Map<string, string>();
  return {
    store,
    getItem(key: string) {
      return store.get(key) ?? null;
    },
    setItem(key: string, value: string) {
      store.set(key, value);
    },
    removeItem(key: string) {
      store.delete(key);
    },
  };
}

function call(
  handler: ReturnType<typeof createStandaloneHandler>["handle"],
  method: string,
  urlPath: string,
  body?: unknown,
  headers: Record<string, string> = {}
) {
  const url = new URL(urlPath, "https://example.test");
  return handler({
    method,
    pathname: url.pathname,
    searchParams: url.searchParams,
    headers,
    body,
  });
}

test("standalone: health, menu (123 позиции), campus и persist в StorageLike", async () => {
  const storage = createMemoryStorage();
  const events: StandaloneLiveEvent[] = [];
  const { handle } = createStandaloneHandler(storage, {
    scheduleTimers: false,
    onEvent: (e) => events.push(e),
  });

  const health = await call(handle, "GET", "/api/health");
  assert.equal(health.status, 200);
  const healthBody = health.body as { ok: boolean; db: string; mode: string };
  assert.equal(healthBody.ok, true);
  assert.equal(healthBody.db, "localStorage");
  assert.equal(healthBody.mode, "standalone");

  const menuRes = await call(handle, "GET", "/api/menu");
  assert.equal(menuRes.status, 200);
  const menuBody = menuRes.body as {
    items: Array<{ id: string; venue: string }>;
    freshAlerts: unknown[];
  };
  assert.equal(menuBody.items.length, 123);
  const byVenue: Record<string, number> = {};
  for (const item of menuBody.items) {
    byVenue[item.venue] = (byVenue[item.venue] || 0) + 1;
  }
  assert.deepEqual(byVenue, {
    CANTEEN: 9,
    "URBO coffee": 29,
    YoGood: 40,
    WeDrink: 45,
  });
  assert.ok(storage.getItem(STANDALONE_STORAGE_KEY));

  const campusRes = await call(handle, "GET", "/api/campus");
  assert.equal(campusRes.status, 200);
  const campusBody = campusRes.body as {
    locations: Array<{ id: string; freeSeats?: number; menuItemsCount?: number }>;
  };
  assert.equal(campusBody.locations.length, 5);
  const floor2 = campusBody.locations.find((l) => l.id === "floor2-buffet");
  const wedrink = campusBody.locations.find((l) => l.id === "wedrink");
  assert.equal(floor2?.menuItemsCount, 78);
  assert.equal(wedrink?.menuItemsCount, 45);
});

test("standalone: бронь/освобождение столов и события live", async () => {
  const storage = createMemoryStorage();
  const events: StandaloneLiveEvent[] = [];
  const { handle } = createStandaloneHandler(storage, {
    scheduleTimers: false,
    onEvent: (e) => events.push(e),
  });

  const seatsRes = await call(handle, "GET", "/api/seats");
  assert.equal(seatsRes.status, 200);
  const seatsBody = seatsRes.body as { seats: Array<{ id: string; status: string }> };
  assert.equal(seatsBody.seats.length, 12);

  const bookRes = await call(handle, "POST", "/api/seats/T-01/book", {
    bookedBy: "Алина",
    groupOrPhone: "CS-24",
    guests: 2,
    durationMinutes: 20,
  });
  assert.equal(bookRes.status, 201);

  const conflictRes = await call(handle, "POST", "/api/seats/T-01/book", {
    bookedBy: "Данияр",
    guests: 1,
    durationMinutes: 15,
  });
  assert.equal(conflictRes.status, 409);

  const leaveRes = await call(handle, "POST", "/api/seats/T-01/leave", {
    immediate: true,
  });
  assert.equal(leaveRes.status, 200);
  assert.equal((leaveRes.body as { seat: { status: string } }).seat.status, "free");
  assert.equal(
    events.filter((e) => e.type === "seats").length,
    2
  );
});

test("standalone: заказ с опцией, комбо, промокодом, Kaspi QR, баллами и табло без PII", async () => {
  const storage = createMemoryStorage();
  const { handle } = createStandaloneHandler(storage, {
    scheduleTimers: false,
  });

  const orderRes = await call(handle, "POST", "/api/orders", {
    customerName: "Дамир",
    phone: "+7 701 123 45 67",
    address: "Үстел №04",
    serviceMode: "dine_in",
    paymentMethod: "online",
    pickupSlot: "10:50",
    promoCode: "STUDENT10",
    items: [
      { dishId: "canteen-croissant", quantity: 1 },
      { dishId: "yogood-yogurt-strawberry", quantity: 1 },
      { dishId: "urbo-cappuccino", quantity: 1, optionLabel: "0.3 л" },
    ],
  });
  assert.equal(orderRes.status, 201);
  const { order } = orderRes.body as {
    order: {
      id: string;
      phone: string;
      subtotal: number;
      comboDiscount: number;
      appliedCombos: string[];
      discount: number;
      total: number;
      kaspiRef: string;
      status: string;
      paymentStatus: string;
      pickupSlot: string;
    };
  };
  assert.ok(order.phone.includes("***"));
  assert.equal(order.comboDiscount, 200);
  assert.ok(order.appliedCombos.includes("combo-morning"));
  assert.equal(order.pickupSlot, "10:50");
  assert.ok(order.discount > 0);
  assert.ok(order.kaspiRef.startsWith("KP-"));

  // Check stock decremented (14 -> 13)
  const menuRes = await call(handle, "GET", "/api/menu");
  const croissant = (menuRes.body as { items: Array<{ id: string; stockCount?: number }> }).items.find(
    (i) => i.id === "canteen-croissant"
  );
  assert.equal(croissant?.stockCount, 13);

  // Kaspi QR & confirm payment
  const qrRes = await call(handle, "GET", `/api/orders/${order.id}/kaspi-qr`);
  assert.equal(qrRes.status, 200);
  const qrInfo = qrRes.body as { kaspiRef: string; paymentStatus: string };
  assert.equal(qrInfo.kaspiRef, order.kaspiRef);
  assert.equal(qrInfo.paymentStatus, "pending");

  const confirmRes = await call(
    handle,
    "POST",
    `/api/orders/${order.id}/confirm-payment`,
    { kaspiRef: order.kaspiRef }
  );
  assert.equal(confirmRes.status, 200);
  assert.equal(
    (confirmRes.body as { order: { paymentStatus: string } }).order.paymentStatus,
    "paid"
  );

  // Board lists active order without PII
  const boardRes = await call(handle, "GET", "/api/board");
  assert.equal(boardRes.status, 200);
  const boardBody = boardRes.body as {
    orders: Array<Record<string, unknown>>;
  };
  const boardEntry = boardBody.orders.find((o) => o.id === order.id);
  assert.ok(boardEntry);
  assert.equal("phone" in boardEntry, false);
  assert.equal("customerName" in boardEntry, false);

  // Advance order to delivered (4 advances: received -> preparing -> packing -> delivering -> delivered)
  for (let i = 0; i < 4; i++) {
    const adv = await call(handle, "POST", `/api/orders/${order.id}/advance`);
    assert.equal(adv.status, 200);
  }

  // Loyalty points accrued
  const loyaltyRes = await call(
    handle,
    "GET",
    "/api/loyalty?phone=%2B77011234567"
  );
  assert.equal(loyaltyRes.status, 200);
  const points = (loyaltyRes.body as { points: number }).points;
  assert.equal(points, Math.floor(order.total * 0.05));

  // Verify persistence across new handler instance with same storage
  const { handle: handle2 } = createStandaloneHandler(storage, {
    scheduleTimers: false,
  });
  const persistedOrder = await call(handle2, "GET", `/api/orders/${order.id}`);
  assert.equal(persistedOrder.status, 200);
  assert.equal(
    (persistedOrder.body as { order: { status: string } }).order.status,
    "delivered"
  );
});

test("standalone: отзывы, meal-planner, dish-scanner demo и админ-панель с перезапуском", async () => {
  const storage = createMemoryStorage();
  const { handle } = createStandaloneHandler(storage, {
    scheduleTimers: false,
  });

  // Reviews
  const addReview = await call(handle, "POST", "/api/menu/canteen-samsa/reviews", {
    author: "Марат",
    rating: 5,
    text: "Өте дәмді!",
  });
  assert.equal(addReview.status, 201);
  const reviewsRes = await call(handle, "GET", "/api/menu/canteen-samsa/reviews");
  assert.equal(reviewsRes.status, 200);
  assert.equal(
    (reviewsRes.body as { rating: { avg: number; count: number } }).rating.avg,
    5
  );

  // Meal planner
  const planRes = await call(handle, "POST", "/api/meal-planner", {
    budget: 2000,
    goal: "coffee_break",
    lang: "ru",
  });
  assert.equal(planRes.status, 200);
  const planBody = planRes.body as {
    source: string;
    suggestions: Array<{ totalPrice: number }>;
  };
  assert.equal(planBody.source, "smart");
  assert.ok(planBody.suggestions.length > 0);
  assert.ok(planBody.suggestions.every((s) => s.totalPrice <= 2000));

  // Dish scanner demo vs raw photo
  const scanFail = await call(handle, "POST", "/api/analyze-dish", {
    imageBase64: "data:image/jpeg;base64,abc",
  });
  assert.equal(scanFail.status, 503);

  const scanDemo = await call(handle, "POST", "/api/analyze-dish", {
    imageBase64: "data:image/jpeg;base64,abc",
    sampleDishId: "urbo-cappuccino",
  });
  assert.equal(scanDemo.status, 200);
  assert.equal(
    (scanDemo.body as { isFromMenu: boolean; matchedDish: { id: string } }).isFromMenu,
    true
  );

  // Admin auth
  const badLogin = await call(handle, "POST", "/api/admin/login", {
    password: "wrong",
  });
  assert.equal(badLogin.status, 401);

  const goodLogin = await call(handle, "POST", "/api/admin/login", {
    password: "admin123",
  });
  assert.equal(goodLogin.status, 200);
  const { token } = goodLogin.body as { token: string };
  assert.ok(token.length >= 24);
  const auth = { Authorization: `Bearer ${token}` };

  // Stats & Telegram test
  const statsRes = await call(handle, "GET", "/api/admin/stats", undefined, auth);
  assert.equal(statsRes.status, 200);
  assert.equal((statsRes.body as { totalOrders: number }).totalOrders, 1);

  const tgTest = await call(handle, "POST", "/api/admin/telegram/test", undefined, auth);
  assert.equal(tgTest.status, 200);
  assert.equal((tgTest.body as { entry: { status: string } }).entry.status, "demo");

  // Menu edit & fresh-batch
  const editRes = await call(
    handle,
    "PUT",
    "/api/admin/menu/canteen-samsa",
    { price: 500 },
    auth
  );
  assert.equal(editRes.status, 200);
  assert.equal((editRes.body as { item: { price: number } }).item.price, 500);

  const freshRes = await call(
    handle,
    "POST",
    "/api/menu/canteen-samsa/fresh-batch",
    { quantity: 22 },
    auth
  );
  assert.equal(freshRes.status, 201);
  assert.equal((freshRes.body as { item: { stockCount: number } }).item.stockCount, 22);

  // Reload handler and verify edited price + session persist
  const { handle: handleReloaded } = createStandaloneHandler(storage, {
    scheduleTimers: false,
  });
  const checkRes = await call(handleReloaded, "GET", "/api/admin/check", undefined, auth);
  assert.equal(checkRes.status, 200);
  const reloadedMenu = await call(handleReloaded, "GET", "/api/menu");
  const samsa = (reloadedMenu.body as { items: Array<{ id: string; price: number }> }).items.find(
    (i) => i.id === "canteen-samsa"
  );
  assert.equal(samsa?.price, 500);
});

test("standalone: миграция устаревших VENUE_CANTEEN_IMAGE сохраняет кастомные цены и persist", async () => {
  const legacyIds = new Set([
    "canteen-sausage-roll",
    "canteen-pirozhki",
    "canteen-burger",
    "canteen-cold-drinks",
    "canteen-snacks",
  ]);
  const legacyMenu = MENU_ITEMS.map((item) => {
    if (!legacyIds.has(item.id)) return item;
    return {
      ...item,
      image: VENUE_CANTEEN_IMAGE,
      price: item.id === "canteen-burger" ? 690 : item.price,
    };
  });

  const storage = createMemoryStorage();
  storage.setItem(
    STANDALONE_STORAGE_KEY,
    JSON.stringify({ menu: legacyMenu })
  );

  const { handle } = createStandaloneHandler(storage, {
    scheduleTimers: false,
  });
  const menuRes = await call(handle, "GET", "/api/menu");
  assert.equal(menuRes.status, 200);
  const items = (
    menuRes.body as { items: Array<{ id: string; image: string; price: number }> }
  ).items;

  const expectedImages: Record<string, string> = {
    "canteen-sausage-roll": "/assets/menu/canteen/canteen_sausage_roll.jpg",
    "canteen-pirozhki": "/assets/menu/canteen/canteen_pirozhki.jpg",
    "canteen-burger": "/assets/menu/canteen/canteen_burger.jpg",
    "canteen-cold-drinks": "/assets/menu/canteen/canteen_cold_drinks.jpg",
    "canteen-snacks": "/assets/menu/canteen/canteen_snacks.jpg",
  };

  for (const [id, expectedImage] of Object.entries(expectedImages)) {
    const found = items.find((i) => i.id === id);
    assert.ok(found, `Missing ${id}`);
    assert.equal(found.image, expectedImage);
  }

  const burger = items.find((i) => i.id === "canteen-burger");
  assert.equal(burger?.price, 690);

  const persisted = JSON.parse(
    storage.getItem(STANDALONE_STORAGE_KEY) ?? "{}"
  ) as { menu?: Array<{ id: string; image: string }> };
  const persistedBurger = persisted.menu?.find((i) => i.id === "canteen-burger");
  assert.equal(persistedBurger?.image, expectedImages["canteen-burger"]);
});

test("standalone: доставка в аудитории (Технопарк), курьер, PIN-подтверждение, bypassPin и persist", async () => {
  const storage = createMemoryStorage();
  const { handle } = createStandaloneHandler(storage, {
    scheduleTimers: false,
  });

  const createRes = await call(handle, "POST", "/api/orders", {
    customerName: "Меруерт",
    phone: "+7 702 888 11 22",
    address: "",
    serviceMode: "delivery",
    classroomDelivery: {
      buildingId: "technopark",
      floor: 2,
      room: "Т-201",
      dropoffMode: "silent_door",
    },
    paymentMethod: "online",
    items: [{ dishId: "canteen-croissant", quantity: 1 }],
  });
  assert.equal(createRes.status, 201);
  const order = (createRes.body as {
    order: {
      id: string;
      deliveryFee: number;
      address: string;
      status: string;
      classroomDelivery: { handoffCode: string; buildingId: string; floor: number; room: string };
    };
  }).order;
  assert.equal(order.deliveryFee, 250);
  assert.equal(order.address, "Технопарк корпусы, 2-қабат, Т-201-аудитория");
  assert.match(order.classroomDelivery.handoffCode, /^\d{4}$/);

  // Unauthorized check
  const unauthAssign = await call(
    handle,
    "POST",
    `/api/admin/orders/${order.id}/assign-courier`,
    { runnerName: "Айдана · CS-22", startDelivering: true }
  );
  assert.equal(unauthAssign.status, 401);

  const login = await call(handle, "POST", "/api/admin/login", {
    password: "admin123",
  });
  assert.equal(login.status, 200);
  const auth = {
    Authorization: `Bearer ${(login.body as { token: string }).token}`,
  };

  const assignRes = await call(
    handle,
    "POST",
    `/api/admin/orders/${order.id}/assign-courier`,
    {
      runnerId: "runner-2",
      runnerName: "Айдана · CS-22",
      runnerPhone: "+7 707 823 15 40",
      startDelivering: true,
    },
    auth
  );
  assert.equal(assignRes.status, 200);
  assert.equal(
    (assignRes.body as { order: { status: string; courierName: string } }).order.status,
    "delivering"
  );

  const wrongPinRes = await call(
    handle,
    "POST",
    `/api/admin/orders/${order.id}/deliver`,
    { handoffCode: "0000" },
    auth
  );
  assert.equal(wrongPinRes.status, 400);

  const pinDeliverRes = await call(
    handle,
    "POST",
    `/api/admin/orders/${order.id}/deliver`,
    {
      handoffCode: order.classroomDelivery.handoffCode,
      runnerName: "Айдана · CS-22",
    },
    auth
  );
  assert.equal(pinDeliverRes.status, 200);
  const deliveredOrder = (
    pinDeliverRes.body as {
      order: {
        status: string;
        paymentStatus: string;
        classroomDelivery: { deliveredMode?: string };
      };
    }
  ).order;
  assert.equal(deliveredOrder.status, "delivered");
  assert.equal(deliveredOrder.paymentStatus, "paid");
  assert.equal(deliveredOrder.classroomDelivery.deliveredMode, "pin");

  // Reload handler and verify persistence
  const { handle: handleReloaded } = createStandaloneHandler(storage, {
    scheduleTimers: false,
  });
  const lookupRes = await call(handleReloaded, "GET", `/api/orders/${order.id}`);
  assert.equal(lookupRes.status, 200);
  assert.equal(
    (lookupRes.body as { order: { status: string; classroomDelivery?: { deliveredMode?: string } } }).order.classroomDelivery?.deliveredMode,
    "pin"
  );

  // Second order using bypassPin (silent door drop-off)
  const silentRes = await call(handleReloaded, "POST", "/api/orders", {
    customerName: "Ерлан",
    phone: "+7 701 222 33 44",
    address: "",
    serviceMode: "delivery",
    classroomDelivery: {
      buildingId: "lab",
      floor: 2,
      room: "З-208",
      dropoffMode: "silent_door",
    },
    items: [{ dishId: "canteen-samsa", quantity: 1 }],
  });
  assert.equal(silentRes.status, 201);
  const silentId = (silentRes.body as { order: { id: string } }).order.id;

  const bypassDeliver = await call(
    handleReloaded,
    "POST",
    `/api/admin/orders/${silentId}/deliver`,
    { bypassPin: true, runnerName: "Данияр · SE-24" },
    auth
  );
  assert.equal(bypassDeliver.status, 200);
  assert.equal(
    (bypassDeliver.body as { order: { status: string; classroomDelivery: { deliveredMode?: string } } }).order.classroomDelivery.deliveredMode,
    "silent_door"
  );
});

test("standalone: customDrink доплаты, валидация, LUCKY5 (−5%) и миграция сохранённых промокодов", async () => {
  const storage = createMemoryStorage();
  storage.setItem(
    STANDALONE_STORAGE_KEY,
    JSON.stringify({
      promos: [
        { code: "STUDENT10", percent: 10, amount: null, minTotal: 800, active: true },
      ],
    })
  );

  const { handle } = createStandaloneHandler(storage, {
    scheduleTimers: false,
  });

  const promoRes = await call(handle, "POST", "/api/promo/validate", {
    code: "LUCKY5",
    subtotal: 1200,
  });
  assert.equal(promoRes.status, 200);
  assert.equal((promoRes.body as { discount: number }).discount, 60);

  const badRes = await call(handle, "POST", "/api/orders", {
    customerName: "Санжар",
    phone: "+7 702 111 22 33",
    address: "2-қабат стойкасы",
    serviceMode: "pickup",
    items: [
      {
        dishId: "wedrink-boba-milk-tea",
        quantity: 1,
        customDrink: {
          baseId: "boba_milk_tea",
          milkId: "classic",
          syrupId: "invalid_syrup",
          toppingIds: [],
          iceLevel: "normal",
          sweetness: 75,
          customName: "",
        },
      },
    ],
  });
  assert.equal(badRes.status, 400);
  assert.match((badRes.body as { error: string }).error, /Сироп түрі/);

  const latteDish = MENU_ITEMS.find((m) => m.id === "urbo-latte");
  assert.ok(latteDish);
  const opt = latteDish.options?.find((o) => o.label === "0.3 л");
  const baseUnitPrice = opt ? opt.price : latteDish.price;

  const createRes = await call(handle, "POST", "/api/orders", {
    customerName: "Санжар",
    phone: "+7 702 111 22 33",
    address: "2-қабат стойкасы",
    serviceMode: "pickup",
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
          toppingIds: ["tapioca"],
          iceLevel: "hot",
          sweetness: 100,
          customName: "Ақтау самалы",
        },
      },
    ],
  });
  assert.equal(createRes.status, 201);
  const createdOrder = (
    createRes.body as {
      order: {
        items: Array<{
          name: string;
          price: number;
          customDrink?: { extraPrice: number; customName: string };
        }>;
        promoCode?: string | null;
        discount?: number;
        total: number;
      };
    }
  ).order;

  const expectedUnit = baseUnitPrice + 200 + 150 + 200;
  assert.equal(createdOrder.items[0]?.name, latteDish.name);
  assert.equal(createdOrder.items[0]?.price, expectedUnit);
  assert.equal(createdOrder.items[0]?.customDrink?.extraPrice, 550);
  assert.equal(createdOrder.items[0]?.customDrink?.customName, "Ақтау самалы");
  assert.equal(createdOrder.promoCode, "LUCKY5");
  assert.equal(createdOrder.discount, Math.round(expectedUnit * 0.05));
  assert.equal(createdOrder.total, expectedUnit - Math.round(expectedUnit * 0.05));
});
