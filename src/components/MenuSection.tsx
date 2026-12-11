import { useEffect, useMemo, useState } from "react";
import {
  Armchair,
  Award,
  Bell,
  BellRing,
  Check,
  Clock,
  Coins,
  CupSoda,
  Dices,
  Flame,
  Heart,
  Minus,
  Plus,
  Search,
  ShieldAlert,
  SlidersHorizontal,
  Sparkles,
  User,
  Wand2,
  X,
} from "lucide-react";
import { t } from "../i18n";
import {
  ALLERGEN_FILTER_RULES,
  CATEGORIES,
  STUDENT_COMBOS,
  VENUE_CANTEEN_IMAGE,
  VENUE_URBO_IMAGE,
  VENUE_URBO_MENU_IMAGE,
  VENUE_WEDRINK_IMAGE,
  VENUE_YOGOOD_IMAGE,
  VENUE_YOGOOD_MENU_IMAGE,
  getDefaultMenuOption,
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
import { getNextBreakCountdown } from "../data/hours";
import type { GamificationSummary } from "../lib/gamification";
import { getCartEntryKey } from "./CartDrawer";
import type { CartEntry } from "./CartDrawer";
import { Stars } from "./DishReviews";
import { OpenBadge } from "./OpeningHours";
import { SafeImage } from "./SafeImage";

interface MenuSectionProps {
  items: MenuItem[];
  cart: CartEntry[];
  freshAlerts: FreshBatchAlert[];
  notificationsEnabled: boolean;
  onToggleNotifications: () => void;
  favorites: string[];
  onToggleFavorite: (dishId: string) => void;
  onAddToCart: (item: MenuItem) => void;
  onUpdateCartQuantity: (entryKey: string, delta: number) => void;
  onAddCombo: (combo: StudentCombo) => void;
  onSelectDish: (item: MenuItem) => void;
  freeSeatsCount: number;
  onOpenSeats: () => void;
  onOpenPlanner: () => void;
  selectedVenue?: "Барлығы" | VenueName;
  onVenueChange?: (venue: "Барлығы" | VenueName) => void;
  profileAllergens?: AllergenKey[];
  autoApplyProfileAllergens?: boolean;
  studentName?: string;
  loyaltyPoints?: number;
  onOpenProfile?: () => void;
  onOpenDrinkBuilder?: () => void;
  onOpenRoulette?: () => void;
  gamificationSummary?: GamificationSummary;
}

const PAGE_SIZE = 24;

interface VenueCardMeta {
  id: VenueName;
  title: string;
  subtitle: string;
  floor: string;
  image: string;
  boardKey?: "urbo" | "yogood";
}

const VENUE_CARDS: ReadonlyArray<VenueCardMeta> = [
  {
    id: "CANTEEN",
    title: "CANTEEN",
    subtitle: "Самса, круассан & сэндвич",
    floor: "2-қабат",
    image: VENUE_CANTEEN_IMAGE,
  },
  {
    id: "URBO coffee",
    title: "URBO coffee",
    subtitle: "Кофе, айс латте & смузи",
    floor: "2-қабат",
    image: VENUE_URBO_IMAGE,
    boardKey: "urbo",
  },
  {
    id: "YoGood",
    title: "YoGood",
    subtitle: "Табиғи йогурт & балмұздақ",
    floor: "2-қабат",
    image: VENUE_YOGOOD_IMAGE,
    boardKey: "yogood",
  },
  {
    id: "WeDrink",
    title: "WeDrink",
    subtitle: "Бабл-ти, жеміс шай & сандэ",
    floor: "3-қабат",
    image: VENUE_WEDRINK_IMAGE,
  },
];

function formatClock(iso?: string): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleTimeString("kk-KZ", {
    hour: "2-digit",
    minute: "2-digit",
  });
}

function getOptionSummary(item: MenuItem): string {
  if (!item.options || item.options.length === 0) {
    return item.weight;
  }
  const labels = item.options.map((o) => t(o.label));
  if (labels.length <= 3) {
    return labels.join(" / ");
  }
  return `${labels[0]} – ${labels[labels.length - 1]}`;
}

