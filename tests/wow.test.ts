import { test } from "node:test";
import assert from "node:assert/strict";
import { getNextBreakCountdown } from "../src/data/hours.ts";
import {
  calculateCustomDrinkSpec,
  getCustomDrinkRecipeText,
  pickRandomDrinkSpec,
} from "../src/data/drinkBuilder.ts";
import { buildRouletteWheelSlices } from "../src/lib/roulette.ts";
import { ALLERGEN_FILTER_RULES, MENU_ITEMS } from "../src/data/menu.ts";
import type { Order } from "../src/data/menu.ts";
import {
  DEFAULT_GAMIFICATION_STATE,
  applyGamificationEvent,
  computeGamificationSummary,
} from "../src/lib/gamification.ts";

test("getNextBreakCountdown корректно считает активную, ближайшую и завтрашнюю перемену в Asia/Aqtau", () => {
  const duringFirst = getNextBreakCountdown(new Date("2026-12-11T09:55:00+05:00"));
  assert.equal(duringFirst.isNowBreak, true);
  assert.equal(duringFirst.minutesUntil, 0);
  assert.equal(duringFirst.slot.time, "09:50");
  assert.equal(duringFirst.isTomorrow, false);

  const beforeSecond = getNextBreakCountdown(new Date("2026-12-11T10:15:00+05:00"));
  assert.equal(beforeSecond.isNowBreak, false);
  assert.equal(beforeSecond.minutesUntil, 35);
  assert.equal(beforeSecond.slot.time, "10:50");
  assert.equal(beforeSecond.isTomorrow, false);

  const evening = getNextBreakCountdown(new Date("2026-12-11T19:00:00+05:00"));
  assert.equal(evening.isNowBreak, false);
  assert.equal(evening.isTomorrow, true);
  assert.equal(evening.slot.time, "09:50");
  assert.ok(evening.minutesUntil > 60);
});

test("calculateCustomDrinkSpec считает цену/калории, ограничивает длину/топпинги и валидирует ошибки", () => {
  const res = calculateCustomDrinkSpec(
    {
      baseId: "coffee_latte",
      milkId: "oat",
      syrupId: "caramel",
      toppingIds: ["tapioca", "cheese_foam", "strawberry_bits", "oreo_crumb"],
      iceLevel: "normal",
      sweetness: 75,
      customName: "A".repeat(40),
    },
    1190
  );
  assert.equal(res.ok, true);
  if (!res.ok) return;

  assert.deepEqual(res.data.toppingIds, [
    "tapioca",
    "cheese_foam",
    "strawberry_bits",
  ]);
  assert.equal(res.data.customName.length, 28);
  assert.equal(res.data.extraPrice, 200 + 150 + 200 + 200 + 180);
  assert.equal(res.totalPrice, 1190 + res.data.extraPrice);
  assert.equal(res.data.totalCalories, 160 + 30 + 55 + 80 + 90 + 25);

  const translated = getCustomDrinkRecipeText(res.data, (s) =>
    s === "Сұлы сүті" ? "Овсяное молоко" : s
  );
  assert.ok(translated.includes("Овсяное молоко"));
  assert.ok(translated.includes("75%"));

  assert.equal(
    calculateCustomDrinkSpec({ baseId: "unknown", milkId: "classic", syrupId: "none", toppingIds: [], iceLevel: "normal", sweetness: 75 }, 1000).ok,
    false
  );
  assert.equal(
    calculateCustomDrinkSpec({ baseId: "coffee_latte", milkId: "bad", syrupId: "none", toppingIds: [], iceLevel: "normal", sweetness: 75 }, 1000).ok,
    false
  );
  assert.equal(
    calculateCustomDrinkSpec({ baseId: "coffee_latte", milkId: "classic", syrupId: "bad", toppingIds: [], iceLevel: "normal", sweetness: 75 }, 1000).ok,
    false
  );
  assert.equal(
    calculateCustomDrinkSpec({ baseId: "coffee_latte", milkId: "classic", syrupId: "none", toppingIds: ["bad"], iceLevel: "normal", sweetness: 75 }, 1000).ok,
    false
  );
  assert.equal(
    calculateCustomDrinkSpec({ baseId: "coffee_latte", milkId: "classic", syrupId: "none", toppingIds: [], iceLevel: "boiling", sweetness: 75 }, 1000).ok,
    false
  );
  assert.equal(
    calculateCustomDrinkSpec({ baseId: "coffee_latte", milkId: "classic", syrupId: "none", toppingIds: [], iceLevel: "normal", sweetness: 33 }, 1000).ok,
    false
  );

  const rnd = pickRandomDrinkSpec();
  const rndCheck = calculateCustomDrinkSpec(rnd, 990);
  assert.equal(rndCheck.ok, true);
});

