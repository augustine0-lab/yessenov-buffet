import { useState } from "react";
import { Check, Loader2, ShoppingBag, Sparkles, Wand2 } from "lucide-react";
import { getLang, t } from "../i18n";
import { ALLERGEN_FILTER_RULES } from "../data/menu";
import type {
  AllergenKey,
  MealGoal,
  MealPlanItem,
  MealPlanResponse,
  MealPlanSuggestion,
} from "../data/menu";
import { SafeImage } from "./SafeImage";

interface MealPlannerProps {
  onAddMealPlan: (items: MealPlanItem[]) => void;
}

const BUDGET_PRESETS = [800, 1200, 1600, 2500] as const;

const GOAL_OPTIONS: ReadonlyArray<{ id: MealGoal; label: string }> = [
  { id: "filling", label: "Тойымды" },
  { id: "protein", label: "Көп ақуыз" },
  { id: "light", label: "Жеңіл" },
  { id: "coffee_break", label: "Кофе-брейк" },
  { id: "sweet", label: "Тәтті" },
];

const CALORIE_OPTIONS: ReadonlyArray<{ value: number | null; label: string }> = [
  { value: null, label: "Кез келген" },
  { value: 450, label: "≤ 450 ккал" },
  { value: 700, label: "≤ 700 ккал" },
];

