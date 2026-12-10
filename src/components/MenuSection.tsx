import { t } from "../i18n";
import { useEffect, useState } from "react";
import {
  Bell,
  BellRing,
  Check,
  Clock,
  Flame,
  Heart,
  Plus,
  Search,
  Sparkles,
} from "lucide-react";
import {
  ALLERGEN_FILTER_RULES,
  CATEGORIES,
  STUDENT_COMBOS,
  VENUES,
  VENUE_CANTEEN_IMAGE,
  VENUE_MICROWAVE_IMAGE,
  VENUE_URBO_IMAGE,
  VENUE_URBO_MENU_IMAGE,
  VENUE_WEDRINK_IMAGE,
  VENUE_YOGOOD_IMAGE,
  VENUE_YOGOOD_MENU_IMAGE,
  getEffectiveDishPrice,
} from "../data/menu";
import type {
  AllergenKey,
  DishCategory,
  FreshBatchAlert,
  MenuItem,
  StudentCombo,
  VenueName,
} from "../data/menu";
import { SafeImage } from "./SafeImage";
import { Stars } from "./DishReviews";

interface MenuSectionProps {
  items: MenuItem[];
  freshAlerts: FreshBatchAlert[];
  notificationsEnabled: boolean;
  onToggleNotifications: () => void;
  favorites: string[];
  onToggleFavorite: (dishId: string) => void;
  onAddToCart: (item: MenuItem) => void;
  onAddCombo: (combo: StudentCombo) => void;
  onSelectDish: (item: MenuItem) => void;
  selectedVenue?: "Барлығы" | VenueName;
  onVenueChange?: (venue: "Барлығы" | VenueName) => void;
}

