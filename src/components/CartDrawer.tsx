import { t } from "../i18n";
import { useEffect, useState } from "react";
import {
  AlertCircle,
  Building2,
  Clock,
  Loader2,
  MapPin,
  Minus,
  Plus,
  ShieldCheck,
  Sparkles,
  Tag,
  Trash2,
  UserCheck,
  X,
  Zap,
} from "lucide-react";
import {
  FREE_DELIVERY_THRESHOLD,
  LOYALTY_MAX_SHARE,
  STANDARD_DELIVERY_FEE,
  calculateComboSavings,
  getEffectiveDishPrice,
} from "../data/menu";
import type {
  DiningSeat,
  MenuItem,
  MenuOption,
  Order,
  ServiceMode,
} from "../data/menu";
import {
  CAMPUS_BUILDINGS,
  CLASSROOM_DROPOFF_OPTIONS,
  estimateClassroomDeliveryMinutes,
  formatClassroomAddress,
  getBuildingById,
  getClassroomDeliveryFee,
  parseAddressToClassroom,
} from "../data/classrooms";
import type {
  CampusBuildingId,
  ClassroomDropoffMode,
} from "../data/classrooms";
import {
  getCustomDrinkKey,
  getCustomDrinkRecipeText,
} from "../data/drinkBuilder";
import type { CustomDrinkOrderData } from "../data/drinkBuilder";
import { PANIC_EXPRESS_COMMENT } from "../lib/panicMode";
import { SafeImage } from "./SafeImage";
import { getVenueTheme } from "../lib/venueTheme";
import { getBreakSlotsForNow, getOpenStatus } from "../data/hours";
import {
  AVAILABLE_PROMOS,
  getCartUpsellSuggestions,
  isProfileFilled,
} from "../lib/studentProfile";
import type { StudentProfile } from "../lib/studentProfile";

export interface CartEntry {
  dish: MenuItem;
  quantity: number;
  option?: MenuOption;
  customDrink?: CustomDrinkOrderData;
}

export function getCartEntryKey(
  dishId: string,
  optionLabel?: string,
  customDrink?: CustomDrinkOrderData
): string {
  const base = optionLabel ? `${dishId}::${optionLabel}` : dishId;
  return customDrink
    ? `${base}::custom::${getCustomDrinkKey(customDrink)}`
    : base;
}

export interface CheckoutPrefill {
  serviceMode?: ServiceMode;
  buildingId?: CampusBuildingId;
  floor?: number;
  room?: string;
  dropoffMode?: ClassroomDropoffMode;
  comment?: string;
  promoCode?: string;
}

interface CartDrawerProps {
  isOpen: boolean;
  items: CartEntry[];
  menuItems: MenuItem[];
  seats: DiningSeat[];
  initialSeatId?: string | null;
  profile: StudentProfile;
  initialPromoCode?: string | null;
  checkoutPrefill?: CheckoutPrefill | null;
  panicModeActive?: boolean;
  onConsumeInitialPromo?: () => void;
  onConsumeCheckoutPrefill?: () => void;
  onClose: () => void;
  onUpdateQuantity: (entryKey: string, delta: number) => void;
  onRemoveItem: (entryKey: string) => void;
  onQuickAddDish: (dish: MenuItem) => void;
  onClearCart: () => void;
  onSaveProfileFromCheckout: (patch: Partial<StudentProfile>) => void;
  onOpenProfile: () => void;
  onOrderCreated: (order: Order) => void;
}

