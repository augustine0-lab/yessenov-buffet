export type DrinkBaseId =
  | "coffee_latte"
  | "boba_milk_tea"
  | "fruit_tea"
  | "yogurt_smoothie";

export type DrinkMilkId = "classic" | "oat" | "almond" | "lactose_free";
export type DrinkSyrupId = "none" | "caramel" | "vanilla" | "berry" | "mango";
export type DrinkToppingId =
  | "tapioca"
  | "cheese_foam"
  | "strawberry_bits"
  | "oreo_crumb";
export type DrinkIceLevel = "normal" | "less" | "hot";
export type DrinkSweetness = 50 | 75 | 100;

export interface DrinkBaseOption {
  id: DrinkBaseId;
  dishId: string;
  venue: "URBO coffee" | "WeDrink" | "YoGood";
  label: string;
  defaultName: string;
  liquidBottom: string;
  liquidTop: string;
  baseCalories: number;
  supportsHot: boolean;
}

export interface DrinkMilkOption {
  id: DrinkMilkId;
  label: string;
  extraPrice: number;
  calories: number;
  tint: string;
}

export interface DrinkSyrupOption {
  id: DrinkSyrupId;
  label: string;
  extraPrice: number;
  calories: number;
  color: string;
}

export interface DrinkToppingOption {
  id: DrinkToppingId;
  label: string;
  extraPrice: number;
  calories: number;
}

export interface CustomDrinkInput {
  baseId: DrinkBaseId;
  milkId: DrinkMilkId;
  syrupId: DrinkSyrupId;
  toppingIds: DrinkToppingId[];
  iceLevel: DrinkIceLevel;
  sweetness: DrinkSweetness;
  customName: string;
}

export interface CustomDrinkOrderData extends CustomDrinkInput {
  recipeSummary: string;
  extraPrice: number;
  totalCalories: number;
}

export const DRINK_BASES: ReadonlyArray<DrinkBaseOption> = [
  {
    id: "coffee_latte",
    dishId: "urbo-latte",
    venue: "URBO coffee",
    label: "Латте базасы",
    defaultName: "Авторлық Латте",
    liquidBottom: "#6F432A",
    liquidTop: "#D9B38C",
    baseCalories: 160,
    supportsHot: true,
  },
  {
    id: "boba_milk_tea",
    dishId: "wedrink-boba-milk-tea",
    venue: "WeDrink",
    label: "Боба сүтті шай",
    defaultName: "Боба Микс",
    liquidBottom: "#9A663F",
    liquidTop: "#E7CFAF",
    baseCalories: 260,
    supportsHot: false,
  },
  {
    id: "fruit_tea",
    dishId: "wedrink-super-fruit-tea",
    venue: "WeDrink",
    label: "Супер жеміс шайы",
    defaultName: "Тропик Фреш",
    liquidBottom: "#DC2626",
    liquidTop: "#FCA5A5",
    baseCalories: 150,
    supportsHot: false,
  },
  {
    id: "yogurt_smoothie",
    dishId: "yogood-yogurt-strawberry",
    venue: "YoGood",
    label: "Табиғи йогурт",
    defaultName: "Йогурт Смузи",
    liquidBottom: "#E11D48",
    liquidTop: "#FBCFE8",
    baseCalories: 220,
    supportsHot: false,
  },
];

export const DRINK_MILKS: ReadonlyArray<DrinkMilkOption> = [
  {
    id: "classic",
    label: "Классикалық сүт",
    extraPrice: 0,
    calories: 0,
    tint: "#FAF5EC",
  },
  {
    id: "oat",
    label: "Сұлы сүті",
    extraPrice: 200,
    calories: 30,
    tint: "#EFE1C8",
  },
  {
    id: "almond",
    label: "Бадам сүті",
    extraPrice: 200,
    calories: 15,
    tint: "#F4EBD9",
  },
  {
    id: "lactose_free",
    label: "Лактозасыз сүт",
    extraPrice: 150,
    calories: 0,
    tint: "#FFFDF8",
  },
];

export const DRINK_SYRUPS: ReadonlyArray<DrinkSyrupOption> = [
  {
    id: "none",
    label: "Сиропсыз",
    extraPrice: 0,
    calories: 0,
    color: "transparent",
  },
  {
    id: "caramel",
    label: "Карамель",
    extraPrice: 150,
    calories: 55,
    color: "#C97A2B",
  },
  {
    id: "vanilla",
    label: "Ваниль",
    extraPrice: 150,
    calories: 45,
    color: "#E9CE8A",
  },
  {
    id: "berry",
    label: "Жидек",
    extraPrice: 150,
    calories: 50,
    color: "#D9466F",
  },
  {
    id: "mango",
    label: "Манго",
    extraPrice: 150,
    calories: 50,
    color: "#F59E0B",
  },
];

