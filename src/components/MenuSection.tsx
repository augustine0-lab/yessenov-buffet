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
  Gamepad2,
  Gift,
  Heart,
  KeyRound,
  Mic,
  Minus,
  Plus,
  Search,
  ShieldAlert,
  SlidersHorizontal,
  Sparkles,
  Trophy,
  User,
  Users,
  Wand2,
  X,
  Zap,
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
import { formatPanicTimer, isPanicQuickItem } from "../lib/panicMode";
import { getVenueTheme } from "../lib/venueTheme";
import type { YusikState } from "../lib/yusikPet";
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
  panicModeActive?: boolean;
  panicSecondsLeft?: number;
  onTogglePanicMode?: () => void;
  onTriggerPanicExpressCombo?: () => void;
  onOpenSwipeMenu?: () => void;
  secretMenuUnlocked?: boolean;
  onOpenSecretMenu?: () => void;
  yusikState?: YusikState;
  onOpenArcade?: () => void;
  onOpenGiftCoffee?: () => void;
  onOpenGroupOrder?: () => void;
  onOpenVoiceBarista?: () => void;
  onOpenTasteBattle?: () => void;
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
  panicModeActive = false,
  panicSecondsLeft = 300,
  onTogglePanicMode,
  onTriggerPanicExpressCombo,
  onOpenSwipeMenu,
  secretMenuUnlocked = false,
  onOpenSecretMenu,
  yusikState,
  onOpenArcade,
  onOpenGiftCoffee,
  onOpenGroupOrder,
  onOpenVoiceBarista,
  onOpenTasteBattle,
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
    panicModeActive,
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
        if (panicModeActive && !isPanicQuickItem(item)) {
          return false;
        }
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
        if (panicModeActive) {
          const aShelf = a.isMadeToOrder ? 1 : 0;
          const bShelf = b.isMadeToOrder ? 1 : 0;
          if (aShelf !== bShelf) return aShelf - bShelf;
          if (a.prepMinutes !== b.prepMinutes) return a.prepMinutes - b.prepMinutes;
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
    panicModeActive,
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
    <section id="menu" className="bg-[#FFFBF5] animate-fade-in">
      {/* Warm Sunlit Foodcourt Header */}
      <div className="hero-foodcourt border-b border-orange-200/70">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 py-5 sm:py-6 space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div>
              <div className="flex flex-wrap items-center gap-2 mb-1.5">
                <OpenBadge />
                <span
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold border tabular-nums ${
                    breakCountdown.isNowBreak
                      ? "bg-emerald-100/80 text-emerald-900 border-emerald-200"
                      : "bg-orange-100/80 text-[#C2410C] border-orange-200"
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
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-100/80 text-emerald-900 border border-emerald-200 hover:bg-emerald-200/80 transition-colors cursor-pointer"
                >
                  <Armchair className="w-3.5 h-3.5" />
                  <span className="tabular-nums">
                    {t("{freeSeatsCount} бос үстел", { freeSeatsCount })}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={onOpenPlanner}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-amber-100 text-amber-900 border border-amber-200 hover:bg-amber-200/80 transition-colors cursor-pointer"
                >
                  <Wand2 className="w-3.5 h-3.5" />
                  <span>{t("Ақылды таңдау")}</span>
                </button>
                {favorites.length > 0 && (
                  <button
                    type="button"
                    aria-pressed={onlyFavs}
                    onClick={() => setOnlyFavs((v) => !v)}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold border transition-colors cursor-pointer ${
                      onlyFavs
                        ? "bg-[#E11D74] text-white border-[#E11D74]"
                        : "bg-pink-50 text-pink-700 border-pink-200 hover:border-pink-300"
                    }`}
                  >
                    <Heart
                      className={`w-3.5 h-3.5 ${
                        onlyFavs
                          ? "fill-white text-white"
                          : "text-[#E11D74] fill-[#E11D74]"
                      }`}
                    />
                    <span className="tabular-nums">
                      {t("Таңдаулылар ({n})", { n: favorites.length })}
                    </span>
                  </button>
                )}
                {onTogglePanicMode && (
                  <button
                    type="button"
                    aria-pressed={panicModeActive}
                    onClick={onTogglePanicMode}
                    className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-extrabold border transition-all cursor-pointer ${
                      panicModeActive
                        ? "bg-[#E11D74] text-white border-[#E11D74] animate-panic-pulse shadow-sm"
                        : "bg-rose-100 text-[#E11D74] border-rose-200 hover:bg-rose-200/80"
                    }`}
                  >
                    <Zap className="w-3.5 h-3.5" />
                    <span>
                      {panicModeActive
                        ? `${t("ТУРБО")} · ${formatPanicTimer(panicSecondsLeft)}`
                        : t("Параға 5 мин! ⚡")}
                    </span>
                  </button>
                )}
                {secretMenuUnlocked && onOpenSecretMenu && (
                  <button
                    type="button"
                    onClick={onOpenSecretMenu}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-extrabold bg-[#231815] text-amber-300 border border-amber-400/50 hover:bg-black transition-colors cursor-pointer"
                  >
                    <KeyRound className="w-3.5 h-3.5" />
                    <span>{t("Құпия мәзір")}</span>
                  </button>
                )}
                {onOpenProfile &&
                  (studentName?.trim() || (loyaltyPoints ?? 0) > 0) && (
                    <button
                      type="button"
                      onClick={onOpenProfile}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-white text-[#231815] border border-orange-200 hover:border-[#F05A28] transition-colors cursor-pointer shadow-xs"
                    >
                      {(loyaltyPoints ?? 0) > 0 ? (
                        <>
                          <Coins className="w-3.5 h-3.5 text-amber-500" />
                          <span className="font-mono tabular-nums">
                            {loyaltyPoints} {t("балл")}
                          </span>
                        </>
                      ) : (
                        <>
                          <User className="w-3.5 h-3.5 text-[#F05A28]" />
                          <span className="truncate max-w-[120px]">
                            {studentName?.trim().split(/\s+/)[0]}
                          </span>
                        </>
                      )}
                    </button>
                  )}
              </div>
              <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-[#231815] tracking-tight">
                {t("Yessenov Buffet · Мәзір")}
              </h1>
              <p className="mt-1 text-xs sm:text-sm text-stone-600">
                {t("CANTEEN, URBO coffee, YoGood (2-қабат) және WeDrink (3-қабат) — 123 өнім")}
              </p>
            </div>

            {/* Search + Voice Barista + Filters Drawer Toggle + Fresh-Bake Bell */}
            <div className="flex items-center gap-2 w-full lg:w-auto">
              <div className="relative flex-1 lg:w-72">
                <Search
                  className="w-4 h-4 text-orange-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  strokeWidth={2}
                />
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={t("Өнім, кофе немесе құрам...")}
                  aria-label={t("Мәзірден іздеу")}
                  className="w-full pl-10 pr-4 py-2.5 text-sm bg-white border border-orange-200/80 rounded-2xl text-[#231815] placeholder:text-stone-400 focus:outline-none focus:border-[#F05A28] shadow-xs transition-colors"
                />
              </div>

              <button
                type="button"
                onClick={() => onOpenVoiceBarista?.()}
                aria-label={t("Дауыстық бариста")}
                title={t("Дауыстық бариста")}
                className="inline-flex items-center justify-center w-10 h-10 rounded-2xl bg-gradient-to-br from-[#F05A28] to-[#E11D74] text-white shadow-sm shadow-orange-500/25 hover:scale-105 transition-transform shrink-0 cursor-pointer"
              >
                <Mic className="w-4 h-4" />
              </button>

              <button
                type="button"
                aria-expanded={showFilters}
                onClick={() => setShowFilters((v) => !v)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2.5 text-xs sm:text-sm font-bold rounded-2xl border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  showFilters || activeExtraFiltersCount > 0
                    ? "bg-[#F05A28] text-white border-[#F05A28] shadow-xs"
                    : "bg-white text-[#231815] border-orange-200/80 hover:border-[#F05A28]"
                }`}
              >
                <SlidersHorizontal className="w-4 h-4" />
                <span className="hidden sm:inline">{t("Сүзгілер")}</span>
                {activeExtraFiltersCount > 0 && (
                  <span className="px-1.5 py-0.5 rounded-full text-[11px] font-mono bg-white/25 text-white">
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
                className={`p-2.5 rounded-2xl border transition-colors shrink-0 cursor-pointer ${
                  notificationsEnabled
                    ? "bg-[#F05A28] text-white border-[#F05A28]"
                    : "bg-white text-[#231815] border-orange-200/80 hover:border-[#F05A28]"
                }`}
              >
                {notificationsEnabled ? (
                  <BellRing className="w-4 h-4" />
                ) : (
                  <Bell className="w-4 h-4 text-[#F05A28]" />
                )}
              </button>
            </div>
          </div>

          {/* Active Turbo Panic Mode Banner */}
          {panicModeActive && (
            <div className="rounded-3xl bg-gradient-to-r from-[#E11D74] via-[#F05A28] to-[#F59E0B] text-white p-4 shadow-lg flex flex-col md:flex-row md:items-center justify-between gap-3 animate-fade-in">
              <div className="flex items-start sm:items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-2xl bg-white/20 border border-white/30 flex items-center justify-center shrink-0">
                  <Zap className="w-5 h-5 text-white" />
                </div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-display text-sm sm:text-base font-extrabold">
                      {t("Турбо-режим «Параға 5 мин!» белсенді")}
                    </span>
                    <span className="px-2.5 py-0.5 rounded-full bg-[#231815]/85 text-amber-300 font-mono text-xs font-extrabold tabular-nums">
                      {formatPanicTimer(panicSecondsLeft)}
                    </span>
                  </div>
                  <p className="text-xs text-white/95 mt-0.5">
                    {t("Тек сөреде дайын және 1–2 минутта берілетін жылдам өнімдер қалдырылды!")}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {onTriggerPanicExpressCombo && (
                  <button
                    type="button"
                    onClick={onTriggerPanicExpressCombo}
                    className="px-4 py-2 rounded-full bg-white text-[#E11D74] hover:bg-amber-50 text-xs font-extrabold shadow-sm cursor-pointer transition-colors"
                  >
                    {t("Экспресс-комбо: Самса + Сусын ⚡")}
                  </button>
                )}
                {onTogglePanicMode && (
                  <button
                    type="button"
                    onClick={onTogglePanicMode}
                    className="px-3.5 py-2 rounded-full bg-black/20 hover:bg-black/30 text-white text-xs font-bold cursor-pointer transition-colors"
                  >
                    {t("Өшіру")}
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Sleek Single-Line Live Fresh-Bake Strip */}
          {latestAlert && dismissedAlertId !== latestAlert.id && (
            <div className="flex items-center justify-between gap-3 bg-gradient-to-r from-orange-50 via-amber-50/90 to-rose-50/80 border border-orange-200/80 rounded-2xl px-3.5 py-2 text-xs shadow-xs">
              <div className="flex items-center gap-2 min-w-0">
                <Sparkles className="w-4 h-4 text-[#F05A28] shrink-0" />
                <p className="text-[#231815] font-semibold truncate">
                  {t("Жаңа піскен өнім: {name} ({qty} дана) — {venue} сөресінде!", {
                    name: t(latestAlert.dishName),
                    qty: latestAlert.quantity,
                    venue: latestAlert.venue,
                  })}
                </p>
                <span className="hidden sm:inline font-mono tabular-nums text-orange-700/80 shrink-0">
                  · {formatClock(latestAlert.announcedAt)}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setDismissedAlertId(latestAlert.id)}
                aria-label={t("Хабарламаны жабу")}
                className="text-orange-700/70 hover:text-[#231815] p-0.5 cursor-pointer shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Active Allergen Filter Indicator Chip */}
          {excludedAllergens.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2 bg-[#FFF3E6] border border-orange-200/80 rounded-2xl px-3.5 py-2 text-xs">
              <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                <ShieldAlert className="w-3.5 h-3.5 text-[#F05A28] shrink-0" />
                <span className="font-semibold text-stone-700">
                  {t("Аллергенсіз сүзу белсенді:")}
                </span>
                <span className="font-bold text-[#231815]">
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
                className="inline-flex items-center gap-1 text-[#D94618] hover:underline font-bold cursor-pointer shrink-0"
              >
                <span>{t("Өшіру")}</span>
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Collapsible Filter Drawer */}
          {showFilters && (
            <div className="bg-white/95 border border-orange-200/80 rounded-3xl food-card p-4 space-y-3.5 text-xs animate-fade-in">
              <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
                <label className="inline-flex items-center gap-2 text-stone-700 font-semibold">
                  <span>{t("Сұрыптау")}</span>
                  <select
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
                    className="px-3 py-1.5 bg-[#FFF6EC] border border-orange-200/80 rounded-xl text-xs font-semibold text-[#231815] focus:outline-none focus:border-[#F05A28]"
                  >
                    <option value="default">{t("Әдепкі")}</option>
                    <option value="price_asc">{t("Баға: арзаннан қымбатқа")}</option>
                    <option value="price_desc">{t("Баға: қымбаттан арзанға")}</option>
                    <option value="kcal_asc">{t("Калория: аздан көпке")}</option>
                  </select>
                </label>

                <label className="inline-flex items-center gap-2.5 text-stone-700 font-semibold">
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
                    className="accent-[#F05A28] w-32 sm:w-40"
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
                      className={`px-3 py-1.5 font-bold rounded-full border transition-colors cursor-pointer ${
                        chip.on
                          ? "bg-[#F05A28] text-white border-[#F05A28]"
                          : "bg-[#FFF6EC] text-stone-700 border-orange-200/70 hover:border-orange-300"
                      }`}
                    >
                      {chip.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2.5 border-t border-orange-200/60">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-stone-500 font-semibold mr-1">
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
                        className={`px-3 py-1 font-bold rounded-full border transition-colors cursor-pointer ${
                          active
                            ? "bg-[#231815] text-white border-[#231815]"
                            : "bg-[#FFF6EC] text-stone-700 border-orange-200/70 hover:border-orange-300"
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
                    className="text-[#F05A28] font-bold hover:underline cursor-pointer"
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
            <h2 className="font-display text-sm sm:text-base font-extrabold text-[#231815]">
              {t("Нүктені таңдаңыз")}
            </h2>
            {(activeVenue === "Барлығы" || activeVenue === "CANTEEN") && (
              <span className="hidden sm:inline-flex items-center gap-1 text-[11px] font-semibold text-amber-900 bg-amber-100/80 border border-amber-200 rounded-full px-2.5 py-0.5">
                <Flame className="w-3 h-3 text-[#F05A28]" />
                {t("2 микротолқын · тегін жылыту")}
              </span>
            )}
          </div>
          {activeVenue !== "Барлығы" && (
            <button
              type="button"
              onClick={() => handleVenueSelect("Барлығы")}
              className="text-xs font-bold text-[#F05A28] hover:underline cursor-pointer"
            >
              {t("Барлық нүктелер ({n})", { n: items.length })}
            </button>
          )}
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 mb-7">
          {VENUE_CARDS.map((card) => {
            const isSelected = activeVenue === card.id;
            const count = venueCounts[card.id] ?? 0;
            const vTheme = getVenueTheme(card.id);
            return (
              <div
                key={card.id}
                className={`group bg-white rounded-3xl border overflow-hidden food-card food-card-hover flex flex-col justify-between ${
                  isSelected
                    ? vTheme.cardSelectedClass
                    : "border-orange-200/70 hover:border-orange-300"
                }`}
              >
                <button
                  type="button"
                  onClick={() =>
                    handleVenueSelect(isSelected ? "Барлығы" : card.id)
                  }
                  className="text-left cursor-pointer w-full"
                >
                  <div className="relative aspect-[16/9] bg-[#FFF3E6] overflow-hidden">
                    <SafeImage
                      src={card.image}
                      alt={card.title}
                      fallbackTitle={card.title}
                      className="w-full h-full object-cover group-hover:scale-[1.04] transition-transform duration-300"
                    />
                    <div
                      className={`absolute inset-0 bg-gradient-to-t ${vTheme.overlayGradient}`}
                    />
                    <span
                      className={`absolute top-2.5 right-2.5 px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold shadow-xs ${vTheme.tagBg}`}
                    >
                      {t(card.floor)}
                    </span>
                    <div className="absolute inset-x-3 bottom-2.5 text-white">
                      <p className="font-display text-sm sm:text-base font-extrabold leading-tight">
                        {card.title}
                      </p>
                      <p className="text-[11px] text-white/90 truncate mt-0.5">
                        {t(card.subtitle)}
                      </p>
                    </div>
                  </div>
                </button>
                <div className="px-3.5 py-2.5 flex items-center justify-between gap-2 text-[11px] bg-white">
                  <span className="font-mono tabular-nums font-bold text-stone-600">
                    {t("{n} өнім", { n: count })}
                  </span>
                  {card.boardKey ? (
                    <button
                      type="button"
                      onClick={() => setShowBoardPhoto(card.boardKey ?? null)}
                      className="font-bold text-[#F05A28] hover:underline cursor-pointer"
                    >
                      {t("Баға тақтасы")}
                    </button>
                  ) : (
                    <span
                      className={`font-bold ${
                        isSelected ? "text-[#F05A28]" : "text-stone-400"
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

        {/* 8-card Student WOW Features Launch Strip */}
        <div id="wow-strip-anchor" className="mb-7 scroll-mt-20">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
            <h2 className="font-display text-sm sm:text-base font-extrabold text-[#231815]">
              {t("Студенттік фишкалар")}
            </h2>
            <span className="text-[11px] font-bold text-[#F05A28]">
              {t("Конструктор · Свайп · Аркада · Сыйлық · Топтық тапсырыс · Дәм шайқасы")}
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <button
              type="button"
              onClick={() => onOpenDrinkBuilder?.()}
              className="group text-left rounded-3xl border border-pink-200/80 bg-gradient-to-br from-pink-50 via-rose-50/70 to-white food-card food-card-hover p-3.5 sm:p-4 flex items-start gap-3 cursor-pointer"
            >
              <div className="w-10 h-10 rounded-2xl bg-[#E11D74] text-white shadow-sm shadow-pink-500/25 flex items-center justify-center shrink-0 transition-transform group-hover:scale-105">
                <CupSoda className="w-5 h-5" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <p className="font-display text-sm font-extrabold text-[#231815]">
                    {t("Авторлық сусын")}
                  </p>
                  <span className="text-[11px] font-bold text-[#E11D74] shrink-0">
                    {t("Құрастыру →")}
                  </span>
                </div>
                <p className="text-xs text-stone-600 mt-1 leading-snug">
                  {t("2D стақан · сироп, боба және өз атауыңыз")}
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => onOpenSwipeMenu?.()}
              className="group text-left rounded-3xl border border-orange-200/80 bg-gradient-to-br from-orange-50 via-rose-50/60 to-white food-card food-card-hover p-3.5 sm:p-4 flex items-start gap-3 cursor-pointer"
            >
              <div className="w-10 h-10 rounded-2xl bg-[#F05A28] text-white shadow-sm shadow-orange-500/25 flex items-center justify-center shrink-0 transition-transform group-hover:scale-105">
                <Flame className="w-5 h-5" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <p className="font-display text-sm font-extrabold text-[#231815]">
                    {t("Свайп-меню")}
                  </p>
                  <span className="text-[11px] font-bold text-[#F05A28] shrink-0">
                    {t("Мэтч табу →")}
                  </span>
                </div>
                <p className="text-xs text-stone-600 mt-1 leading-snug">
                  {t("Оңға-солға свайпта — 10 сек ішінде идеалды себет!")}
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => onOpenRoulette?.()}
              className="group text-left rounded-3xl border border-amber-200/80 bg-gradient-to-br from-amber-50 via-orange-50/70 to-white food-card food-card-hover p-3.5 sm:p-4 flex items-start gap-3 cursor-pointer"
            >
              <div className="w-10 h-10 rounded-2xl bg-[#F59E0B] text-white shadow-sm shadow-amber-500/25 flex items-center justify-center shrink-0 transition-transform group-hover:scale-105">
                <Dices className="w-5 h-5" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <p className="font-display text-sm font-extrabold text-[#231815]">
                    {t("Үзіліс рулеткасы")}
                  </p>
                  <span className="text-[11px] font-bold text-[#D94618] shrink-0">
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
              className="group text-left rounded-3xl bg-gradient-to-br from-[#F05A28] via-[#E84545] to-[#D92D6B] text-white shadow-lg shadow-orange-500/20 food-card-hover p-3.5 sm:p-4 flex items-start gap-3 cursor-pointer"
            >
              <div className="w-10 h-10 rounded-2xl bg-white/20 border border-white/25 text-amber-200 flex items-center justify-center shrink-0">
                <Award className="w-5 h-5" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <p className="font-display text-sm font-extrabold truncate">
                    {gamificationSummary
                      ? `Lv.${gamificationSummary.rank.level} · ${t(gamificationSummary.rank.title)}`
                      : t("Кампус деңгейі")}
                  </p>
                  {yusikState ? (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white/20 text-amber-100 text-[10px] font-mono font-bold shrink-0">
                      🦭 {yusikState.examLuck}%
                    </span>
                  ) : gamificationSummary ? (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white/20 text-amber-100 text-[10px] font-mono font-bold shrink-0">
                      <Flame className="w-3 h-3" />
                      {gamificationSummary.state.streakDays} {t("күн")}
                    </span>
                  ) : null}
                </div>
                <p className="text-xs text-white/85 mt-1 flex items-center justify-between gap-2">
                  <span className="font-mono tabular-nums">
                    {gamificationSummary
                      ? `${gamificationSummary.xp} XP · ${gamificationSummary.unlockedCount}/${gamificationSummary.totalAchievements}`
                      : t("Бейдждер мен XP")}
                  </span>
                  <span className="text-[11px] font-bold text-amber-200 shrink-0">
                    {t("Юсик & рейтинг →")}
                  </span>
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => onOpenArcade?.()}
              className="group text-left rounded-3xl border border-indigo-200/80 bg-gradient-to-br from-indigo-50 via-violet-50/70 to-white food-card food-card-hover p-3.5 sm:p-4 flex items-start gap-3 cursor-pointer"
            >
              <div className="w-10 h-10 rounded-2xl bg-[#4F46E5] text-white shadow-sm shadow-indigo-500/25 flex items-center justify-center shrink-0 transition-transform group-hover:scale-105">
                <Gamepad2 className="w-5 h-5" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <p className="font-display text-sm font-extrabold text-[#231815]">
                    {t("Юсик аркадасы")}
                  </p>
                  <span className="text-[11px] font-bold text-[#4F46E5] shrink-0">
                    {t("Ойнау →")}
                  </span>
                </div>
                <p className="text-xs text-stone-600 mt-1 leading-snug">
                  {t("Самса аулап, YUSIK7 (−7%) промокодын ұтып ал!")}
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => onOpenGiftCoffee?.()}
              className="group text-left rounded-3xl border border-rose-200/80 bg-gradient-to-br from-rose-50 via-pink-50/70 to-white food-card food-card-hover p-3.5 sm:p-4 flex items-start gap-3 cursor-pointer"
            >
              <div className="w-10 h-10 rounded-2xl bg-[#EC4899] text-white shadow-sm shadow-pink-500/25 flex items-center justify-center shrink-0 transition-transform group-hover:scale-105">
                <Gift className="w-5 h-5" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <p className="font-display text-sm font-extrabold text-[#231815]">
                    {t("Досыңа кофе сыйла")}
                  </p>
                  <span className="text-[11px] font-bold text-[#DB2777] shrink-0">
                    {t("Сыйлау →")}
                  </span>
                </div>
                <p className="text-xs text-stone-600 mt-1 leading-snug">
                  {t("Аудиторияға құпия не атыңнан + PNG открытка")}
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => onOpenGroupOrder?.()}
              className="group text-left rounded-3xl border border-teal-200/80 bg-gradient-to-br from-teal-50 via-sky-50/70 to-white food-card food-card-hover p-3.5 sm:p-4 flex items-start gap-3 cursor-pointer"
            >
              <div className="w-10 h-10 rounded-2xl bg-[#0D9488] text-white shadow-sm shadow-teal-500/25 flex items-center justify-center shrink-0 transition-transform group-hover:scale-105">
                <Users className="w-5 h-5" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <p className="font-display text-sm font-extrabold text-[#231815]">
                    {t("Топтық тапсырыс")}
                  </p>
                  <span className="text-[11px] font-bold text-[#0D9488] shrink-0">
                    {t("Бірігу →")}
                  </span>
                </div>
                <p className="text-xs text-stone-600 mt-1 leading-snug">
                  {t("3 000 ₸ — тегін жеткізу + Kaspi Split Bill")}
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => onOpenTasteBattle?.()}
              className="group text-left rounded-3xl border border-red-200/80 bg-gradient-to-br from-amber-50 via-red-50/60 to-white food-card food-card-hover p-3.5 sm:p-4 flex items-start gap-3 cursor-pointer"
            >
              <div className="w-10 h-10 rounded-2xl bg-[#DC2626] text-white shadow-sm shadow-red-500/25 flex items-center justify-center shrink-0 transition-transform group-hover:scale-105">
                <Trophy className="w-5 h-5" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <p className="font-display text-sm font-extrabold text-[#231815]">
                    {t("Дәм шайқасы")}
                  </p>
                  <span className="text-[11px] font-bold text-[#DC2626] shrink-0">
                    {t("Турнир →")}
                  </span>
                </div>
                <p className="text-xs text-stone-600 mt-1 leading-snug">
                  {t("8 тағам 1v1 — бүгінгі үзіліс чемпионын тап!")}
                </p>
              </div>
            </button>
          </div>
        </div>

        {/* Combos & Daily Specials (hidden when user is filtering/searching or Panic Mode is active) */}
        {!filtersActive && !panicModeActive && (
          <div className="mb-7 space-y-5">
            {dailySpecials.length > 0 && (
              <div className="rounded-3xl border border-orange-200/80 bg-gradient-to-r from-[#FFF3E0] via-[#FFF9EE] to-[#FFF1F5] p-4 sm:p-5 food-card">
                <div className="flex items-center justify-between gap-2 mb-3">
                  <h2 className="font-display text-sm sm:text-base font-extrabold text-[#D94618]">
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
                        className="shrink-0 flex items-center gap-3 bg-white border border-orange-200/70 rounded-2xl pl-2 pr-3 py-2 cursor-pointer hover:border-[#F05A28] shadow-xs transition-colors"
                      >
                        <SafeImage
                          src={item.image}
                          alt={t(item.name)}
                          fallbackTitle={t(item.name)}
                          className="w-11 h-11 rounded-xl object-cover"
                        />
                        <div className="min-w-0">
                          <p className="text-xs sm:text-sm font-bold text-[#231815] truncate max-w-[11rem]">
                            {t(item.name)}
                          </p>
                          <p className="text-xs tabular-nums">
                            <span className="font-extrabold text-[#F05A28]">
                              {pr.price.toLocaleString("ru-RU")} ₸
                            </span>{" "}
                            <span className="line-through text-stone-400">
                              {pr.basePrice.toLocaleString("ru-RU")} ₸
                            </span>{" "}
                            <span className="font-bold text-[#E11D74]">
                              −{item.dailyDiscountPercent}%
                            </span>
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={(e) => handleQuickAdd(e, item)}
                          aria-label={t("Себетке")}
                          className="btn-juicy ml-1 p-2 rounded-full text-white cursor-pointer"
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
                <h2 className="font-display text-sm sm:text-base font-extrabold text-[#231815]">
                  {t("Студенттік комболар")}
                </h2>
                <span className="text-[11px] sm:text-xs font-medium text-stone-500">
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
                      className="min-w-[260px] sm:min-w-[280px] md:min-w-0 snap-start bg-white border border-orange-200/70 rounded-3xl food-card food-card-hover p-4 flex flex-col justify-between gap-3"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-orange-100 text-[#D94618]">
                            {t(combo.badge)}
                          </span>
                          <span className="px-2.5 py-0.5 rounded-full text-[11px] font-mono font-bold bg-emerald-100 text-emerald-800">
                            −{combo.discount} ₸
                          </span>
                        </div>
                        <h3 className="mt-2 font-display text-sm font-extrabold text-[#231815]">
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
                                  className="w-8 h-8 rounded-xl object-cover border-2 border-white shadow-xs"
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

                      <div className="pt-2.5 border-t border-orange-100 flex items-center justify-between gap-2">
                        <div className="flex items-baseline gap-1.5">
                          <span className="font-mono tabular-nums text-sm sm:text-base font-extrabold text-[#231815]">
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
                          className={`inline-flex items-center gap-1 px-3 py-1.5 text-xs font-bold rounded-full transition-all whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                            isAdded
                              ? "bg-emerald-600 text-white"
                              : "btn-juicy text-white"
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

        {/* Full-Width Sticky Category Pill Rail */}
        <div className="sticky top-16 z-20 -mx-3 px-3 sm:mx-0 sm:px-0 py-2.5 mb-5 bg-[#FFFBF5]/95 backdrop-blur-md border-y border-orange-200/60">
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
                  className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold rounded-full border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    isActive
                      ? "bg-[#F05A28] text-white border-[#F05A28] shadow-xs"
                      : "bg-white text-stone-700 border-orange-200/70 hover:border-orange-300"
                  }`}
                >
                  <span>{t(category)}</span>
                  <span
                    className={`font-mono tabular-nums text-[10px] ${
                      isActive ? "text-orange-100" : "text-stone-400"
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
          <span className="text-stone-500 font-semibold tabular-nums">
            {t("Көрсетілгені: {shown} / {total}", {
              shown: displayedItems.length,
              total: filtered.length,
            })}
          </span>
          {filtersActive && (
            <button
              type="button"
              onClick={resetFilters}
              className="text-[#F05A28] font-bold hover:underline cursor-pointer"
            >
              {t("Сүзгілерді тазалау")}
            </button>
          )}
        </div>

        {/* Product Grid */}
        {filtered.length === 0 ? (
          <div className="bg-white border border-orange-200/70 rounded-3xl food-card py-14 px-6 text-center">
            <p className="text-base font-bold text-[#231815]">
              {t("Сұранысыңыз бойынша өнім табылмады")}
            </p>
            <p className="mt-1 text-sm text-stone-500">
              {t("Іздеу сөзін өзгертіп көріңіз немесе барлық бөлімдерді таңдаңыз.")}
            </p>
            <button
              type="button"
              onClick={resetFilters}
              className="btn-juicy mt-5 px-5 py-2.5 text-sm font-bold text-white rounded-full cursor-pointer"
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
                const venueTheme = getVenueTheme(item.venue);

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
                    className={`group bg-white border rounded-3xl overflow-hidden flex flex-col justify-between food-card food-card-hover cursor-pointer ${
                      qtyInCart > 0
                        ? "border-[#F05A28]/70 ring-2 ring-[#F05A28]/20"
                        : "border-orange-200/60"
                    }`}
                  >
                    <div>
                      <div className="relative aspect-square sm:aspect-[4/3] w-full overflow-hidden bg-[#FFF6EC]">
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
                          className="absolute top-2.5 right-2.5 z-10 w-8 h-8 inline-flex items-center justify-center rounded-full bg-white/95 hover:bg-white shadow-sm cursor-pointer"
                        >
                          <Heart
                            className={`w-4 h-4 ${
                              isFav
                                ? "fill-[#E11D74] text-[#E11D74]"
                                : "text-stone-400"
                            }`}
                          />
                        </button>

                        {(panicModeActive || topBadge) && (
                          <span
                            className={`absolute top-2.5 left-2.5 z-10 px-2.5 py-0.5 text-[10px] font-bold text-white rounded-full shadow-sm ${
                              panicModeActive ? "bg-[#E11D74]" : "bg-[#F05A28]"
                            }`}
                          >
                            {panicModeActive
                              ? item.isMadeToOrder
                                ? t("⚡ {min} мин", { min: item.prepMinutes })
                                : t("⚡ Сөреде дайын")
                              : topBadge}
                          </span>
                        )}

                        {unavailable && (
                          <div className="absolute inset-0 z-[5] bg-white/80 flex items-center justify-center">
                            <span className="px-3 py-1 text-xs font-bold bg-[#231815] text-white rounded-full">
                              {t("Жоқ")}
                            </span>
                          </div>
                        )}

                        <SafeImage
                          src={item.image}
                          alt={t(item.name)}
                          fallbackTitle={t(item.name)}
                          className="w-full h-full object-cover group-hover:scale-[1.04] transition-transform duration-300"
                        />
                      </div>

                      <div className="p-3 sm:p-4 pb-2 space-y-1.5">
                        <div className="flex items-center gap-1.5 text-[11px] text-stone-500 min-w-0">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold border truncate ${venueTheme.pillClass}`}
                          >
                            {item.venue}
                          </span>
                          <span className="tabular-nums shrink-0 text-[10px] font-medium">
                            {item.nutrition.calories} {t("ккал")}
                          </span>
                          {item.rating && (
                            <span className="hidden sm:inline-flex items-center gap-1 ml-auto shrink-0">
                              <Stars value={item.rating.avg} />
                              <span className="font-bold tabular-nums text-[#231815]">
                                {item.rating.avg}
                              </span>
                            </span>
                          )}
                        </div>

                        <h3 className="font-display text-[13px] sm:text-[15px] font-extrabold text-[#231815] leading-snug line-clamp-2 min-h-[2.35rem]">
                          {t(item.name)}
                        </h3>

                        <div className="flex items-center gap-1.5 text-[11px] text-stone-500 min-w-0">
                          <span className="truncate">{getOptionSummary(item)}</span>
                          {item.canMicrowave && (
                            <Flame
                              className="w-3 h-3 text-[#F05A28] shrink-0"
                              aria-label={t("Микротолқында жылытуға болады")}
                            />
                          )}
                          {!item.isMadeToOrder &&
                            pricing.isDiscounted &&
                            !pricing.isDailySpecial && (
                              <span className="inline-flex items-center gap-0.5 text-[#D94618] font-mono font-semibold shrink-0 ml-auto">
                                <Clock className="w-3 h-3" />
                                {pricing.remainingMinutes}м
                              </span>
                            )}
                        </div>
                      </div>
                    </div>

                    <div className="px-3 sm:px-4 pb-3 sm:pb-4 pt-1 flex items-center justify-between gap-2">
                      <div className="flex flex-col leading-tight">
                        <span className="font-mono tabular-nums text-sm sm:text-base font-extrabold text-[#231815]">
                          {pricing.price.toLocaleString("ru-RU")} ₸
                        </span>
                        {pricing.isDiscounted && (
                          <span className="font-mono tabular-nums text-[10px] text-stone-400 line-through">
                            {item.price.toLocaleString("ru-RU")} ₸
                          </span>
                        )}
                      </div>

                      {unavailable ? (
                        <span className="px-2.5 py-1.5 text-[11px] font-bold rounded-full bg-[#FFF3E6] text-stone-400">
                          {t("Жоқ")}
                        </span>
                      ) : qtyInCart > 0 && !hasMultiOptions ? (
                        <div
                          onClick={(e) => e.stopPropagation()}
                          className="inline-flex items-center rounded-full bg-[#F05A28] text-white overflow-hidden shadow-xs"
                        >
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateCartQuantity(defaultEntryKey, -1)
                            }
                            aria-label={t("Санын азайту")}
                            className="w-7 h-8 sm:w-8 flex items-center justify-center hover:bg-[#D94618] transition-colors cursor-pointer"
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
                            className="w-7 h-8 sm:w-8 flex items-center justify-center hover:bg-[#D94618] transition-colors cursor-pointer"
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
                          className="inline-flex items-center gap-1 px-2.5 h-8 rounded-full bg-[#F05A28] hover:bg-[#D94618] text-white text-xs font-bold transition-colors cursor-pointer"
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
                          className="inline-flex items-center gap-1 px-3 h-8 sm:h-9 rounded-full bg-[#FFF1E3] hover:bg-[#F05A28] hover:text-white text-[#D94618] text-xs font-bold border border-orange-200/80 transition-colors cursor-pointer"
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
                          className={`inline-flex items-center justify-center w-9 h-8 sm:h-9 rounded-full transition-colors cursor-pointer ${
                            isAdded
                              ? "bg-emerald-600 text-white"
                              : "bg-[#FFF1E3] hover:bg-[#F05A28] hover:text-white text-[#D94618] border border-orange-200/80"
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
                  className="px-6 py-2.5 rounded-full bg-white border border-orange-200 hover:border-[#F05A28] text-sm font-bold text-[#231815] hover:text-[#F05A28] shadow-xs transition-colors cursor-pointer"
                >
                  {t("Тағы көрсету ({n})", {
                    n: Math.min(PAGE_SIZE, remainingCount),
                  })}
                </button>
                <button
                  type="button"
                  onClick={() => setVisibleCount(filtered.length)}
                  className="px-4 py-2.5 rounded-full text-xs font-bold text-stone-600 hover:text-[#F05A28] cursor-pointer"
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
          className="fixed inset-0 z-50 bg-[#231815]/75 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setShowBoardPhoto(null)}
          role="dialog"
          aria-modal="true"
        >
          <div
            className="bg-white border border-orange-200/80 rounded-3xl max-w-2xl w-full p-4 sm:p-5 shadow-2xl space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3">
              <h3 className="font-display text-base sm:text-lg font-extrabold text-[#231815]">
                {showBoardPhoto === "urbo"
                  ? t("URBO Coffee — 2-қабат ресми баға мәзірі")
                  : t("YoGood — Балмұздақ, Йогурт және Жеміс шайы мәзірі")}
              </h3>
              <button
                type="button"
                onClick={() => setShowBoardPhoto(null)}
                aria-label={t("Жабу")}
                className="p-2 rounded-full text-stone-500 hover:text-[#231815] hover:bg-[#FFF3E6] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="max-h-[75vh] overflow-y-auto rounded-2xl border border-orange-200/70 bg-[#FFF6EC]">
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
