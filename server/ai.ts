import express from "express";
import { GoogleGenAI, ThinkingLevel, Type } from "@google/genai";
import {
  ALLERGEN_FILTER_RULES,
  STUDENT_COMBOS,
  calculateComboSavings,
  getDefaultMenuOption,
  getEffectiveDishPrice,
} from "../src/data/menu.ts";
import type {
  AllergenKey,
  DishAnalysisResult,
  MealGoal,
  MealPlanItem,
  MealPlanResponse,
  MealPlanSuggestion,
  MenuItem,
  MenuOption,
  VenueName,
} from "../src/data/menu.ts";
import type { BuffetStore } from "./store.ts";

const ALLOWED_MIME_TYPES = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
]);

function getGeminiModels(): string[] {
  return [
    ...(process.env.GEMINI_MODEL ? [process.env.GEMINI_MODEL] : []),
    "gemini-4-hydrogen",
    "gemini-2.5-flash",
    "gemini-2.0-flash",
  ];
}

function isModelMissingError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return /\b404\b|not found|not supported|is not available|unknown model/i.test(
    msg
  );
}

function friendlyAiError(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err);
  if (/API key|API_KEY|\b401\b|\b403\b|permission|PERMISSION_DENIED/i.test(msg)) {
    return "Gemini API кілті жарамсыз немесе рұқсат жоқ. Кілтті тексеріңіз (aistudio.google.com/apikey).";
  }
  if (/\b429\b|quota|RESOURCE_EXHAUSTED|rate/i.test(msg)) {
    return "Gemini сұраныс лимиті уақытша аяқталды. Бір минуттан кейін қайталаңыз.";
  }
  return `Тағамды анықтау мүмкін болмады: ${msg.slice(0, 200)}`;
}

function getAiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
}

function extractJsonText(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.startsWith("```")) {
    return trimmed
      .replace(/^```(?:json)?\s*/i, "")
      .replace(/\s*```$/, "")
      .trim();
  }
  return trimmed;
}