export const DRINK_TOPPINGS: ReadonlyArray<DrinkToppingOption> = [
  {
    id: "tapioca",
    label: "Тапиока інжуі",
    extraPrice: 200,
    calories: 80,
  },
  {
    id: "cheese_foam",
    label: "Ірімшік көбігі",
    extraPrice: 200,
    calories: 90,
  },
  {
    id: "strawberry_bits",
    label: "Құлпынай бөліктері",
    extraPrice: 180,
    calories: 25,
  },
  {
    id: "oreo_crumb",
    label: "Oreo үгіндісі",
    extraPrice: 180,
    calories: 75,
  },
];

export const DRINK_ICE_OPTIONS: ReadonlyArray<{
  id: DrinkIceLevel;
  label: string;
}> = [
  { id: "normal", label: "Қалыпты мұз" },
  { id: "less", label: "Аз мұз" },
  { id: "hot", label: "Ыстық / Жылы" },
];

export const DRINK_SWEETNESS_OPTIONS: ReadonlyArray<DrinkSweetness> = [
  50, 75, 100,
];

export function getDrinkBaseById(
  id: string | undefined | null
): DrinkBaseOption | undefined {
  if (!id) return undefined;
  return DRINK_BASES.find((b) => b.id === id);
}

export function getDrinkMilkById(
  id: string | undefined | null
): DrinkMilkOption | undefined {
  if (!id) return undefined;
  return DRINK_MILKS.find((m) => m.id === id);
}

export function getDrinkSyrupById(
  id: string | undefined | null
): DrinkSyrupOption | undefined {
  if (!id) return undefined;
  return DRINK_SYRUPS.find((s) => s.id === id);
}

export function getDrinkToppingById(
  id: string | undefined | null
): DrinkToppingOption | undefined {
  if (!id) return undefined;
  return DRINK_TOPPINGS.find((item) => item.id === id);
}

export function getDrinkIceLabel(iceLevel: DrinkIceLevel): string {
  return (
    DRINK_ICE_OPTIONS.find((o) => o.id === iceLevel)?.label ?? "Қалыпты мұз"
  );
}

export function calculateCustomDrinkSpec(
  raw: unknown,
  baseDishPrice: number
):
  | { ok: true; data: CustomDrinkOrderData; totalPrice: number }
  | { ok: false; error: string } {
  if (!raw || typeof raw !== "object") {
    return { ok: false, error: "Авторлық сусын баптаулары қате." };
  }
  const obj = raw as Record<string, unknown>;

  const baseId =
    typeof obj.baseId === "string" ? (obj.baseId.trim() as DrinkBaseId) : null;
  const base = getDrinkBaseById(baseId);
  if (!base) {
    return { ok: false, error: "Сусын базасы табылмады." };
  }

  const milkId =
    typeof obj.milkId === "string"
      ? (obj.milkId.trim() as DrinkMilkId)
      : "classic";
  const milk = getDrinkMilkById(milkId);
  if (!milk) {
    return { ok: false, error: "Сүт түрі қате таңдалды." };
  }

  const syrupId =
    typeof obj.syrupId === "string"
      ? (obj.syrupId.trim() as DrinkSyrupId)
      : "none";
  const syrup = getDrinkSyrupById(syrupId);
  if (!syrup) {
    return { ok: false, error: "Сироп түрі қате таңдалды." };
  }

  const rawToppings = Array.isArray(obj.toppingIds) ? obj.toppingIds : [];
  const toppingIds: DrinkToppingId[] = [];
  const seenToppings = new Set<DrinkToppingId>();
  let toppingExtra = 0;
  let toppingKcal = 0;
  const toppingLabels: string[] = [];

  for (const rawTop of rawToppings) {
    if (typeof rawTop !== "string") {
      return { ok: false, error: "Топпинг түрі қате таңдалды." };
    }
    const found = getDrinkToppingById(rawTop.trim());
    if (!found) {
      return { ok: false, error: "Топпинг түрі қате таңдалды." };
    }
    if (!seenToppings.has(found.id) && toppingIds.length < 3) {
      seenToppings.add(found.id);
      toppingIds.push(found.id);
      toppingExtra += found.extraPrice;
      toppingKcal += found.calories;
      toppingLabels.push(found.label);
    }
  }

  const iceRaw =
    typeof obj.iceLevel === "string" ? obj.iceLevel.trim() : "normal";
  if (iceRaw !== "normal" && iceRaw !== "less" && iceRaw !== "hot") {
    return { ok: false, error: "Мұз деңгейі қате таңдалды." };
  }
  const iceLevel: DrinkIceLevel = iceRaw;

  const sweetRaw = obj.sweetness === undefined ? 75 : Number(obj.sweetness);
  if (sweetRaw !== 50 && sweetRaw !== 75 && sweetRaw !== 100) {
    return { ok: false, error: "Тәттілік деңгейі қате таңдалды." };
  }
  const sweetness: DrinkSweetness = sweetRaw;

  const rawCustomName =
    typeof obj.customName === "string"
      ? obj.customName.trim().replace(/\s+/g, " ")
      : "";
  const customName = rawCustomName.slice(0, 28);

  const extraPrice = milk.extraPrice + syrup.extraPrice + toppingExtra;
  const sweetnessExtraKcal = sweetness === 100 ? 25 : sweetness === 50 ? -15 : 0;
  const totalCalories = Math.max(
    40,
    base.baseCalories +
      milk.calories +
      syrup.calories +
      toppingKcal +
      sweetnessExtraKcal
  );

  const summaryParts: string[] = [];
  if (milk.id !== "classic") summaryParts.push(milk.label);
  if (syrup.id !== "none") summaryParts.push(syrup.label);
  if (toppingLabels.length > 0) summaryParts.push(...toppingLabels);
  summaryParts.push(getDrinkIceLabel(iceLevel));
  summaryParts.push(`${sweetness}%`);

  const safeBase = Number.isFinite(baseDishPrice)
    ? Math.max(0, Math.round(baseDishPrice))
    : 0;

  return {
    ok: true,
    data: {
      baseId: base.id,
      milkId: milk.id,
      syrupId: syrup.id,
      toppingIds,
      iceLevel,
      sweetness,
      customName,
      recipeSummary: summaryParts.join(" · "),
      extraPrice,
      totalCalories,
    },
    totalPrice: safeBase + extraPrice,
  };
}

