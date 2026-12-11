import { t } from "../i18n";
import { useState } from "react";
import {
  Building2,
  CheckCircle2,
  ChefHat,
  Clock,
  KeyRound,
  Monitor,
  Navigation,
  Package,
  Phone,
  QrCode,
  RotateCcw,
  Search,
  Send,
  ShieldCheck,
  Star,
  Truck,
  ArrowRight,
  MapPin,
} from "lucide-react";
import { DELIVERY_STEPS } from "../data/menu";
import type { DeliveryStatus, Order } from "../data/menu";
import { getClassroomRouteSteps, getDropoffOption } from "../data/classrooms";
import { getCustomDrinkRecipeText } from "../data/drinkBuilder";
import { CampusDeliveryMap } from "./CampusDeliveryMap";

interface DeliveryTrackerProps {
  orders: Order[];
  activeOrderId: string;
  onSelectOrder: (id: string) => void;
  onAdvanceOrder: (id: string) => Promise<void>;
  onLookupOrder: (id: string) => Promise<string | null>;
  myOrderIds: string[];
  onReorder: (order: Order) => void;
  onOpenKaspiQr?: (order: Order) => void;
  onRateDish?: (dishId: string) => void;
  onGoToMenu?: () => void;
  onCheerCourier?: () => void;
}

const STEP_ICONS: Record<DeliveryStatus, typeof Clock> = {
  received: Clock,
  preparing: ChefHat,
  packing: Package,
  delivering: Truck,
  delivered: CheckCircle2,
};

