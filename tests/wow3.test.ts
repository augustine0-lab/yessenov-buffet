import { test } from "node:test";
import assert from "node:assert/strict";
import { MENU_ITEMS } from "../src/data/menu.ts";
import type { DiningSeat, Order } from "../src/data/menu.ts";
import {
  ARCADE_ITEMS,
  ARCADE_MAX_LIVES,
  ARCADE_PROMO_CODE,
  ARCADE_WIN_SCORE,
  applyCatchOutcome,
  loadArcadeStats,
  recordArcadeGameResult,
  saveArcadeStats,
} from "../src/lib/yusikArcade.ts";
import {
  GIFT_MESSAGE_TEMPLATES,
  buildGiftOrderComment,
  pickGiftCatalogItems,
} from "../src/lib/giftCoffee.ts";
import {
  computeGroupOrderSummary,
  createDemoClassmatePreset,
  createInitialGroupRoom,
  decodeGroupShareParam,
  encodeGroupShareParam,
  formatKaspiSplitMessage,
} from "../src/lib/groupOrder.ts";
import { parseVoiceOrder } from "../src/lib/voiceBarista.ts";
import {
  advanceTasteBattle,
  buildTasteBattleRoster,
  createTasteBattleState,
  getCurrentBattlePair,
} from "../src/lib/tasteBattle.ts";
import { getVenueQueueRadar } from "../src/lib/queueRadar.ts";
import {
  DEFAULT_GAMIFICATION_STATE,
  applyGamificationEvent,
  computeGamificationSummary,
} from "../src/lib/gamification.ts";
import {
  STANDALONE_STORAGE_KEY,
  createStandaloneHandler,
} from "../src/lib/standaloneApi.ts";

const MOCK_SEATS: DiningSeat[] = [
  {
    id: "T-01",
    label: "Үстел 1",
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
    id: "T-02",
    label: "Үстел 2",
    zone: "Атриум балюстрадасы",
    capacity: 4,
    maxMinutes: 30,
    status: "occupied",
    bookedBy: "Диас",
    groupOrPhone: "ИС-23",
    guests: 2,
    durationMinutes: 30,
    bookedAt: null,
    expiresAt: null,
    leavingReleaseAt: null,
    sensorState: "seated",
  },
  {
    id: "T-03",
    label: "Үстел 3",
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
    id: "T-04",
    label: "Үстел 4",
    zone: "YoGood аймағы",
    capacity: 4,
    maxMinutes: 30,
    status: "occupied",
    bookedBy: "Аружан",
    groupOrPhone: "ИС-23",
    guests: 3,
    durationMinutes: 30,
    bookedAt: null,
    expiresAt: null,
    leavingReleaseAt: null,
    sensorState: "seated",
  },
];

