import { useEffect, useMemo, useState } from "react";
import {
  Armchair,
  Bell,
  BellRing,
  Check,
  Coins,
  Heart,
  Monitor,
  Plus,
  ReceiptText,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  Tag,
  Trash2,
  Truck,
  User,
} from "lucide-react";
import { t } from "../i18n";
import { getVenueTheme } from "../lib/venueTheme";
import {
  ALLERGEN_FILTER_RULES,
  DELIVERY_STEPS,
  getEffectiveDishPrice,
} from "../data/menu";
import type {
  AllergenKey,
  DiningSeat,
  MenuItem,
  Order,
  ServiceMode,
} from "../data/menu";
import {
  AVAILABLE_PROMOS,
  getProfileInitials,
  isProfileFilled,
} from "../lib/studentProfile";
import type { StudentProfile } from "../lib/studentProfile";
import type { FacultyId, GamificationSummary } from "../lib/gamification";
import type { YusikAccessoryId, YusikState } from "../lib/yusikPet";
import { GamificationHub } from "./GamificationHub";
import { SafeImage } from "./SafeImage";
import { YusikHabitatCard } from "./YusikMascot";

interface StudentProfileSectionProps {
  profile: StudentProfile;
  onSaveProfile: (next: StudentProfile) => void;
  onClearProfile: () => void;
  loyaltyPoints: number;
  loyaltyLoading: boolean;
  onRefreshLoyalty: () => void;
  orders: Order[];
  myOrderIds: string[];
  favorites: string[];
  menuItems: MenuItem[];
  seats: DiningSeat[];
  cartCount: number;
  activePromoCode: string | null;
  notificationsEnabled: boolean;
  onToggleNotifications: () => void;
  onToggleFavorite: (dishId: string) => void;
  onAddToCart: (item: MenuItem) => void;
  onSelectDish: (item: MenuItem) => void;
  onReorder: (order: Order) => void;
  onInspectOrder: (orderId: string) => void;
  onApplyPromoCode: (code: string) => void;
  onGoToMenu: () => void;
  onGoToSeats: () => void;
  gamificationSummary: GamificationSummary;
  onSelectFaculty: (id: FacultyId) => void;
  yusikState: YusikState;
  onPetYusik: () => void;
  onEquipYusikAccessory: (id: YusikAccessoryId) => void;
  onOpenFortuneCookie: () => void;
  onOpenSecretMenu?: () => void;
}

function formatOrderDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleString("ru-RU", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function StudentProfileSection({
  profile,
  onSaveProfile,
  onClearProfile,
  loyaltyPoints,
  loyaltyLoading,
  onRefreshLoyalty,
  orders,
  myOrderIds,
  favorites,
  menuItems,
  seats,
  cartCount,
  activePromoCode,
  notificationsEnabled,
  onToggleNotifications,
  onToggleFavorite,
  onAddToCart,
  onSelectDish,
  onReorder,
  onInspectOrder,
  onApplyPromoCode,
  onGoToMenu,
  onGoToSeats,
  gamificationSummary,
  onSelectFaculty,
  yusikState,
  onPetYusik,
  onEquipYusikAccessory,
  onOpenFortuneCookie,
  onOpenSecretMenu,
}: StudentProfileSectionProps) {
  const [draft, setDraft] = useState<StudentProfile>(profile);
  const [savedToast, setSavedToast] = useState(false);

  useEffect(() => {
    setDraft(profile);
  }, [profile]);

  const phoneDigits = profile.phone.replace(/\D/g, "");
  const hasValidPhone = phoneDigits.length >= 10;
  const initials = getProfileInitials(profile.name);
  const filled = isProfileFilled(profile);

  const myOrders = useMemo(() => {
    const filtered = orders.filter((o) => myOrderIds.includes(o.id));
    return [...filtered].sort(
      (a, b) =>
        new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  }, [orders, myOrderIds]);

  const totalSpent = useMemo(
    () => myOrders.reduce((sum, o) => sum + o.total, 0),
    [myOrders]
  );

  const favoriteItems = useMemo(() => {
    const byId = new Map(menuItems.map((m) => [m.id, m]));
    const out: MenuItem[] = [];
    for (const id of favorites) {
      const item = byId.get(id);
      if (item) out.push(item);
    }
    return out;
  }, [favorites, menuItems]);

  const activeSeat = useMemo(() => {
    const normalizedName = profile.name.trim().toLowerCase();
    if (normalizedName.length < 2) return null;
    return (
      seats.find(
        (s) =>
          s.status !== "free" &&
          s.bookedBy &&
          s.bookedBy.trim().toLowerCase() === normalizedName
      ) ?? null
    );
  }, [seats, profile.name]);

  function toggleAllergen(key: AllergenKey) {
    setDraft((prev) => ({
      ...prev,
      excludedAllergens: prev.excludedAllergens.includes(key)
        ? prev.excludedAllergens.filter((k) => k !== key)
        : [...prev.excludedAllergens, key],
    }));
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    onSaveProfile(draft);
    setSavedToast(true);
    setTimeout(() => setSavedToast(false), 2500);
  }

  const nowMs = Date.now();

  return (
    <section
      id="profile"
      className="py-6 sm:py-8 bg-[#FFFBF5] animate-fade-in"
    >
      <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 space-y-6">
        {/* Digital Yessenov Student Card & Bonus Wallet */}
        <div className="bg-gradient-to-br from-[#F05A28] via-[#E84545] to-[#D92D6B] text-white rounded-3xl p-5 sm:p-6 shadow-xl shadow-orange-500/20">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="flex items-start sm:items-center gap-4 min-w-0">
              <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-white/20 border border-white/30 backdrop-blur-xs flex items-center justify-center shrink-0 font-display text-xl sm:text-2xl font-extrabold">
                {initials || <User className="w-7 h-7 text-white" />}
              </div>
              <div className="min-w-0 space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-white/85">
                    Yessenov Buffet ID
                  </span>
                  {profile.group && (
                    <span className="px-2.5 py-0.5 rounded-full bg-white/20 text-[11px] font-mono font-bold text-white">
                      {profile.group}
                    </span>
                  )}
                </div>
                <h1 className="font-display text-xl sm:text-2xl font-extrabold tracking-tight truncate">
                  {profile.name || t("Yessenov студенті")}
                </h1>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-white/85">
                  {profile.phone && (
                    <span className="font-mono tabular-nums">{profile.phone}</span>
                  )}
                  <span>
                    {t("Тапсырыстар")}:{" "}
                    <strong className="font-mono tabular-nums text-white">
                      {myOrders.length}
                    </strong>
                  </span>
                  <span>
                    {t("Таңдаулылар")}:{" "}
                    <strong className="font-mono tabular-nums text-white">
                      {favoriteItems.length}
                    </strong>
                  </span>
                  <span>
                    {t("Жалпы сома")}:{" "}
                    <strong className="font-mono tabular-nums text-white">
                      {totalSpent.toLocaleString("ru-RU")} ₸
                    </strong>
                  </span>
                </div>

                {activeSeat && (
                  <button
                    type="button"
                    onClick={onGoToSeats}
                    className="mt-1 inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/20 border border-white/30 text-white hover:bg-white/30 text-xs font-bold transition-colors cursor-pointer"
                  >
                    <Armchair className="w-3.5 h-3.5" />
                    <span>
                      {t("Сіздің белсенді үстеліңіз: {label}", {
                        label: t(activeSeat.label),
                      })}
                    </span>
                  </button>
                )}
              </div>
            </div>

            {/* Translucent Bonus Wallet */}
            <div className="bg-white/15 backdrop-blur-xs border border-white/25 rounded-2xl p-4 sm:min-w-[260px] shrink-0">
              <div className="flex items-center justify-between gap-3">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-white">
                  <Coins className="w-4 h-4 text-amber-200" />
                  <span>{t("Бонус әмияны")}</span>
                </span>
                {hasValidPhone && (
                  <button
                    type="button"
                    onClick={onRefreshLoyalty}
                    disabled={loyaltyLoading}
                    aria-label={t("Бонус балансын жаңарту")}
                    className="p-1.5 rounded-full bg-white/15 hover:bg-white/25 text-white transition-colors cursor-pointer disabled:opacity-50"
                  >
                    <RefreshCw
                      className={`w-3.5 h-3.5 ${loyaltyLoading ? "animate-spin" : ""}`}
                    />
                  </button>
                )}
              </div>
              <div className="mt-2 flex items-baseline gap-2">
                <span className="font-mono tabular-nums text-2xl sm:text-3xl font-extrabold text-white">
                  {loyaltyPoints.toLocaleString("ru-RU")}
                </span>
                <span className="text-sm font-bold text-white/95">
                  {t("балл")}
                </span>
                <span className="ml-auto text-[11px] font-mono text-white/85">
                  {t("1 балл = 1 ₸")}
                </span>
              </div>
              <p className="mt-1.5 text-[11px] text-white/85 leading-relaxed">
                {hasValidPhone
                  ? t("5% кэшбэк · тапсырыстың 30% дейін төлеу")
                  : t("Баллды көру үшін телефон нөміріңізді сақтаңыз")}
              </p>
            </div>
          </div>
        </div>

        {/* Yusik Mascot Tamagotchi Habitat */}
        <YusikHabitatCard
          yusik={yusikState}
          gamificationXp={gamificationSummary.xp}
          ordersCount={myOrders.length}
          onPet={onPetYusik}
          onEquipAccessory={onEquipYusikAccessory}
          onOpenFortuneCookie={onOpenFortuneCookie}
          onOpenSecretMenu={onOpenSecretMenu}
        />

        {/* Two-Column Hub */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Column: Autofill Form + My Order History */}
          <div className="lg:col-span-7 space-y-6">
            {/* Personal Details & Preferences Form */}
            <form
              onSubmit={handleSubmit}
              className="food-card rounded-3xl p-5 sm:p-6 space-y-5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-display text-lg font-extrabold text-[#231815]">
                    {t("Жеке деректер және автотолтыру")}
                  </h2>
                  <p className="text-xs text-stone-500 mt-0.5">
                    {t("Тапсырыс беру мен үстел брондау кезінде автоматты толтырылады")}
                  </p>
                </div>
                {savedToast && (
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold">
                    <Check className="w-3.5 h-3.5" />
                    <span>{t("Профиль сақталды")}</span>
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="profile-name"
                    className="block text-xs font-semibold text-stone-600 mb-1"
                  >
                    {t("Аты-жөніңіз")}
                  </label>
                  <input
                    id="profile-name"
                    type="text"
                    value={draft.name}
                    onChange={(e) =>
                      setDraft((prev) => ({ ...prev, name: e.target.value }))
                    }
                    placeholder={t("Мысалы: Арман Серікұлы")}
                    className="w-full px-3.5 py-2.5 text-sm bg-[#FFF6EC] border border-orange-200/80 rounded-2xl focus:outline-none focus:bg-white focus:border-[#F05A28]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="profile-phone"
                    className="block text-xs font-semibold text-stone-600 mb-1"
                  >
                    {t("Телефон нөмірі")}
                  </label>
                  <input
                    id="profile-phone"
                    type="tel"
                    value={draft.phone}
                    onChange={(e) =>
                      setDraft((prev) => ({ ...prev, phone: e.target.value }))
                    }
                    placeholder="+7 707 000 00 00"
                    className="w-full px-3.5 py-2.5 text-sm bg-[#FFF6EC] border border-orange-200/80 rounded-2xl focus:outline-none focus:bg-white focus:border-[#F05A28]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="profile-group"
                    className="block text-xs font-semibold text-stone-600 mb-1"
                  >
                    {t("Оқу тобы")}
                  </label>
                  <input
                    id="profile-group"
                    type="text"
                    value={draft.group}
                    onChange={(e) =>
                      setDraft((prev) => ({ ...prev, group: e.target.value }))
                    }
                    placeholder={t("Мысалы: ИС-23-1")}
                    className="w-full px-3.5 py-2.5 text-sm bg-[#FFF6EC] border border-orange-200/80 rounded-2xl focus:outline-none focus:bg-white focus:border-[#F05A28]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="profile-address"
                    className="block text-xs font-semibold text-stone-600 mb-1"
                  >
                    {t("Әдепкі аудитория / кабинет")}
                  </label>
                  <input
                    id="profile-address"
                    type="text"
                    value={draft.defaultAddress}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        defaultAddress: e.target.value,
                      }))
                    }
                    placeholder={t("Мысалы: Бас корпус, 314-аудитория")}
                    className="w-full px-3.5 py-2.5 text-sm bg-[#FFF6EC] border border-orange-200/80 rounded-2xl focus:outline-none focus:bg-white focus:border-[#F05A28]"
                  />
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {[
                      "Бас корпус, 3-қабат, 314-аудитория",
                      "Технопарк корпусы, 2-қабат, Т-201",
                      "Зертханалық корпус, 2-қабат, З-208",
                    ].map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() =>
                          setDraft((prev) => ({
                            ...prev,
                            defaultAddress: preset,
                          }))
                        }
                        className="px-2.5 py-1 rounded-full bg-[#FFF6EC] hover:bg-[#FFF1E3] border border-orange-200/70 text-[11px] font-medium text-stone-700 hover:text-[#F05A28] transition-colors cursor-pointer"
                      >
                        {t(preset)}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-end">
                <div>
                  <label
                    htmlFor="profile-telegram"
                    className="block text-xs font-semibold text-stone-600 mb-1"
                  >
                    {t("Telegram (@username — міндетті емес)")}
                  </label>
                  <input
                    id="profile-telegram"
                    type="text"
                    value={draft.telegramHandle}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        telegramHandle: e.target.value,
                      }))
                    }
                    placeholder={t("Мысалы: @student_yu")}
                    className="w-full px-3.5 py-2.5 text-sm bg-[#FFF6EC] border border-orange-200/80 rounded-2xl focus:outline-none focus:bg-white focus:border-[#F05A28]"
                  />
                </div>

                <div>
                  <span className="block text-xs font-semibold text-stone-600 mb-1.5">
                    {t("Әдепкі алу тәсілі")}
                  </span>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(
                      [
                        { id: "dine_in", label: t("2-қабат залы") },
                        { id: "pickup", label: t("Өзім аламын") },
                        { id: "delivery", label: t("Аудиторияға") },
                      ] as ReadonlyArray<{ id: ServiceMode; label: string }>
                    ).map((mode) => (
                      <button
                        key={mode.id}
                        type="button"
                        onClick={() =>
                          setDraft((prev) => ({
                            ...prev,
                            defaultServiceMode: mode.id,
                          }))
                        }
                        className={`px-2 py-2 text-[11px] sm:text-xs font-semibold rounded-2xl border transition-colors cursor-pointer truncate ${
                          draft.defaultServiceMode === mode.id
                            ? "border-[#F05A28] bg-[#F05A28] text-white shadow-sm"
                            : "border-orange-200/70 bg-[#FFF6EC] text-[#231815] hover:border-orange-300"
                        }`}
                      >
                        {mode.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Allergens & Dietary Preferences */}
              <div className="pt-4 border-t border-orange-100 space-y-3">
                <div className="flex items-center gap-2 text-xs font-bold text-[#231815]">
                  <ShieldAlert className="w-4 h-4 text-[#F05A28]" />
                  <span>{t("Аллергендер мен талғамдар")}</span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {ALLERGEN_FILTER_RULES.map((rule) => {
                    const active = draft.excludedAllergens.includes(rule.key);
                    return (
                      <button
                        key={rule.key}
                        type="button"
                        aria-pressed={active}
                        onClick={() => toggleAllergen(rule.key)}
                        className={`px-3 py-1.5 text-xs font-semibold rounded-full border transition-colors cursor-pointer ${
                          active
                            ? "bg-[#231815] text-white border-[#231815]"
                            : "bg-[#FFF6EC] text-[#231815] border-orange-200/70 hover:border-orange-300"
                        }`}
                      >
                        {t(rule.label)}
                      </button>
                    );
                  })}
                </div>
                <label className="flex items-center gap-2 text-xs text-stone-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={draft.autoApplyAllergens}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        autoApplyAllergens: e.target.checked,
                      }))
                    }
                    className="accent-[#F05A28]"
                  />
                  <span>
                    {t("Мәзірде аллергендерді автоматты түрде жасыру")}
                  </span>
                </label>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                <button
                  type="submit"
                  className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-extrabold text-white btn-juicy rounded-full cursor-pointer"
                >
                  <Check className="w-4 h-4" />
                  <span>{t("Профильді сақтау")}</span>
                </button>

                {filled && (
                  <button
                    type="button"
                    onClick={onClearProfile}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-stone-500 hover:text-red-700 transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>{t("Тазарту")}</span>
                  </button>
                )}
              </div>
            </form>

            {/* My Order History */}
            <div className="food-card rounded-3xl p-5 sm:p-6 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <ReceiptText className="w-4 h-4 text-[#F05A28]" />
                  <h2 className="font-display text-lg font-extrabold text-[#231815]">
                    {t("Менің тапсырыстарым")}
                  </h2>
                </div>
                <span className="text-xs font-mono text-stone-500 tabular-nums">
                  {myOrders.length}
                </span>
              </div>

              {myOrders.length === 0 ? (
                <div className="bg-[#FFF6EC] border border-orange-200/80 rounded-2xl py-8 px-5 text-center space-y-3">
                  <p className="text-sm font-bold text-[#231815]">
                    {t("Тапсырыс тарихы әзірге бос")}
                  </p>
                  <p className="text-xs text-stone-500">
                    {t("Рәсімделген тапсырыстар осында сақталады — кез келгенін бір батырмамен қайталай аласыз.")}
                  </p>
                  <button
                    type="button"
                    onClick={onGoToMenu}
                    className="px-5 py-2 text-xs font-extrabold text-white btn-juicy rounded-full cursor-pointer"
                  >
                    {t("Мәзірге өту")}
                  </button>
                </div>
              ) : (
                <div className="space-y-3">
                  {myOrders.map((order) => {
                    const stepMeta = DELIVERY_STEPS.find(
                      (s) => s.key === order.status
                    );
                    const delivered = order.status === "delivered";
                    return (
                      <div
                        key={order.id}
                        className="bg-[#FFF9F2] border border-orange-200/70 rounded-2xl p-4 space-y-3"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="font-mono tabular-nums text-sm font-bold text-[#231815]">
                              #{order.id}
                            </span>
                            <span
                              className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                                delivered
                                  ? "bg-emerald-100 text-emerald-800"
                                  : "bg-[#FFF1E3] text-[#F05A28]"
                              }`}
                            >
                              {t(stepMeta?.title ?? "")}
                            </span>
                            {(order.pointsEarned ?? 0) > 0 && (
                              <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[11px] font-mono font-semibold">
                                +{order.pointsEarned} {t("балл")}
                              </span>
                            )}
                          </div>
                          <span className="text-xs text-stone-500 font-mono tabular-nums">
                            {formatOrderDate(order.createdAt)}
                          </span>
                        </div>

                        <p className="text-xs text-stone-600 line-clamp-2">
                          {order.items
                            .map(
                              (it) =>
                                `${t(it.name)}${it.customDrink?.customName ? ` («${it.customDrink.customName}»)` : ""}${it.optionLabel ? ` (${t(it.optionLabel)})` : ""} ×${it.quantity}`
                            )
                            .join(" · ")}
                        </p>

                        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                          <span className="font-mono tabular-nums text-sm font-bold text-[#231815]">
                            {order.total.toLocaleString("ru-RU")} ₸
                          </span>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => onInspectOrder(order.id)}
                              className="px-3.5 py-1.5 text-xs font-semibold text-[#231815] bg-white border border-orange-200/80 hover:border-orange-300 rounded-full transition-colors cursor-pointer"
                            >
                              {t("Бақылау")}
                            </button>
                            <button
                              type="button"
                              onClick={() => onReorder(order)}
                              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold text-white btn-juicy rounded-full cursor-pointer"
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
                              <span>{t("Қайталау")}</span>
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Right Column: Gamification + Promos + Favorites + Quick Settings */}
          <div className="lg:col-span-5 space-y-6">
            <GamificationHub
              summary={gamificationSummary}
              onSelectFaculty={onSelectFaculty}
            />

            {/* Active Promo Codes */}
            <div className="food-card rounded-3xl p-5 sm:p-6 space-y-4">
              <div className="flex items-center gap-2">
                <Tag className="w-4 h-4 text-[#F05A28]" />
                <h2 className="font-display text-lg font-extrabold text-[#231815]">
                  {t("Белсенді промокодтар")}
                </h2>
              </div>
              <div className="space-y-3">
                {AVAILABLE_PROMOS.map((promo) => {
                  const isSaved = activePromoCode === promo.code;
                  return (
                    <div
                      key={promo.code}
                      className="bg-[#FFF9F2] border border-orange-200/70 rounded-2xl p-3.5 space-y-2.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-sm font-bold text-[#231815] bg-white border border-orange-200/80 px-2.5 py-1 rounded-xl">
                          {promo.code}
                        </span>
                        <span className="px-2.5 py-0.5 rounded-full bg-[#FFF1E3] text-[#F05A28] font-mono text-xs font-bold">
                          {promo.badge}
                        </span>
                      </div>
                      <p className="text-xs text-stone-600">
                        {t(promo.description)}
                      </p>
                      <button
                        type="button"
                        onClick={() => onApplyPromoCode(promo.code)}
                        className={`w-full py-2 px-3 rounded-full text-xs font-bold transition-colors cursor-pointer ${
                          isSaved
                            ? "bg-emerald-600 text-white"
                            : "bg-white border border-[#F05A28]/35 text-[#F05A28] hover:bg-[#F05A28] hover:text-white"
                        }`}
                      >
                        {isSaved
                          ? t("Себетке сақталды ✓")
                          : cartCount > 0
                            ? t("Себетке қолдану")
                            : t("Таңдау және мәзірге өту")}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Saved Favorites */}
            <div className="food-card rounded-3xl p-5 sm:p-6 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Heart className="w-4 h-4 text-[#E11D74] fill-[#E11D74]" />
                  <h2 className="font-display text-lg font-extrabold text-[#231815]">
                    {t("Таңдаулы өнімдер")}
                  </h2>
                </div>
                <span className="text-xs font-mono text-stone-500 tabular-nums">
                  {favoriteItems.length}
                </span>
              </div>

              {favoriteItems.length === 0 ? (
                <div className="bg-[#FFF6EC] border border-orange-200/80 rounded-2xl py-7 px-4 text-center space-y-2.5">
                  <p className="text-sm font-bold text-[#231815]">
                    {t("Таңдаулы өнімдер жоқ")}
                  </p>
                  <p className="text-xs text-stone-500">
                    {t("Мәзірдегі кез келген өнімді жүрекше арқылы сақтаңыз.")}
                  </p>
                  <button
                    type="button"
                    onClick={onGoToMenu}
                    className="px-5 py-2 text-xs font-extrabold text-white btn-juicy rounded-full cursor-pointer"
                  >
                    {t("Мәзірге өту")}
                  </button>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {favoriteItems.map((dish) => {
                    const pricing = getEffectiveDishPrice(dish, nowMs);
                    const vTheme = getVenueTheme(dish.venue);
                    const hasMultipleOptions =
                      Boolean(dish.options && dish.options.length > 1);
                    return (
                      <div
                        key={dish.id}
                        className="bg-[#FFF9F2] border border-orange-200/70 rounded-2xl p-2.5 flex items-center gap-3"
                      >
                        <SafeImage
                          src={dish.image}
                          alt={t(dish.name)}
                          fallbackTitle={t(dish.name)}
                          className="w-12 h-12 rounded-xl object-cover shrink-0"
                        />
                        <div className="flex-1 min-w-0">
                          <span
                            className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold mb-0.5 ${vTheme.pillClass}`}
                          >
                            {dish.venue}
                          </span>
                          <button
                            type="button"
                            onClick={() => onSelectDish(dish)}
                            className="text-left text-xs sm:text-sm font-semibold text-[#231815] hover:text-[#F05A28] truncate block w-full cursor-pointer"
                          >
                            {t(dish.name)}
                          </button>
                          <p className="font-mono tabular-nums text-xs font-semibold text-stone-700">
                            {pricing.price.toLocaleString("ru-RU")} ₸
                          </p>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => onToggleFavorite(dish.id)}
                            aria-label={t("Таңдаулыдан алу")}
                            className="p-2 rounded-full text-[#E11D74] hover:bg-white cursor-pointer"
                          >
                            <Heart className="w-4 h-4 fill-[#E11D74]" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              hasMultipleOptions
                                ? onSelectDish(dish)
                                : onAddToCart(dish)
                            }
                            aria-label={t("{name} себетке қосу", {
                              name: t(dish.name),
                            })}
                            className="w-8 h-8 rounded-full btn-juicy text-white flex items-center justify-center cursor-pointer"
                          >
                            <Plus className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Notifications & Quick Access */}
            <div className="food-card rounded-3xl p-5 space-y-3">
              <h3 className="text-xs font-semibold text-stone-500 uppercase tracking-wide">
                {t("Хабарламалар және жылдам сілтемелер")}
              </h3>
              <button
                type="button"
                onClick={onToggleNotifications}
                aria-pressed={notificationsEnabled}
                className={`w-full flex items-center justify-between gap-3 px-4 py-3 rounded-2xl border text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
                  notificationsEnabled
                    ? "bg-[#FFF1E3] border-[#F05A28]/40 text-[#D94618]"
                    : "bg-[#FFF9F2] border-orange-200/70 text-[#231815] hover:border-orange-300"
                }`}
              >
                <span className="inline-flex items-center gap-2">
                  {notificationsEnabled ? (
                    <BellRing className="w-4 h-4" />
                  ) : (
                    <Bell className="w-4 h-4" />
                  )}
                  <span>
                    {notificationsEnabled
                      ? t("Жаңа піскенде хабарлау қосулы")
                      : t("Жаңа піскенде хабарландыруды қосу")}
                  </span>
                </span>
                <span className="font-mono text-[11px] uppercase">
                  {notificationsEnabled ? "ON" : "OFF"}
                </span>
              </button>

              <a
                href="#/board"
                className="w-full flex items-center justify-between gap-3 px-4 py-3 rounded-2xl bg-[#FFF9F2] border border-orange-200/70 hover:border-[#F05A28]/50 text-xs sm:text-sm font-semibold text-[#231815] transition-colors"
              >
                <span className="inline-flex items-center gap-2">
                  <Monitor className="w-4 h-4 text-[#F05A28]" />
                  <span>{t("Тапсырыс таблосын ашу")}</span>
                </span>
                <span className="text-stone-400">→</span>
              </a>

              <a
                href="#/courier"
                className="w-full flex items-center justify-between gap-3 px-4 py-3 rounded-2xl bg-[#FFF9F2] border border-orange-200/70 hover:border-[#F05A28]/50 text-xs sm:text-sm font-semibold text-[#231815] transition-colors"
              >
                <span className="inline-flex items-center gap-2">
                  <Truck className="w-4 h-4 text-[#F05A28]" />
                  <span>{t("Курьер панелін ашу")}</span>
                </span>
                <span className="text-stone-400">→</span>
              </a>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