export function getCustomDrinkKey(data: CustomDrinkOrderData): string {
  const tops = [...data.toppingIds].sort().join(",");
  return `${data.baseId}|${data.milkId}|${data.syrupId}|${tops}|${data.iceLevel}|${data.sweetness}|${data.customName}`;
}

export function getCustomDrinkRecipeText(
  data: Pick<
    CustomDrinkOrderData,
    "milkId" | "syrupId" | "toppingIds" | "iceLevel" | "sweetness"
  >,
  translate: (text: string) => string = (s) => s
): string {
  const parts: string[] = [];
  const milk = getDrinkMilkById(data.milkId);
  if (milk && milk.id !== "classic") parts.push(translate(milk.label));
  const syrup = getDrinkSyrupById(data.syrupId);
  if (syrup && syrup.id !== "none") parts.push(translate(syrup.label));
  for (const tid of data.toppingIds) {
    const top = getDrinkToppingById(tid);
    if (top) parts.push(translate(top.label));
  }
  parts.push(translate(getDrinkIceLabel(data.iceLevel)));
  parts.push(`${data.sweetness}%`);
  return parts.join(" · ");
}

export function pickRandomDrinkSpec(): CustomDrinkInput {
  const base =
    DRINK_BASES[Math.floor(Math.random() * DRINK_BASES.length)] ??
    DRINK_BASES[0]!;
  const milk =
    DRINK_MILKS[Math.floor(Math.random() * DRINK_MILKS.length)] ??
    DRINK_MILKS[0]!;
  const syrups = DRINK_SYRUPS.filter((s) => s.id !== "none");
  const syrup =
    syrups[Math.floor(Math.random() * syrups.length)] ?? syrups[0]!;
  const topA =
    DRINK_TOPPINGS[Math.floor(Math.random() * DRINK_TOPPINGS.length)] ??
    DRINK_TOPPINGS[0]!;
  const topB =
    DRINK_TOPPINGS[Math.floor(Math.random() * DRINK_TOPPINGS.length)] ??
    DRINK_TOPPINGS[1]!;
  const toppingIds =
    topA.id === topB.id ? [topA.id] : [topA.id, topB.id];
  const sweetness =
    DRINK_SWEETNESS_OPTIONS[
      Math.floor(Math.random() * DRINK_SWEETNESS_OPTIONS.length)
    ] ?? 75;
  const funNames = [
    "Сессия құтқарушы",
    "Ақтау самалы",
    "Матан антистресс",
    "Үзіліс драйвы",
    "Yessenov Special",
  ];
  const customName =
    funNames[Math.floor(Math.random() * funNames.length)] ?? base.defaultName;
  return {
    baseId: base.id,
    milkId: milk.id,
    syrupId: syrup.id,
    toppingIds,
    iceLevel: base.supportsHot ? "hot" : "normal",
    sweetness,
    customName,
  };
}
