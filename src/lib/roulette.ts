import {
  ALLERGEN_FILTER_RULES,
  getEffectiveDishPrice,
} from "../data/menu.ts";
import type { AllergenKey, MenuItem } from "../data/menu.ts";

export type RouletteMoodId =
  | "survive_math"
  | "caffeine_rush"
  | "sweet_dopamine"
  | "campus_hit";

export const ROULETTE_PROMO_CODE = "LUCKY5";
export const ROULETTE_BUDGETS: ReadonlyArray<number> = [600, 1000, 1500, 2500];

export const ROULETTE_MOODS: ReadonlyArray<{
  id: RouletteMoodId;
  label: string;
  hint: string;
}> = [
  {
    id: "survive_math",
    label: "Матаннан аман қалу",
    hint: "Тойымды тағам + қуат",
  },
  {
    id: "caffeine_rush",
    label: "Шұғыл кофеин",
    hint: "Дәрісте ұйықтамау үшін",
  },
  {
    id: "sweet_dopamine",
    label: "Тәтті дофамин",
    hint: "Көңіл күй көтеретін десерт",
  },
  {
    id: "campus_hit",
    label: "Кампус хиттері",
    hint: "Студенттердің сүйікті сеті",
  },
];

export interface RouletteSlice {
  id: string;
  title: string;
  subtitle: string;
  items: MenuItem[];
  totalPrice: number;
  color: string;
}

const SLICE_COLORS: ReadonlyArray<string> = [
  "#6B1D2F",
  "#181416",
  "#8E2941",
  "#3B2A30",
  "#A1354F",
  "#2B2226",
];

function isAllergenSafe(
  item: MenuItem,
  excludedAllergens: ReadonlyArray<AllergenKey>
): boolean {
  if (excludedAllergens.length === 0) return true;
  const hay = (item.allergens ?? []).join(" ");
  for (const key of excludedAllergens) {
    const rule = ALLERGEN_FILTER_RULES.find((r) => r.key === key);
    if (rule && rule.pattern.test(hay)) return false;
  }
  return true;
}

function getMoodScore(item: MenuItem, mood: RouletteMoodId): number {
  const cat = `${item.category} ${item.name} ${item.venue}`.toLowerCase();
  if (mood === "survive_math") {
    let score = item.nutrition.protein * 4 + Math.min(500, item.nutrition.calories) * 0.25;
    if (item.venue === "CANTEEN") score += 120;
    if (/самса|сэндвич|бургер|пирожки|сосиска/i.test(cat)) score += 90;
    return score;
  }
  if (mood === "caffeine_rush") {
    let score = 0;
    if (/кофе|капучино|латте|американо|эспрессо|раф|флэт|айс/i.test(cat)) {
      score += 220;
    }
    if (item.venue === "URBO coffee") score += 140;
    return score;
  }
  if (mood === "sweet_dopamine") {
    let score = 0;
    if (item.venue === "YoGood" || item.venue === "WeDrink") score += 130;
    if (/шоколад|йогурт|сандэ|бабл|смузи|милкшейк|круассан|снэк/i.test(cat)) {
      score += 180;
    }
    return score;
  }
  // campus_hit
  return 100 + (item.dailyDiscountPercent ? 40 : 0) + (item.rating?.avg ?? 4.5) * 15;
}

function isFoodItem(item: MenuItem): boolean {
  return (
    item.venue === "CANTEEN" &&
    item.id !== "canteen-cold-drinks" &&
    item.id !== "canteen-askhana-americano"
  );
}

export function buildRouletteWheelSlices(
  menuItems: ReadonlyArray<MenuItem>,
  budget: number,
  mood: RouletteMoodId,
  excludedAllergens: ReadonlyArray<AllergenKey> = []
): RouletteSlice[] {
  const safeBudget = Math.max(450, budget);
  const eligibleAll = menuItems.filter((item) => {
    if (item.available === false) return false;
    if (typeof item.stockCount === "number" && item.stockCount <= 0) return false;
    return isAllergenSafe(item, excludedAllergens);
  });

  const withinBudget = eligibleAll
    .filter((item) => getEffectiveDishPrice(item).price <= safeBudget)
    .sort((a, b) => getMoodScore(b, mood) - getMoodScore(a, mood));

  const fallbackPool =
    withinBudget.length > 0
      ? withinBudget
      : [...eligibleAll].sort(
          (a, b) =>
            getEffectiveDishPrice(a).price - getEffectiveDishPrice(b).price
        );

  const slices: RouletteSlice[] = [];
  const usedSignatures = new Set<string>();

  // Try food + drink pairs when budget >= 1000 and mood favors combos
  if (
    safeBudget >= 1000 &&
    (mood === "survive_math" || mood === "campus_hit")
  ) {
    const foods = withinBudget.filter(isFoodItem).slice(0, 6);
    const drinks = withinBudget
      .filter((item) => !isFoodItem(item))
      .slice(0, 8);
    for (const food of foods) {
      if (slices.length >= 3) break;
      const foodPrice = getEffectiveDishPrice(food).price;
      const matchingDrink = drinks.find((drink) => {
        const sig = `${food.id}+${drink.id}`;
        if (usedSignatures.has(sig)) return false;
        return foodPrice + getEffectiveDishPrice(drink).price <= safeBudget;
      });
      if (matchingDrink) {
        const totalPrice =
          foodPrice + getEffectiveDishPrice(matchingDrink).price;
        usedSignatures.add(`${food.id}+${matchingDrink.id}`);
        slices.push({
          id: `combo-${food.id}-${matchingDrink.id}`,
          title: `${food.name} + ${matchingDrink.name}`,
          subtitle: `${food.venue} + ${matchingDrink.venue}`,
          items: [food, matchingDrink],
          totalPrice,
          color: SLICE_COLORS[slices.length % SLICE_COLORS.length]!,
        });
      }
    }
  }

  for (const item of fallbackPool) {
    if (slices.length >= 6) break;
    if (usedSignatures.has(item.id)) continue;
    usedSignatures.add(item.id);
    const price = getEffectiveDishPrice(item).price;
    slices.push({
      id: `item-${item.id}`,
      title: item.name,
      subtitle: item.venue,
      items: [item],
      totalPrice: price,
      color: SLICE_COLORS[slices.length % SLICE_COLORS.length]!,
    });
  }

  // Ensure strictly 6 slices even on extreme custom filters
  let padIdx = 0;
  while (slices.length > 0 && slices.length < 6) {
    const base = slices[padIdx % slices.length]!;
    slices.push({
      ...base,
      id: `${base.id}-slot-${slices.length}`,
      color: SLICE_COLORS[slices.length % SLICE_COLORS.length]!,
    });
    padIdx += 1;
  }

  return slices.slice(0, 6);
}