export function CartDrawer({
  isOpen,
  items,
  menuItems,
  seats,
  initialSeatId,
  profile,
  initialPromoCode,
  checkoutPrefill,
  panicModeActive = false,
  onConsumeInitialPromo,
  onConsumeCheckoutPrefill,
  onClose,
  onUpdateQuantity,
  onRemoveItem,
  onQuickAddDish,
  onClearCart,
  onSaveProfileFromCheckout,
  onOpenProfile,
  onOrderCreated,
}: CartDrawerProps) {
  const [customerName, setCustomerName] = useState(() => profile.name);
  const [phone, setPhone] = useState(() => profile.phone);
  const [serviceMode, setServiceMode] = useState<ServiceMode>(() =>
    initialSeatId ? "dine_in" : profile.defaultServiceMode
  );
  const [selectedTableId, setSelectedTableId] = useState<string>(
    initialSeatId || seats[0]?.id || "T-01"
  );
  const initialClassroom = parseAddressToClassroom(profile.defaultAddress);
  const [buildingId, setBuildingId] = useState<CampusBuildingId>(
    initialClassroom.buildingId
  );
  const [floor, setFloor] = useState<number>(initialClassroom.floor);
  const [room, setRoom] = useState<string>(initialClassroom.room);
  const [dropoffMode, setDropoffMode] =
    useState<ClassroomDropoffMode>("silent_door");
  const [paymentMethod, setPaymentMethod] = useState<
    "card_courier" | "online" | "cash"
  >("online");
  const [comment, setComment] = useState("");
  const [telegramHandle, setTelegramHandle] = useState(
    () => profile.telegramHandle
  );
  const [pickupSlot, setPickupSlot] = useState<string>("asap");
  const [rememberProfile, setRememberProfile] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  useEffect(() => {
    const parsed = parseAddressToClassroom(profile.defaultAddress);
    if (!isOpen) {
      setCustomerName(profile.name);
      setPhone(profile.phone);
      setBuildingId(parsed.buildingId);
      setFloor(parsed.floor);
      setRoom(parsed.room);
      setTelegramHandle(profile.telegramHandle);
      if (!initialSeatId) {
        setServiceMode(profile.defaultServiceMode);
      }
      return;
    }
    setCustomerName((prev) => (prev.trim() ? prev : profile.name));
    setPhone((prev) => (prev.trim() ? prev : profile.phone));
    setRoom((prev) => (prev.trim() ? prev : parsed.room));
    setTelegramHandle((prev) =>
      prev.trim() ? prev : profile.telegramHandle
    );
  }, [isOpen, initialSeatId, profile]);

  useEffect(() => {
    if (isOpen && panicModeActive) {
      setServiceMode("pickup");
      setPickupSlot("asap");
      setComment((prev) => (prev.trim() ? prev : t(PANIC_EXPRESS_COMMENT)));
    }
  }, [isOpen, panicModeActive]);

  useEffect(() => {
    if (initialSeatId) {
      setSelectedTableId(initialSeatId);
      setServiceMode("dine_in");
    }
  }, [initialSeatId, isOpen]);

  const subtotal = items.reduce((sum, entry) => {
    const { price } = getEffectiveDishPrice(
      entry.dish,
      Date.now(),
      entry.option?.price
    );
    return sum + (price + (entry.customDrink?.extraPrice ?? 0)) * entry.quantity;
  }, 0);

  // Promo code + loyalty points
  const [promoInput, setPromoInput] = useState("");
  const [promo, setPromo] = useState<{ code: string; discount: number } | null>(null);
  const [promoError, setPromoError] = useState<string | null>(null);
  const [balance, setBalance] = useState(0);
  const [usePoints, setUsePoints] = useState(false);

  async function validatePromo(code: string): Promise<boolean> {
    setPromoError(null);
    try {
      const res = await fetch("/api/promo/validate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code, subtotal }),
      });
      const data = await res.json();
      if (!res.ok) {
        setPromo(null);
        setPromoError(t(data.error || "") || t("Промокодты тексеру мүмкін болмады."));
        return false;
      }
      setPromo({ code: data.code, discount: data.discount });
      return true;
    } catch {
      setPromoError(t("Промокодты тексеру мүмкін болмады."));
      return false;
    }
  }

  useEffect(() => {
    if (!isOpen || !initialPromoCode || subtotal <= 0) return;
    setPromoInput(initialPromoCode);
    void validatePromo(initialPromoCode);
    onConsumeInitialPromo?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, initialPromoCode, subtotal]);

  useEffect(() => {
    if (!isOpen || !checkoutPrefill) return;
    if (checkoutPrefill.serviceMode) {
      setServiceMode(checkoutPrefill.serviceMode);
    }
    if (checkoutPrefill.buildingId) {
      setBuildingId(checkoutPrefill.buildingId);
    }
    if (typeof checkoutPrefill.floor === "number") {
      setFloor(checkoutPrefill.floor);
    }
    if (typeof checkoutPrefill.room === "string") {
      setRoom(checkoutPrefill.room);
    }
    if (checkoutPrefill.dropoffMode) {
      setDropoffMode(checkoutPrefill.dropoffMode);
    }
    if (typeof checkoutPrefill.comment === "string") {
      setComment(checkoutPrefill.comment);
    }
    if (checkoutPrefill.promoCode && subtotal > 0) {
      setPromoInput(checkoutPrefill.promoCode);
      void validatePromo(checkoutPrefill.promoCode);
    }
    onConsumeCheckoutPrefill?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, checkoutPrefill]);

  // Re-check the applied promo when the cart total changes
  useEffect(() => {
    if (!promo) return;
    if (subtotal <= 0) {
      setPromo(null);
      setPromoError(null);
      return;
    }
    void validatePromo(promo.code);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [subtotal]);

  // Look up loyalty points for the entered phone number
  useEffect(() => {
    const digits = phone.replace(/\D/g, "");
    if (digits.length < 10) {
      setBalance(0);
      setUsePoints(false);
      return;
    }
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/loyalty?phone=${encodeURIComponent(phone)}`);
        if (res.ok) setBalance((await res.json()).points ?? 0);
      } catch {
        // ignore
      }
    }, 400);
    return () => clearTimeout(timer);
  }, [phone]);

  if (!isOpen) return null;

  const breakSlots = getBreakSlotsForNow();
  const selectedBuilding =
    getBuildingById(buildingId) ?? CAMPUS_BUILDINGS[0]!;
  const isDineInOrPickup =
    serviceMode === "dine_in" || serviceMode === "pickup";
  const deliveryFee =
    subtotal === 0 || isDineInOrPickup
      ? 0
      : getClassroomDeliveryFee(
          selectedBuilding.id,
          subtotal,
          FREE_DELIVERY_THRESHOLD,
          STANDARD_DELIVERY_FEE
        );
  const maxPrepMinutes = Math.max(
    4,
    ...items.map((e) => e.dish.prepMinutes ?? 4)
  );
  const classroomEta = estimateClassroomDeliveryMinutes(
    selectedBuilding.id,
    floor,
    maxPrepMinutes
  );
  const formattedClassroomAddr = formatClassroomAddress(
    selectedBuilding.id,
    floor,
    room
  );
  const { discount: comboDiscount } = calculateComboSavings(
    items.map((e) => ({ dishId: e.dish.id, quantity: e.quantity }))
  );
  const afterCombo = Math.max(0, subtotal - comboDiscount);
  const promoDiscount = Math.min(afterCombo, promo?.discount ?? 0);
  const pointsUsed = usePoints
    ? Math.max(
        0,
        Math.min(
          balance,
          Math.floor((afterCombo - promoDiscount) * LOYALTY_MAX_SHARE)
        )
      )
    : 0;
  const totalSavings = comboDiscount + promoDiscount + pointsUsed;
  const total = Math.max(0, afterCombo - promoDiscount - pointsUsed) + deliveryFee;
  const remainingForFree = Math.max(0, FREE_DELIVERY_THRESHOLD - subtotal);
  const upsellItems =
    items.length > 0
      ? getCartUpsellSuggestions(
          items,
          menuItems,
          profile.excludedAllergens,
          4
        )
      : [];

  const selectedSeatObj =
    seats.find((s) => s.id === selectedTableId) ?? seats[0] ?? null;

  function resolveAddress(): string {
    if (serviceMode === "dine_in") {
      if (selectedSeatObj) {
        return t("Yessenov University, 2-қабат · {label} ({zone})", { label: t(selectedSeatObj.label), zone: t(selectedSeatObj.zone) });
      }
      return t("Yessenov University, 2-қабат залы");
    }
    if (serviceMode === "pickup") {
      return t("Yessenov University · CANTEEN / URBO / YoGood (2-қабат) · WeDrink (3-қабат) (Өзім аламын)");
    }
    return formattedClassroomAddr;
  }

  async function handleSubmitOrder(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (items.length === 0) {
      setError(t("Себет бос. Алдымен өнім таңдаңыз."));
      return;
    }

    if (serviceMode === "delivery" && room.trim().length < 1) {
      setError(t("Аудитория немесе кабинет нөмірін енгізіңіз."));
      return;
    }

    const addressToSend = resolveAddress();
    if (serviceMode === "delivery" && addressToSend.length < 3) {
      setError(t("Корпус пен аудитория нөмірін енгізіңіз."));
      return;
    }

    setSubmitting(true);
    try {
      const response = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customerName,
          phone,
          address: addressToSend,
          serviceMode,
          ...(serviceMode === "delivery"
            ? {
                classroomDelivery: {
                  buildingId: selectedBuilding.id,
                  floor,
                  room: room.trim(),
                  dropoffMode,
                },
              }
            : {}),
          paymentMethod,
          comment,
          ...(telegramHandle.trim()
            ? { telegramHandle: telegramHandle.trim() }
            : {}),
          ...(pickupSlot && pickupSlot !== "asap" ? { pickupSlot } : {}),
          promoCode: promo?.code,
          usePoints,
          items: items.map((entry) => ({
            dishId: entry.dish.id,
            quantity: entry.quantity,
            ...(entry.option ? { optionLabel: entry.option.label } : {}),
            ...(entry.customDrink ? { customDrink: entry.customDrink } : {}),
          })),
        }),
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(t(data.error || "") || t("Тапсырысты рәсімдеу сәтсіз аяқталды."));
      }

      if (rememberProfile) {
        onSaveProfileFromCheckout({
          name: customerName.trim(),
          phone: phone.trim(),
          ...(serviceMode === "delivery" && room.trim()
            ? { defaultAddress: formattedClassroomAddr }
            : {}),
          telegramHandle: telegramHandle.trim(),
          defaultServiceMode: serviceMode,
        });
      } else {
        setCustomerName("");
        setPhone("");
        setRoom("");
        setTelegramHandle("");
      }

      setComment("");
      setPickupSlot("asap");
      setPromo(null);
      setPromoInput("");
      setUsePoints(false);
      onOrderCreated(data.order as Order);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : t("Тапсырысты жіберу кезінде қате орын алды.")
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-[#231815]/55 backdrop-blur-[2px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={t("Себет және тапсырысты рәсімдеу")}
    >
      <div
        className="bg-[#FFFBF5] w-full max-w-lg h-full flex flex-col border-l border-orange-200/80 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 sm:px-6 py-4 bg-white border-b border-orange-200/70 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-display text-lg font-extrabold text-[#231815] truncate">
                {t("Сіздің тапсырысыңыз")}
              </h2>
              {panicModeActive && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-100 text-[#E11D74] text-[10px] font-extrabold border border-rose-200">
                  <Zap className="w-3 h-3" />
                  {t("Экспресс 5 мин")}
                </span>
              )}
            </div>
            <p className="text-xs text-stone-500 mt-0.5 tabular-nums">
              {items.reduce((acc, i) => acc + i.quantity, 0)} {t("өнім таңдалды")}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {items.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setPromo(null);
                  setPromoInput("");
                  setPromoError(null);
                  onClearCart();
                }}
                className="px-3 py-1.5 text-xs font-semibold text-stone-500 hover:text-red-600 rounded-full hover:bg-[#FFF1E3] transition-colors cursor-pointer"
              >
                {t("Тазарту")}
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label={t("Себетті жабу")}
              className="w-9 h-9 rounded-full text-stone-500 hover:text-[#231815] hover:bg-[#FFF1E3] flex items-center justify-center transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-4 sm:py-5 space-y-5 sm:space-y-6">
          {items.length === 0 ? (
            <div className="food-card rounded-3xl py-14 px-6 text-center">
              <p className="text-base font-bold text-[#231815]">
                {t("Себетіңіз әзірге бос")}
              </p>
              <p className="mt-1.5 text-sm text-stone-500">
                {t("Мәзірден немесе фото-сканер арқылы ұнаған өніміңізді қосыңыз.")}
              </p>
              <button
                type="button"
                onClick={onClose}
                className="mt-5 px-6 py-2.5 text-sm font-extrabold text-white btn-juicy rounded-full cursor-pointer"
              >
                {t("Мәзірге өту")}
              </button>
            </div>
          ) : (
            <>
              {!getOpenStatus().isOpen && (
                <p
                  role="note"
                  className="text-xs text-amber-900 bg-amber-50 border border-amber-200 rounded-2xl px-3.5 py-2.5"
                >
                  {t("Қазір буфет жабық. Тапсырыс жұмыс уақыты басталғанда дайындалады.")}
                </p>
              )}
              {serviceMode === "delivery" && (
                <div className="food-card rounded-2xl p-4">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-stone-600">
                      {remainingForFree === 0
                        ? t("Кампус ішінде тегін жеткізу қолжетімді")
                        : t("Тегін жеткізуге тағы {remainingForFree} ₸ қалды", { remainingForFree: remainingForFree.toLocaleString("ru-RU") })}
                    </span>
                    <span className="font-mono tabular-nums text-stone-500">
                      {FREE_DELIVERY_THRESHOLD.toLocaleString("ru-RU")} ₸
                    </span>
                  </div>
                  <div className="mt-2 h-2 w-full bg-[#FFF1E3] rounded-full overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-[#F05A28] to-[#F59E0B] rounded-full transition-all duration-300"
                      style={{
                        width: `${Math.min(
                          100,
                          (subtotal / FREE_DELIVERY_THRESHOLD) * 100
                        )}%`,
                      }}
                    />
                  </div>
                </div>
              )}

              {/* Cart Items */}
              <div className="space-y-3">
                {items.map((entry) => {
                  const entryKey = getCartEntryKey(
                    entry.dish.id,
                    entry.option?.label,
                    entry.customDrink
                  );
                  const pricing = getEffectiveDishPrice(
                    entry.dish,
                    Date.now(),
                    entry.option?.price
                  );
                  const extra = entry.customDrink?.extraPrice ?? 0;
                  const unitPrice = pricing.price + extra;
                  const unitBasePrice = pricing.basePrice + extra;
                  const totalDishInCart = items
                    .filter((e) => e.dish.id === entry.dish.id)
                    .reduce((sum, e) => sum + e.quantity, 0);
                  const atStockLimit =
                    !entry.dish.isMadeToOrder &&
                    typeof entry.dish.stockCount === "number" &&
                    totalDishInCart >= entry.dish.stockCount;
                  const vTheme = getVenueTheme(entry.dish.venue);
                  return (
                    <div
                      key={entryKey}
                      className="food-card rounded-2xl p-3.5 flex items-center gap-3.5"
                    >
                      <div className="w-16 h-16 rounded-2xl overflow-hidden bg-[#FFF6EC] shrink-0">
                        <SafeImage
                          src={entry.dish.image}
                          alt={t(entry.dish.name)}
                          fallbackTitle={t(entry.dish.name)}
                          className="w-full h-full object-cover"
                        />
                      </div>
                      <div className="flex-1 min-w-0">
                        <span
                          className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold mb-0.5 ${vTheme.pillClass}`}
                        >
                          {entry.dish.venue}
                        </span>
                        <h3 className="text-sm font-bold text-[#231815] truncate">
                          {t(entry.dish.name)}
                          {entry.customDrink?.customName
                            ? ` («${entry.customDrink.customName}»)`
                            : ""}
                        </h3>
                        {entry.option && (
                          <p className="text-xs font-semibold text-[#F05A28] mt-0.5 truncate">
                            {t(entry.option.label)}
                          </p>
                        )}
                        {entry.customDrink && (
                          <p className="text-[11px] font-medium text-[#E11D74] mt-0.5 line-clamp-2">
                            {getCustomDrinkRecipeText(entry.customDrink, t)}
                          </p>
                        )}
                        <p className="text-xs text-stone-500 mt-0.5 tabular-nums">
                          {entry.dish.weight} ·{" "}
                          {entry.customDrink?.totalCalories ??
                            entry.dish.nutrition.calories}{" "}
                          {t("ккал")}
                        </p>
                        <p className="font-mono tabular-nums text-sm font-bold text-[#F05A28] mt-1">
                          {(unitPrice * entry.quantity).toLocaleString(
                            "ru-RU"
                          )}{" "}
                          ₸
                          {pricing.isDiscounted && (
                            <span className="ml-2 text-xs text-stone-400 line-through font-normal">
                              {(
                                unitBasePrice * entry.quantity
                              ).toLocaleString("ru-RU")}{" "}
                              ₸
                            </span>
                          )}
                        </p>
                      </div>
                      <div className="flex flex-col items-end gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => onRemoveItem(entryKey)}
                          aria-label={t("{name} өшіру", {
                            name: t(entry.dish.name),
                          })}
                          className="text-stone-400 hover:text-red-600 transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                        <div className="flex items-center bg-[#FFF6EC] border border-orange-200/80 rounded-full">
                          <button
                            type="button"
                            onClick={() => onUpdateQuantity(entryKey, -1)}
                            aria-label={t("Санын азайту")}
                            className="w-7 h-7 flex items-center justify-center text-stone-600 hover:text-[#231815] cursor-pointer"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <span className="w-7 text-center font-mono tabular-nums text-xs font-bold text-[#231815]">
                            {entry.quantity}
                          </span>
                          <button
                            type="button"
                            disabled={atStockLimit || totalDishInCart >= 20}
                            onClick={() => onUpdateQuantity(entryKey, 1)}
                            aria-label={t("Санын көбейту")}
                            className="w-7 h-7 flex items-center justify-center text-stone-600 hover:text-[#231815] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Smart Upsell Strip */}
              {upsellItems.length > 0 && (
                <div className="space-y-2">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-[#231815]">
                    <Sparkles className="w-3.5 h-3.5 text-[#F05A28]" />
                    <span>{t("Қосымша алыңыз")}</span>
                  </div>
                  <div className="flex gap-2.5 overflow-x-auto no-scrollbar pb-1">
                    {upsellItems.map((dish) => {
                      const pr = getEffectiveDishPrice(dish);
                      const vTheme = getVenueTheme(dish.venue);
                      return (
                        <div
                          key={dish.id}
                          className="shrink-0 w-52 food-card rounded-2xl p-2.5 flex items-center gap-2.5"
                        >
                          <SafeImage
                            src={dish.image}
                            alt={t(dish.name)}
                            fallbackTitle={t(dish.name)}
                            className="w-11 h-11 rounded-xl object-cover shrink-0"
                          />
                          <div className="flex-1 min-w-0">
                            <span
                              className={`inline-block px-1.5 py-0.5 rounded-full text-[9px] font-bold mb-0.5 ${vTheme.pillClass}`}
                            >
                              {dish.venue}
                            </span>
                            <p className="text-xs font-bold text-[#231815] truncate">
                              {t(dish.name)}
                            </p>
                            <p className="font-mono tabular-nums text-xs font-semibold text-stone-700">
                              {pr.price.toLocaleString("ru-RU")} ₸
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => onQuickAddDish(dish)}
                            aria-label={t("{name} себетке қосу", {
                              name: t(dish.name),
                            })}
                            className="w-8 h-8 rounded-full btn-juicy text-white flex items-center justify-center shrink-0 cursor-pointer"
                          >
                            <Plus className="w-4 h-4" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Checkout Form */}
              <form
                id="checkout-form"
                onSubmit={handleSubmitOrder}
                className="food-card rounded-3xl p-4 sm:p-5 space-y-4"
              >
                {isProfileFilled(profile) && (
                  <div className="bg-[#FFF1E3] border border-orange-200/80 rounded-2xl px-3.5 py-2 flex items-center justify-between gap-2 text-xs">
                    <span className="inline-flex items-center gap-1.5 text-[#231815] font-medium min-w-0 truncate">
                      <UserCheck className="w-3.5 h-3.5 text-[#F05A28] shrink-0" />
                      <span className="truncate">
                        {t("Профильден толтырылды: {name}", {
                          name: profile.name || profile.phone,
                        })}
                      </span>
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenProfile();
                      }}
                      className="text-[#F05A28] font-bold hover:underline shrink-0 cursor-pointer"
                    >
                      {t("Өзгерту")}
                    </button>
                  </div>
                )}

                <h3 className="text-sm font-bold text-[#231815]">
                  {t("Алу тәсілі және тапсырыс деректері")}
                </h3>

                {/* Service Mode Selector */}
                <div className="grid grid-cols-3 gap-1.5 sm:gap-2">
                  {[
                    { id: "dine_in", label: t("2-қабат залы") },
                    { id: "pickup", label: t("Өзім аламын") },
                    { id: "delivery", label: t("Аудиторияға") },
                  ].map((mode) => (
                    <button
                      key={mode.id}
                      type="button"
                      onClick={() => setServiceMode(mode.id as ServiceMode)}
                      className={`px-1.5 sm:px-2.5 py-2 text-[11px] sm:text-xs font-bold leading-tight rounded-2xl border transition-colors cursor-pointer ${
                        serviceMode === mode.id
                          ? "border-[#F05A28] bg-[#FFF1E3] text-[#D94618]"
                          : "border-orange-200/70 text-stone-600 hover:border-orange-300"
                      }`}
                    >
                      {t(mode.label)}
                    </button>
                  ))}
                </div>

                {serviceMode === "dine_in" && (
                  <div>
                    <label
                      htmlFor="order-seat-select"
                      className="block text-xs font-semibold text-stone-600 mb-1"
                    >
                      {t("2-қабаттағы үстелді таңдаңыз")}
                    </label>
                    <select
                      id="order-seat-select"
                      value={selectedTableId}
                      onChange={(e) => setSelectedTableId(e.target.value)}
                      className="w-full px-3.5 py-2.5 text-sm bg-[#FFF6EC] border border-orange-200/80 rounded-2xl focus:outline-none focus:border-[#F05A28]"
                    >
                      {seats.map((seat) => (
                        <option key={seat.id} value={seat.id}>
                          {t(seat.label)} · {t(seat.zone)} (
                          {seat.status === "free"
                            ? t("Бос")
                            : seat.bookedBy
                              ? t("Брондаған: {bookedBy}", { bookedBy: seat.bookedBy })
                              : t("Бос емес")}
                          )
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {serviceMode === "pickup" && (
                  <div className="text-xs text-stone-700 bg-[#FFF6EC] border border-orange-200/80 rounded-2xl p-3">
                    {t("Тапсырысыңыз CANTEEN / URBO / YoGood (2-қабат) немесе WeDrink (3-қабат) сөресінде дайын тұрады. Кезексіз алып кете аласыз.")}
                  </div>
                )}

                {serviceMode === "delivery" && (
                  <div className="bg-[#FFF6EC] border border-orange-200/80 rounded-2xl p-3.5 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#231815]">
                        <Building2 className="w-3.5 h-3.5 text-[#F05A28]" />
                        <span>{t("Оқу корпусы")}</span>
                      </span>
                      <span className="font-mono text-[11px] font-bold text-[#F05A28] tabular-nums">
                        {deliveryFee === 0
                          ? t("Тегін")
                          : `${selectedBuilding.deliveryFee.toLocaleString("ru-RU")} ₸`}
                      </span>
                    </div>

                    <div className="flex flex-wrap gap-1.5">
                      {CAMPUS_BUILDINGS.map((b) => {
                        const active = selectedBuilding.id === b.id;
                        return (
                          <button
                            key={b.id}
                            type="button"
                            onClick={() => {
                              setBuildingId(b.id);
                              if (!b.floors.includes(floor)) {
                                setFloor(b.floors[0] ?? 1);
                              }
                            }}
                            className={`px-3 py-1.5 rounded-full border text-[11px] font-bold transition-colors cursor-pointer ${
                              active
                                ? "bg-[#F05A28] text-white border-[#F05A28]"
                                : "bg-white text-[#231815] border-orange-200/80 hover:border-[#F05A28]/50"
                            }`}
                          >
                            <span>{t(b.shortName)}</span>
                            <span
                              className={`ml-1 font-mono text-[10px] ${
                                active ? "text-white/85" : "text-stone-400"
                              }`}
                            >
                              {subtotal >= FREE_DELIVERY_THRESHOLD
                                ? "0 ₸"
                                : `${b.deliveryFee} ₸`}
                            </span>
                          </button>
                        );
                      })}
                    </div>

                    <div>
                      <span className="block text-[11px] font-semibold text-stone-600 mb-1">
                        {t("Қабат")}
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {selectedBuilding.floors.map((f) => {
                          const active = floor === f;
                          return (
                            <button
                              key={f}
                              type="button"
                              onClick={() => setFloor(f)}
                              className={`px-3 py-1 rounded-full border text-[11px] font-mono font-bold transition-colors cursor-pointer ${
                                active
                                  ? "bg-[#231815] text-white border-[#231815]"
                                  : "bg-white text-[#231815] border-orange-200/80 hover:border-orange-300"
                              }`}
                            >
                              {t("{n}-қабат", { n: f })}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div>
                      <label
                        htmlFor="order-room"
                        className="block text-[11px] font-semibold text-stone-600 mb-1"
                      >
                        {t("Аудитория / кабинет нөмірі")}
                      </label>
                      {(selectedBuilding.quickRoomsByFloor[floor] ?? []).length > 0 && (
                        <div className="flex flex-wrap gap-1.5 mb-2">
                          {(selectedBuilding.quickRoomsByFloor[floor] ?? []).map(
                            (quickRoom) => {
                              const active = room.trim() === quickRoom;
                              return (
                                <button
                                  key={quickRoom}
                                  type="button"
                                  onClick={() => setRoom(quickRoom)}
                                  className={`px-2.5 py-1 rounded-full border text-[11px] font-semibold transition-colors cursor-pointer ${
                                    active
                                      ? "bg-[#FFF1E3] border-[#F05A28] text-[#D94618]"
                                      : "bg-white border-orange-200/80 text-stone-700 hover:border-orange-300"
                                  }`}
                                >
                                  {t(quickRoom)}
                                </button>
                              );
                            }
                          )}
                        </div>
                      )}
                      <input
                        id="order-room"
                        type="text"
                        required
                        value={room}
                        onChange={(e) => setRoom(e.target.value)}
                        placeholder={t("Мысалы: 314 немесе Т-201")}
                        className="w-full px-3.5 py-2 text-sm bg-white border border-orange-200/80 rounded-2xl focus:outline-none focus:border-[#F05A28]"
                      />
                    </div>

                    <div>
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-stone-600 mb-1.5">
                        <ShieldCheck className="w-3.5 h-3.5 text-[#F05A28]" />
                        <span>{t("Тапсыру тәсілі")}</span>
                      </span>
                      <div className="grid grid-cols-2 gap-1.5">
                        {CLASSROOM_DROPOFF_OPTIONS.map((opt) => {
                          const active = dropoffMode === opt.id;
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() => setDropoffMode(opt.id)}
                              className={`text-left px-2.5 py-2 rounded-2xl border transition-colors cursor-pointer ${
                                active
                                  ? "bg-white border-[#F05A28] ring-1 ring-[#F05A28]/25"
                                  : "bg-white/80 border-orange-200/70 hover:border-orange-300"
                              }`}
                            >
                              <p
                                className={`text-[11px] font-bold leading-tight ${
                                  active ? "text-[#F05A28]" : "text-[#231815]"
                                }`}
                              >
                                {t(opt.label)}
                              </p>
                              <p className="text-[10px] text-stone-500 leading-tight mt-0.5">
                                {t(opt.hint)}
                              </p>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-orange-200/70 text-[11px] text-stone-700">
                      <span className="inline-flex items-center gap-1.5 min-w-0 font-medium">
                        <MapPin className="w-3.5 h-3.5 text-[#F05A28] shrink-0" />
                        <span className="truncate">
                          {t(selectedBuilding.name)}, {t("{n}-қабат", { n: floor })}
                          {room.trim() ? `, ${t(room.trim())}` : ""}
                        </span>
                      </span>
                      <span className="font-mono font-bold text-[#F05A28] tabular-nums shrink-0">
                        ~{classroomEta} {t("мин")} ·{" "}
                        {deliveryFee === 0
                          ? t("Тегін")
                          : `${deliveryFee.toLocaleString("ru-RU")} ₸`}
                      </span>
                    </div>
                  </div>
                )}

                <div>
                  <label
                    htmlFor="order-name"
                    className="block text-xs font-semibold text-stone-600 mb-1"
                  >
                    {t("Аты-жөніңіз")}
                  </label>
                  <input
                    id="order-name"
                    type="text"
                    required
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder={t("Мысалы: Арман Серікұлы")}
                    className="w-full px-3.5 py-2.5 text-sm bg-[#FFF6EC] border border-orange-200/80 rounded-2xl focus:outline-none focus:bg-white focus:border-[#F05A28]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="order-phone"
                    className="block text-xs font-semibold text-stone-600 mb-1"
                  >
                    {t("Телефон нөмірі")}
                  </label>
                  <input
                    id="order-phone"
                    type="tel"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+7 707 000 00 00"
                    className="w-full px-3.5 py-2.5 text-sm bg-[#FFF6EC] border border-orange-200/80 rounded-2xl focus:outline-none focus:bg-white focus:border-[#F05A28]"
                  />
                </div>

                <div>
                  <span className="block text-xs font-semibold text-stone-600 mb-1.5">
                    {t("Төлем тәсілі")}
                  </span>
                  <div className="grid grid-cols-3 gap-1.5 sm:gap-2">
                    {[
                      { id: "online", label: t("Kaspi / Онлайн") },
                      { id: "card_courier", label: t("Карта (терминал)") },
                      { id: "cash", label: t("Қолма-қол") },
                    ].map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() =>
                          setPaymentMethod(
                            opt.id as "card_courier" | "online" | "cash"
                          )
                        }
                        className={`px-1.5 sm:px-2.5 py-2 text-[11px] sm:text-xs font-bold leading-tight rounded-2xl border transition-colors cursor-pointer ${
                          paymentMethod === opt.id
                            ? "border-[#F05A28] bg-[#FFF1E3] text-[#D94618]"
                            : "border-orange-200/70 text-stone-600 hover:border-orange-300"
                        }`}
                      >
                        {t(opt.label)}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <span className="flex items-center gap-1.5 text-xs font-semibold text-stone-600 mb-1.5">
                    <Clock className="w-3.5 h-3.5 text-[#F05A28]" />
                    <span>{t("Дайындау уақыты")}</span>
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => setPickupSlot("asap")}
                      className={`px-3 py-1.5 text-xs font-bold rounded-full border transition-colors cursor-pointer ${
                        pickupSlot === "asap"
                          ? "border-[#F05A28] bg-[#F05A28] text-white"
                          : "border-orange-200/80 bg-white text-[#231815] hover:border-orange-300"
                      }`}
                    >
                      {t("Қазір (~6 мин)")}
                    </button>
                    {breakSlots.map((slot) => {
                      const active = pickupSlot === slot.id;
                      return (
                        <button
                          key={slot.id}
                          type="button"
                          onClick={() => setPickupSlot(slot.id)}
                          className={`px-3 py-1.5 text-xs font-bold rounded-full border transition-colors cursor-pointer ${
                            active
                              ? "border-[#F05A28] bg-[#F05A28] text-white"
                              : "border-orange-200/80 bg-white text-[#231815] hover:border-orange-300"
                          }`}
                        >
                          <span>{t(slot.label)}</span>
                          {slot.isNext && (
                            <span
                              className={`ml-1 text-[10px] ${
                                active ? "text-white/90" : "text-[#F05A28]"
                              }`}
                            >
                              · {slot.isToday ? t("Жақын") : t("Ертең")}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="order-comment"
                    className="block text-xs font-semibold text-stone-600 mb-1"
                  >
                    {t("Түсініктеме (міндетті емес)")}
                  </label>
                  <input
                    id="order-comment"
                    type="text"
                    value={comment}
                    onChange={(e) => setComment(e.target.value)}
                    placeholder={t("Мысалы: Самсаны микротолқында жылытып беріңіз")}
                    className="w-full px-3.5 py-2 text-sm bg-[#FFF6EC] border border-orange-200/80 rounded-2xl focus:outline-none focus:bg-white focus:border-[#F05A28]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="order-telegram"
                    className="block text-xs font-semibold text-stone-600 mb-1"
                  >
                    {t("Telegram (@username — міндетті емес)")}
                  </label>
                  <input
                    id="order-telegram"
                    type="text"
                    value={telegramHandle}
                    onChange={(e) => setTelegramHandle(e.target.value)}
                    placeholder={t("Мысалы: @student_yu")}
                    className="w-full px-3.5 py-2 text-sm bg-[#FFF6EC] border border-orange-200/80 rounded-2xl focus:outline-none focus:bg-white focus:border-[#F05A28]"
                  />
                </div>

                <label className="flex items-center gap-2 text-xs text-stone-700 pt-1 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={rememberProfile}
                    onChange={(e) => setRememberProfile(e.target.checked)}
                    className="accent-[#F05A28]"
                  />
                  <span>
                    {t("Келесі тапсырыстар үшін деректерді сақтау")}
                  </span>
                </label>

                {error && (
                  <div className="flex items-start gap-2 text-xs text-red-800 bg-red-50 border border-red-200 rounded-2xl p-3">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
                    <span>{error}</span>
                  </div>
                )}
              </form>

              {/* Promo Chips, Loyalty Points & Receipt Breakdown Card */}
              <div className="food-card rounded-3xl p-4 sm:p-5 space-y-4">
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#231815]">
                      <Tag className="w-3.5 h-3.5 text-[#F05A28]" />
                      <span>{t("Промокод және бонус")}</span>
                    </span>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {AVAILABLE_PROMOS.map((offer) => {
                        const active = promo?.code === offer.code;
                        return (
                          <button
                            key={offer.code}
                            type="button"
                            onClick={() => {
                              if (active) {
                                setPromo(null);
                                setPromoInput("");
                                setPromoError(null);
                              } else {
                                setPromoInput(offer.code);
                                void validatePromo(offer.code);
                              }
                            }}
                            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-mono font-bold border transition-colors cursor-pointer ${
                              active
                                ? "bg-[#F05A28] text-white border-[#F05A28]"
                                : "bg-[#FFF6EC] text-[#F05A28] border-[#F05A28]/30 hover:border-[#F05A28]"
                            }`}
                          >
                            <span>{offer.code}</span>
                            <span>{offer.badge}</span>
                            {active && <X className="w-3 h-3 ml-0.5" />}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="flex gap-2">
                    <input
                      value={promoInput}
                      onChange={(e) => setPromoInput(e.target.value.toUpperCase())}
                      placeholder={t("Промокод")}
                      aria-label={t("Промокод")}
                      className="flex-1 min-w-0 px-3.5 py-2 text-sm font-mono bg-[#FFF6EC] border border-orange-200/80 rounded-2xl focus:outline-none focus:bg-white focus:border-[#F05A28]"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        promoInput.trim() && void validatePromo(promoInput.trim())
                      }
                      className="px-4 py-2 text-sm font-bold text-[#F05A28] border border-[#F05A28]/35 rounded-full hover:bg-[#F05A28] hover:text-white cursor-pointer transition-colors"
                    >
                      {t("Қолдану")}
                    </button>
                  </div>
                  {promoError && (
                    <p className="text-xs text-red-700">{promoError}</p>
                  )}
                  {balance > 0 && (
                    <label className="flex items-center gap-2 text-xs text-stone-700 cursor-pointer pt-1">
                      <input
                        type="checkbox"
                        checked={usePoints}
                        onChange={(e) => setUsePoints(e.target.checked)}
                        className="accent-[#F05A28]"
                      />
                      <span>
                        {t("Баллмен төлеу (бар: {n}, ең көбі тапсырыстың 30%)", {
                          n: balance,
                        })}
                      </span>
                    </label>
                  )}
                </div>

                <div className="pt-3 border-t border-orange-100 space-y-1.5 text-sm">
                  <div className="flex justify-between text-stone-600">
                    <span>{t("Өнімдер құны")}</span>
                    <span className="font-mono tabular-nums">
                      {subtotal.toLocaleString("ru-RU")} ₸
                    </span>
                  </div>
                  {comboDiscount > 0 && (
                    <div className="flex justify-between text-emerald-700">
                      <span>{t("Комбо жеңілдігі")}</span>
                      <span className="font-mono tabular-nums">
                        −{comboDiscount.toLocaleString("ru-RU")} ₸
                      </span>
                    </div>
                  )}
                  {promoDiscount > 0 && (
                    <div className="flex justify-between text-emerald-700">
                      <span>
                        {t("Промокод")} {promo?.code}
                      </span>
                      <span className="font-mono tabular-nums">
                        −{promoDiscount.toLocaleString("ru-RU")} ₸
                      </span>
                    </div>
                  )}
                  {pointsUsed > 0 && (
                    <div className="flex justify-between text-emerald-700">
                      <span>{t("Баллдар")}</span>
                      <span className="font-mono tabular-nums">
                        −{pointsUsed.toLocaleString("ru-RU")} ₸
                      </span>
                    </div>
                  )}
                  <div className="flex justify-between text-stone-600">
                    <span>
                      {isDineInOrPickup
                        ? t("2-қабат қызметі")
                        : t("Кампусқа жеткізу")}
                    </span>
                    <span className="font-mono tabular-nums">
                      {deliveryFee === 0
                        ? t("Тегін")
                        : `${deliveryFee.toLocaleString("ru-RU")} ₸`}
                    </span>
                  </div>
                  <div className="flex justify-between text-base font-extrabold text-[#231815] pt-2 border-t border-orange-100">
                    <span>{t("Жалпы сомасы")}</span>
                    <span className="font-mono tabular-nums">
                      {total.toLocaleString("ru-RU")} ₸
                    </span>
                  </div>
                </div>
              </div>
            </>
          )}
        </div>

        {/* Slim Sticky Footer */}
        {items.length > 0 && (
          <div className="px-5 sm:px-6 py-3.5 bg-white border-t border-orange-200/70 space-y-2.5">
            <div className="flex items-center justify-between gap-2 text-sm">
              <div className="flex items-center gap-2 min-w-0">
                <span className="font-bold text-[#231815]">
                  {t("Төлемге")}
                </span>
                {totalSavings > 0 && (
                  <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] font-mono font-bold truncate">
                    {t("Үнем: −{n} ₸", {
                      n: totalSavings.toLocaleString("ru-RU"),
                    })}
                  </span>
                )}
              </div>
              <span className="font-mono tabular-nums text-lg font-extrabold text-[#231815] shrink-0">
                {total.toLocaleString("ru-RU")} ₸
              </span>
            </div>

            <button
              type="submit"
              form="checkout-form"
              disabled={submitting}
              className="w-full inline-flex items-center justify-center gap-2 py-3 px-5 text-sm font-extrabold text-white btn-juicy disabled:opacity-60 rounded-full cursor-pointer"
            >
              {submitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>{t("Тапсырыс жіберілуде...")}</span>
                </>
              ) : (
                <span>
                  {t("Тапсырыс беру ·")} {total.toLocaleString("ru-RU")} ₸
                </span>
              )}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
