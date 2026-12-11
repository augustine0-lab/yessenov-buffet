import { test } from "node:test";
import assert from "node:assert/strict";
import { MENU_ITEMS } from "../src/data/menu.ts";
import type { BoardOrderEntry, MenuItem, Order, VenueName } from "../src/data/menu.ts";
import {
  aggregateKdsPrepItems,
  filterAdminMenuItems,
  filterAdminOrders,
  filterBoardOrders,
  getNextOrderStatus,
  sortKdsOrders,
} from "../src/lib/staffHelpers.ts";

function makeOrder(overrides: Partial<Order> = {}): Order {
  return {
    id: "YU-2001",
    customerName: "Дана Қайратқызы",
    phone: "+7 707 111 22 33",
    address: "Бас корпус, 314",
    serviceMode: "dine_in",
    paymentMethod: "online",
    paymentStatus: "paid",
    comment: "",
    items: [
      {
        dishId: "canteen-samsa",
        name: "Сиыр етімен самса",
        price: 450,
        quantity: 2,
        image: "/img.jpg",
      },
    ],
    subtotal: 900,
    deliveryFee: 0,
    total: 900,
    status: "received",
    courierName: "Оператор",
    courierPhone: "+7 700 000 00 00",
    estimatedMinutes: 8,
    createdAt: "2026-12-10T10:00:00.000Z",
    timeline: [],
    ...overrides,
  };
}

test("filterAdminMenuItems: поиск по KK/RU, фильтр точки и стоп-лист/низкий остаток/скидки", () => {
  const samsa = MENU_ITEMS.find((m) => m.id === "canteen-samsa");
  const latte = MENU_ITEMS.find((m) => m.id === "urbo-latte");
  const bubble = MENU_ITEMS.find((m) => m.venue === "WeDrink");
  assert.ok(samsa && latte && bubble);

  const customItems: MenuItem[] = [
    { ...samsa, stockCount: 3, dailyDiscountPercent: 15 },
    { ...latte, available: false, stockCount: 0, dailyDiscountPercent: 0 },
    { ...bubble, isMadeToOrder: false, stockCount: 14, dailyDiscountPercent: 0 },
  ];

  // Search matching translated Russian string
  const ruMatched = filterAdminMenuItems(
    customItems,
    { query: "самса говядин", venue: "Барлығы", stockFilter: "all" },
    (s) => (s === samsa.name ? "Самса с говядиной" : s)
  );
  assert.equal(ruMatched.length, 1);
  assert.equal(ruMatched[0]?.id, samsa.id);

  // Unavailable / stop-list filter
  const stopped = filterAdminMenuItems(customItems, {
    query: "",
    venue: "Барлығы",
    stockFilter: "unavailable",
  });
  assert.deepEqual(
    stopped.map((i) => i.id),
    [latte.id]
  );

  // Low stock (1..5)
  const low = filterAdminMenuItems(customItems, {
    query: "",
    venue: "Барлығы",
    stockFilter: "low_stock",
  });
  assert.deepEqual(
    low.map((i) => i.id),
    [samsa.id]
  );

  // Discounted + venue scoping
  const discountedCanteen = filterAdminMenuItems(customItems, {
    query: "",
    venue: "CANTEEN",
    stockFilter: "discounted",
  });
  assert.deepEqual(
    discountedCanteen.map((i) => i.id),
    [samsa.id]
  );
});