export function MealPlanner({ onAddMealPlan }: MealPlannerProps) {
  const [budget, setBudget] = useState<number>(1200);
  const [goal, setGoal] = useState<MealGoal>("filling");
  const [excludeAllergens, setExcludeAllergens] = useState<AllergenKey[]>([]);
  const [maxCalories, setMaxCalories] = useState<number | null>(null);
  const [note, setNote] = useState("");

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<MealPlanResponse | null>(null);
  const [addedPlanId, setAddedPlanId] = useState<string | null>(null);

  function toggleAllergen(key: AllergenKey) {
    setExcludeAllergens((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );
  }

  async function handleGenerate(e?: React.FormEvent) {
    if (e) e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/meal-planner", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          budget,
          goal,
          excludeAllergens,
          maxCalories,
          note: note.trim(),
          lang: getLang(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(
          t(data.error || "") || t("Жиынтықты таңдау мүмкін болмады.")
        );
      }
      setResult(data as MealPlanResponse);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : t("Жиынтықты таңдау мүмкін болмады.")
      );
    } finally {
      setLoading(false);
    }
  }

  function handleAddPlan(plan: MealPlanSuggestion) {
    onAddMealPlan(plan.items);
    setAddedPlanId(plan.id);
    setTimeout(() => {
      setAddedPlanId((cur) => (cur === plan.id ? null : cur));
    }, 1400);
  }

  return (
    <section
      id="planner"
      className="py-6 sm:py-8 bg-[#FFFBF5] animate-fade-in"
    >
      <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8">
        <div className="max-w-2xl mb-6">
          <div className="inline-flex items-center gap-2 text-xs font-bold text-[#F05A28] mb-2">
            <Sparkles className="w-4 h-4" />
            <span>{t("Студентке арналған ақылды көмекші")}</span>
          </div>
          <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-[#231815] tracking-tight text-balance">
            {t("Бюджет пен калория бойынша ақылды таңдау")}
          </h2>
          <p className="mt-2 text-sm sm:text-base text-stone-600">
            {t("Қалтаңыздағы бюджетті, мақсатты және аллергендерді көрсетіңіз — жүйе комбо-жеңілдіктерді ескеріп, дайын мәзір жинайды.")}
          </p>
        </div>

        <form
          onSubmit={handleGenerate}
          className="food-card rounded-3xl p-5 sm:p-6 space-y-5"
        >
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Budget */}
            <div className="lg:col-span-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-stone-700">
                  {t("Бюджет")}
                </span>
                <span className="font-mono tabular-nums text-base font-extrabold text-[#F05A28]">
                  {budget.toLocaleString("ru-RU")} ₸
                </span>
              </div>

              <input
                type="range"
                min={400}
                max={5000}
                step={50}
                value={budget}
                onChange={(e) => setBudget(Number(e.target.value))}
                aria-label={t("Бюджет")}
                className="w-full accent-[#F05A28] cursor-pointer"
              />

              <div className="flex flex-wrap gap-2">
                {BUDGET_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setBudget(preset)}
                    className={`px-3 py-1 rounded-full text-xs font-mono font-bold border transition-colors cursor-pointer ${
                      budget === preset
                        ? "bg-[#F05A28] text-white border-[#F05A28]"
                        : "bg-[#FFF6EC] text-[#231815] border-orange-200/80 hover:border-orange-300"
                    }`}
                  >
                    {preset.toLocaleString("ru-RU")} ₸
                  </button>
                ))}
              </div>
            </div>

            {/* Goal + Calories */}
            <div className="lg:col-span-7 space-y-4">
              <div>
                <span className="block text-xs font-semibold text-stone-700 mb-2">
                  {t("Мақсат")}
                </span>
                <div className="flex flex-wrap gap-2">
                  {GOAL_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setGoal(opt.id)}
                      className={`px-3.5 py-1.5 rounded-full text-xs font-bold border transition-colors cursor-pointer ${
                        goal === opt.id
                          ? "bg-[#F05A28] text-white border-[#F05A28]"
                          : "bg-[#FFF6EC] text-[#231815] border-orange-200/80 hover:border-orange-300"
                      }`}
                    >
                      {t(opt.label)}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-semibold text-stone-700">
                    {t("Калория шегі:")}
                  </span>
                  {CALORIE_OPTIONS.map((cap) => (
                    <button
                      key={String(cap.value)}
                      type="button"
                      onClick={() => setMaxCalories(cap.value)}
                      className={`px-3 py-1 rounded-full text-xs font-bold border cursor-pointer ${
                        maxCalories === cap.value
                          ? "bg-[#231815] text-white border-[#231815]"
                          : "bg-[#FFF6EC] text-[#231815] border-orange-200/80 hover:border-orange-300"
                      }`}
                    >
                      {t(cap.label)}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>

          <div className="pt-4 border-t border-orange-100 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold text-stone-600">
                {t("Аллергенсіз:")}
              </span>
              {ALLERGEN_FILTER_RULES.map((rule) => {
                const active = excludeAllergens.includes(rule.key);
                return (
                  <button
                    key={rule.key}
                    type="button"
                    aria-pressed={active}
                    onClick={() => toggleAllergen(rule.key)}
                    className={`px-3 py-1 rounded-full text-xs font-bold border transition-colors cursor-pointer ${
                      active
                        ? "bg-[#231815] text-white border-[#231815]"
                        : "bg-[#FFF6EC] text-[#231815] border-orange-200/80 hover:border-orange-300"
                    }`}
                  >
                    {t(rule.label)}
                  </button>
                );
              })}
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
              <input
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder={t("Тілегіңіз (мыс: кофе мен тәтті)")}
                aria-label={t("Қосымша тілек")}
                className="px-3.5 py-2 text-sm bg-[#FFF6EC] border border-orange-200/80 rounded-full focus:outline-none focus:bg-white focus:border-[#F05A28] sm:w-64"
              />
              <button
                type="submit"
                disabled={loading}
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-extrabold text-white btn-juicy disabled:opacity-60 rounded-full whitespace-nowrap shrink-0 cursor-pointer"
              >
                {loading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>{t("Таңдалуда...")}</span>
                  </>
                ) : (
                  <>
                    <Wand2 className="w-4 h-4" />
                    <span>{t("Жиынтық таңдау")}</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </form>

        {error && (
          <p className="mt-4 text-sm text-red-700 bg-red-50 border border-red-200 rounded-2xl px-4 py-3">
            {error}
          </p>
        )}

        {result && (
          <div className="mt-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-semibold text-stone-500">
                {t("Таңдалған жиынтықтар:")} {result.suggestions.length}
              </p>
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-[#FFF1E3] text-[#F05A28]">
                <Sparkles className="w-3.5 h-3.5" />
                {result.source === "gemini"
                  ? "Gemini AI"
                  : t("Ақылды подбор")}
              </span>
            </div>

            {result.suggestions.length === 0 ? (
              <div className="food-card rounded-3xl p-6 text-center text-sm text-stone-600">
                {t("Бұл бюджет пен шектеулерге сай жиынтық табылмады. Бюджетті немесе калория шегін көбейтіп көріңіз.")}
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                {result.suggestions.map((plan) => {
                  const isAdded = addedPlanId === plan.id;
                  return (
                    <article
                      key={plan.id}
                      className="food-card food-card-hover rounded-3xl p-5 flex flex-col justify-between gap-4"
                    >
                      <div className="space-y-3">
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="font-display text-base font-extrabold text-[#231815] leading-snug">
                            {t(plan.title)}
                          </h3>
                          {plan.comboDiscount > 0 && (
                            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800 shrink-0">
                              −{plan.comboDiscount} ₸
                            </span>
                          )}
                        </div>
                        {plan.rationale && (
                          <p className="text-xs text-stone-600 leading-relaxed">
                            {plan.rationale}
                          </p>
                        )}

                        <div className="space-y-2 pt-2 border-t border-orange-100">
                          {plan.items.map((it) => (
                            <div
                              key={`${it.dishId}-${it.optionLabel ?? ""}`}
                              className="flex items-center gap-2.5 bg-[#FFF9F2] border border-orange-200/70 rounded-2xl p-2"
                            >
                              <SafeImage
                                src={it.image}
                                alt={t(it.name)}
                                fallbackTitle={t(it.name)}
                                className="w-10 h-10 rounded-xl object-cover shrink-0"
                              />
                              <div className="min-w-0 flex-1">
                                <p className="text-xs font-bold text-[#231815] truncate">
                                  {t(it.name)}
                                </p>
                                <p className="text-[11px] text-stone-500 truncate">
                                  {it.venue}
                                  {it.optionLabel
                                    ? ` · ${t(it.optionLabel)}`
                                    : ""}{" "}
                                  · ×{it.quantity}
                                </p>
                              </div>
                              <span className="font-mono tabular-nums text-xs font-bold text-[#F05A28] shrink-0">
                                {(it.price * it.quantity).toLocaleString(
                                  "ru-RU"
                                )}{" "}
                                ₸
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>

                      <div className="space-y-3 pt-2 border-t border-orange-100">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono tabular-nums text-stone-600">
                          <span>
                            {plan.nutrition.calories} {t("ккал")}
                          </span>
                          <span>
                            {t("А {p}г · М {f}г · К {c}г", {
                              p: plan.nutrition.protein,
                              f: plan.nutrition.fat,
                              c: plan.nutrition.carbs,
                            })}
                          </span>
                        </div>

                        <div className="flex items-center justify-between gap-3">
                          <div className="flex items-baseline gap-2">
                            <span className="font-mono tabular-nums text-lg font-extrabold text-[#231815]">
                              {plan.totalPrice.toLocaleString("ru-RU")} ₸
                            </span>
                            {plan.comboDiscount > 0 && (
                              <span className="font-mono tabular-nums text-xs text-stone-400 line-through">
                                {plan.basePrice.toLocaleString("ru-RU")} ₸
                              </span>
                            )}
                          </div>

                          <button
                            type="button"
                            onClick={() => handleAddPlan(plan)}
                            className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-extrabold rounded-full transition-colors cursor-pointer ${
                              isAdded
                                ? "bg-emerald-600 text-white"
                                : "btn-juicy text-white"
                            }`}
                          >
                            {isAdded ? (
                              <>
                                <Check className="w-3.5 h-3.5" />
                                <span>{t("Қосылды")}</span>
                              </>
                            ) : (
                              <>
                                <ShoppingBag className="w-3.5 h-3.5" />
                                <span>{t("Бәрін себетке қосу")}</span>
                              </>
                            )}
                          </button>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
