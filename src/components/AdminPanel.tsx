import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Armchair,
  ArrowLeft,
  ArrowRight,
  Bell,
  Building2,
  ChefHat,
  Clock,
  Flame,
  LogOut,
  Monitor,
  Plus,
  Search,
  Send,
  ShieldCheck,
  Trash2,
  Truck,
  X,
} from "lucide-react";
import { t, setLang, useLang } from "../i18n";
import { CATEGORIES, DELIVERY_STEPS, SEAT_ZONES, VENUES } from "../data/menu";
import { getDropoffOption } from "../data/classrooms";
import type {
  DeliveryStatus,
  DiningSeat,
  MenuItem,
  Order,
  PromoCode,
  Review,
  SeatZone,
  TelegramLogEntry,
  VenueName,
} from "../data/menu";
import { resolveAssetUrl } from "../lib/assets";
import { getCustomDrinkRecipeText } from "../data/drinkBuilder";
import {
  filterAdminMenuItems,
  filterAdminOrders,
  getNextOrderStatus,
} from "../lib/staffHelpers";
import type {
  AdminMenuStockFilter,
  AdminOrderStatusFilter,
} from "../lib/staffHelpers";
import { subscribeLiveEvents } from "../lib/sse";
import { SafeImage } from "./SafeImage";
import { StaffLoginCard } from "./StaffLoginCard";
import { getVenueTheme } from "../lib/venueTheme";

const TOKEN_KEY = "silo-admin-token";
const MENU_PAGE_SIZE = 25;

type Tab =
  | "orders"
  | "seats"
  | "menu"
  | "promos"
  | "reviews"
  | "stats"
  | "notifications";

interface TelegramAdminStatus {
  configured: boolean;
  hasStaffChat: boolean;
  botUsername: string | null;
  logs: TelegramLogEntry[];
  pushSubscriptionsCount: number;
}

interface Stats {
  totalOrders: number;
  revenue: number;
  avgCheck: number;
  byStatus: Record<string, number>;
  byVenue: Record<string, number>;
  topDishes: { dishId: string; name: string; quantity: number; revenue: number }[];
}

function readToken(): string {
  try {
    return sessionStorage.getItem(TOKEN_KEY) || "";
  } catch {
    return "";
  }
}

function formatMoney(n: number): string {
  return `${n.toLocaleString("ru-RU")} ₸`;
}