function formatClock(iso?: string): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleTimeString("kk-KZ", {
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatRemaining(minutes: number): string {
  if (minutes <= 0) return t("Мерзімі өтті");
  const hrs = Math.floor(minutes / 60);
  const mins = minutes % 60;
  if (hrs > 0) return t("{hrs} сағ {mins} мин", { hrs, mins });
  return t("{mins} мин", { mins });
}

const ALLERGEN_FILTERS = ALLERGEN_FILTER_RULES;

export function MenuSection({
  items,
  freshAlerts,
  notificationsEnabled,
  onToggleNotifications,
  favorites,
  onToggleFavorite,
  onAddToCart,
  onAddCombo,
  onSelectDish,
  selectedVenue,
  onVenueChange,
}: MenuSectionProps) {
  const [localVenue, setLocalVenue] = useState<"Барлығы" | VenueName>(
    "Барлығы"
  );
  const activeVenue = selectedVenue ?? localVenue;
  const setActiveVenue = onVenueChange ?? setLocalVenue;
  const [activeCategory, setActiveCategory] = useState<
    "Барлығы" | DishCategory
  >("Барлығы");
  const [query, setQuery] = useState("");
  const [justAddedId, setJustAddedId] = useState<string | null>(null);
  const [justAddedComboId, setJustAddedComboId] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [sortBy, setSortBy] = useState<
    "default" | "price_asc" | "price_desc" | "kcal_asc"
  >("default");
  const [maxPrice, setMaxPrice] = useState<number | null>(null);
  const [onlyMicrowave, setOnlyMicrowave] = useState(false);
  const [onlyDiscount, setOnlyDiscount] = useState(false);
  const [onlyFavs, setOnlyFavs] = useState(false);
  const [excludedAllergens, setExcludedAllergens] = useState<AllergenKey[]>([]);
  const [showBoardPhoto, setShowBoardPhoto] = useState<
    null | "urbo" | "yogood"
  >(null);

  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 15000);
    return () => clearInterval(timer);
  }, []);

  function handleVenueSelect(venue: "Барлығы" | VenueName) {
    setActiveVenue(venue);
    if (
      activeCategory !== "Барлығы" &&
      venue !== "Барлығы" &&
      !items.some((i) => i.venue === venue && i.category === activeCategory)
    ) {
      setActiveCategory("Барлығы");
    }
  }

  const visibleCategories: ReadonlyArray<"Барлығы" | DishCategory> =
    activeVenue === "Барлығы"
      ? CATEGORIES
      : CATEGORIES.filter(
          (c) =>
            c === "Барлығы" ||
            items.some((i) => i.venue === activeVenue && i.category === c)
        );

  const dailySpecials = items.filter(
    (i) =>
      (i.dailyDiscountPercent ?? 0) > 0 &&
      i.available !== false &&
      (i.isMadeToOrder || typeof i.stockCount !== "number" || i.stockCount > 0)
  );

  const priceCeiling = Math.max(...items.map((i) => i.price), 1000);
  const effectiveCategory =
    activeVenue === "Барлығы" ||
    activeCategory === "Барлығы" ||
    visibleCategories.includes(activeCategory)
      ? activeCategory
      : "Барлығы";
  const filtered = items
    .filter((item) => {
      const matchesVenue =
        activeVenue === "Барлығы" || item.venue === activeVenue;
      const matchesCategory =
        effectiveCategory === "Барлығы" || item.category === effectiveCategory;
      const q = query.trim().toLowerCase();
      // Search both the original (Kazakh) and the translated text
      const haystack = [
        item.name,
        t(item.name),
        item.venue,
        item.description,
        t(item.description),
        ...item.ingredients,
        ...item.ingredients.map((i) => t(i)),
      ]
        .join(" ")
        .toLowerCase();
      const matchesSearch = !q || haystack.includes(q);
      const pricing = getEffectiveDishPrice(item, nowMs);
      const matchesPrice = maxPrice === null || pricing.price <= maxPrice;
      const matchesMicrowave = !onlyMicrowave || Boolean(item.canMicrowave);
      const matchesDiscount = !onlyDiscount || pricing.isDiscounted;
      const matchesFav = !onlyFavs || favorites.includes(item.id);
      const matchesAllergens = excludedAllergens.every((key) => {
        const rule = ALLERGEN_FILTERS.find((f) => f.key === key);
        return !rule || !item.allergens.some((a) => rule.pattern.test(a));
      });
      return (
        matchesVenue &&
        matchesCategory &&
        matchesSearch &&
        matchesPrice &&
        matchesMicrowave &&
        matchesDiscount &&
        matchesFav &&
        matchesAllergens
      );
    })
    .sort((a, b) => {
      if (sortBy === "price_asc")
        return getEffectiveDishPrice(a, nowMs).price - getEffectiveDishPrice(b, nowMs).price;
      if (sortBy === "price_desc")
        return getEffectiveDishPrice(b, nowMs).price - getEffectiveDishPrice(a, nowMs).price;
      if (sortBy === "kcal_asc")
        return a.nutrition.calories - b.nutrition.calories;
      return 0;
    });

  const filtersActive =
    activeVenue !== "Барлығы" ||
    activeCategory !== "Барлығы" ||
    query.trim() !== "" ||
    maxPrice !== null ||
    onlyMicrowave ||
    onlyDiscount ||
    onlyFavs ||
    excludedAllergens.length > 0 ||
    sortBy !== "default";

  function toggleAllergen(key: AllergenKey) {
    setExcludedAllergens((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );
  }

  function resetFilters() {
    setActiveVenue("Барлығы");
    setActiveCategory("Барлығы");
    setQuery("");
    setMaxPrice(null);
    setOnlyMicrowave(false);
    setOnlyDiscount(false);
    setOnlyFavs(false);
    setExcludedAllergens([]);
    setSortBy("default");
  }

  function handleQuickAdd(e: React.MouseEvent, item: MenuItem) {
    e.stopPropagation();
    onAddToCart(item);
    setJustAddedId(item.id);
    setTimeout(() => {
      setJustAddedId((curr) => (curr === item.id ? null : curr));
    }, 1200);
  }

  function handleQuickAddCombo(combo: StudentCombo) {
    onAddCombo(combo);
    setJustAddedComboId(combo.id);
    setTimeout(() => {
      setJustAddedComboId((curr) => (curr === combo.id ? null : curr));
    }, 1200);
  }

  return (
    <section
      id="menu"
      className="py-16 sm:py-20 border-t border-stone-200 bg-[#F7F5F4]"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 mb-8">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold tracking-wide text-[#6B1D2F] mb-2">
              {t("CANTEEN · URBO coffee · YoGood · WeDrink")}
            </p>
            <h2 className="font-display text-2xl sm:text-3xl lg:text-4xl font-semibold text-[#181416] tracking-tight text-balance">
              {t("Тиімді бағадағы пісірмелер, кофе және балмұздақ мәзірі")}
            </h2>
            <p className="mt-2.5 text-sm sm:text-base text-stone-600 leading-relaxed">
              {t("Бұл қабатта ыстық асхана тағамдары жоқ — барлық өнімдер студенттерге тиімді бағада, дайындалған уақыты мен жарамдылық мерзімі (срогы) көрсетіліп ұсынылады.")}
            </p>
          </div>

          {/* Search input */}
          <div className="relative w-full lg:w-72 shrink-0">
            <Search
              className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              strokeWidth={1.75}
            />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t("Өнім, кофе немесе құрам...")}
              aria-label={t("Мәзірден іздеу")}
              className="w-full pl-10 pr-4 py-2.5 text-sm bg-white border border-stone-200 rounded-lg text-[#181416] placeholder:text-stone-400 focus:outline-none focus:border-[#6B1D2F]"
            />
          </div>
        </div>

        {/* Outlets + Microwave Showcase */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 mb-8">
          <button
            type="button"
            onClick={() =>
              handleVenueSelect(
                activeVenue === "CANTEEN" ? "Барлығы" : "CANTEEN"
              )
            }
            className={`text-left bg-white rounded-xl border overflow-hidden transition-all cursor-pointer ${
              activeVenue === "CANTEEN"
                ? "border-[#6B1D2F] ring-1 ring-[#6B1D2F]"
                : "border-stone-200 hover:border-stone-300"
            }`}
          >
            <div className="aspect-[16/10] bg-stone-200 overflow-hidden">
              <SafeImage
                src={VENUE_CANTEEN_IMAGE}
                alt={t("CANTEEN буфеті")}
                fallbackTitle="CANTEEN"
                className="w-full h-full object-cover"
              />
            </div>
            <div className="p-3.5">
              <p className="text-xs font-semibold text-[#6B1D2F]">CANTEEN</p>
              <p className="text-sm font-semibold text-[#181416] mt-0.5">
                {t("Пісірмелер & Сэндвичтер")}
              </p>
              <p className="text-xs text-stone-500 mt-1">
                {t("450–650 ₸ · Срогы бақыланады")}
              </p>
            </div>
          </button>

          <div
            className={`bg-white rounded-xl border overflow-hidden transition-all flex flex-col justify-between ${
              activeVenue === "URBO coffee"
                ? "border-[#6B1D2F] ring-1 ring-[#6B1D2F]"
                : "border-stone-200"
            }`}
          >
            <button
              type="button"
              onClick={() =>
                handleVenueSelect(
                  activeVenue === "URBO coffee" ? "Барлығы" : "URBO coffee"
                )
              }
              className="text-left cursor-pointer"
            >
              <div className="aspect-[16/10] bg-stone-200 overflow-hidden">
                <SafeImage
                  src={VENUE_URBO_IMAGE}
                  alt="URBO coffee"
                  fallbackTitle="URBO coffee"
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="p-3.5 pb-1.5">
                <p className="text-xs font-semibold text-[#6B1D2F]">
                  URBO coffee
                </p>
                <p className="text-sm font-semibold text-[#181416] mt-0.5">
                  {t("Кофе, Айс Латте & Шай")}
                </p>
                <p className="text-xs text-stone-500 mt-1">
                  {t("790–2 490 ₸ · 29 позиция")}
                </p>
              </div>
            </button>
            <div className="px-3.5 pb-3">
              <button
                type="button"
                onClick={() =>
                  setShowBoardPhoto(showBoardPhoto === "urbo" ? null : "urbo")
                }
                className="text-xs font-semibold text-[#6B1D2F] hover:underline underline-offset-4 cursor-pointer"
              >
                {showBoardPhoto === "urbo"
                  ? t("Толық мәзір фотосын жабу")
                  : t("URBO толық баға мәзірін көру")}
              </button>
            </div>
          </div>

          <div
            className={`bg-white rounded-xl border overflow-hidden transition-all flex flex-col justify-between ${
              activeVenue === "YoGood"
                ? "border-[#6B1D2F] ring-1 ring-[#6B1D2F]"
                : "border-stone-200"
            }`}
          >
            <button
              type="button"
              onClick={() =>
                handleVenueSelect(
                  activeVenue === "YoGood" ? "Барлығы" : "YoGood"
                )
              }
              className="text-left cursor-pointer"
            >
              <div className="aspect-[16/10] bg-stone-200 overflow-hidden">
                <SafeImage
                  src={VENUE_YOGOOD_IMAGE}
                  alt={t("YoGood балмұздақ бөлімі")}
                  fallbackTitle="YoGood"
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="p-3.5 pb-1.5">
                <p className="text-xs font-semibold text-[#6B1D2F]">YoGood</p>
                <p className="text-sm font-semibold text-[#181416] mt-0.5">
                  {t("Балмұздақ & Табиғи йогурт")}
                </p>
                <p className="text-xs text-stone-500 mt-1">
                  {t("250–1 290 ₸ · 40 позиция")}
                </p>
              </div>
            </button>
            <div className="px-3.5 pb-3">
              <button
                type="button"
                onClick={() =>
                  setShowBoardPhoto(
                    showBoardPhoto === "yogood" ? null : "yogood"
                  )
                }
                className="text-xs font-semibold text-[#6B1D2F] hover:underline underline-offset-4 cursor-pointer"
              >
                {showBoardPhoto === "yogood"
                  ? t("Тақта фотосын жабу")
                  : t("YoGood тақта мәзірін көру")}
              </button>
            </div>
          </div>

          <button
            type="button"
            onClick={() =>
              handleVenueSelect(
                activeVenue === "WeDrink" ? "Барлығы" : "WeDrink"
              )
            }
            className={`text-left bg-white rounded-xl border overflow-hidden transition-all cursor-pointer flex flex-col justify-between ${
              activeVenue === "WeDrink"
                ? "border-[#6B1D2F] ring-1 ring-[#6B1D2F]"
                : "border-stone-200 hover:border-stone-300"
            }`}
          >
            <div>
              <div className="aspect-[16/10] bg-stone-200 overflow-hidden">
                <SafeImage
                  src={VENUE_WEDRINK_IMAGE}
                  alt="WeDrink"
                  fallbackTitle="WeDrink"
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="p-3.5 pb-2">
                <p className="text-xs font-semibold text-[#6B1D2F]">WeDrink</p>
                <p className="text-sm font-semibold text-[#181416] mt-0.5">
                  {t("Бабл-ти, жеміс шайлары & сандэ")}
                </p>
              </div>
            </div>
            <div className="px-3.5 pb-3">
              <p className="text-xs text-stone-500">
                {t("400–1 200 ₸ · 45 позиция")}
              </p>
            </div>
          </button>

          <div className="bg-white rounded-xl border border-stone-200 overflow-hidden">
            <div className="aspect-[16/10] bg-stone-200 overflow-hidden">
              <SafeImage
                src={VENUE_MICROWAVE_IMAGE}
                alt={t("Терезе алдындағы микротолқынды пештер және ыстық су бойлері")}
                fallbackTitle={t("Микротолқын")}
                className="w-full h-full object-cover"
              />
            </div>
            <div className="p-3.5">
              <p className="text-xs font-semibold text-stone-500">
                {t("Өзіне-өзі қызмет көрсету")}
              </p>
              <p className="text-sm font-semibold text-[#181416] mt-0.5">
                {t("2 микротолқын & Ыстық су")}
              </p>
              <p className="text-xs text-stone-500 mt-1">
                {t("Пісірмелерді тегін жылытуға болады")}
              </p>
            </div>
          </div>
        </div>

        {/* Optional Real Menu Board Preview when user clicks URBO / YoGood menu */}
        {showBoardPhoto && (
          <div className="mb-8 bg-white border border-stone-200 rounded-xl p-4 sm:p-6">
            <div className="flex items-center justify-between gap-4 mb-4">
              <h3 className="font-display text-base sm:text-lg font-semibold text-[#181416]">
                {showBoardPhoto === "urbo"
                  ? t("URBO Coffee — 2-қабат ресми баға мәзірі")
                  : t("YoGood — Балмұздақ, Йогурт және Жеміс шайы мәзірі")}
              </h3>
              <button
                type="button"
                onClick={() => setShowBoardPhoto(null)}
                className="text-xs font-semibold text-[#6B1D2F] hover:underline cursor-pointer"
              >
                {t("Жабу")}
              </button>
            </div>
            <div className="max-w-xl mx-auto rounded-lg overflow-hidden border border-stone-200 bg-stone-100">
              <SafeImage
                src={
                  showBoardPhoto === "urbo"
                    ? VENUE_URBO_MENU_IMAGE
                    : VENUE_YOGOOD_MENU_IMAGE
                }
                alt={t("Ресми баға мәзірі")}
                fallbackTitle={t("Мәзір")}
                className="w-full h-auto object-contain"
              />
            </div>
          </div>
        )}

        {dailySpecials.length > 0 && (
          <div className="mb-8 rounded-xl border border-[#6B1D2F]/20 bg-[#6B1D2F]/[0.04] p-5">
            <h3 className="font-display text-base font-semibold text-[#6B1D2F]">
              {t("Күн ұсынысы")}
            </h3>
            <div className="mt-3 flex flex-wrap gap-3">
              {dailySpecials.map((item) => {
                const pr = getEffectiveDishPrice(item, nowMs);
                return (
                  <div
                    key={item.id}
                    className="flex items-center gap-3 bg-white border border-stone-200 rounded-lg pl-2 pr-3 py-2"
                  >
                    <SafeImage
                      src={item.image}
                      alt={t(item.name)}
                      fallbackTitle={t(item.name)}
                      className="w-12 h-12 rounded object-cover"
                    />
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#181416] truncate max-w-[14rem]">
                        {t(item.name)}
                      </p>
                      <p className="text-xs tabular-nums">
                        <span className="font-semibold text-[#6B1D2F]">
                          {pr.price.toLocaleString("ru-RU")} ₸
                        </span>{" "}
                        <span className="line-through text-stone-400">
                          {pr.basePrice.toLocaleString("ru-RU")} ₸
                        </span>{" "}
                        <span className="text-[#6B1D2F]">−{item.dailyDiscountPercent}%</span>
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onAddToCart(item)}
                      aria-label={t("Себетке")}
                      className="ml-1 p-2 rounded-lg bg-[#6B1D2F] text-white hover:bg-[#521422] cursor-pointer"
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Student Combos */}
        <div className="mb-8 bg-white border border-stone-200 rounded-xl p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <div>
              <p className="text-xs font-semibold text-[#6B1D2F]">
                {t("Тиімді жиынтықтар")}
              </p>
              <h3 className="font-display text-lg font-semibold text-[#181416]">
                {t("Студенттік комболар")}
              </h3>
            </div>
            <span className="text-xs text-stone-500">
              {t("Себетте автоматты түрде есептеледі")}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {STUDENT_COMBOS.map((combo) => {
              const resolved = combo.items.map((req) => {
                const dish = items.find((m) => m.id === req.dishId);
                const opt =
                  dish && req.optionLabel
                    ? dish.options?.find((o) => o.label === req.optionLabel)
                    : undefined;
                const price = dish
                  ? getEffectiveDishPrice(dish, nowMs, opt?.price).price
                  : 0;
                const ok =
                  Boolean(dish) &&
                  dish!.available !== false &&
                  (dish!.isMadeToOrder ||
                    typeof dish!.stockCount !== "number" ||
                    dish!.stockCount >= req.quantity);
                return { req, dish, price, ok };
              });
              const comboAvailable = resolved.every((r) => r.ok);
              const baseSum = resolved.reduce(
                (sum, r) => sum + r.price * r.req.quantity,
                0
              );
              const comboPrice = Math.max(0, baseSum - combo.discount);
              const totalKcal = resolved.reduce(
                (sum, r) =>
                  sum + (r.dish?.nutrition.calories ?? 0) * r.req.quantity,
                0
              );
              const isAdded = justAddedComboId === combo.id;

              return (
                <article
                  key={combo.id}
                  className="bg-[#F7F5F4] border border-stone-200 rounded-xl p-4 flex flex-col justify-between gap-3"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-[#6B1D2F]/10 text-[#6B1D2F]">
                        {t(combo.badge)}
                      </span>
                      <span className="px-2 py-0.5 rounded-full text-[11px] font-mono font-semibold bg-emerald-100 text-emerald-800">
                        −{combo.discount} ₸
                      </span>
                    </div>
                    <h4 className="mt-2 font-display text-sm font-semibold text-[#181416]">
                      {t(combo.name)}
                    </h4>
                    <p className="mt-1 text-xs text-stone-600 leading-relaxed">
                      {t(combo.description)}
                    </p>

                    <div className="mt-3 flex items-center -space-x-2">
                      {resolved.map(
                        (r) =>
                          r.dish && (
                            <SafeImage
                              key={`${combo.id}-${r.req.dishId}`}
                              src={r.dish.image}
                              alt={t(r.dish.name)}
                              fallbackTitle={t(r.dish.name)}
                              className="w-9 h-9 rounded-lg object-cover border-2 border-white shadow-xs"
                            />
                          )
                      )}
                      <span className="pl-4 text-[11px] font-mono tabular-nums text-stone-500">
                        {totalKcal} {t("ккал")}
                      </span>
                    </div>

                    <ul className="mt-2.5 space-y-0.5 text-[11px] text-stone-600">
                      {resolved.map((r) => (
                        <li
                          key={`${combo.id}-li-${r.req.dishId}`}
                          className="truncate"
                        >
                          • {r.dish ? t(r.dish.name) : r.req.dishId}
                          {r.req.optionLabel ? ` (${t(r.req.optionLabel)})` : ""}
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="pt-3 border-t border-stone-200 flex items-center justify-between gap-2">
                    <div className="flex items-baseline gap-1.5">
                      <span className="font-mono tabular-nums text-base font-bold text-[#181416]">
                        {comboPrice.toLocaleString("ru-RU")} ₸
                      </span>
                      <span className="font-mono tabular-nums text-xs text-stone-400 line-through">
                        {baseSum.toLocaleString("ru-RU")} ₸
                      </span>
                    </div>
                    <button
                      type="button"
                      disabled={!comboAvailable}
                      onClick={() => handleQuickAddCombo(combo)}
                      className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                        isAdded
                          ? "bg-emerald-700 text-white"
                          : "bg-[#6B1D2F] hover:bg-[#521422] text-white"
                      }`}
                    >
                      {!comboAvailable ? (
                        <span>{t("Қазір жоқ")}</span>
                      ) : isAdded ? (
                        <>
                          <Check className="w-3.5 h-3.5" />
                          <span>{t("Қосылды")}</span>
                        </>
                      ) : (
                        <>
                          <Plus className="w-3.5 h-3.5" />
                          <span>{t("Комбоны себетке")}</span>
                        </>
                      )}
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        </div>

        {/* Freshly Baked & Expiry Notification Strip */}
        <div className="mb-8 bg-white border border-stone-200 rounded-xl p-5 sm:p-6">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5 pb-4 border-b border-stone-200">
            <div>
              <div className="flex items-center gap-2 text-xs font-semibold text-[#6B1D2F]">
                <Sparkles className="w-4 h-4 shrink-0" />
                <span>{t("Жаңа піскен өнімдер хабарламасы & Срок бақылауы")}</span>
              </div>
              <p className="mt-1 text-sm text-stone-600">
                {t("CANTEEN буфеті жаңа самса немесе круассан пісірген сәтте студенттерге хабарлама келеді, ал жарамдылық мерзіміне 45 минут қалған өнімдерге автоматты −30% жеңілдік іске қосылады.")}
              </p>
            </div>

            <button
              type="button"
              onClick={onToggleNotifications}
              className={`inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                notificationsEnabled
                  ? "bg-[#6B1D2F] text-white border-[#6B1D2F]"
                  : "bg-[#F7F5F4] text-[#181416] border-stone-200 hover:border-stone-300"
              }`}
            >
              {notificationsEnabled ? (
                <>
                  <BellRing className="w-4 h-4" />
                  <span>{t("Жаңа піскенде хабарлау қосулы")}</span>
                </>
              ) : (
                <>
                  <Bell className="w-4 h-4 text-[#6B1D2F]" />
                  <span>{t("Жаңа піскенде хабарландыруды қосу")}</span>
                </>
              )}
            </button>
          </div>

          <div className="mt-4 grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
            {/* Live Alert Feed */}
            <div className="lg:col-span-7 space-y-2">
              {freshAlerts.slice(0, 2).map((alert) => (
                <div
                  key={alert.id}
                  className="flex items-start justify-between gap-3 bg-[#F7F5F4] border border-stone-200 rounded-lg px-3.5 py-2.5 text-xs"
                >
                  <p className="text-[#181416] font-medium">
                    {t("Жаңа піскен өнім: {name} ({qty} дана) — {venue} сөресінде!", { name: t(alert.dishName), qty: alert.quantity, venue: alert.venue })}
                  </p>
                  <span className="font-mono tabular-nums text-stone-500 shrink-0">
                    {formatClock(alert.announcedAt)}
                  </span>
                </div>
              ))}
            </div>

          </div>
        </div>

        {/* Venue Tabs + Category Filter Tabs */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-10">
          <div
            role="tablist"
            aria-label={t("2-қабат нүктелері")}
            className="flex items-center gap-2 overflow-x-auto pb-1"
          >
            {VENUES.map((venue) => {
              const isActive = activeVenue === venue;
              return (
                <button
                  key={venue}
                  role="tab"
                  aria-selected={isActive}
                  type="button"
                  onClick={() => handleVenueSelect(venue)}
                  className={`px-4 py-2 text-xs sm:text-sm font-semibold rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    isActive
                      ? "bg-[#6B1D2F] text-white border-[#6B1D2F]"
                      : "bg-white text-stone-700 border-stone-200 hover:border-stone-300"
                  }`}
                >
                  {t(venue)}
                </button>
              );
            })}
          </div>

          <div
            role="tablist"
            aria-label={t("Мәзір санаттары")}
            className="flex items-center gap-1.5 p-1 bg-stone-200/75 rounded-lg overflow-x-auto w-fit max-w-full"
          >
            {visibleCategories.map((category) => {
              const isActive = effectiveCategory === category;
              return (
                <button
                  key={category}
                  role="tab"
                  aria-selected={isActive}
                  type="button"
                  onClick={() => setActiveCategory(category)}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    isActive
                      ? "bg-white text-[#181416] shadow-xs"
                      : "text-stone-600 hover:text-[#181416]"
                  }`}
                >
                  {t(category)}
                </button>
              );
            })}
          </div>
        </div>

        {/* Extra filters: sort, price, quick toggles */}
        <div className="mb-8 space-y-3 text-xs">
          <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
            <label className="inline-flex items-center gap-2 text-stone-600">
              <span>{t("Сұрыптау")}</span>
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
                className="px-2.5 py-1.5 bg-white border border-stone-200 rounded-lg text-xs focus:outline-none focus:border-[#6B1D2F]"
              >
                <option value="default">{t("Әдепкі")}</option>
                <option value="price_asc">{t("Баға: арзаннан қымбатқа")}</option>
                <option value="price_desc">{t("Баға: қымбаттан арзанға")}</option>
                <option value="kcal_asc">{t("Калория: аздан көпке")}</option>
              </select>
            </label>
            <label className="inline-flex items-center gap-2 text-stone-600">
              <span>
                {maxPrice === null
                  ? t("Бағасы: кез келген")
                  : t("Бағасы: {price} ₸ дейін", { price: maxPrice.toLocaleString("ru-RU") })}
              </span>
              <input
                type="range"
                min={200}
                max={priceCeiling}
                step={50}
                value={maxPrice ?? priceCeiling}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  setMaxPrice(v >= priceCeiling ? null : v);
                }}
                aria-label={t("Максималды баға")}
                className="accent-[#6B1D2F] w-32 sm:w-40"
              />
            </label>
            {[
              { on: onlyMicrowave, set: setOnlyMicrowave, label: t("Микротолқында жылытуға болады") },
              { on: onlyDiscount, set: setOnlyDiscount, label: t("Жеңілдікпен (−30%)") },
              { on: onlyFavs, set: setOnlyFavs, label: t("Таңдаулылар") },
            ].map((chip) => (
              <button
                key={chip.label}
                type="button"
                aria-pressed={chip.on}
                onClick={() => chip.set(!chip.on)}
                className={`px-3 py-1.5 font-semibold rounded-full border transition-colors cursor-pointer ${
                  chip.on
                    ? "bg-[#6B1D2F] text-white border-[#6B1D2F]"
                    : "bg-white text-stone-700 border-stone-200 hover:border-stone-300"
                }`}
              >
                {chip.label}
              </button>
            ))}
            {filtersActive && (
              <button
                type="button"
                onClick={resetFilters}
                className="text-[#6B1D2F] font-semibold hover:underline cursor-pointer"
              >
                {t("Сүзгілерді тазалау")}
              </button>
            )}
            <span className="ml-auto text-stone-500 tabular-nums">
              {t("Табылды: {n}", { n: filtered.length })}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="text-stone-500 font-medium">{t("Аллергенсіз:")}</span>
            {ALLERGEN_FILTERS.map((rule) => {
              const active = excludedAllergens.includes(rule.key);
              return (
                <button
                  key={rule.key}
                  type="button"
                  aria-pressed={active}
                  onClick={() => toggleAllergen(rule.key)}
                  className={`px-3 py-1 font-semibold rounded-full border transition-colors cursor-pointer ${
                    active
                      ? "bg-[#181416] text-white border-[#181416]"
                      : "bg-white text-stone-700 border-stone-200 hover:border-stone-300"
                  }`}
                >
                  {t(rule.label)}
                </button>
              );
            })}
          </div>
        </div>

        {/* Product Grid */}
        {filtered.length === 0 ? (
          <div className="bg-white border border-stone-200 rounded-xl py-16 px-6 text-center">
            <p className="text-base font-semibold text-[#181416]">
              {t("Сұранысыңыз бойынша өнім табылмады")}
            </p>
            <p className="mt-1 text-sm text-stone-500">
              {t("Іздеу сөзін өзгертіп көріңіз немесе барлық бөлімдерді таңдаңыз.")}
            </p>
            <button
              type="button"
              onClick={resetFilters}
              className="mt-5 px-4 py-2 text-sm font-semibold text-white bg-[#6B1D2F] rounded-lg hover:bg-[#521422] transition-colors cursor-pointer"
            >
              {t("Барлық мәзірді көрсету")}
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 sm:gap-8">
            {filtered.map((item) => {
              const isAdded = justAddedId === item.id;
              const pricing = getEffectiveDishPrice(item, nowMs);
              const isFav = favorites.includes(item.id);
              const unavailable =
                item.available === false ||
                (!item.isMadeToOrder &&
                  typeof item.stockCount === "number" &&
                  item.stockCount <= 0);
              const lowStock =
                !item.isMadeToOrder &&
                typeof item.stockCount === "number" &&
                item.stockCount > 0 &&
                item.stockCount <= 5;

              return (
                <article
                  key={item.id}
                  onClick={() => onSelectDish(item)}
                  className="group bg-white border border-stone-200 rounded-xl overflow-hidden flex flex-col justify-between transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md cursor-pointer"
                >
                  <div>
                    <div className="relative aspect-[4/3] w-full overflow-hidden bg-stone-100">
                      <button
                        type="button"
                        aria-pressed={isFav}
                        aria-label={isFav ? t("Таңдаулылардан алып тастау") : t("Таңдаулыларға қосу")}
                        onClick={(e) => {
                          e.stopPropagation();
                          onToggleFavorite(item.id);
                        }}
                        className="absolute top-3 right-3 z-10 w-9 h-9 inline-flex items-center justify-center rounded-full bg-white/90 hover:bg-white shadow-sm cursor-pointer"
                      >
                        <Heart
                          className={`w-4.5 h-4.5 ${isFav ? "fill-[#6B1D2F] text-[#6B1D2F]" : "text-stone-500"}`}
                        />
                      </button>
                      {pricing.isDailySpecial && (
                        <span className="absolute top-3 left-3 z-10 px-2.5 py-1 text-[11px] font-semibold bg-[#6B1D2F] text-white rounded-full shadow-sm">
                          {t("Күн ұсынысы −{p}%", { p: item.dailyDiscountPercent ?? 0 })}
                        </span>
                      )}
                      {unavailable && (
                        <div className="absolute inset-0 z-[5] bg-white/70 flex items-center justify-center">
                          <span className="px-3 py-1.5 text-xs font-semibold bg-[#181416] text-white rounded-lg">
                            {t("Қазір жоқ")}
                          </span>
                        </div>
                      )}
                      <SafeImage
                        src={item.image}
                        alt={t(item.name)}
                        fallbackTitle={t(item.name)}
                        className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                      />
                    </div>
                    <div className="p-5 sm:p-6">
                      {/* Unboxed typographic metadata */}
                      <div className="flex flex-wrap items-center gap-2 text-xs text-stone-500">
                        <span className="font-semibold text-[#6B1D2F]">
                          {item.venue}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">{item.weight}</span>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">
                          {item.nutrition.calories} {t("ккал")}
                        </span>
                        {item.options && item.options.length > 0 && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="px-1.5 py-0.5 rounded bg-stone-100 text-stone-700 font-medium">
                              {t("{n} нұсқа", { n: item.options.length })}
                            </span>
                          </>
                        )}
                      </div>

                      <h3 className="mt-2 font-display text-lg font-semibold text-[#181416] leading-snug">
                        {t(item.name)}
                      </h3>

                      {item.rating && (
                        <p className="mt-1.5 inline-flex items-center gap-1.5 text-xs text-stone-600">
                          <Stars value={item.rating.avg} />
                          <span className="font-semibold tabular-nums">{item.rating.avg}</span>
                          <span>({item.rating.count})</span>
                        </p>
                      )}
                      <p className="mt-2 text-sm text-stone-600 line-clamp-2 leading-relaxed">
                        {t(item.description)}
                      </p>

                      {/* Freshness & Shelf-Life / Microwave Info */}
                      <div className="mt-3.5 pt-3 border-t border-stone-100 space-y-1 text-xs">
                        <div className="flex items-center justify-between gap-2 text-stone-600">
                          <span className="inline-flex items-center gap-1.5">
                            <Clock className="w-3.5 h-3.5 text-[#6B1D2F] shrink-0" />
                            <span>
                              {item.isMadeToOrder
                                ? t("Тапсырыспен ~{prepMinutes} мин", { prepMinutes: item.prepMinutes })
                                : t("Дайындалды: {formatClock}", { formatClock: formatClock(item.preparedAt) })}
                            </span>
                          </span>
                          {!item.isMadeToOrder && (
                            <span
                              className={`font-mono tabular-nums font-semibold ${
                                pricing.isDiscounted
                                  ? "text-[#6B1D2F]"
                                  : "text-stone-700"
                              }`}
                            >
                              {pricing.isDiscounted && !pricing.isDailySpecial
                                ? t("{remainingMinutes} мин (-30%)", { remainingMinutes: pricing.remainingMinutes })
                                : t("Срок: {formatRemaining}", { formatRemaining: formatRemaining(pricing.remainingMinutes) })}
                            </span>
                          )}
                        </div>
                        {(item.canMicrowave || lowStock) && (
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            {item.canMicrowave && (
                              <p className="text-[11px] text-stone-500 inline-flex items-center gap-1">
                                <Flame className="w-3 h-3 text-[#6B1D2F]" />
                                <span>{t("Микротолқында жылытуға болады")}</span>
                              </p>
                            )}
                            {lowStock && (
                              <p className="text-[11px] font-semibold text-amber-700 font-mono tabular-nums">
                                {t("Қалды: {n} дана", { n: item.stockCount ?? 0 })}
                              </p>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="px-5 sm:px-6 pb-5 sm:pb-6 pt-3 border-t border-stone-100 flex items-center justify-between gap-4">
                    <div className="flex items-baseline gap-2">
                      <span className="font-mono tabular-nums text-lg font-semibold text-[#181416]">
                        {pricing.price.toLocaleString("ru-RU")} ₸
                      </span>
                      {pricing.isDiscounted && (
                        <span className="font-mono tabular-nums text-xs text-stone-400 line-through">
                          {item.price.toLocaleString("ru-RU")} ₸
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      disabled={unavailable}
                      onClick={(e) => handleQuickAdd(e, item)}
                      className={`disabled:opacity-40 disabled:cursor-not-allowed inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        isAdded
                          ? "bg-[#6B1D2F] text-white"
                          : "bg-stone-100 text-[#181416] hover:bg-[#6B1D2F] hover:text-white"
                      }`}
                    >
                      {isAdded ? (
                        <>
                          <Check className="w-3.5 h-3.5" />
                          <span>{t("Қосылды")}</span>
                        </>
                      ) : (
                        <>
                          <Plus className="w-3.5 h-3.5" />
                          <span>{t("Себетке")}</span>
                        </>
                      )}
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