export function DeliveryTracker({
  orders,
  activeOrderId,
  onSelectOrder,
  onAdvanceOrder,
  onLookupOrder,
  myOrderIds,
  onReorder,
  onOpenKaspiQr,
  onRateDish,
  onGoToMenu,
  onCheerCourier,
}: DeliveryTrackerProps) {
  const [searchId, setSearchId] = useState("");
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [advancing, setAdvancing] = useState(false);

  const sortedOrders = [...orders].sort((a, b) => {
    const aMine = myOrderIds.includes(a.id) ? 1 : 0;
    const bMine = myOrderIds.includes(b.id) ? 1 : 0;
    if (aMine !== bMine) return bMine - aMine;
    return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
  });

  const activeOrder =
    sortedOrders.find((o) => o.id === activeOrderId) ?? sortedOrders[0] ?? null;

  const currentStepIdx = activeOrder
    ? Math.max(
        0,
        DELIVERY_STEPS.findIndex((s) => s.key === activeOrder.status)
      )
    : 0;
  const progressPercent = Math.round(
    ((currentStepIdx + 1) / DELIVERY_STEPS.length) * 100
  );

  async function handleLookup(e: React.FormEvent) {
    e.preventDefault();
    setLookupError(null);
    const cleaned = searchId.trim().toUpperCase().replace(/^#/, "");
    if (!cleaned) return;
    const err = await onLookupOrder(cleaned);
    if (err) {
      setLookupError(err);
    } else {
      setSearchId("");
    }
  }

  async function handleAdvance() {
    if (!activeOrder || activeOrder.status === "delivered") return;
    setAdvancing(true);
    try {
      await onAdvanceOrder(activeOrder.id);
    } finally {
      setAdvancing(false);
    }
  }

  return (
    <section
      id="delivery"
      className="py-8 sm:py-10 bg-white animate-fade-in"
    >
      <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 mb-8">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold tracking-wide text-[#6B1D2F] mb-1.5">
              {t("Тапсырыс және сөре мәртебесі")}
            </p>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#181416] tracking-tight text-balance">
              {t("CANTEEN, URBO, YoGood және WeDrink тапсырысын бақылаңыз")}
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <a
              href="#/board"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#6B1D2F] bg-[#F7F5F4] border border-[#6B1D2F]/25 hover:bg-[#6B1D2F] hover:text-white rounded-xl transition-colors whitespace-nowrap shrink-0"
            >
              <Monitor className="w-4 h-4" />
              <span>{t("Тапсырыс таблосын ашу")}</span>
            </a>

            <a
              href="#/courier"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-stone-700 bg-[#F7F5F4] border border-stone-200 hover:border-[#6B1D2F] hover:text-[#6B1D2F] rounded-xl transition-colors whitespace-nowrap shrink-0"
            >
              <Truck className="w-4 h-4" />
              <span>{t("Курьер панелі")}</span>
            </a>

            <form onSubmit={handleLookup} className="flex items-center gap-2">
              <div className="relative">
                <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchId}
                  onChange={(e) => setSearchId(e.target.value)}
                  placeholder={t("Тапсырыс № (мыс: YU-1042)")}
                  aria-label={t("Тапсырыс нөмірі бойынша іздеу")}
                  className="pl-9 pr-3 py-2 text-sm bg-[#F7F5F4] border border-stone-200 rounded-xl focus:outline-none focus:border-[#6B1D2F] w-48 sm:w-56"
                />
              </div>
              <button
                type="submit"
                className="px-4 py-2 text-sm font-semibold text-white bg-[#181416] hover:bg-stone-800 rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {t("Тексеру")}
              </button>
            </form>
          </div>
        </div>

        {lookupError && (
          <p className="mb-6 text-sm text-red-700 bg-red-50 border border-red-200 rounded-xl px-4 py-2.5">
            {lookupError}
          </p>
        )}

        {/* Order Selector Tabs when multiple orders exist */}
        {sortedOrders.length > 0 && (
          <p className="text-xs font-semibold text-stone-500 mb-2">
            {t("Менің тапсырыстарым")}
          </p>
        )}
        {sortedOrders.length > 0 && (
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-4 mb-6">
            {sortedOrders.map((order) => {
              const isSelected = activeOrder?.id === order.id;
              return (
                <button
                  key={order.id}
                  type="button"
                  onClick={() => onSelectOrder(order.id)}
                  className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-xl border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    isSelected
                      ? "bg-[#6B1D2F] text-white border-[#6B1D2F]"
                      : "bg-[#F7F5F4] text-stone-700 border-stone-200 hover:border-stone-300"
                  }`}
                >
                  <span className="font-mono tabular-nums">#{order.id}</span>
                  {!myOrderIds.includes(order.id) && (
                    <span className="px-1.5 py-0.5 text-[10px] rounded bg-stone-200 text-stone-600">
                      {t("Демо")}
                    </span>
                  )}
                  <span aria-hidden="true">·</span>
                  <span>
                    {t(DELIVERY_STEPS.find((s) => s.key === order.status)?.title ?? "")}
                  </span>
                </button>
              );
            })}
          </div>
        )}

        {!activeOrder && (
          <div className="bg-[#F7F5F4] border border-stone-200 rounded-2xl py-12 px-6 text-center">
            <p className="text-base font-semibold text-[#181416]">
              {t("Белсенді тапсырыстар әзірге жоқ")}
            </p>
            <p className="mt-1 text-sm text-stone-500">
              {t("Мәзірден өнім таңдап, алғашқы тапсырысыңызды беріңіз немесе нөмірі бойынша тексеріңіз.")}
            </p>
            {onGoToMenu && (
              <button
                type="button"
                onClick={onGoToMenu}
                className="mt-5 px-5 py-2.5 text-sm font-semibold text-white bg-[#6B1D2F] rounded-xl hover:bg-[#521422] transition-colors cursor-pointer"
              >
                {t("Мәзірге өту")}
              </button>
            )}
          </div>
        )}

        {activeOrder && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
            {/* Left: Progress Timeline */}
            <div className="lg:col-span-8 bg-[#F7F5F4] border border-stone-200 rounded-2xl p-5 sm:p-8">
              {/* Prominent Pickup Code Strip & 5-Stage Progress Bar */}
              <div className="mb-6 bg-white border border-stone-200 rounded-xl p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span className="text-[11px] font-semibold uppercase tracking-wide text-stone-500">
                      {t("Алу коды")}
                    </span>
                    <span className="text-lg sm:text-xl font-mono font-bold text-[#6B1D2F] bg-[#6B1D2F]/8 px-2.5 py-0.5 rounded-lg">
                      #{activeOrder.id}
                    </span>
                    <span className="px-2.5 py-1 rounded-full bg-stone-100 text-stone-700 text-[11px] font-semibold">
                      {activeOrder.serviceMode === "dine_in"
                        ? t("2-қабат залы")
                        : activeOrder.serviceMode === "pickup"
                          ? t("Өзім аламын")
                          : t("Аудиторияға")}
                    </span>
                  </div>
                  <span className="text-xs font-mono font-semibold text-stone-500 tabular-nums">
                    {currentStepIdx + 1} / {DELIVERY_STEPS.length}
                  </span>
                </div>
                <div className="h-2 w-full bg-stone-100 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-[#6B1D2F] rounded-full transition-all duration-300"
                    style={{ width: `${progressPercent}%` }}
                  />
                </div>
              </div>

              {activeOrder.serviceMode === "delivery" && (
                <div className="mb-6 bg-white border border-stone-200 rounded-xl p-4 sm:p-5 space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-[#6B1D2F]">
                        <Building2 className="w-3.5 h-3.5" />
                        <span>
                          {activeOrder.classroomDelivery
                            ? `${t(activeOrder.classroomDelivery.buildingName)} · ${t("{n}-қабат", { n: activeOrder.classroomDelivery.floor })}`
                            : t("Аудиторияға")}
                        </span>
                      </p>
                      <p className="font-display text-base sm:text-lg font-bold text-[#181416] mt-0.5 break-words">
                        {activeOrder.classroomDelivery
                          ? activeOrder.classroomDelivery.room
                          : activeOrder.address}
                      </p>
                      {activeOrder.classroomDelivery && (
                        <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs">
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-stone-100 text-stone-700 font-medium">
                            <ShieldCheck className="w-3.5 h-3.5 text-[#6B1D2F]" />
                            <span>
                              {t(getDropoffOption(activeOrder.classroomDelivery.dropoffMode).label)}
                              {" · "}
                              {t(getDropoffOption(activeOrder.classroomDelivery.dropoffMode).hint)}
                            </span>
                          </span>
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#F7F5F4] border border-stone-200 font-mono text-[11px] text-stone-600">
                            <Navigation className="w-3 h-3 text-[#6B1D2F]" />
                            <span>
                              {t("~{min} мин жаяу", {
                                min: activeOrder.classroomDelivery.walkMinutes,
                              })}
                            </span>
                          </span>
                        </div>
                      )}
                    </div>

                    {activeOrder.classroomDelivery?.handoffCode && (
                      activeOrder.status !== "delivered" ? (
                        <div className="px-3.5 py-2.5 rounded-xl bg-[#6B1D2F]/8 border border-[#6B1D2F]/25 text-center shrink-0">
                          <p className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wide text-[#6B1D2F]">
                            <KeyRound className="w-3 h-3" />
                            <span>{t("Алу PIN-коды — курьерге көрсетіңіз")}</span>
                          </p>
                          <p className="font-mono text-xl font-bold tracking-[0.22em] text-[#181416] tabular-nums mt-0.5">
                            {activeOrder.classroomDelivery.handoffCode}
                          </p>
                        </div>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold shrink-0">
                          <CheckCircle2 className="w-4 h-4" />
                          <span>
                            {activeOrder.classroomDelivery.deliveredMode === "silent_door"
                              ? t("Есік алдына қалдырылды")
                              : t("PIN арқылы расталды")}
                          </span>
                        </span>
                      )
                    )}
                  </div>

                  {activeOrder.classroomDelivery && (
                    <div className="pt-3 border-t border-stone-100">
                      <p className="text-[11px] font-semibold text-stone-500 mb-2">
                        {t("Кампус ішіндегі бағыт")}
                      </p>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                        {getClassroomRouteSteps(activeOrder.classroomDelivery).map(
                          (step, idx) => {
                            const routeActiveIdx =
                              activeOrder.status === "delivered"
                                ? 4
                                : activeOrder.status === "delivering"
                                  ? 2
                                  : activeOrder.status === "packing"
                                    ? 1
                                    : 0;
                            const isDone = idx < routeActiveIdx;
                            const isActive = idx === routeActiveIdx;
                            const stepLabel = step.labelKey
                              ? t(
                                  step.labelKey,
                                  Object.fromEntries(
                                    Object.entries(step.labelVars ?? {}).map(
                                      ([k, v]) => [
                                        k,
                                        typeof v === "string" ? t(v) : v,
                                      ]
                                    )
                                  )
                                )
                              : t(step.label);
                            const stepDetail = step.detailKey
                              ? t(
                                  step.detailKey,
                                  Object.fromEntries(
                                    Object.entries(step.detailVars ?? {}).map(
                                      ([k, v]) => [
                                        k,
                                        typeof v === "string" ? t(v) : v,
                                      ]
                                    )
                                  )
                                )
                              : t(step.detail);
                            return (
                              <div
                                key={step.id}
                                className={`rounded-lg border px-2.5 py-2 transition-colors ${
                                  isActive
                                    ? "bg-[#6B1D2F]/8 border-[#6B1D2F] text-[#181416]"
                                    : isDone
                                      ? "bg-emerald-50/70 border-emerald-200 text-emerald-950"
                                      : "bg-[#F7F5F4] border-stone-200 text-stone-400"
                                }`}
                              >
                                <div className="flex items-center gap-1.5">
                                  <span
                                    className={`w-2 h-2 rounded-full shrink-0 ${
                                      isActive
                                        ? "bg-[#6B1D2F] animate-pulse"
                                        : isDone
                                          ? "bg-emerald-600"
                                          : "bg-stone-300"
                                    }`}
                                  />
                                  <p className="text-[11px] font-semibold truncate">
                                    {stepLabel}
                                  </p>
                                </div>
                                <p className="text-[10px] opacity-80 truncate mt-0.5 pl-3.5">
                                  {stepDetail}
                                </p>
                              </div>
                            );
                          }
                        )}
                      </div>
                    </div>
                  )}

                  <CampusDeliveryMap
                    order={activeOrder}
                    onCheerCourier={onCheerCourier}
                  />
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-4 pb-6 border-b border-stone-200">
                <div>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-stone-500">
                    <span className="font-mono tabular-nums font-semibold text-[#181416]">
                      {t("Тапсырыс #")}{activeOrder.id}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{activeOrder.customerName}</span>
                    {activeOrder.pickupSlot && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#6B1D2F] text-white text-[11px] font-semibold">
                        <Clock className="w-3 h-3" />
                        <span>
                          {t("Үзіліске дайындалады: {slot}", {
                            slot: activeOrder.pickupSlot,
                          })}
                        </span>
                      </span>
                    )}
                    {activeOrder.paymentMethod === "online" && (
                      activeOrder.paymentStatus === "paid" ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] font-semibold">
                          <CheckCircle2 className="w-3 h-3" />
                          <span>{t("Kaspi QR төленді")}</span>
                        </span>
                      ) : (
                        <>
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-[11px] font-semibold">
                            <QrCode className="w-3 h-3" />
                            <span>{t("Kaspi QR төлемі күтілуде")}</span>
                          </span>
                          {onOpenKaspiQr && (
                            <button
                              type="button"
                              onClick={() => onOpenKaspiQr(activeOrder)}
                              className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#6B1D2F] hover:bg-[#541524] text-white text-[11px] font-semibold transition-colors cursor-pointer"
                            >
                              <QrCode className="w-3 h-3" />
                              <span>{t("Kaspi QR ашу")}</span>
                            </button>
                          )}
                        </>
                      )
                    )}
                  </div>
                  <h3 className="mt-1.5 font-display text-xl sm:text-2xl font-semibold text-[#181416]">
                    {t(DELIVERY_STEPS[currentStepIdx]?.title ?? "")}
                  </h3>
                </div>

                <div className="text-left sm:text-right">
                  <p className="text-xs text-stone-500">{t("Дайын болу уақыты")}</p>
                  <p className="font-mono tabular-nums text-xl font-semibold text-[#6B1D2F]">
                    {activeOrder.status === "delivered"
                      ? t("Тапсырылды")
                      : t("~{estimatedMinutes} мин", { estimatedMinutes: activeOrder.estimatedMinutes })}
                  </p>
                </div>
              </div>

              {/* 5-step Timeline */}
              <div className="mt-8 space-y-6">
                {DELIVERY_STEPS.map((step, idx) => {
                  const Icon = STEP_ICONS[step.key];
                  const isCompleted = idx <= currentStepIdx;
                  const isCurrent = idx === currentStepIdx;
                  const historyEntry = activeOrder.timeline.find(
                    (entry) => entry.status === step.key
                  );

                  return (
                    <div
                      key={step.key}
                      className="flex items-start gap-4 relative"
                    >
                      <div
                        className={`w-10 h-10 rounded-lg flex items-center justify-center shrink-0 border transition-colors ${
                          isCurrent
                            ? "bg-[#6B1D2F] text-white border-[#6B1D2F]"
                            : isCompleted
                              ? "bg-white text-[#6B1D2F] border-stone-300"
                              : "bg-stone-100 text-stone-400 border-stone-200"
                        }`}
                      >
                        <Icon className="w-5 h-5" strokeWidth={1.75} />
                      </div>
                      <div className="flex-1 min-w-0 pt-0.5">
                        <div className="flex items-center justify-between gap-4">
                          <p
                            className={`text-sm font-semibold ${
                              isCompleted ? "text-[#181416]" : "text-stone-400"
                            }`}
                          >
                            {t(step.title)}
                          </p>
                          {historyEntry && (
                            <span className="font-mono tabular-nums text-xs text-stone-500 shrink-0">
                              {historyEntry.timestamp}
                            </span>
                          )}
                        </div>
                        <p
                          className={`mt-1 text-xs leading-relaxed ${
                            isCompleted ? "text-stone-600" : "text-stone-400"
                          }`}
                        >
                          {t(step.description)}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>

              {activeOrder.status !== "delivered" && (
                <div className="mt-8 pt-5 border-t border-stone-200 flex items-center justify-end">
                  <button
                    type="button"
                    onClick={() => void handleAdvance()}
                    disabled={advancing}
                    className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-[#181416] bg-white border border-stone-200 hover:border-stone-300 rounded-lg transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
                  >
                    <span>{t("Келесі кезең (демо)")}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>

            {/* Right: Courier & Receipt Summary */}
            <div className="lg:col-span-4 space-y-6">
              <div className="bg-[#F7F5F4] border border-stone-200 rounded-xl p-6 space-y-4">
                <h4 className="text-xs font-semibold text-stone-500">
                  {t("Тапсырысты беру орны")}
                </h4>
                <div className="flex items-start gap-3">
                  <MapPin className="w-4 h-4 text-[#6B1D2F] shrink-0 mt-0.5" />
                  <div>
                    <p className="text-xs text-stone-500">{t("Орын / Мекенжай")}</p>
                    <p className="text-sm font-semibold text-[#181416] mt-0.5">
                      {activeOrder.address}
                    </p>
                  </div>
                </div>
                <div className="flex items-start gap-3 pt-3 border-t border-stone-200">
                  <Truck className="w-4 h-4 text-[#6B1D2F] shrink-0 mt-0.5" />
                  <div>
                    <p className="text-xs text-stone-500">{t("Қызмет көрсету")}</p>
                    <p className="text-sm font-semibold text-[#181416] mt-0.5">
                      {activeOrder.courierName}
                    </p>
                    <p className="text-xs font-mono tabular-nums text-stone-600 mt-0.5 inline-flex items-center gap-1.5">
                      <Phone className="w-3 h-3" />
                      <span>{activeOrder.courierPhone}</span>
                    </p>
                    {activeOrder.telegramHandle && (
                      <p className="text-xs font-mono text-[#6B1D2F] mt-1 inline-flex items-center gap-1.5">
                        <Send className="w-3 h-3" />
                        <span>Telegram: {activeOrder.telegramHandle}</span>
                      </p>
                    )}
                  </div>
                </div>
              </div>

              <div className="bg-[#F7F5F4] border border-stone-200 rounded-xl p-6">
                <h4 className="text-xs font-semibold text-stone-500 mb-4">
                  {t("Тапсырыс құрамы")}
                </h4>
                <div className="space-y-3">
                  {activeOrder.items.map((item, idx) => (
                    <div
                      key={`${item.dishId}-${item.optionLabel ?? ""}-${idx}`}
                      className="flex items-start justify-between gap-2 text-sm"
                    >
                      <div className="flex-1 min-w-0">
                        <span className="block text-stone-700 truncate">
                          {t(item.name)}
                          {item.optionLabel ? ` (${t(item.optionLabel)})` : ""}{" "}
                          <span className="font-mono text-xs text-stone-500">
                            ×{item.quantity}
                          </span>
                        </span>
                        {item.customDrink && (
                          <span className="block text-[11px] font-medium text-[#6B1D2F] mt-0.5">
                            {item.customDrink.customName
                              ? `«${item.customDrink.customName}» · `
                              : ""}
                            {getCustomDrinkRecipeText(item.customDrink, t)}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        {activeOrder.status === "delivered" && onRateDish && (
                          <button
                            type="button"
                            onClick={() => onRateDish(item.dishId)}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white border border-stone-200 hover:border-[#6B1D2F] text-[11px] font-semibold text-[#6B1D2F] cursor-pointer transition-colors"
                          >
                            <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
                            <span>{t("Бағалау")}</span>
                          </button>
                        )}
                        <span className="font-mono tabular-nums text-[#181416]">
                          {(item.price * item.quantity).toLocaleString("ru-RU")} ₸
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
                {(activeOrder.pointsEarned ?? 0) > 0 && (
                  <p className="mt-4 text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2">
                    {t("Сізге {n} бонус балл есептелді!", { n: activeOrder.pointsEarned ?? 0 })}
                  </p>
                )}
                <button
                  type="button"
                  onClick={() => onReorder(activeOrder)}
                  className="mt-4 w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-[#6B1D2F] bg-white border border-[#6B1D2F]/30 hover:bg-[#6B1D2F] hover:text-white rounded-lg transition-colors cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>{t("Қайта тапсырыс беру")}</span>
                </button>
                <div className="mt-4 pt-4 border-t border-stone-200 space-y-1.5 text-sm">
                  {(activeOrder.comboDiscount ?? 0) > 0 && (
                    <div className="flex justify-between text-emerald-700">
                      <span>{t("Комбо жеңілдігі")}</span>
                      <span className="font-mono tabular-nums">
                        −{(activeOrder.comboDiscount ?? 0).toLocaleString("ru-RU")} ₸
                      </span>
                    </div>
                  )}
                  {(activeOrder.discount ?? 0) > 0 && (
                    <div className="flex justify-between text-emerald-700">
                      <span>{t("Промокод")} {activeOrder.promoCode}</span>
                      <span className="font-mono tabular-nums">
                        −{(activeOrder.discount ?? 0).toLocaleString("ru-RU")} ₸
                      </span>
                    </div>
                  )}
                  {(activeOrder.pointsUsed ?? 0) > 0 && (
                    <div className="flex justify-between text-emerald-700">
                      <span>{t("Баллдар")}</span>
                      <span className="font-mono tabular-nums">
                        −{(activeOrder.pointsUsed ?? 0).toLocaleString("ru-RU")} ₸
                      </span>
                    </div>
                  )}
                  <div className="flex justify-between text-stone-500">
                    <span>{t("Жеткізу")}</span>
                    <span className="font-mono tabular-nums">
                      {activeOrder.deliveryFee === 0
                        ? t("Тегін")
                        : `${activeOrder.deliveryFee.toLocaleString("ru-RU")} ₸`}
                    </span>
                  </div>
                  <div className="flex justify-between font-semibold text-[#181416]">
                    <span>{t("Барлығы")}</span>
                    <span className="font-mono tabular-nums">
                      {activeOrder.total.toLocaleString("ru-RU")} ₸
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