function formatCountdown(targetIso: string | null, nowMs: number): string {
  if (!targetIso) return "00:00";
  const diffSec = Math.max(
    0,
    Math.ceil((new Date(targetIso).getTime() - nowMs) / 1000)
  );
  const mins = Math.floor(diffSec / 60);
  const secs = diffSec % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function AdminPanel() {
  const lang = useLang();
  const [token, setToken] = useState<string>(readToken);
  const [password, setPassword] = useState("");
  const [loginError, setLoginError] = useState<string | null>(null);
  const [loggingIn, setLoggingIn] = useState(false);
  const [tab, setTab] = useState<Tab>("orders");
  const [sseLive, setSseLive] = useState(false);

  const [orders, setOrders] = useState<Order[]>([]);
  const [seats, setSeats] = useState<DiningSeat[]>([]);
  const [menu, setMenu] = useState<MenuItem[]>([]);
  const [stats, setStats] = useState<Stats | null>(null);
  const [promos, setPromos] = useState<PromoCode[]>([]);
  const [reviews, setReviews] = useState<(Review & { dishName: string })[]>([]);
  const [tgStatus, setTgStatus] = useState<TelegramAdminStatus | null>(null);
  const [testingTg, setTestingTg] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  // Orders filter state
  const [orderQuery, setOrderQuery] = useState("");
  const [orderStatusFilter, setOrderStatusFilter] =
    useState<AdminOrderStatusFilter>("all");
  const [onlyUnpaidKaspi, setOnlyUnpaidKaspi] = useState(false);

  // Seats filter & live countdown state
  const [seatZoneFilter, setSeatZoneFilter] = useState<
    "Барлық аймақ" | SeatZone
  >("Барлық аймақ");
  const [busySeatId, setBusySeatId] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  // Menu filter, pagination & create-form collapse state
  const [menuQuery, setMenuQuery] = useState("");
  const [menuVenue, setMenuVenue] = useState<"Барлығы" | VenueName>("Барлығы");
  const [menuStockFilter, setMenuStockFilter] =
    useState<AdminMenuStockFilter>("all");
  const [menuVisibleCount, setMenuVisibleCount] = useState(MENU_PAGE_SIZE);
  const [showCreateForm, setShowCreateForm] = useState(false);

  const api = useCallback(
    async (path: string, init?: RequestInit) => {
      const res = await fetch(path, {
        ...init,
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
          ...(init?.headers || {}),
        },
      });
      const data = await res.json().catch(() => ({}));
      if (res.status === 401) {
        try {
          sessionStorage.removeItem(TOKEN_KEY);
        } catch {
          // ignore
        }
        setToken("");
      }
      if (!res.ok) throw new Error(t(data.error || "") || t("Сұраныс сәтсіз аяқталды."));
      return data;
    },
    [token]
  );

  const flash = useCallback((msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice((cur) => (cur === msg ? null : cur)), 3000);
  }, []);

  const loadAll = useCallback(async () => {
    try {
      const [o, m, s, pr, rv, tg, st] = await Promise.all([
        api("/api/admin/orders"),
        fetch("/api/menu").then((r) => r.json()),
        api("/api/admin/stats"),
        api("/api/admin/promos"),
        api("/api/admin/reviews"),
        api("/api/admin/telegram/status"),
        fetch("/api/seats").then((r) => r.json()),
      ]);
      setOrders(o.orders);
      setMenu(m.items);
      setStats(s);
      setPromos(pr.promos);
      setReviews(rv.reviews);
      setTgStatus(tg as TelegramAdminStatus);
      if (Array.isArray(st?.seats)) {
        setSeats(st.seats as DiningSeat[]);
      }
    } catch {
      // 401 is handled in api(); other errors retry on next poll
    }
  }, [api]);

  useEffect(() => {
    if (!token) return;
    void loadAll();
    const unsubscribe = subscribeLiveEvents({
      onOpen: () => {
        setSseLive(true);
        void loadAll();
      },
      onError: () => {
        setSseLive(false);
      },
      onOrder: () => void loadAll(),
      onMenu: () => void loadAll(),
      onSeats: (nextSeats) => {
        setSeats(nextSeats);
      },
    });
    const id = setInterval(() => void loadAll(), 30000);
    return () => {
      unsubscribe();
      clearInterval(id);
    };
  }, [token, loadAll]);

  useEffect(() => {
    if (tab !== "seats") return;
    setNowMs(Date.now());
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, [tab]);

  useEffect(() => {
    setMenuVisibleCount(MENU_PAGE_SIZE);
  }, [menuQuery, menuVenue, menuStockFilter]);

  useEffect(() => {
    const onTokenUpdated = () => setToken(readToken());
    window.addEventListener("yu:staff-token-updated", onTokenUpdated);
    return () =>
      window.removeEventListener("yu:staff-token-updated", onTokenUpdated);
  }, []);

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
      await api("/api/admin/logout", { method: "POST" });
    } catch {
      // token may already be expired
    }
    try {
      sessionStorage.removeItem(TOKEN_KEY);
    } catch {
      // ignore
    }
    setToken("");
  }

  async function handleSendTestTelegram() {
    setTestingTg(true);
    try {
      await api("/api/admin/telegram/test", { method: "POST" });
      flash(t("Тест хабарлама тіркелді"));
      await loadAll();
    } catch (err) {
      flash(err instanceof Error ? err.message : "");
    } finally {
      setTestingTg(false);
    }
  }

  async function setOrderStatus(id: string, status: DeliveryStatus) {
    try {
      await api(`/api/admin/orders/${encodeURIComponent(id)}/status`, {
        method: "POST",
        body: JSON.stringify({ status }),
      });
      await loadAll();
    } catch (err) {
      flash(err instanceof Error ? err.message : "");
    }
  }

  async function handleSeatLeave(seatId: string) {
    setBusySeatId(seatId);
    try {
      const res = await fetch(
        `/api/seats/${encodeURIComponent(seatId)}/leave`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ immediate: true }),
        }
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(
          t(data.error || "") || t("Орын күйін жаңарту сәтсіз аяқталды.")
        );
      }
      flash(t("Үстел босатылды"));
      await loadAll();
    } catch (err) {
      flash(err instanceof Error ? err.message : "");
    } finally {
      setBusySeatId(null);
    }
  }

  async function handleSeatStay(seatId: string) {
    setBusySeatId(seatId);
    try {
      const res = await fetch(
        `/api/seats/${encodeURIComponent(seatId)}/stay`,
        { method: "POST" }
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(
          t(data.error || "") || t("Орынды сақтау мүмкін болмады.")
        );
      }
      flash(t("Орын сақталды"));
      await loadAll();
    } catch (err) {
      flash(err instanceof Error ? err.message : "");
    } finally {
      setBusySeatId(null);
    }
  }

  async function saveItem(id: string, patch: Record<string, unknown>) {
    try {
      await api(`/api/admin/menu/${encodeURIComponent(id)}`, {
        method: "PUT",
        body: JSON.stringify(patch),
      });
      flash(t("Сақталды"));
      await loadAll();
    } catch (err) {
      flash(err instanceof Error ? err.message : "");
    }
  }

  async function announceFresh(id: string) {
    try {
      await api(`/api/menu/${encodeURIComponent(id)}/fresh-batch`, {
        method: "POST",
        body: JSON.stringify({ quantity: 16 }),
      });
      flash(t("Жаңа партия жарияланды"));
      await loadAll();
    } catch (err) {
      flash(err instanceof Error ? err.message : "");
    }
  }

  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  async function deleteItem(id: string) {
    try {
      await api(`/api/admin/menu/${encodeURIComponent(id)}`, { method: "DELETE" });
      setConfirmDeleteId(null);
      flash(t("Өнім жойылды"));
      await loadAll();
    } catch (err) {
      flash(err instanceof Error ? err.message : "");
    }
  }

  // ---- new item form ----
  const [newItem, setNewItem] = useState({
    name: "",
    price: "",
    venue: "CANTEEN",
    category: "Пісірмелер & Сэндвичтер",
    weight: "",
    calories: "",
    image: "",
  });
  async function createItem(e: React.FormEvent) {
    e.preventDefault();
    try {
      await api("/api/admin/menu", {
        method: "POST",
        body: JSON.stringify({
          ...newItem,
          price: Number(newItem.price),
          calories: newItem.calories === "" ? 0 : Number(newItem.calories),
          image: newItem.image || undefined,
        }),
      });
      setNewItem({ ...newItem, name: "", price: "", weight: "", calories: "", image: "" });
      setShowCreateForm(false);
      flash(t("Өнім қосылды"));
      await loadAll();
    } catch (err) {
      flash(err instanceof Error ? err.message : "");
    }
  }

  // ---- promo codes ----
  const [newPromo, setNewPromo] = useState({ code: "", kind: "percent", value: "", minTotal: "" });
  async function createPromo(e: React.FormEvent) {
    e.preventDefault();
    try {
      await api("/api/admin/promos", {
        method: "POST",
        body: JSON.stringify({
          code: newPromo.code,
          percent: newPromo.kind === "percent" ? Number(newPromo.value) : null,
          amount: newPromo.kind === "amount" ? Number(newPromo.value) : null,
          minTotal: Number(newPromo.minTotal) || 0,
        }),
      });
      setNewPromo({ code: "", kind: newPromo.kind, value: "", minTotal: "" });
      flash(t("Промокод қосылды"));
      await loadAll();
    } catch (err) {
      flash(err instanceof Error ? err.message : "");
    }
  }
  async function togglePromo(code: string, active: boolean) {
    try {
      await api(`/api/admin/promos/${encodeURIComponent(code)}`, {
        method: "PUT",
        body: JSON.stringify({ active }),
      });
      await loadAll();
    } catch (err) {
      flash(err instanceof Error ? err.message : "");
    }
  }
  async function deletePromo(code: string) {
    try {
      await api(`/api/admin/promos/${encodeURIComponent(code)}`, { method: "DELETE" });
      await loadAll();
    } catch (err) {
      flash(err instanceof Error ? err.message : "");
    }
  }
  async function deleteReview(id: string) {
    try {
      await api(`/api/admin/reviews/${encodeURIComponent(id)}`, { method: "DELETE" });
      flash(t("Пікір жойылды"));
      await loadAll();
    } catch (err) {
      flash(err instanceof Error ? err.message : "");
    }
  }

  const filteredOrders = useMemo(
    () =>
      filterAdminOrders(orders, {
        query: orderQuery,
        statusFilter: orderStatusFilter,
        onlyUnpaidKaspi,
      }),
    [orders, orderQuery, orderStatusFilter, onlyUnpaidKaspi]
  );

  const filteredMenu = useMemo(
    () =>
      filterAdminMenuItems(
        menu,
        {
          query: menuQuery,
          venue: menuVenue,
          stockFilter: menuStockFilter,
        },
        t
      ),
    [menu, menuQuery, menuVenue, menuStockFilter, lang]
  );

  const filteredSeats = useMemo(
    () =>
      seatZoneFilter === "Барлық аймақ"
        ? seats
        : seats.filter((s) => s.zone === seatZoneFilter),
    [seats, seatZoneFilter]
  );

  const activeOrdersCount = useMemo(
    () => orders.filter((o) => o.status !== "delivered").length,
    [orders]
  );
  const readyOrdersCount = useMemo(
    () =>
      orders.filter((o) => o.status === "packing" || o.status === "delivering")
        .length,
    [orders]
  );
  const freeSeatsCount = useMemo(
    () => seats.filter((s) => s.status === "free").length,
    [seats]
  );
  const occupiedSeatsCount = useMemo(
    () => seats.filter((s) => s.status === "occupied").length,
    [seats]
  );
  const leavingSeatsCount = useMemo(
    () => seats.filter((s) => s.status === "leaving").length,
    [seats]
  );
  const activePromosCount = useMemo(
    () => promos.filter((p) => p.active).length,
    [promos]
  );

  const inputCls =
    "px-3.5 py-2 text-sm bg-[#FFF6EC] border border-orange-200/80 rounded-2xl focus:outline-none focus:bg-white focus:border-[#F05A28]";

  // ---------------- Login screen ----------------
  if (!token) {
    return (
      <StaffLoginCard
        title={t("Қызметкерлерге арналған панель")}
        subtitle={t("Мәзірді, бағаны және тапсырыстарды басқару.")}
        icon="admin"
        password={password}
        onPasswordChange={setPassword}
        error={loginError}
        submitting={loggingIn}
        onSubmit={handleLogin}
        onDemoLogin={() => void submitLogin("admin123")}
      />
    );
  }

  // ---------------- Panel ----------------
  const tabs: ReadonlyArray<{ id: Tab; label: string; badge?: number }> = [
    {
      id: "orders",
      label: t("Тапсырыстар"),
      badge: activeOrdersCount > 0 ? activeOrdersCount : undefined,
    },
    {
      id: "seats",
      label: t("Үстелдер"),
      badge:
        occupiedSeatsCount + leavingSeatsCount > 0
          ? occupiedSeatsCount + leavingSeatsCount
          : undefined,
    },
    { id: "menu", label: t("Мәзір"), badge: menu.length || undefined },
    {
      id: "promos",
      label: t("Промокодтар"),
      badge: activePromosCount || undefined,
    },
    {
      id: "reviews",
      label: t("Пікірлер"),
      badge: reviews.length || undefined,
    },
    { id: "stats", label: t("Статистика") },
    { id: "notifications", label: t("Хабарламалар") },
  ];

  const displayedMenu = filteredMenu.slice(0, menuVisibleCount);
  const remainingMenuCount = Math.max(
    0,
    filteredMenu.length - displayedMenu.length
  );
  const deliveredCount = stats?.byStatus["delivered"] ?? 0;
  const completionRate =
    stats && stats.totalOrders > 0
      ? Math.round((deliveredCount / stats.totalOrders) * 100)
      : 0;

  return (
    <div className="min-h-screen bg-[#FFFBF5] text-[#231815]">
      <header className="bg-[#FFFBF5]/95 backdrop-blur-md border-b border-orange-200/70 sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 min-h-16 py-2.5 flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <img
              src={resolveAssetUrl("/assets/aistudio/i_7ab7c0b3.webp")}
              alt="Yessenov University"
              className="h-7 w-auto object-contain shrink-0"
            />
            <h1 className="font-display text-sm sm:text-lg font-extrabold truncate text-[#231815]">
              {t("Басқару панелі")}
            </h1>
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold border shrink-0 ${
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

          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2.5">
            <a
              href="#/kitchen"
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-semibold bg-[#FFF6EC] border border-orange-200/80 text-[#6F5B53] hover:border-[#F05A28] hover:text-[#F05A28] transition-colors"
            >
              <ChefHat className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{t("Ас үй / Бариста")}</span>
            </a>
            <a
              href="#/board"
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-semibold bg-[#FFF6EC] border border-orange-200/80 text-[#6F5B53] hover:border-[#F05A28] hover:text-[#F05A28] transition-colors"
            >
              <Monitor className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{t("Беру таблосы")}</span>
            </a>
            <a
              href="#/courier"
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-semibold bg-[#FFF6EC] border border-orange-200/80 text-[#6F5B53] hover:border-[#F05A28] hover:text-[#F05A28] transition-colors"
            >
              <Truck className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{t("Курьер панелі")}</span>
            </a>
            <div className="inline-flex rounded-full bg-[#FFF6EC] border border-orange-200/80 p-0.5 text-xs font-bold">
              {(["kk", "ru"] as const).map((l) => (
                <button
                  key={l}
                  type="button"
                  onClick={() => setLang(l)}
                  className={`px-2.5 sm:px-3 py-1 rounded-full cursor-pointer transition-colors ${
                    lang === l
                      ? "bg-[#F05A28] text-white shadow-xs"
                      : "text-[#6F5B53] hover:text-[#231815]"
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
              className="text-xs font-semibold text-[#6F5B53] hover:text-[#F05A28] inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full hover:bg-[#FFF6EC] transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{t("Сайтқа оралу")}</span>
            </a>
            <button
              type="button"
              onClick={() => void handleLogout()}
              aria-label={t("Шығу")}
              className="text-xs font-semibold text-[#6F5B53] hover:text-[#F05A28] inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full hover:bg-[#FFF6EC] transition-colors cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{t("Шығу")}</span>
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 py-5 sm:py-6 space-y-5">
        {/* Top Live KPI Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="food-card rounded-3xl p-4 sm:p-5">
            <p className="text-[11px] font-bold text-[#6F5B53] uppercase tracking-wide">
              {t("Белсенді тапсырыстар")}
            </p>
            <p className="mt-1 font-display text-2xl font-extrabold text-[#231815] tabular-nums">
              {activeOrdersCount}
            </p>
          </div>

          <div className="food-card rounded-3xl p-4 sm:p-5">
            <p className="text-[11px] font-bold text-[#6F5B53] uppercase tracking-wide">
              {t("Сөреде дайын")}
            </p>
            <p className="mt-1 font-display text-2xl font-extrabold text-[#059669] tabular-nums">
              {readyOrdersCount}
            </p>
          </div>

          <div className="food-card rounded-3xl p-4 sm:p-5">
            <p className="text-[11px] font-bold text-[#6F5B53] uppercase tracking-wide">
              {t("Жалпы түсім")}
            </p>
            <p className="mt-1 font-display text-2xl font-extrabold text-[#F05A28] tabular-nums">
              {stats ? formatMoney(stats.revenue) : "—"}
            </p>
          </div>

          <div className="food-card rounded-3xl p-4 sm:p-5">
            <p className="text-[11px] font-bold text-[#6F5B53] uppercase tracking-wide">
              {t("Бос үстелдер")}
            </p>
            <p className="mt-1 font-display text-2xl font-extrabold text-[#231815] tabular-nums">
              {freeSeatsCount} / {seats.length}
            </p>
          </div>
        </div>

        {/* Section Tabs */}
        <div
          role="tablist"
          className="flex gap-2 overflow-x-auto no-scrollbar pb-1"
        >
          {tabs.map((tb) => {
            const active = tab === tb.id;
            return (
              <button
                key={tb.id}
                role="tab"
                aria-selected={active}
                type="button"
                onClick={() => setTab(tb.id)}
                className={`inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-bold rounded-full border whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  active
                    ? "bg-[#F05A28] text-white border-[#F05A28] shadow-sm shadow-orange-500/20"
                    : "bg-white text-[#6F5B53] border-orange-200/80 hover:border-[#F05A28]/50 hover:text-[#F05A28]"
                }`}
              >
                <span>{tb.label}</span>
                {tb.badge !== undefined && (
                  <span
                    className={`px-2 py-0.5 rounded-full text-[11px] font-mono tabular-nums ${
                      active
                        ? "bg-white/25 text-white"
                        : "bg-[#FFF6EC] text-[#6F5B53]"
                    }`}
                  >
                    {tb.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {notice && (
          <div
            role="status"
            className="fixed bottom-5 left-1/2 -translate-x-1/2 z-50 px-5 py-2.5 text-sm font-semibold bg-[#231815] text-white rounded-full shadow-xl border border-orange-400/30"
          >
            {notice}
          </div>
        )}

        {/* ---------------- Orders ---------------- */}
        {tab === "orders" && (
          <div className="space-y-4">
            <div className="food-card rounded-3xl p-4 sm:p-5 space-y-3">
              <div className="flex flex-wrap items-center gap-2.5">
                <div className="relative flex-1 min-w-[200px]">
                  <Search className="w-4 h-4 text-[#8C756A] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="search"
                    value={orderQuery}
                    onChange={(e) => setOrderQuery(e.target.value)}
                    placeholder={t("№, аты-жөні, телефон немесе мекенжай...")}
                    aria-label={t("Тапсырыстардан іздеу")}
                    className="w-full pl-9 pr-3 py-2 text-sm bg-[#FFF6EC] border border-orange-200/80 rounded-2xl focus:outline-none focus:bg-white focus:border-[#F05A28] focus:ring-2 focus:ring-[#F05A28]/15"
                  />
                </div>
                <button
                  type="button"
                  aria-pressed={onlyUnpaidKaspi}
                  onClick={() => setOnlyUnpaidKaspi((v) => !v)}
                  className={`px-3.5 py-2 text-xs font-bold rounded-full border transition-colors cursor-pointer whitespace-nowrap ${
                    onlyUnpaidKaspi
                      ? "bg-[#F59E0B] text-white border-[#F59E0B] shadow-sm shadow-amber-500/20"
                      : "bg-[#FFF6EC] text-[#6F5B53] border-orange-200/80 hover:border-[#F59E0B]"
                  }`}
                >
                  {t("Kaspi күтілуде")}
                </button>
              </div>

              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                {(
                  [
                    { id: "all", label: t("Барлығы") },
                    { id: "active", label: t("Белсенді") },
                    { id: "received", label: t("Жаңа") },
                    { id: "preparing", label: t("Әзірленуде") },
                    { id: "packing", label: t("Дайын") },
                    { id: "delivered", label: t("Берілді") },
                  ] as ReadonlyArray<{
                    id: AdminOrderStatusFilter;
                    label: string;
                  }>
                ).map((pill) => {
                  const active = orderStatusFilter === pill.id;
                  return (
                    <button
                      key={pill.id}
                      type="button"
                      onClick={() => setOrderStatusFilter(pill.id)}
                      className={`px-3.5 py-1.5 text-xs font-bold rounded-full border whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                        active
                          ? "bg-[#231815] text-white border-[#231815]"
                          : "bg-white text-[#6F5B53] border-orange-200/80 hover:border-[#F05A28]/50"
                      }`}
                    >
                      {pill.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {filteredOrders.length === 0 && (
              <div className="food-card rounded-3xl py-10 px-6 text-center text-sm text-[#6F5B53]">
                {t("Тапсырыс әзірге жоқ.")}
              </div>
            )}

            {filteredOrders.map((o) => {
              const nextStatus = getNextOrderStatus(o.status, o.serviceMode);
              const nextStepMeta = nextStatus
                ? DELIVERY_STEPS.find((s) => s.key === nextStatus)
                : null;
              return (
                <article
                  key={o.id}
                  className="food-card rounded-3xl p-4 sm:p-5 space-y-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="font-mono text-sm font-bold text-[#231815]">#{o.id}</p>
                        {o.pickupSlot && (
                          <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#F05A28] text-white">
                            {t("Үзіліске: {slot}", { slot: o.pickupSlot })}
                          </span>
                        )}
                        {o.paymentMethod === "online" && (
                          <span
                            className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${
                              o.paymentStatus === "paid"
                                ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                                : "bg-amber-50 text-amber-800 border-amber-200"
                            }`}
                          >
                            {o.paymentStatus === "paid"
                              ? t("Kaspi төленді")
                              : t("Төлем күтілуде")}
                          </span>
                        )}
                        {o.telegramHandle && (
                          <span className="px-2.5 py-0.5 rounded-full text-[11px] font-mono font-semibold bg-[#FFF6EC] text-[#6F5B53] border border-orange-200/80">
                            {o.telegramHandle}
                          </span>
                        )}
                      </div>
                      <p className="text-sm text-[#231815] font-medium mt-1">
                        {o.customerName} ·{" "}
                        <span className="font-mono text-[#6F5B53]">{o.phone}</span>
                      </p>
                      {o.serviceMode === "delivery" && o.classroomDelivery && (
                        <div className="flex flex-wrap items-center gap-1.5 mt-1.5 text-[11px]">
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#FFF1E3] text-[#D94618] border border-orange-200/80 font-bold">
                            <Building2 className="w-3 h-3" />
                            <span>
                              {t(o.classroomDelivery.buildingName)} ·{" "}
                              {t("{n}-қабат", { n: o.classroomDelivery.floor })} ·{" "}
                              {o.classroomDelivery.room}
                            </span>
                          </span>
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#FFF9F2] text-[#6F5B53] border border-orange-200/70 font-semibold">
                            <ShieldCheck className="w-3 h-3 text-[#F05A28]" />
                            <span>
                              {t(getDropoffOption(o.classroomDelivery.dropoffMode).label)}
                            </span>
                          </span>
                        </div>
                      )}
                      <p className="text-xs text-[#6F5B53] mt-1">{o.address}</p>
                      {o.comment && (
                        <p className="text-xs text-[#6F5B53] mt-1 italic">«{o.comment}»</p>
                      )}
                    </div>
                    <div className="text-right space-y-1">
                      <p className="font-mono font-extrabold text-base text-[#231815]">
                        {formatMoney(o.total)}
                      </p>
                      {(o.comboDiscount ?? 0) > 0 && (
                        <p className="text-[11px] font-mono font-semibold text-[#059669]">
                          {t("Комбо жеңілдігі")} −{formatMoney(o.comboDiscount ?? 0)}
                        </p>
                      )}
                      <p className="text-xs text-[#6F5B53]">
                        {new Date(o.createdAt).toLocaleString(
                          lang === "ru" ? "ru-RU" : "kk-KZ",
                          {
                            hour: "2-digit",
                            minute: "2-digit",
                            day: "2-digit",
                            month: "2-digit",
                          }
                        )}
                      </p>
                    </div>
                  </div>

                  <ul className="text-sm text-[#231815] space-y-1">
                    {o.items.map((it, idx) => (
                      <li key={`${it.dishId}-${it.optionLabel ?? ""}-${idx}`}>
                        {t(it.name)}
                        {it.optionLabel ? ` (${t(it.optionLabel)})` : ""}{" "}
                        <span className="font-mono text-xs text-[#6F5B53]">×{it.quantity}</span>
                        {it.customDrink && (
                          <p className="text-xs font-semibold text-[#E11D74]">
                            {it.customDrink.customName ? `«${it.customDrink.customName}» · ` : ""}
                            {getCustomDrinkRecipeText(it.customDrink, t)}
                          </p>
                        )}
                      </li>
                    ))}
                  </ul>

                  <div className="pt-3 border-t border-orange-100 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap gap-1.5">
                      {DELIVERY_STEPS.map((step) => {
                        const active = o.status === step.key;
                        return (
                          <button
                            key={step.key}
                            type="button"
                            onClick={() => void setOrderStatus(o.id, step.key)}
                            className={`px-3 py-1.5 text-xs font-bold rounded-full border cursor-pointer transition-colors ${
                              active
                                ? "bg-[#F05A28] text-white border-[#F05A28]"
                                : "bg-white text-[#6F5B53] border-orange-200/80 hover:border-[#F05A28]"
                            }`}
                          >
                            {t(step.title)}
                          </button>
                        );
                      })}
                    </div>

                    {nextStatus && nextStepMeta && (
                      <button
                        type="button"
                        onClick={() => void setOrderStatus(o.id, nextStatus)}
                        className="btn-juicy inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold rounded-full text-white cursor-pointer shrink-0"
                      >
                        <span>
                          {t("Келесі кезең")}: {t(nextStepMeta.title)}
                        </span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}

        {/* ---------------- Seats (Hall Management) ---------------- */}
        {tab === "seats" && (
          <div className="space-y-4">
            <div className="food-card rounded-3xl p-4 sm:p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm">
                <div className="inline-flex items-center gap-2 font-bold text-[#231815]">
                  <Armchair className="w-4 h-4 text-[#F05A28]" />
                  <span>{t("2-қабат залындағы үстелдер")}</span>
                </div>
                <div className="flex flex-wrap items-center gap-2 font-mono text-xs tabular-nums">
                  <span className="px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800">
                    {t("Бос")}: {freeSeatsCount}
                  </span>
                  <span className="px-2.5 py-1 rounded-full bg-rose-50 border border-rose-200 text-[#E11D74]">
                    {t("Бос емес")}: {occupiedSeatsCount}
                  </span>
                  <span className="px-2.5 py-1 rounded-full bg-amber-50 border border-amber-200 text-amber-800">
                    {t("Босатылуда")}: {leavingSeatsCount}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                {SEAT_ZONES.map((zone) => {
                  const active = seatZoneFilter === zone;
                  return (
                    <button
                      key={zone}
                      type="button"
                      onClick={() => setSeatZoneFilter(zone)}
                      className={`px-3.5 py-1.5 rounded-full text-xs font-bold border whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                        active
                          ? "bg-[#F05A28] text-white border-[#F05A28]"
                          : "bg-[#FFF6EC] text-[#6F5B53] border-orange-200/80 hover:border-[#F05A28]/50"
                      }`}
                    >
                      {t(zone)}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredSeats.map((seat) => {
                const busy = busySeatId === seat.id;
                const statusBadge =
                  seat.status === "free"
                    ? {
                        label: t("Бос"),
                        cls: "bg-emerald-50 text-emerald-800 border-emerald-200",
                      }
                    : seat.status === "leaving"
                      ? {
                          label: t("Босатылуда"),
                          cls: "bg-amber-50 text-amber-800 border-amber-200",
                        }
                      : {
                          label: t("Бос емес"),
                          cls: "bg-rose-50 text-[#E11D74] border-rose-200",
                        };

                return (
                  <div
                    key={seat.id}
                    className="food-card rounded-3xl p-4 sm:p-5 flex flex-col justify-between gap-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <h3 className="font-display text-base font-extrabold text-[#231815]">
                            {t(seat.label)}
                          </h3>
                          <span className="font-mono text-[11px] text-[#6F5B53]">
                            {seat.id}
                          </span>
                        </div>
                        <p className="text-xs text-[#6F5B53] mt-0.5">
                          {t(seat.zone)} · {seat.capacity} {t("орын")}
                        </p>
                      </div>
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border shrink-0 ${statusBadge.cls}`}
                      >
                        {statusBadge.label}
                      </span>
                    </div>

                    {seat.status === "free" ? (
                      <p className="text-xs text-[#6F5B53] bg-[#FFF9F2] border border-orange-200/70 rounded-2xl px-3 py-2">
                        {t("Макс. отыру: {min} мин", { min: seat.maxMinutes })}
                      </p>
                    ) : (
                      <div className="bg-[#FFF9F2] border border-orange-200/70 rounded-2xl p-3 space-y-1.5 text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-[#231815] truncate">
                            {seat.bookedBy || t("Қонақ")}
                          </span>
                          <span className="inline-flex items-center gap-1 font-mono font-bold text-[#F05A28] shrink-0">
                            <Clock className="w-3 h-3" />
                            {formatCountdown(
                              seat.status === "leaving"
                                ? seat.leavingReleaseAt
                                : seat.expiresAt,
                              nowMs
                            )}
                          </span>
                        </div>
                        {seat.groupOrPhone && (
                          <p className="text-[#6F5B53] font-mono truncate">
                            {seat.groupOrPhone} · {seat.guests} {t("қонақ")}
                          </p>
                        )}
                      </div>
                    )}

                    {seat.status !== "free" && (
                      <div className="flex items-center gap-2 pt-1">
                        {seat.status === "leaving" && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleSeatStay(seat.id)}
                            className="flex-1 py-2 px-3 rounded-full text-xs font-bold bg-white border border-orange-200 hover:border-[#F05A28] text-[#231815] cursor-pointer disabled:opacity-50"
                          >
                            {t("Қалдыру")}
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleSeatLeave(seat.id)}
                          className="flex-1 py-2 px-3 rounded-full text-xs font-bold bg-[#F05A28] hover:bg-[#D94618] text-white cursor-pointer disabled:opacity-50"
                        >
                          {t("Босату")}
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* ---------------- Menu ---------------- */}
        {tab === "menu" && (
          <div className="space-y-4">
            {/* Search, Venue & Stock Filter Toolbar */}
            <div className="food-card rounded-3xl p-4 sm:p-5 space-y-3">
              <div className="flex flex-wrap items-center gap-2.5">
                <div className="relative flex-1 min-w-[200px]">
                  <Search className="w-4 h-4 text-[#8C756A] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="search"
                    value={menuQuery}
                    onChange={(e) => setMenuQuery(e.target.value)}
                    placeholder={t("Өнім, санат немесе ID...")}
                    aria-label={t("Мәзірден іздеу")}
                    className="w-full pl-9 pr-3 py-2 text-sm bg-[#FFF6EC] border border-orange-200/80 rounded-2xl focus:outline-none focus:bg-white focus:border-[#F05A28] focus:ring-2 focus:ring-[#F05A28]/15"
                  />
                </div>

                <button
                  type="button"
                  onClick={() => setShowCreateForm((v) => !v)}
                  className="btn-juicy inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-bold rounded-full text-white cursor-pointer shrink-0"
                >
                  {showCreateForm ? (
                    <X className="w-4 h-4" />
                  ) : (
                    <Plus className="w-4 h-4" />
                  )}
                  <span>{t("Жаңа өнім")}</span>
                </button>
              </div>

              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                {VENUES.map((v) => {
                  const active = menuVenue === v;
                  return (
                    <button
                      key={v}
                      type="button"
                      onClick={() => setMenuVenue(v)}
                      className={`px-3.5 py-1.5 rounded-full text-xs font-bold border whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                        active
                          ? "bg-[#F05A28] text-white border-[#F05A28]"
                          : "bg-[#FFF6EC] text-[#6F5B53] border-orange-200/80 hover:border-[#F05A28]/50"
                      }`}
                    >
                      {v === "Барлығы" ? t("Барлығы") : v}
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-orange-100">
                <div className="flex flex-wrap items-center gap-1.5">
                  {(
                    [
                      { id: "all", label: t("Барлығы") },
                      { id: "unavailable", label: t("Стоп-лист") },
                      { id: "low_stock", label: t("Қалдығы аз ≤ 5") },
                      { id: "discounted", label: t("Жеңілдікпен") },
                    ] as ReadonlyArray<{
                      id: AdminMenuStockFilter;
                      label: string;
                    }>
                  ).map((chip) => {
                    const active = menuStockFilter === chip.id;
                    return (
                      <button
                        key={chip.id}
                        type="button"
                        onClick={() => setMenuStockFilter(chip.id)}
                        className={`px-3 py-1 text-xs font-bold rounded-full border cursor-pointer transition-colors ${
                          active
                            ? "bg-[#231815] text-white border-[#231815]"
                            : "bg-white text-[#6F5B53] border-orange-200/80 hover:border-[#F05A28]/50"
                        }`}
                      >
                        {chip.label}
                      </button>
                    );
                  })}
                </div>

                <span className="text-xs font-mono text-[#6F5B53] tabular-nums">
                  {t("Көрсетілгені: {shown} / {total}", {
                    shown: displayedMenu.length,
                    total: filteredMenu.length,
                  })}
                </span>
              </div>
            </div>

            {showCreateForm && (
              <form
                onSubmit={createItem}
                className="food-card rounded-3xl p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3"
              >
                <h2 className="sm:col-span-2 lg:col-span-4 text-sm font-bold inline-flex items-center gap-2 text-[#231815]">
                  <Plus className="w-4 h-4 text-[#F05A28]" />
                  {t("Жаңа өнім қосу")}
                </h2>
                <input
                  required
                  placeholder={t("Атауы")}
                  value={newItem.name}
                  onChange={(e) => setNewItem({ ...newItem, name: e.target.value })}
                  className={inputCls}
                />
                <input
                  required
                  type="number"
                  min={0}
                  placeholder={t("Бағасы, ₸")}
                  value={newItem.price}
                  onChange={(e) => setNewItem({ ...newItem, price: e.target.value })}
                  className={inputCls}
                />
                <select
                  value={newItem.venue}
                  onChange={(e) => setNewItem({ ...newItem, venue: e.target.value })}
                  className={inputCls}
                >
                  {VENUES.filter((v) => v !== "Барлығы").map((v) => (
                    <option key={v} value={v}>
                      {v}
                    </option>
                  ))}
                </select>
                <select
                  value={newItem.category}
                  onChange={(e) => setNewItem({ ...newItem, category: e.target.value })}
                  className={inputCls}
                >
                  {CATEGORIES.filter((c) => c !== "Барлығы").map((c) => (
                    <option key={c} value={c}>
                      {t(c)}
                    </option>
                  ))}
                </select>
                <input
                  placeholder={t("Салмағы (мыс: 150 г)")}
                  value={newItem.weight}
                  onChange={(e) => setNewItem({ ...newItem, weight: e.target.value })}
                  className={inputCls}
                />
                <input
                  type="number"
                  min={0}
                  placeholder={t("Калория, ккал")}
                  value={newItem.calories}
                  onChange={(e) => setNewItem({ ...newItem, calories: e.target.value })}
                  className={inputCls}
                />
                <input
                  placeholder={t("Сурет сілтемесі (міндетті емес)")}
                  value={newItem.image}
                  onChange={(e) => setNewItem({ ...newItem, image: e.target.value })}
                  className={`${inputCls} sm:col-span-2`}
                />
                <button
                  type="submit"
                  className="btn-juicy sm:col-span-2 lg:col-span-4 px-5 py-2.5 text-sm font-bold text-white rounded-full cursor-pointer"
                >
                  {t("Өнімді қосу")}
                </button>
              </form>
            )}

            <div className="food-card rounded-3xl overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="text-xs text-[#6F5B53] text-left bg-[#FFF9F2]">
                  <tr className="border-b border-orange-100">
                    <th className="p-3.5 font-bold">{t("Атауы")}</th>
                    <th className="p-3.5 font-bold">{t("Бағасы, ₸")}</th>
                    <th className="p-3.5 font-bold">{t("Қалдық")}</th>
                    <th className="p-3.5 font-bold">{t("Күн ұсынысы, %")}</th>
                    <th className="p-3.5 font-bold">{t("Қолжетімді")}</th>
                    <th className="p-3.5" />
                  </tr>
                </thead>
                <tbody>
                  {displayedMenu.map((item) => (
                    <MenuRow
                      key={`${item.id}-${item.price}-${item.stockCount}-${item.available}-${item.dailyDiscountPercent ?? 0}`}
                      item={item}
                      inputCls={inputCls}
                      onSave={saveItem}
                      onFresh={announceFresh}
                      onDelete={deleteItem}
                      confirmingDelete={confirmDeleteId === item.id}
                      onAskDelete={() => setConfirmDeleteId(item.id)}
                      onCancelDelete={() => setConfirmDeleteId(null)}
                    />
                  ))}
                  {displayedMenu.length === 0 && (
                    <tr>
                      <td
                        colSpan={6}
                        className="p-8 text-center text-sm text-[#6F5B53]"
                      >
                        {t("Сүзгі бойынша өнімдер табылмады.")}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            {remainingMenuCount > 0 && (
              <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={() =>
                    setMenuVisibleCount((prev) => prev + MENU_PAGE_SIZE)
                  }
                  className="px-4 py-2 rounded-full bg-white border border-orange-200 hover:border-[#F05A28] text-xs sm:text-sm font-bold text-[#231815] hover:text-[#F05A28] transition-colors cursor-pointer"
                >
                  {t("Тағы көрсету ({n})", {
                    n: Math.min(MENU_PAGE_SIZE, remainingMenuCount),
                  })}
                </button>
                <button
                  type="button"
                  onClick={() => setMenuVisibleCount(filteredMenu.length)}
                  className="px-3.5 py-2 rounded-full text-xs font-bold text-[#6F5B53] hover:text-[#F05A28] cursor-pointer"
                >
                  {t("Барлығын көрсету")} ({filteredMenu.length})
                </button>
              </div>
            )}
          </div>
        )}

        {/* ---------------- Promo codes ---------------- */}
        {tab === "promos" && (
          <div className="space-y-6">
            <form
              onSubmit={createPromo}
              className="food-card rounded-3xl p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3"
            >
              <input
                required
                placeholder={t("Код (мыс: SESSION15)")}
                value={newPromo.code}
                onChange={(e) => setNewPromo({ ...newPromo, code: e.target.value.toUpperCase() })}
                className={`${inputCls} font-mono`}
              />
              <select
                value={newPromo.kind}
                onChange={(e) => setNewPromo({ ...newPromo, kind: e.target.value })}
                className={inputCls}
              >
                <option value="percent">{t("Жеңілдік, %")}</option>
                <option value="amount">{t("Жеңілдік, ₸")}</option>
              </select>
              <input
                required
                type="number"
                min={1}
                placeholder={t("Мәні")}
                value={newPromo.value}
                onChange={(e) => setNewPromo({ ...newPromo, value: e.target.value })}
                className={inputCls}
              />
              <input
                type="number"
                min={0}
                placeholder={t("Ең аз тапсырыс, ₸")}
                value={newPromo.minTotal}
                onChange={(e) => setNewPromo({ ...newPromo, minTotal: e.target.value })}
                className={inputCls}
              />
              <button
                type="submit"
                className="btn-juicy px-5 py-2.5 text-sm font-bold text-white rounded-full cursor-pointer"
              >
                {t("Қосу")}
              </button>
            </form>
            <div className="food-card rounded-3xl divide-y divide-orange-100">
              {promos.length === 0 && (
                <p className="p-5 text-sm text-[#6F5B53]">{t("Промокод жоқ.")}</p>
              )}
              {promos.map((pr) => (
                <div key={pr.code} className="flex flex-wrap items-center justify-between gap-3 p-4 sm:px-5">
                  <div>
                    <p className="font-mono font-bold text-[#231815]">{pr.code}</p>
                    <p className="text-xs text-[#6F5B53]">
                      {pr.percent !== null ? `−${pr.percent}%` : `−${pr.amount} ₸`}
                      {pr.minTotal > 0 && ` · ${t("{n} ₸-ден бастап", { n: pr.minTotal })}`}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      role="switch"
                      aria-checked={pr.active}
                      onClick={() => void togglePromo(pr.code, !pr.active)}
                      className={`relative w-11 h-6 rounded-full transition-colors cursor-pointer ${
                        pr.active ? "bg-emerald-500" : "bg-orange-200"
                      }`}
                    >
                      <span
                        className={`absolute top-0.5 left-0.5 w-5 h-5 bg-white rounded-full shadow-xs transition-transform ${
                          pr.active ? "translate-x-5" : ""
                        }`}
                      />
                    </button>
                    <button
                      type="button"
                      onClick={() => void deletePromo(pr.code)}
                      aria-label={t("Жою")}
                      className="p-2 text-[#8C756A] hover:text-[#E11D74] cursor-pointer transition-colors"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ---------------- Reviews ---------------- */}
        {tab === "reviews" && (
          <div className="food-card rounded-3xl divide-y divide-orange-100">
            {reviews.length === 0 && (
              <p className="p-5 text-sm text-[#6F5B53]">{t("Әзірге пікір жоқ.")}</p>
            )}
            {reviews.map((r) => (
              <div key={r.id} className="flex items-start justify-between gap-3 p-4 sm:px-5">
                <div className="min-w-0">
                  <p className="text-sm text-[#231815]">
                    <span className="font-bold">{r.author}</span> ·{" "}
                    <span className="text-[#6F5B53]">{t(r.dishName)}</span> ·{" "}
                    <span className="text-[#F59E0B]">{"★".repeat(r.rating)}</span>
                  </p>
                  {r.text && <p className="text-sm text-[#6F5B53] mt-0.5">{r.text}</p>}
                </div>
                <button
                  type="button"
                  onClick={() => void deleteReview(r.id)}
                  aria-label={t("Жою")}
                  className="p-2 text-[#8C756A] hover:text-[#E11D74] cursor-pointer shrink-0 transition-colors"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        )}

        {/* ---------------- Stats ---------------- */}
        {tab === "stats" && stats && (
          <div className="space-y-6">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              {[
                { label: t("Тапсырыс саны"), value: String(stats.totalOrders) },
                { label: t("Түсім"), value: formatMoney(stats.revenue) },
                { label: t("Орташа чек"), value: formatMoney(stats.avgCheck) },
                {
                  label: t("Аяқталғандар"),
                  value: `${completionRate}% (${deliveredCount}/${stats.totalOrders})`,
                },
              ].map((c) => (
                <div key={c.label} className="food-card rounded-3xl p-5">
                  <p className="text-xs font-semibold text-[#6F5B53]">{c.label}</p>
                  <p className="mt-1 font-display text-xl sm:text-2xl font-extrabold text-[#231815]">{c.value}</p>
                </div>
              ))}
            </div>
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="food-card rounded-3xl p-5">
                <h2 className="text-sm font-bold text-[#231815] mb-3">{t("Ең көп сатылатын өнімдер")}</h2>
                {stats.topDishes.length === 0 && (
                  <p className="text-sm text-[#6F5B53]">{t("Деректер жоқ.")}</p>
                )}
                <ul className="space-y-3">
                  {stats.topDishes.map((d, idx) => {
                    const topRev = Math.max(
                      ...stats.topDishes.map((x) => x.revenue),
                      1
                    );
                    return (
                      <li key={d.dishId} className="text-sm space-y-1">
                        <div className="flex justify-between gap-3">
                          <span className="truncate text-[#231815] font-medium">
                            <span className="font-mono text-xs text-[#8C756A] mr-1.5">
                              {idx + 1}.
                            </span>
                            {t(d.name)}
                          </span>
                          <span className="font-mono text-[#6F5B53] shrink-0">
                            ×{d.quantity} · {formatMoney(d.revenue)}
                          </span>
                        </div>
                        <div className="h-2 bg-[#FFF1E3] rounded-full overflow-hidden">
                          <div
                            className="h-full bg-gradient-to-r from-[#F05A28] to-[#F59E0B] rounded-full"
                            style={{ width: `${(d.revenue / topRev) * 100}%` }}
                          />
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </div>
              <div className="food-card rounded-3xl p-5">
                <h2 className="text-sm font-bold text-[#231815] mb-3">{t("Бөлімдер бойынша түсім")}</h2>
                <ul className="space-y-2.5">
                  {Object.entries(stats.byVenue).map(([venue, sum]) => {
                    const totalVenueRev = Object.values(stats.byVenue).reduce(
                      (a, b) => a + b,
                      0
                    );
                    const max = Math.max(...Object.values(stats.byVenue), 1);
                    const pct =
                      totalVenueRev > 0
                        ? Math.round((sum / totalVenueRev) * 100)
                        : 0;
                    return (
                      <li key={venue} className="text-sm">
                        <div className="flex justify-between gap-2">
                          <span className="font-medium text-[#231815]">{venue}</span>
                          <span className="font-mono text-[#6F5B53]">
                            {formatMoney(sum)}{" "}
                            <span className="text-xs text-[#8C756A]">
                              ({pct}%)
                            </span>
                          </span>
                        </div>
                        <div className="mt-1 h-2 bg-[#FFF1E3] rounded-full overflow-hidden">
                          <div
                            className="h-full bg-gradient-to-r from-[#F05A28] to-[#F59E0B] rounded-full"
                            style={{ width: `${(sum / max) * 100}%` }}
                          />
                        </div>
                      </li>
                    );
                  })}
                </ul>
                <h2 className="text-sm font-bold text-[#231815] mt-6 mb-3">{t("Мәртебелер бойынша")}</h2>
                <ul className="space-y-1 text-sm">
                  {DELIVERY_STEPS.map((s) => (
                    <li key={s.key} className="flex justify-between">
                      <span className="text-[#231815]">{t(s.title)}</span>
                      <span className="font-mono text-[#6F5B53]">{stats.byStatus[s.key] ?? 0}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        )}

        {/* ---------------- Notifications (Telegram + Push) ---------------- */}
        {tab === "notifications" && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="food-card rounded-3xl p-5">
                <p className="text-xs font-semibold text-[#6F5B53] flex items-center gap-1.5">
                  <Send className="w-3.5 h-3.5 text-[#F05A28]" />
                  <span>{t("Telegram режимі")}</span>
                </p>
                <p className="font-display text-lg font-extrabold text-[#231815] mt-1.5">
                  {tgStatus?.configured
                    ? t("Telegram Bot")
                    : t("Демо-журнал")}
                </p>
                <p className="text-xs text-[#6F5B53] mt-1">
                  {tgStatus?.botUsername
                    ? `@${tgStatus.botUsername}`
                    : t("Демо-журнал режимі белсенді — хабарламалар осында тіркеледі")}
                </p>
                {tgStatus?.hasStaffChat && (
                  <p className="text-xs text-[#059669] mt-1 font-semibold">
                    {t("Қызметкерлер чаты қосулы")}
                  </p>
                )}
              </div>

              <div className="food-card rounded-3xl p-5">
                <p className="text-xs font-semibold text-[#6F5B53] flex items-center gap-1.5">
                  <Bell className="w-3.5 h-3.5 text-[#F05A28]" />
                  <span>{t("Push жазылушылар")}</span>
                </p>
                <p className="font-mono text-2xl font-extrabold text-[#231815] mt-1.5">
                  {tgStatus?.pushSubscriptionsCount ?? 0}
                </p>
                <p className="text-xs text-[#6F5B53] mt-1">
                  {t("Белсенді браузер және PWA жазылымдары")}
                </p>
              </div>

              <div className="food-card rounded-3xl p-5 flex flex-col justify-between">
                <div>
                  <p className="text-xs font-semibold text-[#6F5B53]">{t("Сынақ хабарламасы")}</p>
                  <p className="text-xs text-[#6F5B53] mt-1">
                    {t("Telegram немесе журналға тест жазбасын жіберу.")}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void handleSendTestTelegram()}
                  disabled={testingTg}
                  className="mt-4 inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-bold text-white bg-[#F05A28] hover:bg-[#D94618] rounded-full transition-colors cursor-pointer disabled:opacity-50"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>
                    {testingTg ? t("Жіберілуде...") : t("Тест хабарлама жіберу")}
                  </span>
                </button>
              </div>
            </div>

            <div className="food-card rounded-3xl p-5">
              <h2 className="text-sm font-bold text-[#231815] mb-4">
                {t("Telegram хабарламалар журналы")}
              </h2>
              {(!tgStatus || tgStatus.logs.length === 0) ? (
                <p className="text-sm text-[#6F5B53]">
                  {t("Хабарлама журналы әзірге бос.")}
                </p>
              ) : (
                <div className="space-y-3">
                  {tgStatus.logs.map((entry) => (
                    <div
                      key={entry.id}
                      className="border border-orange-200/70 rounded-2xl p-3.5 bg-[#FFF9F2]"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs font-bold text-[#231815]">
                            {entry.eventType}
                          </span>
                          <span className="text-xs text-[#8C756A]">·</span>
                          <span className="font-mono text-xs text-[#6F5B53]">
                            {entry.target}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[11px] font-bold border ${
                              entry.status === "sent"
                                ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                                : entry.status === "error"
                                  ? "bg-rose-50 text-[#E11D74] border-rose-200"
                                  : "bg-amber-50 text-amber-800 border-amber-200"
                            }`}
                          >
                            {entry.status === "sent"
                              ? t("Жіберілді")
                              : entry.status === "error"
                                ? t("Қате")
                                : t("Демо-журнал")}
                          </span>
                        </div>
                        <span className="text-xs text-[#6F5B53] font-mono">
                          {new Date(entry.createdAt).toLocaleString(
                            lang === "ru" ? "ru-RU" : "kk-KZ",
                            {
                              hour: "2-digit",
                              minute: "2-digit",
                              day: "2-digit",
                              month: "2-digit",
                            }
                          )}
                        </span>
                      </div>
                      <p className="text-xs text-[#231815] mt-2 whitespace-pre-wrap">
                        {entry.message}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}

interface MenuRowProps {
  item: MenuItem;
  inputCls: string;
  onSave: (id: string, patch: Record<string, unknown>) => Promise<void>;
  onFresh: (id: string) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  confirmingDelete: boolean;
  onAskDelete: () => void;
  onCancelDelete: () => void;
}

function MenuRow({
  item,
  inputCls,
  onSave,
  onFresh,
  onDelete,
  confirmingDelete,
  onAskDelete,
  onCancelDelete,
}: MenuRowProps) {
  const [price, setPrice] = useState(String(item.price));
  const [stock, setStock] = useState(String(item.stockCount ?? 0));
  const [daily, setDaily] = useState(String(item.dailyDiscountPercent ?? 0));
  const dirty =
    price !== String(item.price) ||
    stock !== String(item.stockCount ?? 0) ||
    daily !== String(item.dailyDiscountPercent ?? 0);
  const available = item.available !== false;
  const outOfStock =
    !available ||
    (!item.isMadeToOrder &&
      typeof item.stockCount === "number" &&
      item.stockCount <= 0);

  return (
    <tr className="border-b border-orange-100 last:border-0 align-middle">
      <td className="p-3.5">
        <div className="flex items-center gap-3">
          <SafeImage
            src={item.image}
            alt={t(item.name)}
            fallbackTitle={t(item.name)}
            className="w-10 h-10 rounded-xl object-cover shrink-0 border border-orange-100"
          />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <p className="font-bold text-[#231815]">{t(item.name)}</p>
              {outOfStock && (
                <span className="px-2 py-0.5 rounded-full bg-rose-100 text-[#E11D74] text-[10px] font-bold">
                  {t("Стоп-лист")}
                </span>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${getVenueTheme(item.venue).pillClass}`}
              >
                {item.venue}
              </span>
              <span className="text-xs text-[#6F5B53]">{t(item.category)}</span>
            </div>
          </div>
        </div>
      </td>
      <td className="p-3.5">
        <input
          type="number"
          min={0}
          value={price}
          onChange={(e) => setPrice(e.target.value)}
          className={`${inputCls} w-24`}
          aria-label={t("Бағасы, ₸")}
        />
      </td>
      <td className="p-3.5">
        <input
          type="number"
          min={0}
          value={stock}
          onChange={(e) => setStock(e.target.value)}
          className={`${inputCls} w-20`}
          aria-label={t("Қалдық")}
        />
      </td>
      <td className="p-3.5">
        <input
          type="number"
          min={0}
          max={50}
          value={daily}
          onChange={(e) => setDaily(e.target.value)}
          className={`${inputCls} w-20`}
          aria-label={t("Күн ұсынысы, %")}
        />
      </td>
      <td className="p-3.5">
        <button
          type="button"
          role="switch"
          aria-checked={available}
          onClick={() => void onSave(item.id, { available: !available })}
          className={`relative w-11 h-6 rounded-full transition-colors cursor-pointer ${
            available ? "bg-emerald-500" : "bg-orange-200"
          }`}
        >
          <span
            className={`absolute top-0.5 left-0.5 w-5 h-5 bg-white rounded-full shadow-xs transition-transform ${
              available ? "translate-x-5" : ""
            }`}
          />
        </button>
      </td>
      <td className="p-3.5">
        <div className="flex flex-wrap items-center justify-end gap-2">
          {dirty && (
            <button
              type="button"
              onClick={() =>
                void onSave(item.id, {
                  price: Number(price),
                  stockCount: Number(stock),
                  dailyDiscountPercent: Number(daily),
                })
              }
              className="px-3.5 py-1.5 text-xs font-bold text-white bg-[#F05A28] hover:bg-[#D94618] rounded-full cursor-pointer transition-colors"
            >
              {t("Сақтау")}
            </button>
          )}
          {item.venue === "CANTEEN" && !item.isMadeToOrder && (
            <button
              type="button"
              onClick={() => void onFresh(item.id)}
              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-bold text-[#F05A28] bg-[#FFF6EC] border border-orange-200 rounded-full hover:bg-[#F05A28] hover:text-white cursor-pointer transition-colors"
            >
              <Flame className="w-3.5 h-3.5" />
              {t("Жаңа пісті")}
            </button>
          )}
          {confirmingDelete ? (
            <>
              <button
                type="button"
                onClick={() => void onDelete(item.id)}
                className="px-3 py-1.5 text-xs font-bold text-white bg-[#E11D74] hover:bg-rose-700 rounded-full cursor-pointer transition-colors"
              >
                {t("Иә, жою")}
              </button>
              <button
                type="button"
                onClick={onCancelDelete}
                className="px-3 py-1.5 text-xs font-bold text-[#6F5B53] hover:text-[#231815] cursor-pointer"
              >
                {t("Бас тарту")}
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={onAskDelete}
              aria-label={t("Жою")}
              className="p-2 text-[#8C756A] hover:text-[#E11D74] cursor-pointer transition-colors"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          )}
        </div>
      </td>
    </tr>
  );
}
