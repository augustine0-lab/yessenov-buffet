import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  Bell,
  Building2,
  Check,
  CheckCircle2,
  ChefHat,
  Clock,
  Layers,
  LogOut,
  Monitor,
  Settings,
  ShieldCheck,
  Truck,
  Volume2,
  VolumeX,
} from "lucide-react";
import { setLang, t, useLang } from "../i18n";
import { VENUES } from "../data/menu";
import type { DeliveryStatus, MenuItem, Order, VenueName } from "../data/menu";
import { getDropoffOption } from "../data/classrooms";
import { getCustomDrinkRecipeText } from "../data/drinkBuilder";
import { resolveAssetUrl } from "../lib/assets";
import {
  aggregateKdsPrepItems,
  sortKdsOrders,
} from "../lib/staffHelpers";
import { subscribeLiveEvents } from "../lib/sse";
import { StaffLoginCard } from "./StaffLoginCard";
import { getVenueTheme } from "../lib/venueTheme";

const TOKEN_KEY = "silo-admin-token";

type MobileColumn = "all" | "new" | "preparing" | "ready";

function readToken(): string {
  try {
    return sessionStorage.getItem(TOKEN_KEY) || "";
  } catch {
    return "";
  }
}

function playNewTicketBeep() {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(784, now);
    osc.frequency.setValueAtTime(1046.5, now + 0.12);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(0.14, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.38);
    setTimeout(() => {
      void ctx.close().catch(() => {});
    }, 800);
  } catch {
    // Ignore audio errors in headless browsers
  }
}

