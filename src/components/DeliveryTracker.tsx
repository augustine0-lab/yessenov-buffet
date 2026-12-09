import { t } from "../i18n";
import { useState } from "react";
import {
  CheckCircle2,
  ChefHat,
  Clock,
  Monitor,
  Package,
  Phone,
  QrCode,
  RotateCcw,
  Search,
  Send,
  Truck,
  ArrowRight,
  MapPin,
} from "lucide-react";
import { DELIVERY_STEPS } from "../data/menu";
import type { DeliveryStatus, Order } from "../data/menu";

interface DeliveryTrackerProps {
  orders: Order[];
  activeOrderId: string;
  onSelectOrder: (id: string) => void;
  onAdvanceOrder: (id: string) => Promise<void>;
  onLookupOrder: (id: string) => Promise<string | null>;
  myOrderIds: string[];
  onReorder: (order: Order) => void;
  onOpenKaspiQr?: (order: Order) => void;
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
}: DeliveryTrackerProps) {
  const [searchId, setSearchId] = useState("");
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [advancing, setAdvancing] = useState(false);

  const activeOrder =
    orders.find((o) => o.id === activeOrderId) ?? orders[0] ?? null;

  const currentStepIdx = activeOrder
    ? DELIVERY_STEPS.findIndex((s) => s.key === activeOrder.status)
    : 0;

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
      className="py-16 sm:py-20 border-t border-stone-200 bg-white"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 mb-10">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold tracking-wide text-[#6B1D2F] mb-2">
              {t("Тапсырыс және сөре мәртебесі")}
            </p>
            <h2 className="font-display text-2xl sm:text-3xl lg:text-4xl font-semibold text-[#181416] tracking-tight text-balance">
              {t("CANTEEN, URBO және YoGood тапсырысын бақылаңыз")}
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <a
              href="#/board"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#6B1D2F] bg-[#F7F5F4] border border-[#6B1D2F]/25 hover:bg-[#6B1D2F] hover:text-white rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <Monitor className="w-4 h-4" />
              <span>{t("Тапсырыс таблосын ашу")}</span>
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
                  className="pl-9 pr-3 py-2 text-sm bg-[#F7F5F4] border border-stone-200 rounded-lg focus:outline-none focus:border-[#6B1D2F] w-56"
                />
              </div>
              <button
                type="submit"
                className="px-4 py-2 text-sm font-semibold text-white bg-[#181416] hover:bg-stone-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {t("Тексеру")}
              </button>
            </form>
          </div>
        </div>

        {lookupError && (
          <p className="mb-6 text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-4 py-2.5">
            {lookupError}
          </p>
        )}

        {/* Order Selector Tabs when multiple orders exist */}
        {orders.length > 0 && (
          <p className="text-xs font-semibold text-stone-500 mb-2">
            {t("Менің тапсырыстарым")}
          </p>
        )}
        {orders.length > 0 && (
          <div className="flex items-center gap-2 overflow-x-auto pb-4 mb-6">
            {orders.map((order) => {
              const isSelected = activeOrder?.id === order.id;
              return (
                <button
                  key={order.id}
                  type="button"
                  onClick={() => onSelectOrder(order.id)}
                  className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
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

        {activeOrder && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
            {/* Left: Progress Timeline */}
            <div className="lg:col-span-8 bg-[#F7F5F4] border border-stone-200 rounded-xl p-6 sm:p-8">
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
                    (t) => t.status === step.key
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
                <div className="mt-8 pt-6 border-t border-stone-200 flex flex-wrap items-center justify-between gap-4">
                  <p className="text-xs text-stone-500">
                    {t("Жеткізу кезеңдерін тексеру үшін келесі мәртебеге өткізіп көруге болады:")}
                  </p>
                  <button
                    type="button"
                    onClick={() => void handleAdvance()}
                    disabled={advancing}
                    className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-[#181416] bg-white border border-stone-200 hover:border-stone-300 rounded-lg transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
                  >
                    <span>{t("Келесі кезеңге өткізу")}</span>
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
                  {activeOrder.items.map((item) => (
                    <div
                      key={`${item.dishId}-${item.optionLabel ?? ""}`}
                      className="flex items-center justify-between gap-3 text-sm"
                    >
                      <span className="text-stone-700 truncate">
                        {t(item.name)}
                        {item.optionLabel ? ` (${t(item.optionLabel)})` : ""}{" "}
                        <span className="font-mono text-xs text-stone-500">
                          ×{item.quantity}
                        </span>
                      </span>
                      <span className="font-mono tabular-nums text-[#181416] shrink-0">
                        {(item.price * item.quantity).toLocaleString("ru-RU")} ₸
                      </span>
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