function createMemoryStorage(): {
  store: Map<string, string>;
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
} {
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

test("yusikArcade: catch scoring, x2 combo, golden samsa, hazards, YUSIK7 unlock, storage", () => {
  const samsa = ARCADE_ITEMS.find((i) => i.kind === "samsa")!;
  const golden = ARCADE_ITEMS.find((i) => i.kind === "golden_samsa")!;
  const examF = ARCADE_ITEMS.find((i) => i.kind === "exam_f")!;

  let state = { score: 0, combo: 0, lives: ARCADE_MAX_LIVES };
  let out = applyCatchOutcome(state, samsa);
  assert.equal(out.score, 15);
  assert.equal(out.combo, 1);
  assert.equal(out.comboBoosted, false);

  out = applyCatchOutcome(out, samsa);
  assert.equal(out.score, 30);
  assert.equal(out.combo, 2);

  // 3rd catch in a row activates x2 combo multiplier
  out = applyCatchOutcome(out, samsa);
  assert.equal(out.score, 60);
  assert.equal(out.comboBoosted, true);
  assert.equal(out.deltaPoints, 30);

  // Golden samsa gives flat +45
  out = applyCatchOutcome(out, golden);
  assert.equal(out.score, 105);
  assert.equal(out.deltaPoints, 45);

  // Hazard resets combo and removes 1 life
  out = applyCatchOutcome(out, examF);
  assert.equal(out.combo, 0);
  assert.equal(out.lives, ARCADE_MAX_LIVES - 1);
  assert.equal(out.lostLife, true);

  // Persistence + promo unlock threshold
  const storage = createMemoryStorage();
  const initial = loadArcadeStats(storage);
  assert.equal(initial.promoUnlocked, false);
  const saved = recordArcadeGameResult(initial, ARCADE_WIN_SCORE, 7);
  saveArcadeStats(saved, storage);
  const reloaded = loadArcadeStats(storage);
  assert.equal(reloaded.highScore, ARCADE_WIN_SCORE);
  assert.equal(reloaded.gamesPlayed, 1);
  assert.equal(reloaded.totalCaught, 7);
  assert.equal(reloaded.promoUnlocked, true);
  assert.equal(ARCADE_PROMO_CODE, "YUSIK7");
});

test("giftCoffee: catalog picks span multiple venues and comment handles anonymous mode", () => {
  const catalog = pickGiftCatalogItems(MENU_ITEMS, 12);
  assert.equal(catalog.length, 12);
  const venues = new Set(catalog.map((d) => d.venue));
  assert.ok(venues.size >= 3, "expected gifts from at least 3 venues");

  const dish = catalog[0]!;
  const named = buildGiftOrderComment({
    recipientName: "Аружан",
    senderName: "Диас",
    anonymous: false,
    buildingId: "main",
    floor: 3,
    room: "314",
    dish,
    message: GIFT_MESSAGE_TEMPLATES[0]!,
    themeId: "peach_love",
  });
  assert.ok(named.includes("Аружан"));
  assert.ok(named.includes("Диас"));

  const anon = buildGiftOrderComment({
    recipientName: "Аружан",
    senderName: "Диас",
    anonymous: true,
    buildingId: "main",
    floor: 3,
    room: "314",
    dish,
    message: "Сәттілік!",
    themeId: "berry_spark",
  });
  assert.ok(anon.includes("Құпия жанкүйер"));
  assert.ok(!anon.includes("Диас"));
});

test("groupOrder: free delivery threshold, exact split sum, Kaspi text, URL share round-trip", () => {
  const room = createInitialGroupRoom("Диас", "Бас корпус, 3-қабат, 314");
  const c0 = createDemoClassmatePreset(MENU_ITEMS, 0);
  const c1 = createDemoClassmatePreset(MENU_ITEMS, 1);
  const c2 = createDemoClassmatePreset(MENU_ITEMS, 2);
  assert.ok(c0.length >= 2 && c1.length >= 2 && c2.length >= 2);

  // Small order below 3000 ₸ has delivery fee and exact split conservation
  const smallRoom = { ...room, items: [c0[0]!] };
  const smallSummary = computeGroupOrderSummary(smallRoom);
  assert.equal(smallSummary.freeDeliveryUnlocked, false);
  assert.ok(smallSummary.deliveryFee > 0);
  assert.ok(smallSummary.remainingForFreeDelivery > 0);
  assert.equal(
    smallSummary.splits.reduce((s, m) => s + m.totalToPay, 0),
    smallSummary.grandTotal
  );

  // Adding 3 demo classmates pushes total >= 3000 ₸ (free classroom delivery!)
  const fullRoom = { ...room, items: [...c0, ...c1, ...c2] };
  const fullSummary = computeGroupOrderSummary(fullRoom);
  assert.equal(fullSummary.memberCount, 3);
  assert.equal(
    fullSummary.splits.reduce((s, m) => s + m.totalToPay, 0),
    fullSummary.grandTotal
  );
  if (fullSummary.itemsSubtotal >= 3000) {
    assert.equal(fullSummary.freeDeliveryUnlocked, true);
    assert.equal(fullSummary.deliveryFee, 0);
  }

  const msg = formatKaspiSplitMessage(fullRoom, fullSummary);
  assert.ok(msg.includes(fullRoom.roomCode));
  assert.ok(msg.includes("Kaspi"));

  // Share URL encode/decode round-trip
  const encoded = encodeGroupShareParam(fullRoom);
  const decoded = decodeGroupShareParam(encoded, MENU_ITEMS);
  assert.ok(decoded !== null);
  assert.equal(decoded.roomCode, fullRoom.roomCode);
  assert.equal(decoded.items.length, fullRoom.items.length);
  assert.equal(decoded.buildingId, fullRoom.buildingId);
});

test("voiceBarista: parses Kazakh & Russian orders, quantities, sizes, and classroom delivery", () => {
  const r1 = parseVoiceOrder(
    "Екі самса мен бір айс латте 314 аудиторияға үнсіз",
    MENU_ITEMS
  );
  assert.equal(r1.items.length, 2);
  assert.ok(r1.items.some((i) => /самса/i.test(i.dish.name) && i.quantity === 2));
  assert.ok(r1.items.some((i) => /латте/i.test(i.dish.name) && i.quantity === 1));
  assert.ok(r1.classroom !== null);
  assert.equal(r1.classroom.room, "314");
  assert.equal(r1.classroom.floor, 3);
  assert.equal(r1.classroom.dropoffMode, "silent_door");

  const r2 = parseVoiceOrder("Бір боба сүтті шай технопарк Т-201", MENU_ITEMS);
  assert.ok(r2.items.length >= 1);
  assert.ok(r2.classroom !== null);
  assert.equal(r2.classroom.buildingId, "technopark");
  assert.equal(r2.classroom.room, "Т-201");
  assert.equal(r2.classroom.floor, 2);

  const r3 = parseVoiceOrder(
    "Два круассана и капучино большой в 204 аудиторию",
    MENU_ITEMS
  );
  assert.equal(r3.items.length, 2);
  const croissant = r3.items.find((i) => /круассан/i.test(i.dish.name));
  const cap = r3.items.find((i) => /капучино/i.test(i.dish.name));
  assert.ok(croissant && croissant.quantity === 2);
  assert.ok(cap && cap.quantity === 1);
  assert.ok(r3.classroom !== null && r3.classroom.room === "204");
});

test("tasteBattle: 8-dish balanced roster and full 7-match knockout progression", () => {
  const roster = buildTasteBattleRoster(MENU_ITEMS, ["nuts"], 12345);
  assert.equal(roster.length, 8);
  const venues = new Set(roster.map((d) => d.venue));
  assert.equal(venues.size, 4, "expected all 4 venues represented");

  let state = createTasteBattleState(roster);
  assert.equal(state.round, "qf");

  let steps = 0;
  while (state.round !== "done") {
    const pair = getCurrentBattlePair(state);
    assert.ok(pair !== null);
    state = advanceTasteBattle(state, pair[0].id);
    steps += 1;
    assert.ok(steps <= 7);
  }
  assert.equal(steps, 7);
  assert.ok(state.champion !== null);
  assert.ok(state.runnerUp !== null);
  assert.notEqual(state.champion.id, state.runnerUp.id);
});

test("queueRadar: returns all 4 venues and rises with active orders", () => {
  const quietTime = new Date(2026, 11, 27, 9, 10, 0);
  const baseline = getVenueQueueRadar(quietTime, [], MOCK_SEATS, MENU_ITEMS);
  assert.equal(baseline.length, 4);
  for (const row of baseline) {
    assert.ok(row.waitMinutes >= 2 && row.waitMinutes <= 14);
    assert.ok(row.loadPercent >= 15 && row.loadPercent <= 96);
  }

  const fakeDish = MENU_ITEMS.find((m) => m.venue === "URBO coffee")!;
  const fakeOrder: Order = {
    id: "YU-9999",
    customerName: "Test",
    phone: "+7 700 000 0000",
    serviceMode: "pickup",
    address: "URBO coffee",
    paymentMethod: "online",
    comment: "",
    status: "preparing",
    items: [
      {
        dishId: fakeDish.id,
        name: fakeDish.name,
        price: fakeDish.price,
        quantity: 1,
        image: fakeDish.image,
      },
    ],
    subtotal: fakeDish.price,
    deliveryFee: 0,
    total: fakeDish.price,
    createdAt: quietTime.toISOString(),
    estimatedMinutes: 8,
    courierName: "URBO",
    courierPhone: "—",
    timeline: [],
  };

  const busy = getVenueQueueRadar(quietTime, [fakeOrder, fakeOrder], MOCK_SEATS, MENU_ITEMS);
  const urboBase = baseline.find((r) => r.venue === "URBO coffee")!;
  const urboBusy = busy.find((r) => r.venue === "URBO coffee")!;
  assert.equal(urboBusy.activeOrders, 2);
  assert.ok(urboBusy.loadPercent > urboBase.loadPercent);
});

test("gamification: Wave 3 events grant XP while keeping totalAchievements === 8", () => {
  let g = { ...DEFAULT_GAMIFICATION_STATE };
  const baseSummary = computeGamificationSummary(g, [], 0, MENU_ITEMS);
  assert.equal(baseSummary.totalAchievements, 8);

  g = applyGamificationEvent(g, "arcade_win");
  g = applyGamificationEvent(g, "gift_sent");
  g = applyGamificationEvent(g, "group_order");
  g = applyGamificationEvent(g, "battle_win");
  g = applyGamificationEvent(g, "voice_order");

  const nextSummary = computeGamificationSummary(g, [], 0, MENU_ITEMS);
  assert.equal(nextSummary.totalAchievements, 8);
  assert.equal(nextSummary.xp - baseSummary.xp, 25 + 20 + 20 + 20 + 15);
});

test("standaloneApi: YUSIK7 promo validates 7% off and migrates legacy stored state", async () => {
  const storage = createMemoryStorage();
  // Seed legacy state missing YUSIK7
  storage.setItem(
    STANDALONE_STORAGE_KEY,
    JSON.stringify({
      menu: MENU_ITEMS,
      promos: [
        { code: "STUDENT10", percent: 10, amount: null, minTotal: 0, active: true },
      ],
      seats: MOCK_SEATS,
      orders: [],
      freshAlerts: [],
    })
  );

  const { handle } = createStandaloneHandler(storage, { scheduleTimers: false });
  const res = await handle({
    method: "POST",
    pathname: "/api/promo/validate",
    searchParams: new URLSearchParams(),
    headers: {},
    body: { code: "YUSIK7", subtotal: 2000 },
  });
  assert.equal(res.status, 200);
  const body = res.body as { code: string; discount: number };
  assert.equal(body.code, "YUSIK7");
  assert.equal(body.discount, 140);
});