export function MenuSection({
  items,
  cart,
  freshAlerts,
  notificationsEnabled,
  onToggleNotifications,
  favorites,
  onToggleFavorite,
  onAddToCart,
  onUpdateCartQuantity,
  onAddCombo,
  onSelectDish,
  freeSeatsCount,
  onOpenSeats,
  onOpenPlanner,
  selectedVenue,
  onVenueChange,
  profileAllergens,
  autoApplyProfileAllergens = true,
  studentName,
  loyaltyPoints,
  onOpenProfile,
  onOpenDrinkBuilder,
  onOpenRoulette,
  gamificationSummary,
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
  const [showFilters, setShowFilters] = useState(false);
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [justAddedId, setJustAddedId] = useState<string | null>(null);
  const [justAddedComboId, setJustAddedComboId] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const breakCountdown = useMemo(
    () => getNextBreakCountdown(new Date(nowMs)),
    [nowMs]
  );
  const [sortBy, setSortBy] = useState<
    "default" | "price_asc" | "price_desc" | "kcal_asc"
  >("default");
  const [maxPrice, setMaxPrice] = useState<number | null>(null);
  const [onlyMicrowave, setOnlyMicrowave] = useState(false);
  const [onlyDiscount, setOnlyDiscount] = useState(false);
  const [onlyFavs, setOnlyFavs] = useState(false);
  const [excludedAllergens, setExcludedAllergens] = useState<AllergenKey[]>(
    () => (autoApplyProfileAllergens ? [...(profileAllergens ?? [])] : [])
  );
  const [showBoardPhoto, setShowBoardPhoto] = useState<
    null | "urbo" | "yogood"
  >(null);
  const [dismissedAlertId, setDismissedAlertId] = useState<string | null>(null);

  const profileAllergenKey = autoApplyProfileAllergens
    ? [...(profileAllergens ?? [])].sort().join(",")
    : "";

  useEffect(() => {
    if (!autoApplyProfileAllergens) return;
    setExcludedAllergens(
      profileAllergenKey
        ? (profileAllergenKey.split(",") as AllergenKey[])
        : []
    );
  }, [autoApplyProfileAllergens, profileAllergenKey]);

  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 15000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
  }, [
    activeVenue,
    activeCategory,
    query,
    sortBy,
    maxPrice,
    onlyMicrowave,
    onlyDiscount,
    onlyFavs,
    excludedAllergens,
  ]);

  useEffect(() => {
    if (!showBoardPhoto) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setShowBoardPhoto(null);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [showBoardPhoto]);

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

  const venueCounts = useMemo(() => {
    const counts: Record<VenueName, number> = {
      CANTEEN: 0,
      "URBO coffee": 0,
      YoGood: 0,
      WeDrink: 0,
    };
    for (const item of items) {
      counts[item.venue] = (counts[item.venue] || 0) + 1;
    }
    return counts;
  }, [items]);

  const visibleCategories: ReadonlyArray<"Барлығы" | DishCategory> = useMemo(
    () =>
      activeVenue === "Барлығы"
        ? CATEGORIES
        : CATEGORIES.filter(
            (c) =>
              c === "Барлығы" ||
              items.some((i) => i.venue === activeVenue && i.category === c)
          ),
    [activeVenue, items]
  );

  const effectiveCategory =
    activeVenue === "Барлығы" ||
    activeCategory === "Барлығы" ||
    visibleCategories.includes(activeCategory)
      ? activeCategory
      : "Барлығы";

  const categoryCounts = useMemo(() => {
    const map = new Map<string, number>();
    const scoped =
      activeVenue === "Барлығы"
        ? items
        : items.filter((i) => i.venue === activeVenue);
    map.set("Барлығы", scoped.length);
    for (const item of scoped) {
      map.set(item.category, (map.get(item.category) ?? 0) + 1);
    }
    return map;
  }, [items, activeVenue]);

  const dailySpecials = useMemo(
    () =>
      items.filter(
        (i) =>
          (i.dailyDiscountPercent ?? 0) > 0 &&
          i.available !== false &&
          (i.isMadeToOrder ||
            typeof i.stockCount !== "number" ||
            i.stockCount > 0)
      ),
    [items]
  );

  const priceCeiling = useMemo(
    () => Math.max(...items.map((i) => i.price), 1000),
    [items]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items
      .filter((item) => {
        const matchesVenue =
          activeVenue === "Барлығы" || item.venue === activeVenue;
        const matchesCategory =
          effectiveCategory === "Барлығы" ||
          item.category === effectiveCategory;
        const haystack = !q
          ? ""
          : [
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
          const rule = ALLERGEN_FILTER_RULES.find((f) => f.key === key);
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
        if (sortBy === "price_asc") {
          return (
            getEffectiveDishPrice(a, nowMs).price -
            getEffectiveDishPrice(b, nowMs).price
          );
        }
        if (sortBy === "price_desc") {
          return (
            getEffectiveDishPrice(b, nowMs).price -
            getEffectiveDishPrice(a, nowMs).price
          );
        }
        if (sortBy === "kcal_asc") {
          return a.nutrition.calories - b.nutrition.calories;
        }
        return 0;
      });
  }, [
    items,
    activeVenue,
    effectiveCategory,
    query,
    nowMs,
    maxPrice,
    onlyMicrowave,
    onlyDiscount,
    onlyFavs,
    excludedAllergens,
    favorites,
    sortBy,
  ]);

  const activeExtraFiltersCount =
    (sortBy !== "default" ? 1 : 0) +
    (maxPrice !== null ? 1 : 0) +
    (onlyMicrowave ? 1 : 0) +
    (onlyDiscount ? 1 : 0) +
    (onlyFavs ? 1 : 0) +
    excludedAllergens.length;

  const filtersActive =
    activeVenue !== "Барлығы" ||
    effectiveCategory !== "Барлығы" ||
    query.trim() !== "" ||
    activeExtraFiltersCount > 0;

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
    }, 900);
  }

  function handleQuickAddCombo(combo: StudentCombo) {
    onAddCombo(combo);
    setJustAddedComboId(combo.id);
    setTimeout(() => {
      setJustAddedComboId((curr) => (curr === combo.id ? null : curr));
    }, 1200);
  }

  const latestAlert = freshAlerts[0];
  const displayedItems = filtered.slice(0, visibleCount);
  const remainingCount = Math.max(0, filtered.length - displayedItems.length);

  return (
    <section id="menu" className="bg-[#F7F5F4] animate-fade-in">
      {/* Compact Storefront Header */}
      <div className="bg-white border-b border-stone-200/80">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 py-5 sm:py-6 space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div>
              <div className="flex flex-wrap items-center gap-2 mb-1.5">
                <OpenBadge />
                <span
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold border tabular-nums ${
                    breakCountdown.isNowBreak
                      ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                      : "bg-[#FAF5F6] text-[#6B1D2F] border-[#6B1D2F]/20"
                  }`}
                >
                  <Clock className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    {breakCountdown.isNowBreak
                      ? t("Қазір үзіліс ({time})", {
                          time: breakCountdown.slot.time,
                        })
                      : breakCountdown.isTomorrow
                        ? t("Келесі үзіліс ертең {time}", {
                            time: breakCountdown.slot.time,
                          })
                        : breakCountdown.minutesUntil >= 60
                          ? t("Үзіліске {h} сағ {m} мин ({time})", {
                              h: Math.floor(breakCountdown.minutesUntil / 60),
                              m: breakCountdown.minutesUntil % 60,
                              time: breakCountdown.slot.time,
                            })
                          : t("Үзіліске {min} мин ({time})", {
                              min: breakCountdown.minutesUntil,
                              time: breakCountdown.slot.time,
                            })}
                  </span>
                </span>
                <button
                  type="button"
                  onClick={onOpenSeats}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200 hover:bg-emerald-100 transition-colors cursor-pointer"
                >
                  <Armchair className="w-3.5 h-3.5" />
                  <span className="tabular-nums">
                    {t("{freeSeatsCount} бос үстел", { freeSeatsCount })}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={onOpenPlanner}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-[#6B1D2F]/8 text-[#6B1D2F] hover:bg-[#6B1D2F]/15 transition-colors cursor-pointer"
                >
                  <Wand2 className="w-3.5 h-3.5" />
                  <span>{t("Ақылды таңдау")}</span>
                </button>
                {favorites.length > 0 && (
                  <button
                    type="button"
                    aria-pressed={onlyFavs}
                    onClick={() => setOnlyFavs((v) => !v)}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold border transition-colors cursor-pointer ${
                      onlyFavs
                        ? "bg-[#6B1D2F] text-white border-[#6B1D2F]"
                        : "bg-white text-[#181416] border-stone-200 hover:border-[#6B1D2F]/40"
                    }`}
                  >
                    <Heart
                      className={`w-3.5 h-3.5 ${
                        onlyFavs
                          ? "fill-white text-white"
                          : "text-[#6B1D2F] fill-[#6B1D2F]"
                      }`}
                    />
                    <span className="tabular-nums">
                      {t("Таңдаулылар ({n})", { n: favorites.length })}
                    </span>
                  </button>
                )}
                {onOpenProfile &&
                  (studentName?.trim() || (loyaltyPoints ?? 0) > 0) && (
                    <button
                      type="button"
                      onClick={onOpenProfile}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-50 text-amber-900 border border-amber-200 hover:bg-amber-100 transition-colors cursor-pointer"
                    >
                      {(loyaltyPoints ?? 0) > 0 ? (
                        <>
                          <Coins className="w-3.5 h-3.5 text-amber-600" />
                          <span className="font-mono tabular-nums">
                            {loyaltyPoints} {t("балл")}
                          </span>
                        </>
                      ) : (
                        <>
                          <User className="w-3.5 h-3.5 text-[#6B1D2F]" />
                          <span className="truncate max-w-[120px]">
                            {studentName?.trim().split(/\s+/)[0]}
                          </span>
                        </>
                      )}
                    </button>
                  )}
              </div>
              <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#181416] tracking-tight">
                {t("Yessenov Buffet · Мәзір")}
              </h1>
              <p className="mt-1 text-xs sm:text-sm text-stone-600">
                {t("CANTEEN, URBO coffee, YoGood (2-қабат) және WeDrink (3-қабат) — 123 өнім")}
              </p>
            </div>

            {/* Search + Filters Drawer Toggle + Fresh-Bake Bell */}
            <div className="flex items-center gap-2 w-full lg:w-auto">
              <div className="relative flex-1 lg:w-72">
                <Search
                  className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  strokeWidth={1.8}
                />
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={t("Өнім, кофе немесе құрам...")}
                  aria-label={t("Мәзірден іздеу")}
                  className="w-full pl-10 pr-4 py-2.5 text-sm bg-[#F7F5F4] border border-stone-200 rounded-xl text-[#181416] placeholder:text-stone-400 focus:outline-none focus:bg-white focus:border-[#6B1D2F] transition-colors"
                />
              </div>

              <button
                type="button"
                aria-expanded={showFilters}
                onClick={() => setShowFilters((v) => !v)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2.5 text-xs sm:text-sm font-semibold rounded-xl border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  showFilters || activeExtraFiltersCount > 0
                    ? "bg-[#181416] text-white border-[#181416]"
                    : "bg-white text-[#181416] border-stone-200 hover:border-stone-300"
                }`}
              >
                <SlidersHorizontal className="w-4 h-4" />
                <span className="hidden sm:inline">{t("Сүзгілер")}</span>
                {activeExtraFiltersCount > 0 && (
                  <span className="px-1.5 py-0.5 rounded-full text-[11px] font-mono bg-[#6B1D2F] text-white">
                    {activeExtraFiltersCount}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={onToggleNotifications}
                aria-pressed={notificationsEnabled}
                aria-label={
                  notificationsEnabled
                    ? t("Жаңа піскенде хабарлау қосулы")
                    : t("Жаңа піскенде хабарландыруды қосу")
                }
                title={
                  notificationsEnabled
                    ? t("Жаңа піскенде хабарлау қосулы")
                    : t("Жаңа піскенде хабарландыруды қосу")
                }
                className={`p-2.5 rounded-xl border transition-colors shrink-0 cursor-pointer ${
                  notificationsEnabled
                    ? "bg-[#6B1D2F] text-white border-[#6B1D2F]"
                    : "bg-white text-stone-700 border-stone-200 hover:border-stone-300"
                }`}
              >
                {notificationsEnabled ? (
                  <BellRing className="w-4 h-4" />
                ) : (
                  <Bell className="w-4 h-4 text-[#6B1D2F]" />
                )}
              </button>
            </div>
          </div>

          {/* Sleek Single-Line Live Fresh-Bake Strip */}
          {latestAlert && dismissedAlertId !== latestAlert.id && (
            <div className="flex items-center justify-between gap-3 bg-[#6B1D2F]/[0.05] border border-[#6B1D2F]/15 rounded-xl px-3.5 py-2 text-xs">
              <div className="flex items-center gap-2 min-w-0">
                <Sparkles className="w-3.5 h-3.5 text-[#6B1D2F] shrink-0" />
                <p className="text-[#181416] font-medium truncate">
                  {t("Жаңа піскен өнім: {name} ({qty} дана) — {venue} сөресінде!", {
                    name: t(latestAlert.dishName),
                    qty: latestAlert.quantity,
                    venue: latestAlert.venue,
                  })}
                </p>
                <span className="hidden sm:inline font-mono tabular-nums text-stone-500 shrink-0">
                  · {formatClock(latestAlert.announcedAt)}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setDismissedAlertId(latestAlert.id)}
                aria-label={t("Хабарламаны жабу")}
                className="text-stone-400 hover:text-[#181416] p-0.5 cursor-pointer shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Active Allergen Filter Indicator Chip */}
          {excludedAllergens.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2 bg-stone-100 border border-stone-200 rounded-xl px-3.5 py-2 text-xs">
              <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                <ShieldAlert className="w-3.5 h-3.5 text-[#6B1D2F] shrink-0" />
                <span className="font-medium text-stone-700">
                  {t("Аллергенсіз сүзу белсенді:")}
                </span>
                <span className="font-semibold text-[#181416]">
                  {excludedAllergens
                    .map((key) => {
                      const rule = ALLERGEN_FILTER_RULES.find(
                        (r) => r.key === key
                      );
                      return rule ? t(rule.label) : key;
                    })
                    .join(", ")}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setExcludedAllergens([])}
                aria-label={t("Аллерген сүзгісін өшіру")}
                className="inline-flex items-center gap-1 text-stone-500 hover:text-[#6B1D2F] font-semibold cursor-pointer shrink-0"
              >
                <span>{t("Өшіру")}</span>
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Collapsible Filter Drawer */}
          {showFilters && (
            <div className="bg-[#F7F5F4] border border-stone-200 rounded-2xl p-4 space-y-3.5 text-xs animate-fade-in">
              <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
                <label className="inline-flex items-center gap-2 text-stone-700 font-medium">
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

                <label className="inline-flex items-center gap-2.5 text-stone-700 font-medium">
                  <span>
                    {maxPrice === null
                      ? t("Бағасы: кез келген")
                      : t("Бағасы: {price} ₸ дейін", {
                          price: maxPrice.toLocaleString("ru-RU"),
                        })}
                  </span>
                  <input
                    type="range"
                    min={250}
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

                <div className="flex flex-wrap items-center gap-2">
                  {[
                    {
                      on: onlyMicrowave,
                      set: setOnlyMicrowave,
                      label: t("Микротолқында жылытуға болады"),
                    },
                    {
                      on: onlyDiscount,
                      set: setOnlyDiscount,
                      label: t("Жеңілдікпен (−30%)"),
                    },
                    {
                      on: onlyFavs,
                      set: setOnlyFavs,
                      label: t("Таңдаулылар"),
                    },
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
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2.5 border-t border-stone-200">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-stone-500 font-medium mr-1">
                    {t("Аллергенсіз:")}
                  </span>
                  {ALLERGEN_FILTER_RULES.map((rule) => {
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

                {filtersActive && (
                  <button
                    type="button"
                    onClick={resetFilters}
                    className="text-[#6B1D2F] font-semibold hover:underline cursor-pointer"
                  >
                    {t("Сүзгілерді тазалау")}
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Main Content Container */}
      <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 pt-6 pb-8">
        {/* 4 Brand Cards Strip */}
        <div className="flex items-center justify-between gap-2 mb-3">
          <div className="flex items-center gap-2">
            <h2 className="font-display text-sm sm:text-base font-bold text-[#181416]">
              {t("Нүктені таңдаңыз")}
            </h2>
            {(activeVenue === "Барлығы" || activeVenue === "CANTEEN") && (
              <span className="hidden sm:inline-flex items-center gap-1 text-[11px] font-medium text-stone-600 bg-white border border-stone-200 rounded-full px-2.5 py-0.5">
                <Flame className="w-3 h-3 text-[#6B1D2F]" />
                {t("2 микротолқын · тегін жылыту")}
              </span>
            )}
          </div>
          {activeVenue !== "Барлығы" && (
            <button
              type="button"
              onClick={() => handleVenueSelect("Барлығы")}
              className="text-xs font-semibold text-[#6B1D2F] hover:underline cursor-pointer"
            >
              {t("Барлық нүктелер ({n})", { n: items.length })}
            </button>
          )}
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 mb-7">
          {VENUE_CARDS.map((card) => {
            const isSelected = activeVenue === card.id;
            const count = venueCounts[card.id] ?? 0;
            return (
              <div
                key={card.id}
                className={`group bg-white rounded-2xl border overflow-hidden transition-all flex flex-col justify-between ${
                  isSelected
                    ? "border-[#6B1D2F] ring-2 ring-[#6B1D2F]/20 shadow-sm"
                    : "border-stone-200 hover:border-stone-300"
                }`}
              >
                <button
                  type="button"
                  onClick={() =>
                    handleVenueSelect(isSelected ? "Барлығы" : card.id)
                  }
                  className="text-left cursor-pointer w-full"
                >
                  <div className="relative aspect-[16/9] bg-stone-200 overflow-hidden">
                    <SafeImage
                      src={card.image}
                      alt={card.title}
                      fallbackTitle={card.title}
                      className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/20 to-transparent" />
                    <span className="absolute top-2 right-2 px-2 py-0.5 rounded-full text-[10px] font-mono font-semibold bg-black/55 text-white backdrop-blur-xs">
                      {t(card.floor)}
                    </span>
                    <div className="absolute inset-x-3 bottom-2.5 text-white">
                      <p className="font-display text-sm sm:text-base font-bold leading-tight">
                        {card.title}
                      </p>
                      <p className="text-[11px] text-white/85 truncate mt-0.5">
                        {t(card.subtitle)}
                      </p>
                    </div>
                  </div>
                </button>
                <div className="px-3 py-2 flex items-center justify-between gap-2 text-[11px] bg-white">
                  <span className="font-mono tabular-nums font-semibold text-stone-600">
                    {t("{n} өнім", { n: count })}
                  </span>
                  {card.boardKey ? (
                    <button
                      type="button"
                      onClick={() => setShowBoardPhoto(card.boardKey ?? null)}
                      className="font-semibold text-[#6B1D2F] hover:underline cursor-pointer"
                    >
                      {t("Баға тақтасы")}
                    </button>
                  ) : (
                    <span
                      className={`font-semibold ${
                        isSelected ? "text-[#6B1D2F]" : "text-stone-400"
                      }`}
                    >
                      {isSelected ? t("Таңдалды") : t("Таңдау")}
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* 3-card Student WOW Features Launch Strip */}
        <div className="mb-7">
          <div className="flex items-center justify-between gap-2 mb-2.5">
            <h2 className="font-display text-sm sm:text-base font-bold text-[#181416]">
              {t("Студенттік фишкалар")}
            </h2>
            <span className="text-[11px] font-semibold text-[#6B1D2F]">
              {t("2D конструктор · Рулетка · Факультеттер")}
            </span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <button
              type="button"
              onClick={() => onOpenDrinkBuilder?.()}
              className="group text-left rounded-2xl border border-[#6B1D2F]/20 bg-white hover:border-[#6B1D2F] hover:shadow-sm p-3.5 sm:p-4 flex items-start gap-3 transition-all cursor-pointer"
            >
              <div className="w-10 h-10 rounded-xl bg-[#6B1D2F]/10 text-[#6B1D2F] group-hover:bg-[#6B1D2F] group-hover:text-white flex items-center justify-center shrink-0 transition-colors">
                <CupSoda className="w-5 h-5" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <p className="font-display text-sm font-bold text-[#181416]">
                    {t("Авторлық сусын")}
                  </p>
                  <span className="text-[11px] font-semibold text-[#6B1D2F] shrink-0">
                    {t("Құрастыру →")}
                  </span>
                </div>
                <p className="text-xs text-stone-500 mt-1 leading-snug">
                  {t("2D стақан · сироп, боба және өз атауыңыз")}
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => onOpenRoulette?.()}
              className="group text-left rounded-2xl border border-amber-300/60 bg-amber-50/50 hover:border-[#6B1D2F] hover:bg-white hover:shadow-sm p-3.5 sm:p-4 flex items-start gap-3 transition-all cursor-pointer"
            >
              <div className="w-10 h-10 rounded-xl bg-amber-500 text-white group-hover:bg-[#6B1D2F] flex items-center justify-center shrink-0 transition-colors">
                <Dices className="w-5 h-5" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <p className="font-display text-sm font-bold text-[#181416]">
                    {t("Үзіліс рулеткасы")}
                  </p>
                  <span className="text-[11px] font-semibold text-[#6B1D2F] shrink-0">
                    {t("Айналдыру →")}
                  </span>
                </div>
                <p className="text-xs text-stone-600 mt-1 leading-snug">
                  {t("Не жеуді білмесең — дөңгелек таңдайды + LUCKY5 −5%")}
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => onOpenProfile?.()}
              className="group text-left rounded-2xl border border-stone-200 bg-[#181416] text-white hover:border-[#6B1D2F] p-3.5 sm:p-4 flex items-start gap-3 transition-all cursor-pointer"
            >
              <div className="w-10 h-10 rounded-xl bg-white/10 text-amber-300 flex items-center justify-center shrink-0">
                <Award className="w-5 h-5" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <p className="font-display text-sm font-bold truncate">
                    {gamificationSummary
                      ? `Lv.${gamificationSummary.rank.level} · ${t(gamificationSummary.rank.title)}`
                      : t("Кампус деңгейі")}
                  </p>
                  {gamificationSummary && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-400/20 text-amber-300 text-[10px] font-mono font-bold shrink-0">
                      <Flame className="w-3 h-3" />
                      {gamificationSummary.state.streakDays} {t("күн")}
                    </span>
                  )}
                </div>
                <p className="text-xs text-stone-300 mt-1 flex items-center justify-between gap-2">
                  <span className="font-mono tabular-nums">
                    {gamificationSummary
                      ? `${gamificationSummary.xp} XP · ${gamificationSummary.unlockedCount}/${gamificationSummary.totalAchievements}`
                      : t("Бейдждер мен XP")}
                  </span>
                  <span className="text-[11px] font-semibold text-[#F4B8C4] shrink-0">
                    {t("Факультеттер рейтингі →")}
                  </span>
                </p>
              </div>
            </button>
          </div>
        </div>

        {/* Combos & Daily Specials (hidden when user is filtering/searching) */}
        {!filtersActive && (
          <div className="mb-7 space-y-5">
            {dailySpecials.length > 0 && (
              <div className="rounded-2xl border border-[#6B1D2F]/20 bg-[#6B1D2F]/[0.04] p-4">
                <div className="flex items-center justify-between gap-2 mb-3">
                  <h2 className="font-display text-sm sm:text-base font-bold text-[#6B1D2F]">
                    {t("Күн ұсынысы")}
                  </h2>
                </div>
                <div className="flex items-center gap-3 overflow-x-auto no-scrollbar pb-1">
                  {dailySpecials.map((item) => {
                    const pr = getEffectiveDishPrice(item, nowMs);
                    return (
                      <div
                        key={item.id}
                        onClick={() => onSelectDish(item)}
                        className="shrink-0 flex items-center gap-3 bg-white border border-stone-200 rounded-xl pl-2 pr-3 py-2 cursor-pointer hover:border-[#6B1D2F]/40 transition-colors"
                      >
                        <SafeImage
                          src={item.image}
                          alt={t(item.name)}
                          fallbackTitle={t(item.name)}
                          className="w-11 h-11 rounded-lg object-cover"
                        />
                        <div className="min-w-0">
                          <p className="text-xs sm:text-sm font-semibold text-[#181416] truncate max-w-[11rem]">
                            {t(item.name)}
                          </p>
                          <p className="text-xs tabular-nums">
                            <span className="font-semibold text-[#6B1D2F]">
                              {pr.price.toLocaleString("ru-RU")} ₸
                            </span>{" "}
                            <span className="line-through text-stone-400">
                              {pr.basePrice.toLocaleString("ru-RU")} ₸
                            </span>{" "}
                            <span className="text-[#6B1D2F]">
                              −{item.dailyDiscountPercent}%
                            </span>
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={(e) => handleQuickAdd(e, item)}
                          aria-label={t("Себетке")}
                          className="ml-1 p-2 rounded-lg bg-[#6B1D2F] text-white hover:bg-[#521422] cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            <div>
              <div className="flex items-center justify-between gap-2 mb-3">
                <h2 className="font-display text-sm sm:text-base font-bold text-[#181416]">
                  {t("Студенттік комболар")}
                </h2>
                <span className="text-[11px] sm:text-xs text-stone-500">
                  {t("Себетте автоматты түрде есептеледі")}
                </span>
              </div>

              <div className="flex overflow-x-auto snap-x snap-mandatory gap-3 pb-1 md:grid md:grid-cols-2 lg:grid-cols-4 md:gap-4 no-scrollbar">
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
                  const isAdded = justAddedComboId === combo.id;

                  return (
                    <article
                      key={combo.id}
                      className="min-w-[260px] sm:min-w-[280px] md:min-w-0 snap-start bg-white border border-stone-200 rounded-2xl p-4 flex flex-col justify-between gap-3"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[#6B1D2F]/10 text-[#6B1D2F]">
                            {t(combo.badge)}
                          </span>
                          <span className="px-2 py-0.5 rounded-full text-[11px] font-mono font-bold bg-emerald-100 text-emerald-800">
                            −{combo.discount} ₸
                          </span>
                        </div>
                        <h3 className="mt-2 font-display text-sm font-bold text-[#181416]">
                          {t(combo.name)}
                        </h3>
                        <div className="mt-2 flex items-center -space-x-2">
                          {resolved.map(
                            (r) =>
                              r.dish && (
                                <SafeImage
                                  key={`${combo.id}-${r.req.dishId}`}
                                  src={r.dish.image}
                                  alt={t(r.dish.name)}
                                  fallbackTitle={t(r.dish.name)}
                                  className="w-8 h-8 rounded-lg object-cover border-2 border-white shadow-xs"
                                />
                              )
                          )}
                          <span className="pl-3.5 text-[11px] text-stone-500 truncate">
                            {resolved
                              .map((r) =>
                                r.dish ? t(r.dish.name) : r.req.dishId
                              )
                              .join(" + ")}
                          </span>
                        </div>
                      </div>

                      <div className="pt-2.5 border-t border-stone-100 flex items-center justify-between gap-2">
                        <div className="flex items-baseline gap-1.5">
                          <span className="font-mono tabular-nums text-sm sm:text-base font-bold text-[#181416]">
                            {comboPrice.toLocaleString("ru-RU")} ₸
                          </span>
                          <span className="font-mono tabular-nums text-[11px] text-stone-400 line-through">
                            {baseSum.toLocaleString("ru-RU")} ₸
                          </span>
                        </div>
                        <button
                          type="button"
                          disabled={!comboAvailable}
                          onClick={() => handleQuickAddCombo(combo)}
                          className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                            isAdded
                              ? "bg-emerald-700 text-white"
                              : "bg-[#6B1D2F] hover:bg-[#521422] text-white"
                          }`}
                        >
                          {!comboAvailable ? (
                            <span>{t("Жоқ")}</span>
                          ) : isAdded ? (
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
            </div>
          </div>
        )}

        {/* Full-Width Sticky Category Pill Rail (separate from venue cards!) */}
        <div className="sticky top-16 z-20 -mx-3 px-3 sm:mx-0 sm:px-0 py-2.5 mb-5 bg-[#F7F5F4]/95 backdrop-blur-md border-y border-stone-200/70">
          <div
            role="tablist"
            aria-label={t("Мәзір санаттары")}
            className="flex items-center gap-2 overflow-x-auto no-scrollbar"
          >
            {visibleCategories.map((category) => {
              const isActive = effectiveCategory === category;
              const cnt = categoryCounts.get(category) ?? 0;
              return (
                <button
                  key={category}
                  role="tab"
                  aria-selected={isActive}
                  type="button"
                  onClick={() => setActiveCategory(category)}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-full border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    isActive
                      ? "bg-[#181416] text-white border-[#181416]"
                      : "bg-white text-stone-700 border-stone-200 hover:border-stone-300"
                  }`}
                >
                  <span>{t(category)}</span>
                  <span
                    className={`font-mono tabular-nums text-[10px] ${
                      isActive ? "text-stone-300" : "text-stone-400"
                    }`}
                  >
                    {cnt}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Active Filter Summary Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4 text-xs">
          <span className="text-stone-500 font-medium tabular-nums">
            {t("Көрсетілгені: {shown} / {total}", {
              shown: displayedItems.length,
              total: filtered.length,
            })}
          </span>
          {filtersActive && (
            <button
              type="button"
              onClick={resetFilters}
              className="text-[#6B1D2F] font-semibold hover:underline cursor-pointer"
            >
              {t("Сүзгілерді тазалау")}
            </button>
          )}
        </div>

        {/* Product Grid */}
        {filtered.length === 0 ? (
          <div className="bg-white border border-stone-200 rounded-2xl py-14 px-6 text-center">
            <p className="text-base font-semibold text-[#181416]">
              {t("Сұранысыңыз бойынша өнім табылмады")}
            </p>
            <p className="mt-1 text-sm text-stone-500">
              {t("Іздеу сөзін өзгертіп көріңіз немесе барлық бөлімдерді таңдаңыз.")}
            </p>
            <button
              type="button"
              onClick={resetFilters}
              className="mt-5 px-4 py-2 text-sm font-semibold text-white bg-[#6B1D2F] rounded-xl hover:bg-[#521422] transition-colors cursor-pointer"
            >
              {t("Барлық мәзірді көрсету")}
            </button>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-5">
              {displayedItems.map((item) => {
                const isAdded = justAddedId === item.id;
                const pricing = getEffectiveDishPrice(item, nowMs);
                const isFav = favorites.includes(item.id);
                const hasMultiOptions = Boolean(
                  item.options && item.options.length > 1
                );
                const defaultOpt = getDefaultMenuOption(item);
                const defaultEntryKey = getCartEntryKey(
                  item.id,
                  defaultOpt?.label
                );
                const qtyInCart = cart
                  .filter((e) => e.dish.id === item.id)
                  .reduce((sum, e) => sum + e.quantity, 0);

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

                const topBadge = pricing.isDailySpecial
                  ? `−${item.dailyDiscountPercent ?? 0}%`
                  : pricing.isDiscounted
                    ? "−30%"
                    : lowStock
                      ? t("Қалды: {n}", { n: item.stockCount ?? 0 })
                      : null;

                return (
                  <article
                    key={item.id}
                    onClick={() => onSelectDish(item)}
                    className={`group bg-white border rounded-2xl overflow-hidden flex flex-col justify-between transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md cursor-pointer ${
                      qtyInCart > 0
                        ? "border-[#6B1D2F]/45 ring-1 ring-[#6B1D2F]/15"
                        : "border-stone-200"
                    }`}
                  >
                    <div>
                      <div className="relative aspect-square sm:aspect-[4/3] w-full overflow-hidden bg-stone-100">
                        <button
                          type="button"
                          aria-pressed={isFav}
                          aria-label={
                            isFav
                              ? t("Таңдаулылардан алып тастау")
                              : t("Таңдаулыларға қосу")
                          }
                          onClick={(e) => {
                            e.stopPropagation();
                            onToggleFavorite(item.id);
                          }}
                          className="absolute top-2.5 right-2.5 z-10 w-8 h-8 inline-flex items-center justify-center rounded-full bg-white/90 hover:bg-white shadow-xs cursor-pointer"
                        >
                          <Heart
                            className={`w-4 h-4 ${
                              isFav
                                ? "fill-[#6B1D2F] text-[#6B1D2F]"
                                : "text-stone-500"
                            }`}
                          />
                        </button>

                        {topBadge && (
                          <span className="absolute top-2.5 left-2.5 z-10 px-2 py-0.5 text-[10px] font-bold bg-[#6B1D2F] text-white rounded-full shadow-xs">
                            {topBadge}
                          </span>
                        )}

                        {unavailable && (
                          <div className="absolute inset-0 z-[5] bg-white/75 flex items-center justify-center">
                            <span className="px-2.5 py-1 text-xs font-semibold bg-[#181416] text-white rounded-lg">
                              {t("Жоқ")}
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

                      <div className="p-3 sm:p-4 pb-2 space-y-1.5">
                        <div className="flex items-center gap-1.5 text-[11px] text-stone-500 min-w-0">
                          <span className="font-semibold text-[#6B1D2F] truncate">
                            {item.venue}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums shrink-0">
                            {item.nutrition.calories} {t("ккал")}
                          </span>
                          {item.rating && (
                            <span className="hidden sm:inline-flex items-center gap-1 ml-auto shrink-0">
                              <Stars value={item.rating.avg} />
                              <span className="font-semibold tabular-nums">
                                {item.rating.avg}
                              </span>
                            </span>
                          )}
                        </div>

                        <h3 className="font-display text-[13px] sm:text-[15px] font-semibold text-[#181416] leading-snug line-clamp-2 min-h-[2.35rem]">
                          {t(item.name)}
                        </h3>

                        <div className="flex items-center gap-1.5 text-[11px] text-stone-500 min-w-0">
                          <span className="truncate">{getOptionSummary(item)}</span>
                          {item.canMicrowave && (
                            <Flame
                              className="w-3 h-3 text-[#6B1D2F] shrink-0"
                              aria-label={t("Микротолқында жылытуға болады")}
                            />
                          )}
                          {!item.isMadeToOrder &&
                            pricing.isDiscounted &&
                            !pricing.isDailySpecial && (
                              <span className="inline-flex items-center gap-0.5 text-[#6B1D2F] font-mono shrink-0 ml-auto">
                                <Clock className="w-3 h-3" />
                                {pricing.remainingMinutes}м
                              </span>
                            )}
                        </div>
                      </div>
                    </div>

                    <div className="px-3 sm:px-4 pb-3 sm:pb-4 pt-1 flex items-center justify-between gap-2">
                      <div className="flex flex-col leading-tight">
                        <span className="font-mono tabular-nums text-sm sm:text-base font-bold text-[#181416]">
                          {pricing.price.toLocaleString("ru-RU")} ₸
                        </span>
                        {pricing.isDiscounted && (
                          <span className="font-mono tabular-nums text-[10px] text-stone-400 line-through">
                            {item.price.toLocaleString("ru-RU")} ₸
                          </span>
                        )}
                      </div>

                      {unavailable ? (
                        <span className="px-2.5 py-1.5 text-[11px] font-semibold rounded-xl bg-stone-100 text-stone-400">
                          {t("Жоқ")}
                        </span>
                      ) : qtyInCart > 0 && !hasMultiOptions ? (
                        <div
                          onClick={(e) => e.stopPropagation()}
                          className="inline-flex items-center rounded-xl bg-[#6B1D2F] text-white overflow-hidden shadow-xs"
                        >
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateCartQuantity(defaultEntryKey, -1)
                            }
                            aria-label={t("Санын азайту")}
                            className="w-7 h-8 sm:w-8 flex items-center justify-center hover:bg-[#521422] transition-colors cursor-pointer"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <span className="px-1.5 font-mono tabular-nums text-xs font-bold">
                            {qtyInCart}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateCartQuantity(defaultEntryKey, 1)
                            }
                            aria-label={t("Санын көбейту")}
                            className="w-7 h-8 sm:w-8 flex items-center justify-center hover:bg-[#521422] transition-colors cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ) : qtyInCart > 0 ? (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onSelectDish(item);
                          }}
                          className="inline-flex items-center gap-1 px-2.5 h-8 rounded-xl bg-[#6B1D2F] hover:bg-[#521422] text-white text-xs font-bold transition-colors cursor-pointer"
                        >
                          <span className="font-mono tabular-nums">
                            {qtyInCart}
                          </span>
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      ) : hasMultiOptions ? (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onSelectDish(item);
                          }}
                          aria-label={t("{name} нұсқасын таңдау", {
                            name: t(item.name),
                          })}
                          className="inline-flex items-center gap-1 px-2.5 h-8 sm:h-9 rounded-xl bg-[#F7F5F4] hover:bg-[#6B1D2F] hover:text-white text-[#181416] text-xs font-semibold border border-stone-200/80 transition-colors cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span className="hidden sm:inline">{t("Таңдау")}</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={(e) => handleQuickAdd(e, item)}
                          aria-label={t("{name} себетке қосу", {
                            name: t(item.name),
                          })}
                          className={`inline-flex items-center justify-center w-9 h-8 sm:h-9 rounded-xl transition-colors cursor-pointer ${
                            isAdded
                              ? "bg-[#6B1D2F] text-white"
                              : "bg-[#F7F5F4] hover:bg-[#6B1D2F] hover:text-white text-[#181416] border border-stone-200/80"
                          }`}
                        >
                          {isAdded ? (
                            <Check className="w-4 h-4" />
                          ) : (
                            <Plus className="w-4 h-4" />
                          )}
                        </button>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>

            {remainingCount > 0 && (
              <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() =>
                    setVisibleCount((prev) => prev + PAGE_SIZE)
                  }
                  className="px-5 py-2.5 rounded-xl bg-white border border-stone-300 hover:border-[#6B1D2F] text-sm font-semibold text-[#181416] hover:text-[#6B1D2F] transition-colors cursor-pointer"
                >
                  {t("Тағы көрсету ({n})", {
                    n: Math.min(PAGE_SIZE, remainingCount),
                  })}
                </button>
                <button
                  type="button"
                  onClick={() => setVisibleCount(filtered.length)}
                  className="px-4 py-2.5 rounded-xl text-xs font-semibold text-stone-600 hover:text-[#6B1D2F] cursor-pointer"
                >
                  {t("Барлығын көрсету")} ({filtered.length})
                </button>
              </div>
            )}
          </>
        )}
      </div>

      {/* Menu Board Photo Modal */}
      {showBoardPhoto && (
        <div
          className="fixed inset-0 z-50 bg-[#181416]/75 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setShowBoardPhoto(null)}
          role="dialog"
          aria-modal="true"
        >
          <div
            className="bg-white rounded-2xl max-w-2xl w-full p-4 sm:p-5 shadow-2xl space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3">
              <h3 className="font-display text-base sm:text-lg font-bold text-[#181416]">
                {showBoardPhoto === "urbo"
                  ? t("URBO Coffee — 2-қабат ресми баға мәзірі")
                  : t("YoGood — Балмұздақ, Йогурт және Жеміс шайы мәзірі")}
              </h3>
              <button
                type="button"
                onClick={() => setShowBoardPhoto(null)}
                aria-label={t("Жабу")}
                className="p-2 rounded-lg text-stone-500 hover:text-[#181416] hover:bg-stone-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="max-h-[75vh] overflow-y-auto rounded-xl border border-stone-200 bg-stone-100">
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
        </div>
      )}
    </section>
  );
}