test("filterAdminOrders & getNextOrderStatus: фильтры, неоплаченный Kaspi и переходы этапов", () => {
  const orders: Order[] = [
    makeOrder({ id: "YU-3001", status: "received", paymentMethod: "online", paymentStatus: "pending" }),
    makeOrder({ id: "YU-3002", customerName: "Арман", phone: "+7 777 999 00 11", status: "packing", serviceMode: "pickup" }),
    makeOrder({ id: "YU-3003", status: "delivered", paymentMethod: "cash", paymentStatus: "paid" }),
  ];

  assert.equal(
    filterAdminOrders(orders, { query: "", statusFilter: "active", onlyUnpaidKaspi: false }).length,
    2
  );
  assert.deepEqual(
    filterAdminOrders(orders, { query: "777 999", statusFilter: "all", onlyUnpaidKaspi: false }).map((o) => o.id),
    ["YU-3002"]
  );
  assert.deepEqual(
    filterAdminOrders(orders, { query: "", statusFilter: "all", onlyUnpaidKaspi: true }).map((o) => o.id),
    ["YU-3001"]
  );

  // Status transitions: pickup skips "delivering" while dine_in/delivery includes it
  assert.equal(getNextOrderStatus("received", "pickup"), "preparing");
  assert.equal(getNextOrderStatus("preparing", "pickup"), "packing");
  assert.equal(getNextOrderStatus("packing", "pickup"), "delivered");
  assert.equal(getNextOrderStatus("packing", "dine_in"), "delivering");
  assert.equal(getNextOrderStatus("delivering", "delivery"), "delivered");
  assert.equal(getNextOrderStatus("delivered", "dine_in"), null);
});

test("KDS и табло: агрегация только активных в готовке, FIFO-сортировка и фильтр по точке", () => {
  const venueByDishId = new Map<string, VenueName>(
    MENU_ITEMS.map((m) => [m.id, m.venue])
  );
  const oNewLater = makeOrder({
    id: "YU-4002",
    status: "received",
    createdAt: "2026-12-10T10:15:00.000Z",
    items: [
      { dishId: "canteen-samsa", name: "Сиыр етімен самса", price: 450, quantity: 1, image: "/a.jpg" },
      { dishId: "urbo-cappuccino", optionLabel: "0.3 л", name: "Капучино", price: 700, quantity: 2, image: "/b.jpg" },
    ],
  });
  const oPrepOlder = makeOrder({
    id: "YU-4001",
    status: "preparing",
    createdAt: "2026-12-10T10:05:00.000Z",
    items: [
      { dishId: "canteen-samsa", name: "Сиыр етімен самса", price: 450, quantity: 3, image: "/a.jpg" },
    ],
  });
  const oReadyIgnored = makeOrder({
    id: "YU-4003",
    status: "packing",
    createdAt: "2026-12-10T10:01:00.000Z",
    items: [
      { dishId: "canteen-samsa", name: "Сиыр етімен самса", price: 450, quantity: 10, image: "/a.jpg" },
    ],
  });

  // FIFO oldest first
  const sorted = sortKdsOrders([oNewLater, oPrepOlder]);
  assert.deepEqual(
    sorted.map((o) => o.id),
    ["YU-4001", "YU-4002"]
  );

  // Aggregation across received + preparing only (excludes packing order quantity 10)
  const allSummary = aggregateKdsPrepItems([oNewLater, oPrepOlder, oReadyIgnored], venueByDishId, "Барлығы");
  assert.equal(allSummary[0]?.dishId, "canteen-samsa");
  assert.equal(allSummary[0]?.totalQty, 4);
  assert.equal(allSummary[0]?.orderCount, 2);
  assert.equal(allSummary[1]?.dishId, "urbo-cappuccino");
  assert.equal(allSummary[1]?.optionLabel, "0.3 л");
  assert.equal(allSummary[1]?.totalQty, 2);

  // Scoped to URBO coffee only
  const urboSummary = aggregateKdsPrepItems([oNewLater, oPrepOlder], venueByDishId, "URBO coffee");
  assert.equal(urboSummary.length, 1);
  assert.equal(urboSummary[0]?.dishId, "urbo-cappuccino");

  // PickupBoard filtering by venue
  const boardOrders: BoardOrderEntry[] = [
    { id: "YU-1", status: "preparing", serviceMode: "pickup", venues: ["CANTEEN", "URBO coffee"], updatedAt: "2026-12-10T10:00:00Z" },
    { id: "YU-2", status: "packing", serviceMode: "pickup", venues: ["WeDrink"], updatedAt: "2026-12-10T10:02:00Z" },
  ];
  assert.equal(filterBoardOrders(boardOrders, "Барлығы").length, 2);
  assert.deepEqual(
    filterBoardOrders(boardOrders, "WeDrink").map((o) => o.id),
    ["YU-2"]
  );
});