test("buildRouletteWheelSlices возвращает 6 безопасных по аллергенам и бюджету секторов", () => {
  const lactoseRule = ALLERGEN_FILTER_RULES.find((r) => r.key === "lactose")!;
  const slicesSafe = buildRouletteWheelSlices(
    MENU_ITEMS,
    1500,
    "survive_math",
    ["lactose"]
  );
  assert.equal(slicesSafe.length, 6);
  for (const s of slicesSafe) {
    assert.ok(s.items.length >= 1);
    for (const item of s.items) {
      const hay = (item.allergens ?? []).join(" ");
      assert.equal(lactoseRule.pattern.test(hay), false);
    }
  }

  const lowBudget = buildRouletteWheelSlices(MENU_ITEMS, 600, "campus_hit", []);
  assert.equal(lowBudget.length, 6);
  assert.ok(lowBudget.some((s) => s.totalPrice <= 600));
});

test("gamification: события, стрик по дням, 8 достижений и битва факультетов", () => {
  let state = { ...DEFAULT_GAMIFICATION_STATE };
  state = applyGamificationEvent(
    state,
    "visit",
    new Date("2026-12-10T10:00:00Z")
  );
  assert.equal(state.streakDays, 1);

  state = applyGamificationEvent(
    state,
    "custom_drink",
    new Date("2026-12-11T10:00:00Z")
  );
  assert.equal(state.streakDays, 2);
  assert.equal(state.customDrinksCreated, 1);

  state = applyGamificationEvent(
    state,
    "roulette_spin",
    new Date("2026-12-11T11:00:00Z")
  );
  state = applyGamificationEvent(
    state,
    "courier_cheer",
    new Date("2026-12-11T12:00:00Z")
  );

  const sampleOrders: Order[] = [
    {
      id: "YU-9001",
      customerName: "Аружан",
      phone: "+7 701 111 22 33",
      address: "Бас корпус, 3-қабат, 314-аудитория",
      serviceMode: "delivery",
      paymentMethod: "online",
      comment: "",
      items: [
        { dishId: "canteen-samsa", name: "Сиыр етімен самса", price: 450, quantity: 1, image: "" },
        { dishId: "urbo-latte", name: "Латте", price: 1390, quantity: 1, image: "" },
        { dishId: "yogood-yogurt-strawberry", name: "Табиғи йогурт (Құлпынай)", price: 890, quantity: 1, image: "" },
        { dishId: "wedrink-boba-milk-tea", name: "Тапиокалы сүтті шай (бабл-ти)", price: 990, quantity: 1, image: "" },
      ],
      total: 3534,
      subtotal: 3720,
      deliveryFee: 0,
      promoCode: "LUCKY5",
      discount: 186,
      status: "delivered",
      createdAt: "2026-12-11T05:00:00Z",
      timeline: [],
      estimatedMinutes: 8,
      courierName: "Данияр",
      courierPhone: "+7 701 000 00 00",
      classroomDelivery: {
        buildingId: "main",
        buildingName: "Бас корпус",
        floor: 3,
        room: "314 (Дәріс залы)",
        dropoffMode: "silent_door",
        walkMinutes: 2,
        handoffCode: "1234",
      },
    },
  ];

  const summary = computeGamificationSummary(
    { ...state, facultyId: "business" },
    sampleOrders,
    2,
    MENU_ITEMS
  );

  assert.equal(summary.unlockedCount, 8);
  assert.equal(summary.totalAchievements, 8);
  assert.ok(summary.xp >= 500);
  assert.ok(summary.rank.level >= 4);

  const userFaculty = summary.leaderboard.find((f) => f.id === "business");
  assert.ok(userFaculty?.isUserFaculty);
  assert.equal(userFaculty.totalPoints, userFaculty.basePoints + summary.xp);

  const afterGap = applyGamificationEvent(
    state,
    "visit",
    new Date("2026-12-15T10:00:00Z")
  );
  assert.equal(afterGap.streakDays, 1);
});