export function KitchenDisplay() {
  const lang = useLang();
  const [token, setToken] = useState<string>(readToken);
  const [password, setPassword] = useState("");
  const [loginError, setLoginError] = useState<string | null>(null);
  const [loggingIn, setLoggingIn] = useState(false);

  const [orders, setOrders] = useState<Order[]>([]);
  const [menu, setMenu] = useState<MenuItem[]>([]);
  const [venueFilter, setVenueFilter] = useState<"Барлығы" | VenueName>(
    "Барлығы"
  );
  const [onlyBreakSlots, setOnlyBreakSlots] = useState(false);
  const [mobileColumn, setMobileColumn] = useState<MobileColumn>("all");
  const [checkedItems, setCheckedItems] = useState<Set<string>>(
    () => new Set()
  );
  const [sseLive, setSseLive] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const soundEnabledRef = useRef(soundEnabled);
  soundEnabledRef.current = soundEnabled;
  const initializedRef = useRef(false);
  const seenOrderIdsRef = useRef<Set<string>>(new Set());

  const venueByDishId = useMemo(
    () => new Map(menu.map((m) => [m.id, m.venue])),
    [menu]
  );

  const flash = useCallback((msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice((cur) => (cur === msg ? null : cur)), 3000);
  }, []);

  const loadData = useCallback(async () => {
    if (!token) return;
    try {
      const [ordersRes, menuRes] = await Promise.all([
        fetch("/api/admin/orders", {
          headers: { Authorization: `Bearer ${token}` },
        }),
        fetch("/api/menu"),
      ]);

      if (ordersRes.status === 401) {
        try {
          sessionStorage.removeItem(TOKEN_KEY);
        } catch {
          // ignore
        }
        setToken("");
        return;
      }

      if (ordersRes.ok) {
        const ordersData = (await ordersRes.json()) as { orders?: Order[] };
        if (Array.isArray(ordersData.orders)) {
          const nextOrders = ordersData.orders;
          const currentIds = new Set(nextOrders.map((o) => o.id));
          if (initializedRef.current && soundEnabledRef.current) {
            const hasNewReceived = nextOrders.some(
              (o) =>
                o.status === "received" && !seenOrderIdsRef.current.has(o.id)
            );
            if (hasNewReceived) playNewTicketBeep();
          } else {
            initializedRef.current = true;
          }
          seenOrderIdsRef.current = currentIds;
          setOrders(nextOrders);

          const activePrepOrderIds = new Set(
            nextOrders
              .filter(
                (o) => o.status === "received" || o.status === "preparing"
              )
              .map((o) => o.id)
          );
          setCheckedItems((prev) => {
            if (prev.size === 0) return prev;
            const next = new Set<string>();
            for (const key of prev) {
              const orderId = key.split("::")[0];
              if (orderId && activePrepOrderIds.has(orderId)) {
                next.add(key);
              }
            }
            return next.size === prev.size ? prev : next;
          });
        }
      }

      if (menuRes.ok) {
        const menuData = (await menuRes.json()) as { items?: MenuItem[] };
        if (Array.isArray(menuData.items)) {
          setMenu(menuData.items);
        }
      }
    } catch {
      // Retry on next SSE event or 30s fallback
    }
  }, [token]);

  useEffect(() => {
    const tick = setInterval(() => setNowMs(Date.now()), 15000);
    return () => clearInterval(tick);
  }, []);

  useEffect(() => {
    const onTokenUpdated = () => setToken(readToken());
    window.addEventListener("yu:staff-token-updated", onTokenUpdated);
    return () =>
      window.removeEventListener("yu:staff-token-updated", onTokenUpdated);
  }, []);

  useEffect(() => {
    if (!token) return;
    void loadData();

    const unsubscribe = subscribeLiveEvents({
      onOpen: () => {
        setSseLive(true);
        void loadData();
      },
      onError: () => {
        setSseLive(false);
      },
      onOrder: () => {
        void loadData();
      },
      onMenu: () => {
        void loadData();
      },
    });

    const fallback = setInterval(() => void loadData(), 30000);
    return () => {
      unsubscribe();
      clearInterval(fallback);
    };
  }, [token, loadData]);

  async function submitLogin(pw: string) {
    setLoginError(null);
    setLoggingIn(true);
    try {
      const res = await fetch("/api/admin/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password: pw }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(t(data.error || "") || t("Кіру мүмкін болмады."));
      }
      try {
        sessionStorage.setItem(TOKEN_KEY, data.token);
      } catch {
        // ignore
      }
      setToken(data.token);
      setPassword("");
    } catch (err) {
      setLoginError(
        err instanceof Error ? err.message : t("Кіру мүмкін болмады.")
      );
    } finally {
      setLoggingIn(false);
    }
  }

  function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    void submitLogin(password);
  }

  async function handleLogout() {
    try {
      await fetch("/api/admin/logout", {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
      });
    } catch {
      // ignore
    }
    try {
      sessionStorage.removeItem(TOKEN_KEY);
    } catch {
      // ignore
    }
    setToken("");
  }

  async function advanceTo(orderId: string, status: DeliveryStatus) {
    setBusyId(orderId);
    try {
      const res = await fetch(
        `/api/admin/orders/${encodeURIComponent(orderId)}/status`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ status }),
        }
      );
      const data = await res.json().catch(() => ({}));
      if (res.status === 401) {
        try {
          sessionStorage.removeItem(TOKEN_KEY);
        } catch {
          // ignore
        }
        setToken("");
        return;
      }
      if (!res.ok) {
        throw new Error(t(data.error || "") || t("Сұраныс сәтсіз аяқталды."));
      }
      await loadData();
    } catch (err) {
      flash(err instanceof Error ? err.message : "");
    } finally {
      setBusyId(null);
    }
  }

  function toggleCheckedItem(key: string) {
    setCheckedItems((prev) => {
      const next = new Set(prev);
      if (next.has(key)) {
        next.delete(key);
      } else {
        next.add(key);
      }
      return next;
    });
  }

  const allActiveOrders = useMemo(
    () => orders.filter((o) => o.status !== "delivered"),
    [orders]
  );

  const venueTicketCounts = useMemo(() => {
    const counts = new Map<"Барлығы" | VenueName, number>();
    counts.set("Барлығы", allActiveOrders.length);
    for (const venue of VENUES) {
      if (venue === "Барлығы") continue;
      counts.set(
        venue,
        allActiveOrders.filter((o) =>
          o.items.some((it) => venueByDishId.get(it.dishId) === venue)
        ).length
      );
    }
    return counts;
  }, [allActiveOrders, venueByDishId]);

  const hasBreakSlotOrders = useMemo(
    () => allActiveOrders.some((o) => Boolean(o.pickupSlot)),
    [allActiveOrders]
  );

  const activeOrders = useMemo(() => {
    const filtered = allActiveOrders.filter((o) => {
      if (
        venueFilter !== "Барлығы" &&
        !o.items.some((it) => venueByDishId.get(it.dishId) === venueFilter)
      ) {
        return false;
      }
      if (onlyBreakSlots && !o.pickupSlot) {
        return false;
      }
      return true;
    });
    return sortKdsOrders(filtered);
  }, [allActiveOrders, venueFilter, onlyBreakSlots, venueByDishId]);

  const prepSummary = useMemo(
    () => aggregateKdsPrepItems(activeOrders, venueByDishId, venueFilter),
    [activeOrders, venueByDishId, venueFilter]
  );

  if (!token) {
    return (
      <StaffLoginCard
        title={t("Ас үй & Бариста экраны (KDS)")}
        subtitle={t("Тапсырыстар ағынын басқару үшін қызметкер құпия сөзін енгізіңіз.")}
        icon="kitchen"
        password={password}
        onPasswordChange={setPassword}
        error={loginError}
        submitting={loggingIn}
        onSubmit={handleLogin}
        onDemoLogin={() => void submitLogin("admin123")}
      />
    );
  }

  const colNew = activeOrders.filter((o) => o.status === "received");
  const colPreparing = activeOrders.filter((o) => o.status === "preparing");
  const colReady = activeOrders.filter(
    (o) => o.status === "packing" || o.status === "delivering"
  );

  function elapsedMinutes(createdAt: string): number {
    return Math.max(
      0,
      Math.floor((nowMs - new Date(createdAt).getTime()) / 60000)
    );
  }

  const overdueCount = activeOrders.filter(
    (o) =>
      (o.status === "received" || o.status === "preparing") &&
      elapsedMinutes(o.createdAt) > 10
  ).length;

  function serviceLabel(mode: Order["serviceMode"]): string {
    if (mode === "dine_in") return t("2-қабат залы");
    if (mode === "delivery") return t("Аудиторияға");
    return t("Өзім аламын");
  }

  function renderTicket(order: Order) {
    const mins = elapsedMinutes(order.createdAt);
    const isReady = order.status === "packing" || order.status === "delivering";
    const isPrepTicket =
      order.status === "received" || order.status === "preparing";
    const timerTone =
      mins > 15
        ? "bg-red-100 text-red-800 border-red-300"
        : mins > 8
          ? "bg-amber-100 text-amber-800 border-amber-300"
          : "bg-stone-100 text-stone-700 border-stone-200";
    const leftBorder = isReady
      ? "border-l-emerald-500"
      : mins > 15
        ? "border-l-red-500"
        : mins > 8
          ? "border-l-amber-500"
          : "border-l-[#F05A28]";
    const isBusy = busyId === order.id;

    return (
      <article
        key={order.id}
        className={`food-card border-l-4 ${leftBorder} rounded-2xl p-4 space-y-3`}
      >
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono tabular-nums text-base font-extrabold text-[#231815]">
                #{order.id}
              </span>
              <span
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-mono font-semibold border ${timerTone}`}
              >
                <Clock className="w-3 h-3" />
                {t("{m} мин", { m: mins })}
              </span>
            </div>
            <p className="text-xs font-semibold text-stone-700 mt-1">
              {order.customerName}
            </p>
          </div>
          <div className="flex flex-col items-end gap-1 shrink-0">
            <span className="px-2.5 py-0.5 rounded-full bg-[#FFF1E3] border border-orange-200/80 text-[11px] font-bold text-[#D94618]">
              {serviceLabel(order.serviceMode)}
            </span>
            {order.paymentMethod === "online" && (
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                  order.paymentStatus === "paid"
                    ? "bg-emerald-100 text-emerald-800"
                    : "bg-amber-100 text-amber-800"
                }`}
              >
                {order.paymentStatus === "paid"
                  ? t("Kaspi ✓")
                  : t("Төлем күтілуде")}
              </span>
            )}
          </div>
        </div>

        {order.pickupSlot && (
          <div className="px-2.5 py-1 rounded-full bg-[#F05A28] text-white text-xs font-bold inline-flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5" />
            <span>{t("Үзіліске: {slot}", { slot: order.pickupSlot })}</span>
          </div>
        )}

        {order.serviceMode === "delivery" && order.classroomDelivery && (
          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#FFF1E3] text-[#D94618] font-bold">
              <Building2 className="w-3 h-3" />
              <span>
                {t(order.classroomDelivery.buildingName)} ·{" "}
                {t("{n}-қабат", { n: order.classroomDelivery.floor })} ·{" "}
                {order.classroomDelivery.room}
              </span>
            </span>
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#FFF6EC] border border-orange-200/80 text-[#231815] font-medium">
              <ShieldCheck className="w-3 h-3 text-[#F05A28]" />
              <span>
                {t(getDropoffOption(order.classroomDelivery.dropoffMode).label)}
              </span>
            </span>
          </div>
        )}

        <p className="text-xs text-stone-500 leading-snug">{order.address}</p>

        <ul className="space-y-1.5 pt-2 border-t border-orange-100">
          {order.items.map((it, idx) => {
            const itemVenue = venueByDishId.get(it.dishId);
            const resolvedVenue = itemVenue ?? "CANTEEN";
            const vTheme = getVenueTheme(resolvedVenue);
            const matchesSelectedVenue =
              venueFilter !== "Барлығы" && itemVenue === venueFilter;
            const checkKey = `${order.id}::${it.dishId}::${it.optionLabel ?? ""}::${idx}`;
            const isChecked = isPrepTicket && checkedItems.has(checkKey);
            const drinkSpec = it.customDrink
              ? getCustomDrinkRecipeText(it.customDrink, t)
              : "";
            return (
              <li key={checkKey}>
                {isPrepTicket ? (
                  <button
                    type="button"
                    onClick={() => toggleCheckedItem(checkKey)}
                    aria-pressed={isChecked}
                    className={`w-full text-left flex items-center justify-between gap-2 text-sm px-2.5 py-1.5 rounded-xl transition-colors cursor-pointer ${
                      isChecked
                        ? "bg-emerald-50 text-emerald-900/70 line-through"
                        : matchesSelectedVenue
                          ? "bg-[#FFF1E3] text-[#231815] font-semibold hover:bg-[#FFE7D4]"
                          : "text-[#231815] hover:bg-[#FFF6EC]"
                    }`}
                  >
                    <span className="inline-flex items-center gap-2 min-w-0">
                      <span
                        className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 ${
                          isChecked
                            ? "bg-emerald-600 border-emerald-600 text-white"
                            : "border-orange-300 bg-white"
                        }`}
                      >
                        {isChecked && <Check className="w-3 h-3" />}
                      </span>
                      <span className="min-w-0">
                        <span className="block truncate">
                          <span
                            className={`inline-block px-1.5 py-0.5 rounded-full text-[9px] font-bold mr-1.5 ${vTheme.pillClass}`}
                          >
                            {resolvedVenue}
                          </span>
                          {t(it.name)}
                          {it.optionLabel ? ` (${t(it.optionLabel)})` : ""}
                        </span>
                        {it.customDrink && (
                          <span className="block text-[11px] font-medium text-[#E11D74] truncate">
                            {it.customDrink.customName ? `«${it.customDrink.customName}» · ` : ""}
                            {drinkSpec}
                          </span>
                        )}
                      </span>
                    </span>
                    <span className="font-mono tabular-nums text-xs font-bold bg-[#FFF1E3] text-[#231815] px-2 py-0.5 rounded-full shrink-0 no-underline">
                      ×{it.quantity}
                    </span>
                  </button>
                ) : (
                  <div
                    className={`flex items-center justify-between gap-2 text-sm px-2.5 py-1 rounded-xl ${
                      matchesSelectedVenue
                        ? "bg-[#FFF1E3] text-[#231815] font-semibold"
                        : "text-[#231815]"
                    }`}
                  >
                    <span className="min-w-0">
                      <span className="block">
                        <span
                          className={`inline-block px-1.5 py-0.5 rounded-full text-[9px] font-bold mr-1.5 ${vTheme.pillClass}`}
                        >
                          {resolvedVenue}
                        </span>
                        {t(it.name)}
                        {it.optionLabel ? ` (${t(it.optionLabel)})` : ""}
                      </span>
                      {it.customDrink && (
                        <span className="block text-[11px] font-medium text-[#E11D74]">
                          {it.customDrink.customName ? `«${it.customDrink.customName}» · ` : ""}
                          {drinkSpec}
                        </span>
                      )}
                    </span>
                    <span className="font-mono tabular-nums text-xs font-bold bg-[#FFF1E3] text-[#231815] px-2 py-0.5 rounded-full shrink-0">
                      ×{it.quantity}
                    </span>
                  </div>
                )}
              </li>
            );
          })}
        </ul>

        {order.comment && (
          <div className="text-xs bg-amber-50 border border-amber-200 text-amber-900 rounded-2xl px-3 py-2">
            «{order.comment}»
          </div>
        )}

        <div className="pt-2 border-t border-orange-100 flex flex-wrap gap-2">
          {order.status === "received" && (
            <button
              type="button"
              disabled={isBusy}
              onClick={() => void advanceTo(order.id, "preparing")}
              className="w-full py-2 px-3 rounded-full bg-[#231815] hover:bg-stone-800 disabled:opacity-50 text-white text-xs font-bold cursor-pointer transition-colors"
            >
              {t("Әзірлеуді бастау")}
            </button>
          )}
          {order.status === "preparing" && (
            <button
              type="button"
              disabled={isBusy}
              onClick={() => void advanceTo(order.id, "packing")}
              className="w-full py-2 px-3 rounded-full btn-juicy disabled:opacity-50 text-white text-xs font-extrabold cursor-pointer"
            >
              {t("Сөреге қою (Дайын)")}
            </button>
          )}
          {order.status === "packing" && (
            <>
              {(order.serviceMode === "dine_in" ||
                order.serviceMode === "delivery") && (
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => void advanceTo(order.id, "delivering")}
                  className="flex-1 inline-flex items-center justify-center gap-1 py-2 px-3 rounded-full bg-amber-500 hover:bg-amber-600 disabled:opacity-50 text-white text-xs font-bold cursor-pointer transition-colors"
                >
                  <Truck className="w-3.5 h-3.5" />
                  <span>{t("Жолға шығару")}</span>
                </button>
              )}
              <button
                type="button"
                disabled={isBusy}
                onClick={() => void advanceTo(order.id, "delivered")}
                className="flex-1 inline-flex items-center justify-center gap-1 py-2 px-3 rounded-full bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-bold cursor-pointer transition-colors"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>{t("Берілді")}</span>
              </button>
            </>
          )}
          {order.status === "delivering" && (
            <button
              type="button"
              disabled={isBusy}
              onClick={() => void advanceTo(order.id, "delivered")}
              className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-full bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-bold cursor-pointer transition-colors"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>{t("Берілді")}</span>
            </button>
          )}
        </div>
      </article>
    );
  }

  return (
    <div className="min-h-screen bg-[#FFFBF5] text-[#231815] flex flex-col">
      <header className="bg-[#FFFBF5]/95 backdrop-blur-md border-b border-orange-200/70 sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 min-h-16 py-2.5 flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <img
              src={resolveAssetUrl("/assets/aistudio/i_7ab7c0b3.webp")}
              alt="Yessenov University"
              className="h-7 w-auto object-contain shrink-0"
            />
            <div className="min-w-0">
              <h1 className="font-display text-sm sm:text-lg font-extrabold tracking-tight truncate">
                {t("Ас үй & Бариста экраны (KDS)")}
              </h1>
            </div>
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border shrink-0 ${
                sseLive
                  ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                  : "bg-amber-50 text-amber-800 border-amber-200"
              }`}
            >
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  sseLive ? "bg-emerald-500 animate-pulse" : "bg-amber-500"
                }`}
              />
              <span className="hidden sm:inline">
                {sseLive ? t("Тікелей эфир") : t("Қосылуда...")}
              </span>
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={() => {
                const next = !soundEnabled;
                setSoundEnabled(next);
                if (next) playNewTicketBeep();
              }}
              aria-label={soundEnabled ? t("Дыбыс қосулы") : t("Дыбысты қосу")}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold border cursor-pointer transition-colors ${
                soundEnabled
                  ? "bg-[#F05A28] text-white border-[#F05A28]"
                  : "bg-[#FFF6EC] text-[#231815] border-orange-200/80 hover:border-[#F05A28] hover:text-[#F05A28]"
              }`}
            >
              {soundEnabled ? (
                <Volume2 className="w-3.5 h-3.5" />
              ) : (
                <VolumeX className="w-3.5 h-3.5" />
              )}
              <span className="hidden sm:inline">
                {soundEnabled ? t("Дыбыс қосулы") : t("Дыбысты қосу")}
              </span>
            </button>

            <a
              href="#/board"
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-bold bg-[#FFF6EC] border border-orange-200/80 text-[#231815] hover:border-[#F05A28] hover:text-[#F05A28] transition-colors"
            >
              <Monitor className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{t("Беру таблосы")}</span>
            </a>

            <a
              href="#/admin"
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-bold bg-[#FFF6EC] border border-orange-200/80 text-[#231815] hover:border-[#F05A28] hover:text-[#F05A28] transition-colors"
            >
              <Settings className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{t("Басқару панелі")}</span>
            </a>

            <a
              href="#/courier"
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-bold bg-[#FFF6EC] border border-orange-200/80 text-[#231815] hover:border-[#F05A28] hover:text-[#F05A28] transition-colors"
            >
              <Truck className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{t("Курьер панелі")}</span>
            </a>

            <div className="inline-flex rounded-full bg-[#FFF1E3] border border-orange-200/80 p-0.5 text-xs font-bold">
              {(["kk", "ru"] as const).map((l) => (
                <button
                  key={l}
                  type="button"
                  onClick={() => setLang(l)}
                  className={`px-2.5 py-1 rounded-full cursor-pointer transition-colors ${
                    lang === l
                      ? "bg-[#F05A28] text-white"
                      : "text-stone-600 hover:text-[#231815]"
                  }`}
                >
                  {l === "kk" ? "ҚАЗ" : "РУС"}
                </button>
              ))}
            </div>

            <a
              href="#top"
              onClick={() => {
                window.location.hash = "";
              }}
              aria-label={t("Сайтқа оралу")}
              className="text-xs font-semibold text-stone-600 hover:text-[#F05A28] inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full hover:bg-[#FFF1E3]"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{t("Сайтқа оралу")}</span>
            </a>

            <button
              type="button"
              onClick={() => void handleLogout()}
              aria-label={t("Шығу")}
              className="text-xs font-semibold text-stone-600 hover:text-red-700 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full hover:bg-red-50 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{t("Шығу")}</span>
            </button>
          </div>
        </div>

        {/* Venue Filter Strip with Ticket Counts */}
        <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 pb-3 flex items-center gap-2 overflow-x-auto no-scrollbar">
          {VENUES.map((v) => {
            const active = venueFilter === v;
            const count = venueTicketCounts.get(v) ?? 0;
            return (
              <button
                key={v}
                type="button"
                onClick={() => setVenueFilter(v)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-bold border whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  active
                    ? "bg-[#F05A28] text-white border-[#F05A28]"
                    : "bg-[#FFF6EC] text-[#231815] border-orange-200/80 hover:border-[#F05A28] hover:text-[#F05A28]"
                }`}
              >
                <span>{v === "Барлығы" ? t("Барлығы") : v}</span>
                <span
                  className={`px-1.5 py-0.5 rounded-full text-[10px] font-mono tabular-nums ${
                    active
                      ? "bg-white/20 text-white"
                      : "bg-white text-stone-700"
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}

          {hasBreakSlotOrders && (
            <button
              type="button"
              aria-pressed={onlyBreakSlots}
              onClick={() => setOnlyBreakSlots((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-bold border whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                onlyBreakSlots
                  ? "bg-[#231815] text-white border-[#231815]"
                  : "bg-[#FFF6EC] text-[#231815] border-orange-200/80 hover:border-[#F05A28] hover:text-[#F05A28]"
              }`}
            >
              <Clock className="w-3.5 h-3.5" />
              <span>{t("Тек үзіліске")}</span>
            </button>
          )}
        </div>
      </header>

      {notice && (
        <div
          role="status"
          className="fixed bottom-5 left-1/2 -translate-x-1/2 z-50 px-5 py-2.5 text-sm bg-[#231815] text-white rounded-full shadow-lg"
        >
          {notice}
        </div>
      )}

      {/* Main Content */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-3 sm:px-6 lg:px-8 py-5 space-y-4">
        {/* Live Prep Queue & Aggregated Dish Summary Bar */}
        {activeOrders.length > 0 && (
          <div className="food-card rounded-3xl p-3.5 sm:p-4 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="inline-flex items-center gap-1.5 font-bold text-[#231815]">
                  <Layers className="w-3.5 h-3.5 text-[#F05A28]" />
                  <span>{t("Жиынтық тізім")}</span>
                </span>
                <span className="px-2.5 py-0.5 rounded-full bg-[#FFF6EC] border border-orange-200/70 font-mono font-bold text-[#231815] tabular-nums">
                  {t("Белсенді: {n}", { n: activeOrders.length })}
                </span>
                {overdueCount > 0 && (
                  <span className="px-2.5 py-0.5 rounded-full bg-red-100 border border-red-200 font-mono font-semibold text-red-800 tabular-nums">
                    {t("> 10 мин: {n}", { n: overdueCount })}
                  </span>
                )}
              </div>
              {prepSummary.length > 0 && (
                <span className="text-[11px] text-stone-500">
                  {t("Дайындауға кезекте: {n} позиция", {
                    n: prepSummary.length,
                  })}
                </span>
              )}
            </div>

            {prepSummary.length > 0 && (
              <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
                {prepSummary.map((item) => (
                  <div
                    key={item.key}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-2xl bg-[#FFF9F2] border border-orange-200/70 text-xs shrink-0"
                  >
                    <span
                      className={`px-1.5 py-0.5 rounded-full text-[9px] font-bold ${getVenueTheme(item.venue).pillClass}`}
                    >
                      {item.venue}
                    </span>
                    <span className="font-semibold text-[#231815]">
                      {t(item.name)}
                      {item.optionLabel ? ` (${t(item.optionLabel)})` : ""}
                    </span>
                    <span className="font-mono font-bold text-white bg-[#F05A28] px-2 py-0.5 rounded-full tabular-nums">
                      ×{item.totalQty}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Mobile Column Switcher */}
        <div
          role="group"
          aria-label={t("Баған сүзгісі")}
          className="lg:hidden grid grid-cols-4 gap-1.5 p-1 bg-[#FFF1E3] border border-orange-200/70 rounded-full"
        >
          {(
            [
              { id: "all", label: t("Барлығы"), count: activeOrders.length },
              { id: "new", label: t("Жаңа"), count: colNew.length },
              {
                id: "preparing",
                label: t("Әзірленуде"),
                count: colPreparing.length,
              },
              { id: "ready", label: t("Дайын"), count: colReady.length },
            ] as ReadonlyArray<{
              id: MobileColumn;
              label: string;
              count: number;
            }>
          ).map((btn) => {
            const active = mobileColumn === btn.id;
            return (
              <button
                key={btn.id}
                type="button"
                aria-pressed={active}
                onClick={() => setMobileColumn(btn.id)}
                className={`px-1.5 py-1.5 rounded-full text-[11px] font-bold truncate cursor-pointer transition-colors ${
                  active
                    ? "bg-white text-[#F05A28] shadow-sm"
                    : "text-stone-600"
                }`}
              >
                {btn.label} ({btn.count})
              </button>
            );
          })}
        </div>

        {/* 3-Column Kanban Board */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 items-start">
          <section
            className={`bg-[#FFF3E6]/90 border border-orange-200/80 rounded-3xl p-4 space-y-3 ${
              mobileColumn !== "all" && mobileColumn !== "new"
                ? "hidden lg:block"
                : ""
            }`}
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-sm font-extrabold text-[#231815] inline-flex items-center gap-2">
                <Bell className="w-4 h-4 text-[#F05A28]" />
                <span>{t("Жаңа")}</span>
              </h2>
              <span className="font-mono text-xs font-bold px-2.5 py-0.5 rounded-full bg-white text-[#231815]">
                {colNew.length}
              </span>
            </div>
            {colNew.length === 0 ? (
              <p className="text-xs text-stone-500 py-8 text-center">
                {t("Жаңа тапсырыстар жоқ")}
              </p>
            ) : (
              <div className="space-y-3">{colNew.map(renderTicket)}</div>
            )}
          </section>

          <section
            className={`bg-amber-50/85 border border-amber-200 rounded-3xl p-4 space-y-3 ${
              mobileColumn !== "all" && mobileColumn !== "preparing"
                ? "hidden lg:block"
                : ""
            }`}
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-sm font-extrabold text-[#231815] inline-flex items-center gap-2">
                <ChefHat className="w-4 h-4 text-amber-700" />
                <span>{t("Әзірленуде")}</span>
              </h2>
              <span className="font-mono text-xs font-bold px-2.5 py-0.5 rounded-full bg-white text-amber-800">
                {colPreparing.length}
              </span>
            </div>
            {colPreparing.length === 0 ? (
              <p className="text-xs text-stone-500 py-8 text-center">
                {t("Әзірленіп жатқан тапсырыс жоқ")}
              </p>
            ) : (
              <div className="space-y-3">{colPreparing.map(renderTicket)}</div>
            )}
          </section>

          <section
            className={`bg-emerald-50/85 border border-emerald-200 rounded-3xl p-4 space-y-3 ${
              mobileColumn !== "all" && mobileColumn !== "ready"
                ? "hidden lg:block"
                : ""
            }`}
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-sm font-extrabold text-[#231815] inline-flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-700" />
                <span>{t("Сөреде дайын / Жеткізуде")}</span>
              </h2>
              <span className="font-mono text-xs font-bold px-2.5 py-0.5 rounded-full bg-white text-emerald-800">
                {colReady.length}
              </span>
            </div>
            {colReady.length === 0 ? (
              <p className="text-xs text-stone-500 py-8 text-center">
                {t("Дайын тапсырыстар жоқ")}
              </p>
            ) : (
              <div className="space-y-3">{colReady.map(renderTicket)}</div>
            )}
          </section>
        </div>
      </main>
    </div>
  );
}
