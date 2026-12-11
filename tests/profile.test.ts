import { test } from "node:test";
import assert from "node:assert/strict";
import { MENU_ITEMS } from "../src/data/menu.ts";
import type { MenuItem } from "../src/data/menu.ts";
import {
  CART_STORAGE_KEY,
  LEGACY_NAME_STORAGE_KEY,
  STUDENT_PROFILE_STORAGE_KEY,
  clearStudentProfile,
  getCartUpsellSuggestions,
  getProfileInitials,
  hydrateCart,
  isProfileFilled,
  loadStudentProfile,
  saveCart,
  saveStudentProfile,
  syncCartWithMenu,
  type StorageLike,
} from "../src/lib/studentProfile.ts";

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

test("studentProfile: загрузка с fallback на silo-name, нормализация, сохранение и очистка", () => {
  const storage = createMemoryStorage();
  storage.setItem(LEGACY_NAME_STORAGE_KEY, "  Айдана Бекенова  ");

  const initial = loadStudentProfile(storage);
  assert.equal(initial.name, "Айдана Бекенова");
  assert.equal(initial.defaultServiceMode, "dine_in");
  assert.equal(initial.autoApplyAllergens, true);
  assert.equal(isProfileFilled(initial), true);
  assert.equal(getProfileInitials(initial.name), "АБ");

  // Malformed JSON never throws and falls back cleanly
  storage.setItem(STUDENT_PROFILE_STORAGE_KEY, "{broken json");
  const recovered = loadStudentProfile(storage);
  assert.equal(recovered.name, "Айдана Бекенова");
  assert.deepEqual(recovered.excludedAllergens, []);

  // Save profile syncs legacy silo-name and sanitizes fields
  const saved = saveStudentProfile(
    {
      name: "  Арман Серікұлы ",
      phone: " +7 707 555 12 34 ",
      group: " ИС-23-1 ",
      defaultAddress: " Бас корпус, 314 ",
      telegramHandle: " @arman_yu ",
      defaultServiceMode: "delivery",
      excludedAllergens: ["lactose", "lactose", "gluten"],
      autoApplyAllergens: false,
    },
    storage
  );
  assert.equal(saved.name, "Арман Серікұлы");
  assert.equal(storage.getItem(LEGACY_NAME_STORAGE_KEY), "Арман Серікұлы");
  assert.deepEqual(saved.excludedAllergens, ["lactose", "gluten"]);

  const reloaded = loadStudentProfile(storage);
  assert.deepEqual(reloaded, saved);
  assert.equal(getProfileInitials(reloaded.name), "АС");

  const cleared = clearStudentProfile(storage);
  assert.equal(isProfileFilled(cleared), false);
  assert.equal(storage.getItem(STUDENT_PROFILE_STORAGE_KEY), null);
});

test("cart persistence: сохранение, гидратация опций и синхронизация остатков меню", () => {
  const storage = createMemoryStorage();
  const samsa = MENU_ITEMS.find((i) => i.id === "canteen-samsa");
  const cappuccino = MENU_ITEMS.find((i) => i.id === "urbo-cappuccino");
  assert.ok(samsa && cappuccino && cappuccino.options && cappuccino.options.length >= 2);
  const largeOpt = cappuccino.options[cappuccino.options.length - 1];
  assert.ok(largeOpt);

  saveCart(
    [
      { dish: samsa, quantity: 3 },
      { dish: cappuccino, quantity: 2, option: largeOpt },
    ],
    storage
  );
  assert.ok(storage.getItem(CART_STORAGE_KEY));

  // Duplicate raw record + out-of-stock test item
  const rawStored = JSON.parse(storage.getItem(CART_STORAGE_KEY) || "[]");
  rawStored.push({ dishId: "canteen-samsa", quantity: 2 });
  rawStored.push({ dishId: "non-existent-dish", quantity: 1 });
  storage.setItem(CART_STORAGE_KEY, JSON.stringify(rawStored));

  const menuWithStock: MenuItem[] = MENU_ITEMS.map((item) =>
    item.id === "canteen-samsa" ? { ...item, stockCount: 4 } : item
  );
  const hydrated = hydrateCart(menuWithStock, storage);
  assert.equal(hydrated.length, 2);
  assert.equal(hydrated[0]?.dish.id, "canteen-samsa");
  assert.equal(hydrated[0]?.quantity, 4); // clamped from 3+2 to stockCount 4
  assert.equal(hydrated[1]?.dish.id, "urbo-cappuccino");
  assert.equal(hydrated[1]?.option?.label, largeOpt.label);
  assert.equal(hydrated[1]?.quantity, 2);

  // Sync after live menu marks cappuccino unavailable and updates samsa stock to 2
  const updatedMenu: MenuItem[] = MENU_ITEMS.map((item) => {
    if (item.id === "urbo-cappuccino") return { ...item, available: false };
    if (item.id === "canteen-samsa") return { ...item, stockCount: 2 };
    return item;
  });
  const synced = syncCartWithMenu(hydrated, updatedMenu);
  assert.equal(synced.length, 1);
  assert.equal(synced[0]?.dish.id, "canteen-samsa");
  assert.equal(synced[0]?.quantity, 2);
});

test("smart upsell: подбор дополнений к еде и напиткам с учётом аллергенов и дубликатов", () => {
  const samsa = MENU_ITEMS.find((i) => i.id === "canteen-samsa");
  const latte = MENU_ITEMS.find((i) => i.id === "urbo-latte");
  assert.ok(samsa && latte);

  // When only food is in cart, suggestions should prefer drinks/desserts and not repeat samsa
  const drinkUpsells = getCartUpsellSuggestions(
    [{ dish: samsa, quantity: 1 }],
    MENU_ITEMS,
    [],
    4
  );
  assert.equal(drinkUpsells.length, 4);
  assert.ok(!drinkUpsells.some((d) => d.id === samsa.id));
  assert.ok(
    drinkUpsells.every(
      (d) =>
        d.venue === "URBO coffee" ||
        d.venue === "WeDrink" ||
        d.venue === "YoGood" ||
        d.category === "Сусындар & Снэктер"
    )
  );

  // When only drinks are in cart, suggestions should prioritize CANTEEN bakery/sandwiches
  const foodUpsells = getCartUpsellSuggestions(
    [{ dish: latte, quantity: 1 }],
    MENU_ITEMS,
    [],
    4
  );
  assert.ok(foodUpsells.length > 0);
  assert.equal(foodUpsells[0]?.venue, "CANTEEN");
  assert.ok(!foodUpsells.some((d) => d.id === latte.id));

  // Excluding lactose filters out all dairy items from upsells
  const lactoseFreeUpsells = getCartUpsellSuggestions(
    [{ dish: samsa, quantity: 1 }],
    MENU_ITEMS,
    ["lactose"],
    4
  );
  assert.ok(lactoseFreeUpsells.length > 0);
  assert.ok(
    lactoseFreeUpsells.every(
      (d) => !d.allergens.some((a) => /сүт|лактоза/i.test(a))
    )
  );
});
