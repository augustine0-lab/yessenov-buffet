import {
  ALLERGEN_FILTER_RULES,
  getDefaultMenuOption,
  getEffectiveDishPrice,
} from "../data/menu";
import type {
  AllergenKey,
  CustomDrinkOrderData,
  MenuItem,
  MenuOption,
  ServiceMode,
} from "../data/menu";
import { getCustomDrinkKey } from "../data/drinkBuilder";

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem?: (key: string) => void;
}

export const STUDENT_PROFILE_STORAGE_KEY = "yu-student-profile-v1";
export const CART_STORAGE_KEY = "yu-cart-v1";
export const LEGACY_NAME_STORAGE_KEY = "silo-name";

export interface StudentProfile {
  name: string;
  phone: string;
  group: string;
  defaultAddress: string;
  telegramHandle: string;
  defaultServiceMode: ServiceMode;
  excludedAllergens: AllergenKey[];
  autoApplyAllergens: boolean;
}

export interface StoredCartItem {
  dishId: string;
  quantity: number;
  optionLabel?: string;
  customDrink?: CustomDrinkOrderData;
}

export interface CartLikeEntry {
  dish: MenuItem;
  quantity: number;
  option?: MenuOption;
  customDrink?: CustomDrinkOrderData;
}

export interface PromoOffer {
  code: string;
  badge: string;
  minTotal: number;
  description: string;
}

export const DEFAULT_STUDENT_PROFILE: StudentProfile = {
  name: "",
  phone: "",
  group: "",
  defaultAddress: "",
  telegramHandle: "",
  defaultServiceMode: "dine_in",
  excludedAllergens: [],
  autoApplyAllergens: true,
};

export const AVAILABLE_PROMOS: ReadonlyArray<PromoOffer> = [
  {
    code: "STUDENT10",
    badge: "−10%",
    minTotal: 0,
    description: "Барлық студенттерге кез келген тапсырысқа",
  },
  {
    code: "WELCOME",
    badge: "−300 ₸",
    minTotal: 1500,
    description: "1 500 ₸ бастап тапсырысқа",
  },
];

const VALID_ALLERGEN_KEYS: ReadonlySet<AllergenKey> = new Set([
  "lactose",
  "gluten",
  "nuts",
  "eggs",
]);

const VALID_SERVICE_MODES: ReadonlySet<ServiceMode> = new Set([
  "dine_in",
  "pickup",
  "delivery",
]);

function resolveStorage(storage?: StorageLike | null): StorageLike | null {
  if (storage !== undefined) {
    return storage;
  }
  try {
    return typeof localStorage !== "undefined" ? localStorage : null;
  } catch {
    return null;
  }
}

