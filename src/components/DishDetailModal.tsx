import { t } from "../i18n";
import { useEffect, useState } from "react";
import { Clock, Flame, Minus, Plus, X } from "lucide-react";
import { getDefaultMenuOption, getEffectiveDishPrice } from "../data/menu";
import type { MenuItem, MenuOption } from "../data/menu";
import { SafeImage } from "./SafeImage";
import { DishReviews, Stars } from "./DishReviews";
import { getVenueTheme } from "../lib/venueTheme";

interface DishDetailModalProps {
  dish: MenuItem | null;
  defaultAuthor?: string;
  onClose: () => void;
  onAddToCart: (dish: MenuItem, quantity: number, option?: MenuOption) => void;
  onReviewPosted: () => void;
}

function formatClock(iso?: string): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleTimeString("kk-KZ", {
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatRemainingTime(minutes: number): string {
  if (minutes <= 0) return t("Мерзімі өтті");
  const hrs = Math.floor(minutes / 60);
  const mins = minutes % 60;
  if (hrs > 0) {
    return t("{hrs} сағ {mins} мин", { hrs, mins });
  }
  return t("{mins} мин", { mins });
}

export function DishDetailModal({
  dish,
  defaultAuthor,
  onClose,
  onAddToCart,
  onReviewPosted,
}: DishDetailModalProps) {
  const [quantity, setQuantity] = useState(1);
  const [selectedOption, setSelectedOption] = useState<MenuOption | undefined>(
    () => (dish ? getDefaultMenuOption(dish) : undefined)
  );

  useEffect(() => {
    if (!dish) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [dish, onClose]);

  if (!dish) return null;

  const unavailable =
    dish.available === false ||
    (!dish.isMadeToOrder &&
      typeof dish.stockCount === "number" &&
      dish.stockCount <= 0);
  const maxQty = dish.isMadeToOrder
    ? 20
    : Math.min(20, Math.max(1, dish.stockCount ?? 20));
  const clampedQuantity = Math.min(quantity, maxQty);
  const pricing = getEffectiveDishPrice(
    dish,
    Date.now(),
    selectedOption?.price
  );

  function handleAdd() {
    if (!dish || unavailable) return;
    onAddToCart(dish, clampedQuantity, selectedOption);
    setQuantity(1);
    onClose();
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-[#231815]/55 backdrop-blur-[2px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="dish-modal-title"
    >
      <div
        className="bg-white border border-orange-200/80 rounded-3xl max-w-4xl w-full max-h-[90vh] overflow-y-auto shadow-2xl grid grid-cols-1 md:grid-cols-12"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Left: Product Visual */}
        <div className="md:col-span-5 bg-[#FFF6EC] relative min-h-[260px]">
          <SafeImage
            src={dish.image}
            alt={t(dish.name)}
            fallbackTitle={t(dish.name)}
            className="w-full h-full object-cover"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label={t("Терезені жабу")}
            className="md:hidden absolute top-3 right-3 w-9 h-9 rounded-full bg-white/95 text-[#231815] flex items-center justify-center shadow-sm cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Right: Contiguous Purchase, Freshness & Nutrition Module */}
        <div className="md:col-span-7 p-6 sm:p-8 flex flex-col justify-between">
          <div>
            <div className="flex items-start justify-between gap-4">
              <div className="flex flex-wrap items-center gap-2 text-xs text-stone-500">
                <span
                  className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${getVenueTheme(dish.venue).pillClass}`}
                >
                  {dish.venue}
                </span>
                <span aria-hidden="true">·</span>
                <span>{t(dish.category)}</span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">{dish.weight}</span>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label={t("Терезені жабу")}
                className="hidden md:flex w-8 h-8 rounded-full text-stone-500 hover:text-[#231815] hover:bg-[#FFF1E3] items-center justify-center transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <h2
              id="dish-modal-title"
              className="mt-2 font-display text-xl sm:text-2xl font-extrabold text-[#231815]"
            >
              {t(dish.name)}
            </h2>
            {dish.rating && (
              <p className="mt-1.5 inline-flex items-center gap-2 text-xs text-stone-600">
                <Stars value={dish.rating.avg} />
                <span className="font-semibold tabular-nums">{dish.rating.avg}</span>
                <span>({dish.rating.count})</span>
              </p>
            )}

            <p className="mt-3 text-sm text-stone-600 leading-relaxed">
              {t(dish.description)}
            </p>

            {dish.options && dish.options.length > 0 && (
              <div className="mt-4">
                <p className="text-xs font-bold text-[#231815] mb-2">
                  {t("Көлемі / нұсқасы")}
                </p>
                <div className="flex flex-wrap gap-2">
                  {dish.options.map((opt) => {
                    const active = selectedOption?.label === opt.label;
                    const optPricing = getEffectiveDishPrice(
                      dish,
                      Date.now(),
                      opt.price
                    );
                    return (
                      <button
                        key={opt.label}
                        type="button"
                        aria-pressed={active}
                        onClick={() => setSelectedOption(opt)}
                        className={`inline-flex items-center gap-2 px-3.5 py-1.5 text-xs font-bold rounded-full border transition-colors cursor-pointer ${
                          active
                            ? "bg-[#F05A28] text-white border-[#F05A28]"
                            : "bg-[#FFF6EC] text-[#231815] border-orange-200/80 hover:border-orange-300"
                        }`}
                      >
                        <span>{t(opt.label)}</span>
                        <span
                          className={`font-mono tabular-nums ${
                            active ? "text-white/95" : "text-[#F05A28]"
                          }`}
                        >
                          {optPricing.price.toLocaleString("ru-RU")} ₸
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Prepared Time, Expiry & Microwave Status */}
            <div className="mt-4 bg-[#FFF6EC] border border-orange-200/70 rounded-2xl p-3.5 space-y-2 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 font-bold text-[#231815]">
                  <Clock className="w-3.5 h-3.5 text-[#F05A28]" />
                  <span>
                    {dish.isMadeToOrder
                      ? t("Тапсырыс бойынша жаңа дайындалады (~{prepMinutes} мин)", { prepMinutes: dish.prepMinutes })
                      : t("Дайындалды: {formatClock} · Срок: {formatClock2} дейін", { formatClock: formatClock(dish.preparedAt), formatClock2: formatClock(dish.expiresAt) })}
                  </span>
                </span>
                {!dish.isMadeToOrder && (
                  <span
                    className={`font-mono tabular-nums font-bold ${
                      pricing.isDiscounted ? "text-[#F05A28]" : "text-stone-700"
                    }`}
                  >
                    {t("Қалды:")} {formatRemainingTime(pricing.remainingMinutes)}
                    {pricing.isDailySpecial
                      ? t(" · Күн ұсынысы −{p}%", { p: dish.dailyDiscountPercent ?? 0 })
                      : pricing.isDiscounted
                        ? t(" (-30% жеңілдік)")
                        : ""}
                  </span>
                )}
              </div>

              {(dish.batchCode || dish.canMicrowave) && (
                <div className="flex flex-wrap items-center justify-between gap-2 text-stone-600 pt-1.5 border-t border-orange-200/60">
                  {dish.batchCode && (
                    <span className="font-mono tabular-nums">
                      {t("Партия #")}{dish.batchCode}
                      {typeof dish.stockCount === "number" && !dish.isMadeToOrder
                        ? t(" · Қалдық: {stockCount} дана", { stockCount: dish.stockCount })
                        : ""}
                    </span>
                  )}
                  {dish.canMicrowave && (
                    <span className="inline-flex items-center gap-1 text-[#F05A28] font-bold">
                      <Flame className="w-3.5 h-3.5" />
                      <span>{t("Терезе алдындағы микротолқында жылытуға болады")}</span>
                    </span>
                  )}
                </div>
              )}
            </div>

            {/* Calories & Macros */}
            <div className="mt-4 grid grid-cols-4 gap-3 bg-[#FFF6EC] border border-orange-200/70 rounded-2xl p-4">
              <div>
                <p className="text-xs text-stone-500">{t("Калория")}</p>
                <p className="mt-0.5 font-mono tabular-nums text-base font-extrabold text-[#231815]">
                  {dish.nutrition.calories} {t("ккал")}
                </p>
              </div>
              <div>
                <p className="text-xs text-stone-500">{t("Ақуыз")}</p>
                <p className="mt-0.5 font-mono tabular-nums text-base font-extrabold text-[#231815]">
                  {dish.nutrition.protein} {t("г")}
                </p>
              </div>
              <div>
                <p className="text-xs text-stone-500">{t("Май")}</p>
                <p className="mt-0.5 font-mono tabular-nums text-base font-extrabold text-[#231815]">
                  {dish.nutrition.fat} {t("г")}
                </p>
              </div>
              <div>
                <p className="text-xs text-stone-500">{t("Көмірсу")}</p>
                <p className="mt-0.5 font-mono tabular-nums text-base font-extrabold text-[#231815]">
                  {dish.nutrition.carbs} {t("г")}
                </p>
              </div>
            </div>

            {/* Ingredients */}
            <div className="mt-5">
              <h3 className="text-xs font-bold text-[#231815] mb-2">
                {t("Құрамы")}
              </h3>
              <ul className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1.5 text-sm text-stone-700">
                {dish.ingredients.map((ing, idx) => (
                  <li key={idx} className="flex items-start gap-2">
                    <span className="text-[#F05A28] font-mono text-xs mt-0.5">
                      —
                    </span>
                    <span>{t(ing)}</span>
                  </li>
                ))}
              </ul>
              {dish.allergens.length > 0 && (
                <p className="mt-3 text-xs text-stone-500">
                  {t("Аллергендер:")}{" "}
                  <span className="text-[#231815] font-semibold">
                    {dish.allergens.map((a) => t(a)).join(", ")}
                  </span>
                </p>
              )}
            </div>
          </div>

          <DishReviews
            dishId={dish.id}
            defaultAuthor={defaultAuthor}
            onPosted={onReviewPosted}
          />

          {/* Sticky Purchase Bar */}
          <div className="mt-7 pt-5 border-t border-orange-100 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center border border-orange-200/80 rounded-full bg-[#FFF6EC]">
              <button
                type="button"
                disabled={unavailable}
                onClick={() =>
                  setQuantity((q) => Math.max(1, Math.min(q, maxQty) - 1))
                }
                aria-label={t("Санын азайту")}
                className="w-10 h-10 flex items-center justify-center text-stone-600 hover:text-[#231815] disabled:opacity-40 cursor-pointer"
              >
                <Minus className="w-4 h-4" />
              </button>
              <span className="w-10 text-center font-mono tabular-nums text-sm font-bold text-[#231815]">
                {clampedQuantity}
              </span>
              <button
                type="button"
                disabled={unavailable || clampedQuantity >= maxQty}
                onClick={() =>
                  setQuantity((q) => Math.min(maxQty, q + 1))
                }
                aria-label={t("Санын көбейту")}
                className="w-10 h-10 flex items-center justify-center text-stone-600 hover:text-[#231815] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>

            <button
              type="button"
              disabled={unavailable}
              onClick={handleAdd}
              className={`flex-1 sm:flex-initial inline-flex items-center justify-center gap-2 px-6 py-3 text-sm font-extrabold text-white rounded-full whitespace-nowrap ${
                unavailable
                  ? "bg-stone-400 cursor-not-allowed"
                  : "btn-juicy cursor-pointer"
              }`}
            >
              {unavailable ? (
                <span>{t("Қазір жоқ")}</span>
              ) : (
                <>
                  <span>{t("Себетке қосу")}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">
                    {(pricing.price * clampedQuantity).toLocaleString("ru-RU")} ₸
                  </span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
