import {
  ALLERGEN_FILTER_RULES,
  calculateComboSavings,
  getEffectiveDishPrice,
} from "../data/menu.ts";
import type { AllergenKey, MenuItem, VenueName } from "../data/menu.ts";

export interface SwipeMatchResult {
  items: MenuItem[];
  totalPrice: number;
  totalCalories: number;
  compatibility: number;
  title: string;
  subtitle: string;
  comboDiscount: number;
}

const VENUE_ROUND_ROBIN: ReadonlyArray<VenueName> = [
  "CANTEEN",
  "URBO coffee",
  "WeDrink",
  "YoGood",
];

function isDishEligible(
  item: MenuItem,
  excludedAllergens: ReadonlyArray<AllergenKey>
): boolean {
  if (item.available === false) return false;
  if (!item.isMadeToOrder && typeof item.stockCount === "number" && item.stockCount <= 0) {
    return false;
  }
  return excludedAllergens.every((key) => {
    const rule = ALLERGEN_FILTER_RULES.find((r) => r.key === key);
    return !rule || !item.allergens.some((a) => rule.pattern.test(a));
  });
}

export function buildSwipeDeck(
  items: ReadonlyArray<MenuItem>,
  excludedAllergens: ReadonlyArray<AllergenKey> = [],
  count = 10
): MenuItem[] {
  const safeItems = items.filter((item) => isDishEligible(item, excludedAllergens));
  const pool = safeItems.length > 0 ? safeItems : items.filter((i) => i.available !== false);

  const buckets = new Map<VenueName, MenuItem[]>();
  for (const venue of VENUE_ROUND_ROBIN) {
    buckets.set(venue, []);
  }
  for (const item of pool) {
    const list = buckets.get(item.venue);
    if (list) list.push(item);
  }

  const deck: MenuItem[] = [];
  const cursors = new Map<VenueName, number>();
  let progress = true;
  while (deck.length < count && progress) {
    progress = false;
    for (const venue of VENUE_ROUND_ROBIN) {
      if (deck.length >= count) break;
      const list = buckets.get(venue) ?? [];
      const idx = cursors.get(venue) ?? 0;
      const candidate = list[idx];
      if (candidate) {
        deck.push(candidate);
        cursors.set(venue, idx + 1);
        progress = true;
      }
    }
  }

  return deck;
}

export function buildSwipeMatchResult(
  liked: ReadonlyArray<MenuItem>,
  superLiked: ReadonlyArray<MenuItem>,
  fallbackDeck: ReadonlyArray<MenuItem> = []
): SwipeMatchResult {
  const picked: MenuItem[] = [];
  const seen = new Set<string>();

  const pushUnique = (item?: MenuItem) => {
    if (!item || seen.has(item.id)) return;
    seen.add(item.id);
    picked.push(item);
  };

  for (const item of superLiked.slice(0, 2)) {
    pushUnique(item);
  }

  const savoryCandidate =
    liked.find((i) => i.venue === "CANTEEN") ??
    fallbackDeck.find((i) => i.venue === "CANTEEN");
  if (picked.length < 3) pushUnique(savoryCandidate);

  const drinkCandidate =
    liked.find((i) => i.venue !== "CANTEEN") ??
    fallbackDeck.find((i) => i.venue !== "CANTEEN");
  if (picked.length < 3) pushUnique(drinkCandidate);

  for (const item of [...liked, ...fallbackDeck]) {
    if (picked.length >= 3) break;
    pushUnique(item);
  }

  const nowMs = Date.now();
  const subtotal = picked.reduce(
    (sum, item) => sum + getEffectiveDishPrice(item, nowMs).price,
    0
  );
  const combo = calculateComboSavings(
    picked.map((item) => ({ dishId: item.id, quantity: 1 }))
  );
  const totalPrice = Math.max(0, subtotal - combo.discount);
  const totalCalories = picked.reduce(
    (sum, item) => sum + item.nutrition.calories,
    0
  );

  const compatibility =
    superLiked.length > 0
      ? Math.min(99, 95 + Math.min(4, liked.length + superLiked.length))
      : liked.length > 0
        ? Math.min(97, 92 + Math.min(5, liked.length))
        : 93;

  const title =
    superLiked.length > 0
      ? "Суперлайк мэтч!"
      : liked.length > 0
        ? "Сіздің идеалды себетіңіз!"
        : "Юсиктің фирмалық ұсынысы!";

  const subtitle =
    combo.discount > 0
      ? "Тамаша үйлесім — студенттік комбо жеңілдігі бірге есептелді"
      : "Бір рет басу арқылы себетке қосып, үзілісте кезексіз алыңыз";

  return {
    items: picked,
    totalPrice,
    totalCalories,
    compatibility,
    title,
    subtitle,
    comboDiscount: combo.discount,
  };
}
