import { test } from "node:test";
import assert from "node:assert/strict";
import { MENU_ITEMS } from "../src/data/menu.ts";
import { calculateCustomDrinkSpec } from "../src/data/drinkBuilder.ts";
import type { StorageLike } from "../src/lib/studentProfile.ts";
import {
  DEFAULT_YUSIK_STATE,
  YUSIK_ACCESSORIES,
  applyYusikAction,
  classifyDishForYusik,
  equipYusikAccessory,
  isAccessoryUnlocked,
  loadYusikState,
  saveYusikState,
} from "../src/lib/yusikPet.ts";
import {
  buildSwipeDeck,
  buildSwipeMatchResult,
} from "../src/lib/swipeMenu.ts";
import {
  PANIC_DURATION_SECONDS,
  filterPanicMenuItems,
  formatPanicTimer,
} from "../src/lib/panicMode.ts";
import { pickFortuneForSeed } from "../src/lib/fortuneCookie.ts";
import {
  SECRET_LOGO_TAPS_REQUIRED,
  SECRET_MENU_RECIPES,
  resolveSecretRecipeItems,
} from "../src/lib/secretMenu.ts";
import { formatStoryShareText } from "../src/lib/storyReceipt.ts";

function createMemoryStorage(): StorageLike {
  const store = new Map<string, string>();
  return {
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

test("yusikPet: шамалар шектеуі (0..100), сипалау дәйексөздері, аксессуар ашу және сақтау", () => {
  const storage = createMemoryStorage();
  let state = loadYusikState(storage);
  assert.equal(state.satiety, DEFAULT_YUSIK_STATE.satiety);
  assert.equal(state.equippedAccessory, "scarf");

  for (let i = 0; i < 6; i++) {
    state = applyYusikAction(state, "order_placed");
    state = applyYusikAction(state, "pet");
  }
  assert.equal(state.satiety, 100);
  assert.equal(state.caffeine, 100);
  assert.equal(state.examLuck, 100);
  assert.equal(state.petsCount, 6);

  const bobaCup = YUSIK_ACCESSORIES.find((a) => a.id === "boba_cup")!;
  const glasses = YUSIK_ACCESSORIES.find((a) => a.id === "glasses")!;
  const headphones = YUSIK_ACCESSORIES.find((a) => a.id === "headphones")!;

  assert.equal(isAccessoryUnlocked(bobaCup, state, 0, 1), true);
  assert.equal(isAccessoryUnlocked(glasses, state, 0, 0), true);
  assert.equal(isAccessoryUnlocked(headphones, state, 100, 0), false);
  assert.equal(isAccessoryUnlocked(headphones, state, 250, 0), true);

  const failedEquip = equipYusikAccessory(state, "headphones", 100, 0);
  assert.equal(failedEquip.equippedAccessory, "scarf");

  const okEquip = equipYusikAccessory(state, "glasses", 0, 0);
  assert.equal(okEquip.equippedAccessory, "glasses");

  saveYusikState(okEquip, storage);
  const reloaded = loadYusikState(storage);
  assert.equal(reloaded.equippedAccessory, "glasses");
  assert.equal(reloaded.petsCount, 6);

  const samsa = MENU_ITEMS.find((m) => m.id === "canteen-samsa")!;
  const latte = MENU_ITEMS.find((m) => m.id === "urbo-latte")!;
  const yogurt = MENU_ITEMS.find((m) => m.venue === "YoGood")!;
  assert.equal(classifyDishForYusik(samsa), "add_food");
  assert.equal(classifyDishForYusik(latte), "add_coffee");
  assert.equal(classifyDishForYusik(yogurt), "add_healthy");
});

test("swipeMenu: аллергенсіз сүзу, 4 нүкте теңгерімі және мэтч есептеу", () => {
  const deck = buildSwipeDeck(MENU_ITEMS, ["lactose", "gluten"], 8);
  assert.ok(deck.length >= 4);
  for (const item of deck) {
    const joined = item.allergens.join(" ");
    assert.equal(/сүт|лактоза/i.test(joined), false);
    assert.equal(/глютен/i.test(joined), false);
  }

  const samsa = MENU_ITEMS.find((m) => m.id === "canteen-samsa")!;
  const latte = MENU_ITEMS.find((m) => m.id === "urbo-latte")!;
  const boba = MENU_ITEMS.find((m) => m.id === "wedrink-boba-milk-tea")!;

  const match = buildSwipeMatchResult([samsa], [latte, boba], deck);
  assert.equal(match.items.length, 3);
  assert.ok(match.compatibility >= 95);
  assert.ok(match.totalPrice > 0);
  assert.ok(match.totalCalories > 0);

  const emptyFallback = buildSwipeMatchResult([], [], deck);
  assert.ok(emptyFallback.items.length >= 1);
  assert.ok(emptyFallback.totalPrice > 0);
});

test("panicMode: тек дайын және <= 2 мин өнімдер сүзіледі, таймер форматталады", () => {
  const fastItems = filterPanicMenuItems(MENU_ITEMS);
  assert.equal(fastItems.length, 13);
  for (const item of fastItems) {
    assert.ok(!item.isMadeToOrder || item.prepMinutes <= 2);
  }
  assert.equal(fastItems[0]!.isMadeToOrder ?? false, false);

  assert.equal(formatPanicTimer(PANIC_DURATION_SECONDS), "05:00");
  assert.equal(formatPanicTimer(65), "01:05");
  assert.equal(formatPanicTimer(0), "00:00");
  assert.equal(formatPanicTimer(-12), "00:00");
});

test("fortuneCookie, secretMenu және storyReceipt: деректер тұтастығы", () => {
  assert.equal(MENU_ITEMS.length, 123);
  assert.equal(SECRET_LOGO_TAPS_REQUIRED, 5);

  const f1 = pickFortuneForSeed("YU-1042:0", MENU_ITEMS);
  const f2 = pickFortuneForSeed("YU-1042:0", MENU_ITEMS);
  assert.deepEqual(f1, f2);
  assert.equal(f1.luckyPromoCode, "LUCKY5");
  assert.ok(MENU_ITEMS.some((m) => m.id === f1.luckyDishId));

  assert.equal(SECRET_MENU_RECIPES.length, 3);
  for (const recipe of SECRET_MENU_RECIPES) {
    const resolved = resolveSecretRecipeItems(recipe, MENU_ITEMS);
    assert.ok(resolved !== null);
    assert.ok(resolved.totalPrice > 0);
    for (const entry of resolved.resolvedItems) {
      if (entry.customDrink) {
        const recheck = calculateCustomDrinkSpec(
          entry.customDrink,
          entry.dish.price
        );
        assert.equal(recheck.ok, true);
      }
    }
  }

  const shareText = formatStoryShareText(
    {
      order: {
        id: "YU-5555",
        customerName: "Аружан",
        phone: "+7 701 000 00 00",
        address: "Технопарк · 305",
        serviceMode: "delivery",
        paymentMethod: "online",
        comment: "",
        items: [
          {
            dishId: "urbo-latte",
            name: "Латте",
            price: 1540,
            quantity: 1,
            image: "",
            customDrink: {
              baseId: "coffee_latte",
              milkId: "oat",
              syrupId: "caramel",
              toppingIds: ["cheese_foam"],
              iceLevel: "hot",
              sweetness: 50,
              customName: "Декан Турбо x4",
              recipeSummary: "Сұлы сүті",
              extraPrice: 350,
              totalCalories: 245,
            },
          },
        ],
        total: 1540,
        subtotal: 1540,
        deliveryFee: 0,
        status: "received",
        createdAt: "2026-12-15T10:00:00Z",
        timeline: [],
        estimatedMinutes: 8,
        courierName: "Данияр",
        courierPhone: "+7 701 000 00 00",
      },
      studentName: "Аружан",
      facultyName: "Инженерия мектебі",
      fortuneText: "Кофе + самса = 100/100!",
      lang: "ru",
    },
    (s) => s
  );
  assert.ok(shareText.includes("#YU-5555"));
  assert.ok(shareText.includes("Декан Турбо x4"));
  assert.ok(shareText.includes("1"));
});
