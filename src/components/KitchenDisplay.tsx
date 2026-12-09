import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  Bell,
  CheckCircle2,
  ChefHat,
  Clock,
  LogOut,
  Monitor,
  Settings,
  Truck,
  Volume2,
  VolumeX,
} from "lucide-react";
import { setLang, t, useLang } from "../i18n";
import { VENUES } from "../data/menu";
import type { DeliveryStatus, MenuItem, Order, VenueName } from "../data/menu";
import { subscribeLiveEvents } from "../lib/sse";

const TOKEN_KEY = "silo-admin-token";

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
    // Ignore audio errors
  }
}

export function KitchenDisplay() {
  const lang = useLang();
  const [token, setToken] = useState<string>(readToken);
  const [password, setPassword] = useState("");
  const [loginError, setLoginError] = useState<string | null>(null);

  const [orders, setOrders] = useState<Order[]>([]);
  const [menu, setMenu] = useState<MenuItem[]>([]);
  const [venueFilter, setVenueFilter] = useState<"Барлығы" | VenueName>(
    "Барлығы"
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
          const currentIds = new Set(ordersData.orders.map((o) => o.id));
          if (initializedRef.current && soundEnabledRef.current) {
            const hasNewReceived = ordersData.orders.some(
              (o) =>
                o.status === "received" && !seenOrderIdsRef.current.has(o.id)
            );
            if (hasNewReceived) playNewTicketBeep();
          } else {
            initializedRef.current = true;
          }
          seenOrderIdsRef.current = currentIds;
          setOrders(ordersData.orders);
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

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setLoginError(null);
    try {
      const res = await fetch("/api/admin/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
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
    }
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

  if (!token) {
    return (
      <div className="min-h-screen bg-[#F7F5F4] flex items-center justify-center px-4">
        <form
          onSubmit={handleLogin}
          className="w-full max-w-sm bg-white border border-stone-200 rounded-xl p-6 shadow-sm"
        >
          <h1 className="font-display text-xl font-semibold text-[#181416]">
            {t("Ас үй & Бариста экраны (KDS)")}
          </h1>
          <p className="mt-1 text-sm text-stone-500">
            {t("Тапсырыстар ағынын басқару үшін қызметкер құпия сөзін енгізіңіз.")}
          </p>
          <label className="mt-5 block text-xs font-semibold text-stone-600">
            {t("Құпия сөз")}
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoFocus
              className="mt-1.5 w-full px-3 py-2 text-sm bg-white border border-stone-200 rounded-lg focus:outline-none focus:border-[#6B1D2F]"
            />
          </label>
          {loginError && (
            <p className="mt-3 text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
              {loginError}
            </p>
          )}
          <button
            type="submit"
            className="mt-5 w-full px-4 py-2.5 text-sm font-semibold text-white bg-[#6B1D2F] hover:bg-[#521422] rounded-lg cursor-pointer"
          >
            {t("Кіру")}
          </button>
          <a
            href="#top"
            onClick={() => {
              window.location.hash = "";
            }}
            className="mt-4 inline-flex items-center gap-1.5 text-xs text-stone-500 hover:text-[#6B1D2F]"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            {t("Сайтқа оралу")}
          </a>
        </form>
      </div>
    );
  }

  const activeOrders = orders.filter((o) => {
    if (o.status === "delivered") return false;
    if (venueFilter === "Барлығы") return true;
    return o.items.some((it) => venueByDishId.get(it.dishId) === venueFilter);
  });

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

  function serviceLabel(mode: Order["serviceMode"]): string {
    if (mode === "dine_in") return t("2-қабат залы");
    if (mode === "delivery") return t("Аудиторияға");
    return t("Өзім аламын");
  }

  function renderTicket(order: Order) {
    const mins = elapsedMinutes(order.createdAt);
    const timerTone =
      mins > 15
        ? "bg-red-100 text-red-800 border-red-300"
        : mins > 8
          ? "bg-amber-100 text-amber-800 border-amber-300"
          : "bg-stone-100 text-stone-700 border-stone-200";
    const isBusy = busyId === order.id;

    return (
      <article
        key={order.id}
        className="bg-white border border-stone-200 rounded-xl p-4 shadow-xs space-y-3"
      >
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono tabular-nums text-base font-bold text-[#181416]">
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
            <span className="px-2 py-0.5 rounded-md bg-[#F7F5F4] border border-stone-200 text-[11px] font-semibold text-[#6B1D2F]">
              {serviceLabel(order.serviceMode)}
            </span>
            {order.paymentMethod === "online" && (
              <span
                className={`px-2 py-0.5 rounded-md text-[10px] font-semibold ${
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
          <div className="px-2.5 py-1 rounded-lg bg-[#6B1D2F] text-white text-xs font-semibold inline-flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5" />
            <span>{t("Үзіліске: {slot}", { slot: order.pickupSlot })}</span>
          </div>
        )}

        <p className="text-xs text-stone-500 leading-snug">{order.address}</p>

        <ul className="space-y-1.5 pt-2 border-t border-stone-100">
          {order.items.map((it) => {
            const itemVenue = venueByDishId.get(it.dishId);
            const matchesSelectedVenue =
              venueFilter !== "Барлығы" && itemVenue === venueFilter;
            return (
              <li
                key={`${it.dishId}-${it.optionLabel ?? ""}`}
                className={`flex items-center justify-between gap-2 text-sm px-2 py-1 rounded-md ${
                  matchesSelectedVenue
                    ? "bg-[#6B1D2F]/10 text-[#181416] font-semibold"
                    : "text-stone-800"
                }`}
              >
                <span className="min-w-0">
                  <span className="text-[10px] font-semibold text-[#6B1D2F] mr-1.5">
                    {itemVenue ?? "CANTEEN"}
                  </span>
                  {t(it.name)}
                  {it.optionLabel ? ` (${t(it.optionLabel)})` : ""}
                </span>
                <span className="font-mono tabular-nums text-xs font-bold bg-stone-100 px-2 py-0.5 rounded shrink-0">
                  ×{it.quantity}
                </span>
              </li>
            );
          })}
        </ul>

        {order.comment && (
          <div className="text-xs bg-amber-50 border border-amber-200 text-amber-900 rounded-lg px-3 py-2">
            «{order.comment}»
          </div>
        )}

        <div className="pt-2 border-t border-stone-100 flex flex-wrap gap-2">
          {order.status === "received" && (
            <button
              type="button"
              disabled={isBusy}
              onClick={() => void advanceTo(order.id, "preparing")}
              className="w-full py-2 px-3 rounded-lg bg-[#181416] hover:bg-stone-800 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
            >
              {t("Әзірлеуді бастау")}
            </button>
          )}
          {order.status === "preparing" && (
            <button
              type="button"
              disabled={isBusy}
              onClick={() => void advanceTo(order.id, "packing")}
              className="w-full py-2 px-3 rounded-lg bg-[#6B1D2F] hover:bg-[#521422] disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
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
                  className="flex-1 inline-flex items-center justify-center gap-1 py-2 px-3 rounded-lg bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
                >
                  <Truck className="w-3.5 h-3.5" />
                  <span>{t("Жолға шығару")}</span>
                </button>
              )}
              <button
                type="button"
                disabled={isBusy}
                onClick={() => void advanceTo(order.id, "delivered")}
                className="flex-1 inline-flex items-center justify-center gap-1 py-2 px-3 rounded-lg bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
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
              className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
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
    <div className="min-h-screen bg-[#F7F5F4] text-[#181416] flex flex-col">
      <header className="bg-white border-b border-stone-200 sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <ChefHat className="w-5 h-5 text-[#6B1D2F]" />
            <h1 className="font-display text-base sm:text-lg font-semibold">
              {t("Ас үй & Бариста экраны (KDS)")}
            </h1>
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${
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
              {sseLive ? t("Тікелей эфир") : t("Қосылуда...")}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                const next = !soundEnabled;
                setSoundEnabled(next);
                if (next) playNewTicketBeep();
              }}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer ${
                soundEnabled
                  ? "bg-[#6B1D2F] text-white border-[#6B1D2F]"
                  : "bg-white text-stone-700 border-stone-200"
              }`}
            >
              {soundEnabled ? (
                <Volume2 className="w-3.5 h-3.5" />
              ) : (
                <VolumeX className="w-3.5 h-3.5" />
              )}
              <span>{soundEnabled ? t("Дыбыс қосулы") : t("Дыбысты қосу")}</span>
            </button>

            <a
              href="#/board"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-white border border-stone-200 text-stone-700 hover:border-[#6B1D2F] hover:text-[#6B1D2F]"
            >
              <Monitor className="w-3.5 h-3.5" />
              <span>{t("Беру таблосы")}</span>
            </a>

            <a
              href="#/admin"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-white border border-stone-200 text-stone-700 hover:border-[#6B1D2F] hover:text-[#6B1D2F]"
            >
              <Settings className="w-3.5 h-3.5" />
              <span>{t("Басқару панелі")}</span>
            </a>

            <div className="inline-flex rounded-lg border border-stone-200 overflow-hidden text-xs font-semibold">
              {(["kk", "ru"] as const).map((l) => (
                <button
                  key={l}
                  type="button"
                  onClick={() => setLang(l)}
                  className={`px-2.5 py-1.5 cursor-pointer ${
                    lang === l
                      ? "bg-[#6B1D2F] text-white"
                      : "bg-white text-stone-600"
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
              className="text-xs text-stone-600 hover:text-[#6B1D2F] inline-flex items-center gap-1 px-2 py-1.5"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{t("Сайтқа оралу")}</span>
            </a>

            <button
              type="button"
              onClick={() => void handleLogout()}
              className="text-xs text-stone-600 hover:text-[#6B1D2F] inline-flex items-center gap-1 px-2 py-1.5 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{t("Шығу")}</span>
            </button>
          </div>
        </div>

        {/* Venue Filter Strip */}
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pb-3 flex items-center gap-2 overflow-x-auto">
          {VENUES.map((v) => {
            const active = venueFilter === v;
            return (
              <button
                key={v}
                type="button"
                onClick={() => setVenueFilter(v)}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold border whitespace-nowrap cursor-pointer ${
                  active
                    ? "bg-[#6B1D2F] text-white border-[#6B1D2F]"
                    : "bg-[#F7F5F4] text-stone-700 border-stone-200 hover:border-stone-300"
                }`}
              >
                {t(v)}
              </button>
            );
          })}
        </div>
      </header>

      {notice && (
        <div
          role="status"
          className="fixed bottom-5 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 text-sm bg-[#181416] text-white rounded-lg shadow-lg"
        >
          {notice}
        </div>
      )}

      {/* 3-Column Kanban Board */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 grid grid-cols-1 lg:grid-cols-3 gap-5 items-start">
        <section className="bg-stone-200/60 border border-stone-200 rounded-2xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-sm font-bold text-[#181416] inline-flex items-center gap-2">
              <Bell className="w-4 h-4 text-[#6B1D2F]" />
              <span>{t("Жаңа")}</span>
            </h2>
            <span className="font-mono text-xs font-bold px-2 py-0.5 rounded-full bg-white text-[#181416]">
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

        <section className="bg-amber-50/70 border border-amber-200 rounded-2xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-sm font-bold text-[#181416] inline-flex items-center gap-2">
              <ChefHat className="w-4 h-4 text-amber-700" />
              <span>{t("Әзірленуде")}</span>
            </h2>
            <span className="font-mono text-xs font-bold px-2 py-0.5 rounded-full bg-white text-amber-800">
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

        <section className="bg-emerald-50/70 border border-emerald-200 rounded-2xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-sm font-bold text-[#181416] inline-flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-700" />
              <span>{t("Сөреде дайын / Жеткізуде")}</span>
            </h2>
            <span className="font-mono text-xs font-bold px-2 py-0.5 rounded-full bg-white text-emerald-800">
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
      </main>
    </div>
  );
}