export function createAiRouter(store: BuffetStore): express.Router {
  const router = express.Router();

  router.get("/api/ai-status", (_req, res) => {
    res.json({ configured: Boolean(process.env.GEMINI_API_KEY) });
  });

  // -------- AI Dish Photo Analysis (Gemini Vision) --------
  router.post("/api/analyze-dish", async (req, res) => {
    try {
      const { imageBase64, mimeType } = req.body ?? {};

      if (typeof imageBase64 !== "string" || imageBase64.length === 0) {
        res.status(400).json({ error: "Тағам фотосы жіберілмеді." });
        return;
      }

      let detectedMime = "image/jpeg";
      const dataUrlMatch = /^data:(image\/[a-zA-Z0-9.+-]+);base64,/.exec(
        imageBase64
      );
      if (dataUrlMatch?.[1]) {
        detectedMime = dataUrlMatch[1].toLowerCase();
      } else if (typeof mimeType === "string" && mimeType.trim()) {
        detectedMime = mimeType.trim().toLowerCase();
      }
      if (detectedMime === "image/jpg") {
        detectedMime = "image/jpeg";
      }
      const normalizedMime = ALLOWED_MIME_TYPES.has(detectedMime)
        ? detectedMime
        : "image/jpeg";

      const commaIdx = imageBase64.indexOf(",");
      const cleanBase64 =
        commaIdx >= 0
          ? imageBase64.slice(commaIdx + 1).trim()
          : imageBase64.trim();

      if (!cleanBase64 || cleanBase64.length > 9_000_000) {
        res.status(400).json({ error: "Сурет көлемі тым үлкен (ең көбі 6 МБ)." });
        return;
      }

      const ai = getAiClient();
      const sampleId =
        typeof req.body?.sampleDishId === "string"
          ? req.body.sampleDishId
          : "";
      const sampleDish = !ai && sampleId ? store.getMenuItem(sampleId) : null;
      if (!ai && sampleDish) {
        const priced = getEffectiveDishPrice(sampleDish);
        const demo: DishAnalysisResult = {
          isFromMenu: true,
          matchedDish: sampleDish,
          suggestedAlternative: null,
          confidence: 96,
          detectedName: sampleDish.name,
          cookingMethod: "Демо-режим: өнім мәзір деректерінен алынды",
          dietaryTags: [],
          estimatedIngredients: sampleDish.ingredients,
          estimatedAllergens: sampleDish.allergens,
          estimatedNutrition: sampleDish.nutrition,
          estimatedWeight: sampleDish.weight,
          estimatedPriceNote: `${priced.price.toLocaleString("ru-RU")} ₸`,
          culinaryNote:
            "Бұл демо-нәтиже: Gemini кілті қосылмаған, сондықтан үлгі сурет мәзір деректерімен салыстырылды.",
        };
        res.json(demo);
        return;
      }
      if (!ai) {
        res.status(503).json({
          error:
            "Серверде Gemini API кілті бапталмаған. Жоба папкасындағы .env.local файлына GEMINI_API_KEY=... жазып, серверді қайта іске қосыңыз.",
        });
        return;
      }

      const currentMenu = store.listMenu();
      const menuById = new Map(currentMenu.map((m) => [m.id, m]));
      const menuCatalogSummary = currentMenu.map((item) => ({
        id: item.id,
        venue: item.venue,
        name: item.name,
        category: item.category,
        price: item.price,
        weight: item.weight,
        calories: item.nutrition.calories,
        ingredients: item.ingredients,
        visualKeywords: item.visualKeywords,
      }));

      const prompt = `Сіз Yessenov University 2-қабатындағы CANTEEN буфеті, URBO Coffee кофеханасы, YoGood балмұздақ-йогурт бөлімі және 3-қабаттағы WeDrink бұрышының жасанды интеллект (ЖИ) нутрициологиялық сарапшысысыз.
Ескерту: Бұл бөлімдерде ыстық мейрамхана тағамдары жоқ — негізінен пісірмелер (самса, круассан, бәліш), сэндвичтер, кофе, бабл-ти, жеміс шайлары, балмұздақ, сандэ, йогурт және жеңіл тіскебасарлар сатылады.

Төменде 2-қабат мәзірі берілген:
${JSON.stringify(menuCatalogSummary, null, 2)}

Суретті мұқият талдап, келесі ережелерді орындаңыз:
1. Егер суреттегі тағам немесе сусын біздің мәзірдегі өнімдердің біріне ұқсаса немесе сәйкес келсе, isFromMenu = true, matchedMenuId өрісіне сол өнімнің нақты id мәнін жазыңыз.
2. Егер суреттегі тағам мәзірде жоқ басқа өнім болса (мыс: басқа бәліш, пицца тілімі, салат, шоколад, кола, жеміс), isFromMenu = false, matchedMenuId = "" деп қойып, суреттегі тағамды дәл анықтап, оның құрамын (estimatedIngredients), аллергендерін (estimatedAllergens), калориясын, ақуыз/май/көмірсу мөлшерін, салмағын және біздің 2-қабат мәзірінен ең жақын баламаның id-ін (closestMenuId) көрсетіңіз.
3. Егер суретте мүлдем тағам немесе сусын болмаса (бос үстел, адам, ғимарат), detectedName өрісінде "Тағам анықталмады" деп көрсетіп, калорияны 0 қылыңыз.
4. Барлық мәтіндер тек табиғи, сауатты қазақ тілінде болсын.`;

      let rawText: string | undefined;
      let lastError: unknown;
      const models = getGeminiModels();
      outer: for (const model of models) {
        for (let attempt = 0; attempt < 3; attempt++) {
          try {
            const response = await ai.models.generateContent({
              model,
              contents: {
                parts: [
                  {
                    inlineData: {
                      mimeType: normalizedMime,
                      data: cleanBase64,
                    },
                  },
                  { text: prompt },
                ],
              },
              config: {
                ...(/^gemini-(3|4)/.test(model)
                  ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
                  : {}),
                responseMimeType: "application/json",
                responseSchema: {
                  type: Type.OBJECT,
                  properties: {
                    isFromMenu: {
                      type: Type.BOOLEAN,
                      description:
                        "True if the photo matches one of the items in the 2nd-floor catalog.",
                    },
                    matchedMenuId: {
                      type: Type.STRING,
                      description:
                        "Exact id of matched item or empty string if not in catalog.",
                    },
                    closestMenuId: {
                      type: Type.STRING,
                      description:
                        "Closest catalog item id as an alternative if not in catalog.",
                    },
                    confidence: {
                      type: Type.INTEGER,
                      description: "Confidence percentage from 0 to 100.",
                    },
                    detectedName: {
                      type: Type.STRING,
                      description: "Name of the food or drink in Kazakh.",
                    },
                    cookingMethod: {
                      type: Type.STRING,
                      description: "Preparation or serving style in Kazakh.",
                    },
                    dietaryTags: {
                      type: Type.ARRAY,
                      items: { type: Type.STRING },
                      description: "2-3 short tags in Kazakh.",
                    },
                    estimatedIngredients: {
                      type: Type.ARRAY,
                      items: { type: Type.STRING },
                      description: "Ingredients list in Kazakh.",
                    },
                    estimatedAllergens: {
                      type: Type.ARRAY,
                      items: { type: Type.STRING },
                      description:
                        "Allergens in Kazakh (empty array if none).",
                    },
                    estimatedWeight: {
                      type: Type.STRING,
                      description:
                        "Portion weight/volume (e.g. '140 г' or '300 мл').",
                    },
                    calories: {
                      type: Type.INTEGER,
                      description: "Calories in kcal.",
                    },
                    protein: {
                      type: Type.INTEGER,
                      description: "Protein in grams.",
                    },
                    fat: {
                      type: Type.INTEGER,
                      description: "Fat in grams.",
                    },
                    carbs: {
                      type: Type.INTEGER,
                      description: "Carbohydrates in grams.",
                    },
                    culinaryNote: {
                      type: Type.STRING,
                      description:
                        "Short helpful nutritional/freshness note in Kazakh.",
                    },
                  },
                  required: [
                    "isFromMenu",
                    "matchedMenuId",
                    "closestMenuId",
                    "confidence",
                    "detectedName",
                    "cookingMethod",
                    "dietaryTags",
                    "estimatedIngredients",
                    "estimatedAllergens",
                    "estimatedWeight",
                    "calories",
                    "protein",
                    "fat",
                    "carbs",
                    "culinaryNote",
                  ],
                },
              },
            });
            rawText = response.text;
            if (rawText) break outer;
          } catch (err) {
            lastError = err;
            if (isModelMissingError(err)) continue outer;
            if (attempt < 2) {
              await new Promise((r) => setTimeout(r, 600 * (attempt + 1)));
            }
          }
        }
      }

      if (!rawText) {
        if (lastError) throw lastError;
        res
          .status(502)
          .json({ error: "Тағамды тану кезінде бос жауап алынды." });
        return;
      }

      const parsed = JSON.parse(extractJsonText(rawText)) as {
        isFromMenu: boolean;
        matchedMenuId: string;
        closestMenuId: string;
        confidence: number;
        detectedName: string;
        cookingMethod: string;
        dietaryTags: string[];
        estimatedIngredients: string[];
        estimatedAllergens: string[];
        estimatedWeight: string;
        calories: number;
        protein: number;
        fat: number;
        carbs: number;
        culinaryNote: string;
      };

      const matchedDish =
        parsed.isFromMenu && parsed.matchedMenuId
          ? menuById.get(parsed.matchedMenuId) ?? null
          : null;

      const suggestedAlternative =
        !matchedDish && parsed.closestMenuId
          ? menuById.get(parsed.closestMenuId) ?? null
          : null;

      const effectiveMatch = matchedDish
        ? getEffectiveDishPrice(matchedDish)
        : null;

      const result: DishAnalysisResult = {
        isFromMenu: Boolean(matchedDish),
        matchedDish,
        suggestedAlternative,
        confidence: Math.max(
          0,
          Math.min(100, Number(parsed.confidence) || 85)
        ),
        detectedName: matchedDish ? matchedDish.name : parsed.detectedName,
        cookingMethod: parsed.cookingMethod || "Буфеттік / Кофехана өнімі",
        dietaryTags: Array.isArray(parsed.dietaryTags)
          ? parsed.dietaryTags.slice(0, 3)
          : [],
        estimatedIngredients: matchedDish
          ? matchedDish.ingredients
          : parsed.estimatedIngredients || [],
        estimatedAllergens: matchedDish
          ? matchedDish.allergens
          : parsed.estimatedAllergens ?? [],
        estimatedNutrition: matchedDish
          ? matchedDish.nutrition
          : {
              calories: Math.max(0, Number(parsed.calories) || 0),
              protein: Math.max(0, Number(parsed.protein) || 0),
              fat: Math.max(0, Number(parsed.fat) || 0),
              carbs: Math.max(0, Number(parsed.carbs) || 0),
            },
        estimatedWeight: matchedDish
          ? matchedDish.weight
          : parsed.estimatedWeight || "—",
        estimatedPriceNote:
          matchedDish && effectiveMatch
            ? `${effectiveMatch.price.toLocaleString("ru-RU")} ₸`
            : "2-қабат мәзірінде жоқ",
        culinaryNote: parsed.culinaryNote,
      };

      res.json(result);
    } catch (error) {
      console.error("Dish analysis error:", error);
      const message =
        error instanceof Error
          ? error.message
          : "Суретті талдау кезінде сервер қатесі орын алды.";
      res.status(500).json({
        error: error instanceof Error ? friendlyAiError(error) : message,
      });
    }
  });

  // -------- AI / Smart Meal Planner (Budget + Nutrition) --------
  router.post("/api/meal-planner", async (req, res) => {
    const {
      budget,
      goal,
      excludeAllergens,
      venue,
      maxCalories,
      note,
      lang,
    } = req.body ?? {};

    const numericBudget = Number(budget);
    if (
      !Number.isFinite(numericBudget) ||
      numericBudget < 250 ||
      numericBudget > 20000
    ) {
      res.status(400).json({
        error: "Бюджет 250–20 000 ₸ аралығында болуы керек.",
      });
      return;
    }

    const validGoals: MealGoal[] = [
      "filling",
      "protein",
      "light",
      "coffee_break",
      "sweet",
    ];
    const validGoal: MealGoal = validGoals.includes(goal) ? goal : "filling";
    const uiLang: "kk" | "ru" = lang === "ru" ? "ru" : "kk";
    const excludeKeys: AllergenKey[] = Array.isArray(excludeAllergens)
      ? excludeAllergens.filter((k): k is AllergenKey =>
          ALLERGEN_FILTER_RULES.some((r) => r.key === k)
        )
      : [];
    const venueFilter =
      venue === "CANTEEN" ||
      venue === "URBO coffee" ||
      venue === "YoGood" ||
      venue === "WeDrink"
        ? (venue as VenueName)
        : null;
    const calorieCap =
      maxCalories !== undefined &&
      maxCalories !== null &&
      maxCalories !== "" &&
      Number.isFinite(Number(maxCalories)) &&
      Number(maxCalories) > 0
        ? Math.round(Number(maxCalories))
        : null;
    const noteText =
      typeof note === "string" ? note.trim().toLowerCase() : "";

    const nowMs = Date.now();
    const availableItems = store.listMenu().filter((item) => {
      if (item.available === false) return false;
      if (
        !item.isMadeToOrder &&
        typeof item.stockCount === "number" &&
        item.stockCount <= 0
      ) {
        return false;
      }
      if (venueFilter && item.venue !== venueFilter) return false;
      for (const key of excludeKeys) {
        const rule = ALLERGEN_FILTER_RULES.find((r) => r.key === key);
        if (rule && item.allergens.some((a) => rule.pattern.test(a))) {
          return false;
        }
      }
      return true;
    });

    if (availableItems.length === 0) {
      res.json({ source: "smart", suggestions: [] } satisfies MealPlanResponse);
      return;
    }

    const availableById = new Map(availableItems.map((i) => [i.id, i]));

    function buildSuggestion(
      id: string,
      title: string,
      rationale: string,
      rawItems: Array<{
        dishId: string;
        optionLabel?: string;
        quantity: number;
      }>
    ): MealPlanSuggestion | null {
      if (!Array.isArray(rawItems) || rawItems.length === 0) return null;
      const mergedQty = new Map<string, number>();
      const planItems: MealPlanItem[] = [];
      let basePrice = 0;
      const nutrition = { calories: 0, protein: 0, fat: 0, carbs: 0 };

      for (const raw of rawItems) {
        const dish = availableById.get(raw.dishId);
        const qty = Number(raw.quantity) || 1;
        if (!dish || !Number.isInteger(qty) || qty < 1 || qty > 5) return null;

        const nextDishTotal = (mergedQty.get(dish.id) ?? 0) + qty;
        if (
          !dish.isMadeToOrder &&
          typeof dish.stockCount === "number" &&
          nextDishTotal > dish.stockCount
        ) {
          return null;
        }
        mergedQty.set(dish.id, nextDishTotal);

        const opt =
          (raw.optionLabel
            ? dish.options?.find((o) => o.label === raw.optionLabel)
            : undefined) ?? getDefaultMenuOption(dish);
        const unitPrice = getEffectiveDishPrice(dish, nowMs, opt?.price).price;

        basePrice += unitPrice * qty;
        nutrition.calories += dish.nutrition.calories * qty;
        nutrition.protein += dish.nutrition.protein * qty;
        nutrition.fat += dish.nutrition.fat * qty;
        nutrition.carbs += dish.nutrition.carbs * qty;

        planItems.push({
          dishId: dish.id,
          name: dish.name,
          venue: dish.venue,
          ...(opt ? { optionLabel: opt.label } : {}),
          price: unitPrice,
          quantity: qty,
          image: dish.image,
          calories: dish.nutrition.calories,
        });
      }

      const { discount: comboDiscount, appliedCombos } =
        calculateComboSavings(planItems);
      const totalPrice = Math.max(0, basePrice - comboDiscount);
      if (totalPrice > numericBudget) return null;
      if (calorieCap !== null && nutrition.calories > calorieCap) return null;

      return {
        id,
        title,
        rationale,
        items: planItems,
        basePrice,
        comboDiscount,
        totalPrice,
        nutrition,
        appliedCombos,
      };
    }

    function isDrinkItem(item: MenuItem): boolean {
      return (
        item.id === "canteen-cold-drinks" ||
        item.id === "canteen-askhana-americano" ||
        (item.venue === "WeDrink" &&
          item.category !== "WeDrink Балмұздақ & Сандэ") ||
        item.category.includes("Кофе") ||
        item.category.includes("шай") ||
        item.category.includes("Смузи")
      );
    }

    function isSweetItem(item: MenuItem): boolean {
      return (
        item.venue === "YoGood" ||
        item.category === "WeDrink Балмұздақ & Сандэ" ||
        item.id === "canteen-croissant" ||
        item.id === "canteen-snacks" ||
        item.category.includes("Милкшейк")
      );
    }

    function isCoffeeBreakItem(item: MenuItem): boolean {
      return (
        item.venue === "URBO coffee" ||
        item.id === "canteen-askhana-americano" ||
        item.id === "canteen-croissant" ||
        item.category.includes("шай")
      );
    }

    function scoreDish(item: MenuItem, price: number): number {
      let score = 0;
      const n = item.nutrition;
      if (validGoal === "filling") {
        score =
          n.calories * 0.55 + n.protein * 9 + (isDrinkItem(item) ? 10 : 65);
      } else if (validGoal === "protein") {
        score = n.protein * 26 - n.carbs * 0.4 + (n.calories <= 600 ? 30 : 0);
      } else if (validGoal === "light") {
        score = n.protein * 8 - n.calories * 0.3 + (n.calories <= 350 ? 60 : 0);
      } else if (validGoal === "coffee_break") {
        score =
          (isCoffeeBreakItem(item) ? 140 : 20) +
          (item.id === "canteen-croissant" || item.id === "canteen-samsa"
            ? 50
            : 0);
      } else if (validGoal === "sweet") {
        score = (isSweetItem(item) ? 150 : 10) + n.protein * 4;
      }

      if (noteText) {
        const hay = `${item.name} ${item.description} ${item.venue}`.toLowerCase();
        for (const word of noteText.split(/\s+/)) {
          if (word.length >= 3 && hay.includes(word)) score += 90;
        }
      }
      score -= price * 0.02;
      return score;
    }

    function scorePlan(plan: MealPlanSuggestion): number {
      let s = 0;
      const n = plan.nutrition;
      if (validGoal === "filling") {
        s = n.calories * 0.45 + n.protein * 8;
      } else if (validGoal === "protein") {
        s = n.protein * 28 - n.fat * 1.5;
      } else if (validGoal === "light") {
        s = 400 - n.calories * 0.45 + n.protein * 10;
      } else if (validGoal === "coffee_break") {
        s = plan.items.reduce((acc, it) => {
          const item = availableById.get(it.dishId);
          return acc + (item && isCoffeeBreakItem(item) ? 120 : 20);
        }, 0);
      } else if (validGoal === "sweet") {
        s = plan.items.reduce((acc, it) => {
          const item = availableById.get(it.dishId);
          return acc + (item && isSweetItem(item) ? 120 : 10);
        }, 0);
      }

      const venuesCount = new Set(plan.items.map((i) => i.venue)).size;
      const hasDrink = plan.items.some((i) => {
        const item = availableById.get(i.dishId);
        return item ? isDrinkItem(item) : false;
      });
      const hasFood = plan.items.some((i) => {
        const item = availableById.get(i.dishId);
        return item ? !isDrinkItem(item) : false;
      });
      if (hasDrink && hasFood) s += 95;
      if (venuesCount > 1) s += 35;
      s += plan.comboDiscount * 0.8;
      s += (plan.totalPrice / Math.max(numericBudget, 1)) * 45;
      if (noteText) {
        const hay = plan.items
          .map((i) => availableById.get(i.dishId))
          .filter(Boolean)
          .map((d) => `${d!.name} ${d!.description} ${d!.venue}`)
          .join(" ")
          .toLowerCase();
        for (const word of noteText.split(/\s+/)) {
          if (word.length >= 3 && hay.includes(word)) s += 110;
        }
      }
      return s;
    }

    function generateSmartMealPlans(): MealPlanSuggestion[] {
      const candidates: MealPlanSuggestion[] = [];
      const seenSigs = new Set<string>();

      const pushCandidate = (plan: MealPlanSuggestion | null) => {
        if (!plan) return;
        const sig = plan.items
          .map((i) => `${i.dishId}:${i.optionLabel ?? ""}:${i.quantity}`)
          .sort()
          .join("|");
        if (seenSigs.has(sig)) return;
        seenSigs.add(sig);
        candidates.push(plan);
      };

      const comboRuNames: Record<string, string> = {
        "combo-morning": "Комбо «Утренняя бодрость»",
        "combo-break": "Комбо «Большая перемена»",
        "combo-budget": "Комбо «Студенческий эконом»",
        "combo-sweet": "Комбо «Сладкий перерыв»",
      };

      for (const combo of STUDENT_COMBOS) {
        const title =
          uiLang === "ru"
            ? comboRuNames[combo.id] || combo.name
            : `Комбо «${combo.name}»`;
        const rationale =
          uiLang === "ru"
            ? `Готовое студенческое комбо со скидкой −${combo.discount} ₸.`
            : `Дайын студенттік комбо (−${combo.discount} ₸ үнемдеу).`;
        pushCandidate(
          buildSuggestion(`plan-${combo.id}`, title, rationale, combo.items)
        );
      }

      type DishPick = {
        item: MenuItem;
        optionLabel?: string;
        price: number;
        score: number;
        isDrink: boolean;
      };
      const picks: DishPick[] = [];
      for (const item of availableItems) {
        const rawOpts: MenuOption[] = [];
        const defOpt = getDefaultMenuOption(item);
        if (defOpt) rawOpts.push(defOpt);
        const minOpt =
          item.options && item.options.length > 0
            ? [...item.options].sort((a, b) => a.price - b.price)[0]
            : undefined;
        if (minOpt && !rawOpts.some((x) => x.label === minOpt.label)) {
          rawOpts.push(minOpt);
        }
        const opts: Array<MenuOption | undefined> =
          rawOpts.length > 0 ? rawOpts : [undefined];

        for (const opt of opts) {
          const price = getEffectiveDishPrice(item, nowMs, opt?.price).price;
          if (price > numericBudget) continue;
          if (calorieCap !== null && item.nutrition.calories > calorieCap) {
            continue;
          }
          picks.push({
            item,
            optionLabel: opt?.label,
            price,
            score: scoreDish(item, price),
            isDrink: isDrinkItem(item),
          });
        }
      }

      const topFoods = picks
        .filter((p) => !p.isDrink)
        .sort((a, b) => b.score - a.score)
        .slice(0, 10);
      const topDrinks = picks
        .filter((p) => p.isDrink)
        .sort((a, b) => b.score - a.score)
        .slice(0, 10);
      const topAll = [...picks]
        .sort((a, b) => b.score - a.score)
        .slice(0, 10);

      let counter = 1;
      const makeSummaryRationale = (
        hasCombo: boolean,
        itemsCount: number
      ): string => {
        if (uiLang === "ru") {
          return hasCombo
            ? `Набор из ${itemsCount} поз. с автоматической комбо-скидкой под ваш запрос.`
            : `Сбалансированный набор из ${itemsCount} поз. в пределах бюджета ${numericBudget.toLocaleString("ru-RU")} ₸.`;
        }
        return hasCombo
          ? `Комбо-жеңілдігі бар ${itemsCount} өнімнен тұратын тиімді жиынтық.`
          : `${numericBudget.toLocaleString("ru-RU")} ₸ бюджетіне сай ${itemsCount} өнімдік теңгерімді таңдау.`;
      };

      const pairTitle = (idx: number) => {
        if (uiLang === "ru") {
          return idx === 1
            ? "Оптимальный набор по бюджету"
            : `Вариант #${idx} на перерыв`;
        }
        return idx === 1
          ? "Бюджетке сай оңтайлы жиынтық"
          : `Үзіліске #${idx}-нұсқа`;
      };

      for (const f of topFoods) {
        for (const d of topDrinks) {
          if (f.item.id === d.item.id) continue;
          const comboCheck = calculateComboSavings([
            { dishId: f.item.id, quantity: 1 },
            { dishId: d.item.id, quantity: 1 },
          ]);
          const plan = buildSuggestion(
            `smart-${counter++}`,
            pairTitle(counter),
            makeSummaryRationale(comboCheck.discount > 0, 2),
            [
              {
                dishId: f.item.id,
                ...(f.optionLabel ? { optionLabel: f.optionLabel } : {}),
                quantity: 1,
              },
              {
                dishId: d.item.id,
                ...(d.optionLabel ? { optionLabel: d.optionLabel } : {}),
                quantity: 1,
              },
            ]
          );
          pushCandidate(plan);
        }
      }

      for (const p of topAll.slice(0, 5)) {
        const title =
          uiLang === "ru"
            ? "Лёгкий перекус в бюджет"
            : "Бюджетке шақ жеңіл таңдау";
        const rationale =
          uiLang === "ru"
            ? "Оптимальная позиция по вашим параметрам и бюджету."
            : "Талаптарыңыз бен бюджетке сай ең тиімді өнім.";
        pushCandidate(
          buildSuggestion(`single-${counter++}`, title, rationale, [
            {
              dishId: p.item.id,
              ...(p.optionLabel ? { optionLabel: p.optionLabel } : {}),
              quantity: 1,
            },
          ])
        );
      }

      if (
        numericBudget >= 1400 &&
        topFoods.length >= 2 &&
        topDrinks.length >= 1
      ) {
        for (let i = 0; i < Math.min(3, topFoods.length); i++) {
          for (let j = i + 1; j < Math.min(4, topFoods.length); j++) {
            const f1 = topFoods[i];
            const f2 = topFoods[j];
            const d = topDrinks[0];
            if (!f1 || !f2 || !d || f1.item.id === f2.item.id) continue;
            const title =
              uiLang === "ru"
                ? "Сытный сет на большую перемену"
                : "Үлкен үзіліске толық сет";
            const rationale =
              uiLang === "ru"
                ? "Два блюда и напиток в рамках заданного бюджета."
                : "Көрсетілген бюджет аясында екі тағам мен сусын.";
            pushCandidate(
              buildSuggestion(`triple-${counter++}`, title, rationale, [
                {
                  dishId: f1.item.id,
                  ...(f1.optionLabel ? { optionLabel: f1.optionLabel } : {}),
                  quantity: 1,
                },
                {
                  dishId: f2.item.id,
                  ...(f2.optionLabel ? { optionLabel: f2.optionLabel } : {}),
                  quantity: 1,
                },
                {
                  dishId: d.item.id,
                  ...(d.optionLabel ? { optionLabel: d.optionLabel } : {}),
                  quantity: 1,
                },
              ])
            );
          }
        }
      }

      candidates.sort((a, b) => scorePlan(b) - scorePlan(a));

      const chosen: MealPlanSuggestion[] = [];
      const dishSets = new Set<string>();
      for (const cand of candidates) {
        const key = cand.items
          .map((i) => i.dishId)
          .sort()
          .join("+");
        if (dishSets.has(key)) continue;
        dishSets.add(key);
        chosen.push(cand);
        if (chosen.length >= 3) break;
      }
      return chosen;
    }

    const ai = getAiClient();
    if (ai) {
      try {
        const catalogSummary = availableItems.map((i) => ({
          id: i.id,
          venue: i.venue,
          name: i.name,
          price: getEffectiveDishPrice(i, nowMs).price,
          options: i.options?.map((o) => ({
            label: o.label,
            price: getEffectiveDishPrice(i, nowMs, o.price).price,
          })),
          calories: i.nutrition.calories,
          protein: i.nutrition.protein,
          fat: i.nutrition.fat,
          carbs: i.nutrition.carbs,
        }));

        const aiPrompt = `You are a student meal planner for Yessenov University buffet (2nd floor CANTEEN, URBO coffee, YoGood, and 3rd floor WeDrink).
Select up to 3 meal plans (1-3 items each) from the catalog below.
Constraints:
- Max total price: ${numericBudget} KZT (combo discounts in combos: combo-morning=200, combo-break=200, combo-budget=150, combo-sweet=180 may lower total).
- Student goal: ${validGoal}
- Max calories: ${calorieCap ?? "no limit"}
- Student note: ${noteText || "none"}
- Output title and rationale strictly in ${uiLang === "ru" ? "Russian" : "Kazakh"}.
Catalog:
${JSON.stringify(catalogSummary)}`;

        for (const model of getGeminiModels()) {
          try {
            const response = await ai.models.generateContent({
              model,
              contents: aiPrompt,
              config: {
                ...(/^gemini-(3|4)/.test(model)
                  ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
                  : {}),
                responseMimeType: "application/json",
                responseSchema: {
                  type: Type.OBJECT,
                  properties: {
                    plans: {
                      type: Type.ARRAY,
                      items: {
                        type: Type.OBJECT,
                        properties: {
                          title: { type: Type.STRING },
                          rationale: { type: Type.STRING },
                          items: {
                            type: Type.ARRAY,
                            items: {
                              type: Type.OBJECT,
                              properties: {
                                dishId: { type: Type.STRING },
                                optionLabel: { type: Type.STRING },
                                quantity: { type: Type.INTEGER },
                              },
                              required: ["dishId", "quantity"],
                            },
                          },
                        },
                        required: ["title", "rationale", "items"],
                      },
                    },
                  },
                  required: ["plans"],
                },
              },
            });

            if (response.text) {
              const parsed = JSON.parse(extractJsonText(response.text)) as {
                plans?: Array<{
                  title: string;
                  rationale: string;
                  items: Array<{
                    dishId: string;
                    optionLabel?: string;
                    quantity: number;
                  }>;
                }>;
              };
              const validPlans = (parsed.plans ?? [])
                .map((p, idx) =>
                  buildSuggestion(
                    `ai-${idx + 1}`,
                    String(p.title || "").trim().slice(0, 80) ||
                      (uiLang === "ru" ? "Подбор Gemini" : "Gemini таңдауы"),
                    String(p.rationale || "").trim().slice(0, 220),
                    p.items
                  )
                )
                .filter((p): p is MealPlanSuggestion => Boolean(p))
                .slice(0, 3);
              if (validPlans.length > 0) {
                res.json({
                  source: "gemini",
                  suggestions: validPlans,
                } satisfies MealPlanResponse);
                return;
              }
            }
          } catch (err) {
            if (isModelMissingError(err)) continue;
            break;
          }
        }
      } catch {
        // Fallback smoothly to deterministic smart planner
      }
    }

    res.json({
      source: "smart",
      suggestions: generateSmartMealPlans(),
    } satisfies MealPlanResponse);
  });

  return router;
}