function asTrimmedString(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function sanitizeAllergens(value: unknown): AllergenKey[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<AllergenKey>();
  const out: AllergenKey[] = [];
  for (const raw of value) {
    if (
      typeof raw === "string" &&
      VALID_ALLERGEN_KEYS.has(raw as AllergenKey) &&
      !seen.has(raw as AllergenKey)
    ) {
      const key = raw as AllergenKey;
      seen.add(key);
      out.push(key);
    }
  }
  return out;
}

function normalizeServiceMode(value: unknown): ServiceMode {
  return typeof value === "string" &&
    VALID_SERVICE_MODES.has(value as ServiceMode)
    ? (value as ServiceMode)
    : "dine_in";
}

function normalizeProfile(
  raw: unknown,
  fallbackName = ""
): StudentProfile {
  const obj =
    raw && typeof raw === "object" && !Array.isArray(raw)
      ? (raw as Record<string, unknown>)
      : {};
  const name = asTrimmedString(obj.name) || fallbackName.trim();
  const rawTelegram = asTrimmedString(obj.telegramHandle);

  return {
    name,
    phone: asTrimmedString(obj.phone),
    group: asTrimmedString(obj.group),
    defaultAddress: asTrimmedString(obj.defaultAddress),
    telegramHandle: rawTelegram,
    defaultServiceMode: normalizeServiceMode(obj.defaultServiceMode),
    excludedAllergens: sanitizeAllergens(obj.excludedAllergens),
    autoApplyAllergens:
      typeof obj.autoApplyAllergens === "boolean"
        ? obj.autoApplyAllergens
        : true,
  };
}

export function loadStudentProfile(
  storage?: StorageLike | null
): StudentProfile {
  const target = resolveStorage(storage);
  if (!target) {
    return { ...DEFAULT_STUDENT_PROFILE, excludedAllergens: [] };
  }

  let legacyName = "";
  try {
    legacyName = asTrimmedString(target.getItem(LEGACY_NAME_STORAGE_KEY));
  } catch {
    legacyName = "";
  }

  try {
    const raw = target.getItem(STUDENT_PROFILE_STORAGE_KEY);
    if (!raw) {
      return normalizeProfile(null, legacyName);
    }
    const parsed: unknown = JSON.parse(raw);
    return normalizeProfile(parsed, legacyName);
  } catch {
    return normalizeProfile(null, legacyName);
  }
}

export function saveStudentProfile(
  profile: StudentProfile,
  storage?: StorageLike | null
): StudentProfile {
  const normalized = normalizeProfile(profile);
  const target = resolveStorage(storage);
  if (!target) {
    return normalized;
  }

  try {
    target.setItem(STUDENT_PROFILE_STORAGE_KEY, JSON.stringify(normalized));
    if (normalized.name) {
      target.setItem(LEGACY_NAME_STORAGE_KEY, normalized.name);
    }
  } catch {
    // Ignore storage quota or private-mode errors
  }

  return normalized;
}

export function clearStudentProfile(
  storage?: StorageLike | null
): StudentProfile {
  const target = resolveStorage(storage);
  if (target) {
    try {
      if (typeof target.removeItem === "function") {
        target.removeItem(STUDENT_PROFILE_STORAGE_KEY);
      } else {
        target.setItem(STUDENT_PROFILE_STORAGE_KEY, "");
      }
    } catch {
      // Ignore private-mode errors
    }
  }
  return { ...DEFAULT_STUDENT_PROFILE, excludedAllergens: [] };
}

export function isProfileFilled(profile: StudentProfile): boolean {
  return Boolean(
    profile.name.trim() || profile.phone.trim() || profile.group.trim()
  );
}

export function getProfileInitials(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter((p) => p.length > 0);
  if (parts.length === 0) return "";
  return parts
    .slice(0, 2)
    .map((word) => word.charAt(0).toUpperCase())
    .join("");
}

function getDishMaxQuantity(dish: MenuItem): number {
  if (dish.available === false) return 0;
  if (dish.isMadeToOrder) return 20;
  if (typeof dish.stockCount === "number") {
    return Math.max(0, Math.min(20, Math.floor(dish.stockCount)));
  }
  return 20;
}

function getCartKey(
  dishId: string,
  optionLabel?: string,
  customDrink?: CustomDrinkOrderData
): string {
  const base = optionLabel ? `${dishId}::${optionLabel}` : dishId;
  return customDrink ? `${base}::custom::${getCustomDrinkKey(customDrink)}` : base;
}

export function serializeCart(
  entries: ReadonlyArray<CartLikeEntry>
): StoredCartItem[] {
  const out: StoredCartItem[] = [];
  for (const entry of entries) {
    if (!entry?.dish?.id || entry.quantity <= 0) continue;
    out.push({
      dishId: entry.dish.id,
      quantity: Math.floor(entry.quantity),
      ...(entry.option?.label ? { optionLabel: entry.option.label } : {}),
      ...(entry.customDrink ? { customDrink: entry.customDrink } : {}),
    });
  }
  return out;
}

export function saveCart(
  entries: ReadonlyArray<CartLikeEntry>,
  storage?: StorageLike | null
): void {
  const target = resolveStorage(storage);
  if (!target) return;

  const serialized = serializeCart(entries);
  try {
    if (serialized.length === 0) {
      if (typeof target.removeItem === "function") {
        target.removeItem(CART_STORAGE_KEY);
      } else {
        target.setItem(CART_STORAGE_KEY, "[]");
      }
    } else {
      target.setItem(CART_STORAGE_KEY, JSON.stringify(serialized));
    }
  } catch {
    // Ignore storage quota or private-mode errors
  }
}

export function hydrateCart(
  menuItems: ReadonlyArray<MenuItem>,
  storage?: StorageLike | null
): CartLikeEntry[] {
  const target = resolveStorage(storage);
  if (!target) return [];

  let parsed: unknown;
  try {
    const raw = target.getItem(CART_STORAGE_KEY);
    if (!raw) return [];
    parsed = JSON.parse(raw);
  } catch {
    return [];
  }

  if (!Array.isArray(parsed)) return [];

  const menuById = new Map<string, MenuItem>();
  for (const item of menuItems) {
    menuById.set(item.id, item);
  }

  const result: CartLikeEntry[] = [];
  const indexByKey = new Map<string, number>();
  const usedByDish = new Map<string, number>();

  for (const rawItem of parsed) {
    if (!rawItem || typeof rawItem !== "object") continue;
    const rec = rawItem as Record<string, unknown>;
    const dishId = typeof rec.dishId === "string" ? rec.dishId : "";
    const qtyRaw = typeof rec.quantity === "number" ? Math.floor(rec.quantity) : 0;
    if (!dishId || qtyRaw <= 0) continue;

    const dish = menuById.get(dishId);
    if (!dish) continue;

    const maxTotal = getDishMaxQuantity(dish);
    if (maxTotal <= 0) continue;

    const currentDishTotal = usedByDish.get(dish.id) ?? 0;
    const roomLeft = Math.max(0, maxTotal - currentDishTotal);
    if (roomLeft <= 0) continue;

    const addQty = Math.min(qtyRaw, roomLeft);
    const optionLabel =
      typeof rec.optionLabel === "string" ? rec.optionLabel : undefined;
    const resolvedOption =
      (optionLabel
        ? dish.options?.find((o) => o.label === optionLabel)
        : undefined) ?? getDefaultMenuOption(dish);
    const customDrink =
      rec.customDrink && typeof rec.customDrink === "object"
        ? (rec.customDrink as CustomDrinkOrderData)
        : undefined;
    const key = getCartKey(dish.id, resolvedOption?.label, customDrink);
    const existingIdx = indexByKey.get(key);

    if (existingIdx !== undefined) {
      const existing = result[existingIdx];
      if (existing) {
        existing.quantity += addQty;
      }
    } else {
      indexByKey.set(key, result.length);
      result.push({
        dish,
        quantity: addQty,
        ...(resolvedOption ? { option: resolvedOption } : {}),
        ...(customDrink ? { customDrink } : {}),
      });
    }
    usedByDish.set(dish.id, currentDishTotal + addQty);
  }

  return result;
}

export function syncCartWithMenu(
  entries: ReadonlyArray<CartLikeEntry>,
  menuItems: ReadonlyArray<MenuItem>
): CartLikeEntry[] {
  const menuById = new Map<string, MenuItem>();
  for (const item of menuItems) {
    menuById.set(item.id, item);
  }

  const result: CartLikeEntry[] = [];
  const indexByKey = new Map<string, number>();
  const usedByDish = new Map<string, number>();

  for (const entry of entries) {
    if (!entry?.dish?.id || entry.quantity <= 0) continue;
    const freshDish = menuById.get(entry.dish.id);
    if (!freshDish) continue;

    const maxTotal = getDishMaxQuantity(freshDish);
    if (maxTotal <= 0) continue;

    const currentDishTotal = usedByDish.get(freshDish.id) ?? 0;
    const roomLeft = Math.max(0, maxTotal - currentDishTotal);
    if (roomLeft <= 0) continue;

    const clampedQty = Math.min(Math.floor(entry.quantity), roomLeft);
    const resolvedOption =
      (entry.option?.label
        ? freshDish.options?.find((o) => o.label === entry.option?.label)
        : undefined) ?? getDefaultMenuOption(freshDish);
    const key = getCartKey(
      freshDish.id,
      resolvedOption?.label,
      entry.customDrink
    );
    const existingIdx = indexByKey.get(key);

    if (existingIdx !== undefined) {
      const existing = result[existingIdx];
      if (existing) {
        existing.quantity += clampedQty;
      }
    } else {
      indexByKey.set(key, result.length);
      result.push({
        dish: freshDish,
        quantity: clampedQty,
        ...(resolvedOption ? { option: resolvedOption } : {}),
        ...(entry.customDrink ? { customDrink: entry.customDrink } : {}),
      });
    }
    usedByDish.set(freshDish.id, currentDishTotal + clampedQty);
  }

  return result;
}

function isFoodDish(item: MenuItem): boolean {
  return (
    item.venue === "CANTEEN" && item.category === "Пісірмелер & Сэндвичтер"
  );
}

function isDrinkOrDessertDish(item: MenuItem): boolean {
  return (
    item.venue === "URBO coffee" ||
    item.venue === "WeDrink" ||
    item.venue === "YoGood" ||
    item.category === "Сусындар & Снэктер"
  );
}

export function getCartUpsellSuggestions(
  cart: ReadonlyArray<CartLikeEntry>,
  menuItems: ReadonlyArray<MenuItem>,
  excludedAllergens: ReadonlyArray<AllergenKey> = [],
  limit = 4
): MenuItem[] {
  if (limit <= 0) return [];

  const inCartIds = new Set(cart.map((e) => e.dish.id));
  const hasFood = cart.some((e) => isFoodDish(e.dish));
  const hasDrinkOrDessert = cart.some((e) => isDrinkOrDessertDish(e.dish));
  const nowMs = Date.now();

  const candidates = menuItems.filter((item) => {
    if (inCartIds.has(item.id)) return false;
    if (getDishMaxQuantity(item) <= 0) return false;
    for (const allergenKey of excludedAllergens) {
      const rule = ALLERGEN_FILTER_RULES.find((r) => r.key === allergenKey);
      if (rule && item.allergens.some((a) => rule.pattern.test(a))) {
        return false;
      }
    }
    return true;
  });

  const prioritizeMatch = (item: MenuItem): number => {
    if (hasFood && !hasDrinkOrDessert) {
      return isDrinkOrDessertDish(item) ? 1 : 0;
    }
    if (!hasFood && hasDrinkOrDessert) {
      return isFoodDish(item) ? 1 : 0;
    }
    const price = getEffectiveDishPrice(item, nowMs).price;
    return (item.dailyDiscountPercent ?? 0) > 0 || price <= 850 ? 1 : 0;
  };

  const sorted = [...candidates].sort((a, b) => {
    const priorityDiff = prioritizeMatch(b) - prioritizeMatch(a);
    if (priorityDiff !== 0) return priorityDiff;

    const priceA = getEffectiveDishPrice(a, nowMs);
    const priceB = getEffectiveDishPrice(b, nowMs);
    const discountDiff =
      (b.dailyDiscountPercent ?? 0) - (a.dailyDiscountPercent ?? 0);
    if (discountDiff !== 0) return discountDiff;

    const ratingDiff = (b.rating?.avg ?? 0) - (a.rating?.avg ?? 0);
    if (ratingDiff !== 0) return ratingDiff;

    return priceA.price - priceB.price;
  });

  // First pick diverse venues within top-priority matches, then fill up to limit in sorted order
  const picked: MenuItem[] = [];
  const pickedIds = new Set<string>();
  const seenVenues = new Set<string>();

  for (const item of sorted) {
    if (picked.length >= limit) break;
    if (prioritizeMatch(item) === 0) break;
    if (!seenVenues.has(item.venue)) {
      picked.push(item);
      pickedIds.add(item.id);
      seenVenues.add(item.venue);
    }
  }

  for (const item of sorted) {
    if (picked.length >= limit) break;
    if (!pickedIds.has(item.id)) {
      picked.push(item);
      pickedIds.add(item.id);
    }
  }

  return picked;
}
