import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  Building2,
  CheckCircle2,
  ChefHat,
  Clock,
  Coins,
  KeyRound,
  LogOut,
  Monitor,
  Navigation,
  PackageCheck,
  Phone,
  Plus,
  Send,
  Settings,
  ShieldCheck,
  Star,
  Truck,
  UserCheck,
} from "lucide-react";
import { setLang, t, useLang } from "../i18n";
import { DELIVERY_STEPS } from "../data/menu";
import type { Order } from "../data/menu";
import {
  CAMPUS_BUILDINGS,
  CAMPUS_RUNNERS,
  getBuildingById,
  getClassroomRouteSteps,
  getDropoffOption,
  parseAddressToClassroom,
} from "../data/classrooms";
import type { CampusBuildingId } from "../data/classrooms";
import { getCustomDrinkRecipeText } from "../data/drinkBuilder";
import { resolveAssetUrl } from "../lib/assets";
import { subscribeLiveEvents } from "../lib/sse";
import { StaffLoginCard } from "./StaffLoginCard";

const TOKEN_KEY = "silo-admin-token";
const RUNNER_STORAGE_KEY = "yu-courier-runner-v1";

type CourierTab = "ready" | "active" | "done";

interface RunnerIdentity {
  runnerId: string;
  runnerName: string;
  runnerPhone: string;
}

function readToken(): string {
  try {
    return sessionStorage.getItem(TOKEN_KEY) || "";
  } catch {
    return "";
  }
}

function loadSavedRunner(): RunnerIdentity {
  const first = CAMPUS_RUNNERS[0]!;
  try {
    const raw = localStorage.getItem(RUNNER_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<RunnerIdentity>;
      if (
        typeof parsed.runnerName === "string" &&
        parsed.runnerName.trim().length >= 2
      ) {
        return {
          runnerId:
            typeof parsed.runnerId === "string" && parsed.runnerId.trim()
              ? parsed.runnerId
              : "custom",
          runnerName: parsed.runnerName.trim().slice(0, 60),
          runnerPhone:
            typeof parsed.runnerPhone === "string" && parsed.runnerPhone.trim()
              ? parsed.runnerPhone.trim().slice(0, 40)
              : first.phone,
        };
      }
    }
  } catch {
    // ignore storage errors
  }
  return {
    runnerId: first.id,
    runnerName: first.name,
    runnerPhone: first.phone,
  };
}

function getOrderBuildingId(order: Order): CampusBuildingId {
  if (order.classroomDelivery?.buildingId) {
    return order.classroomDelivery.buildingId;
  }
  return parseAddressToClassroom(order.address).buildingId;
}

function getOrderFloor(order: Order): number {
  if (order.classroomDelivery?.floor) {
    return order.classroomDelivery.floor;
  }
  return parseAddressToClassroom(order.address).floor;
}

function getOrderRoomTitle(order: Order): string {
  if (order.classroomDelivery?.room) {
    return order.classroomDelivery.room;
  }
  return order.address;
}

function getCourierBonus(order: Order): number {
  const b = getBuildingById(getOrderBuildingId(order));
  return Math.max(150, order.deliveryFee || b?.deliveryFee || 150);
}

export function CourierPanel() {
  const lang = useLang();
  const [token, setToken] = useState<string>(readToken);
  const [password, setPassword] = useState("");
  const [loginError, setLoginError] = useState<string | null>(null);
  const [loggingIn, setLoggingIn] = useState(false);

  const [orders, setOrders] = useState<Order[]>([]);
  const [sseLive, setSseLive] = useState(false);
  const [tab, setTab] = useState<CourierTab>("ready");
  const [buildingFilter, setBuildingFilter] = useState<"all" | CampusBuildingId>(
    "all"
  );
  const [runner, setRunner] = useState<RunnerIdentity>(loadSavedRunner);
  const [customRunnerInput, setCustomRunnerInput] = useState("");
  const [pinByOrderId, setPinByOrderId] = useState<Record<string, string>>({});
  const [pinErrorByOrderId, setPinErrorByOrderId] = useState<
    Record<string, string>
  >({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [creatingDemo, setCreatingDemo] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const flash = useCallback((msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice((cur) => (cur === msg ? null : cur)), 3200);
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(RUNNER_STORAGE_KEY, JSON.stringify(runner));
    } catch {
      // ignore storage errors
    }
  }, [runner]);

  const loadOrders = useCallback(async () => {
    if (!token) return;
    try {
      const res = await fetch("/api/admin/orders", {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.status === 401) {
        try {
          sessionStorage.removeItem(TOKEN_KEY);
        } catch {
          // ignore
        }
        setToken("");
        return;
      }
      if (res.ok) {
        const data = (await res.json()) as { orders?: Order[] };
        if (Array.isArray(data.orders)) {
          setOrders(data.orders);
        }
      }
    } catch {
      // retry on next event or interval
    }
  }, [token]);

  useEffect(() => {
    const onTokenUpdated = () => setToken(readToken());
    window.addEventListener("yu:staff-token-updated", onTokenUpdated);
    return () =>
      window.removeEventListener("yu:staff-token-updated", onTokenUpdated);
  }, []);

  useEffect(() => {
    if (!token) return;
    void loadOrders();

    const unsubscribe = subscribeLiveEvents({
      onOpen: () => {
        setSseLive(true);
        void loadOrders();
      },
      onError: () => {
        setSseLive(false);
      },
      onOrder: () => {
        void loadOrders();
      },
    });

    const timer = setInterval(() => void loadOrders(), 20000);
    return () => {
      unsubscribe();
      clearInterval(timer);
    };
  }, [token, loadOrders]);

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

  async function handleClaimOrder(orderId: string) {
    setBusyId(orderId);
    setPinErrorByOrderId((prev) => {
      if (!prev[orderId]) return prev;
      const next = { ...prev };
      delete next[orderId];
      return next;
    });
    try {
      const res = await fetch(
        `/api/admin/orders/${encodeURIComponent(orderId)}/assign-courier`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            runnerId: runner.runnerId,
            runnerName: runner.runnerName,
            runnerPhone: runner.runnerPhone,
            startDelivering: true,
          }),
        }
      );
      const data = await res.json().catch(() => ({}));
      if (res.status === 401) {
        setToken("");
        return;
      }
      if (!res.ok) {
        throw new Error(t(data.error || "") || t("Сұраныс сәтсіз аяқталды."));
      }
      await loadOrders();
      setTab("active");
      flash(t("Тапсырыс алынды — аудиторияға бағыт ашылды"));
    } catch (err) {
      flash(err instanceof Error ? err.message : "");
    } finally {
      setBusyId(null);
    }
  }

  async function handleDeliverOrder(orderId: string, bypassPin: boolean) {
    setBusyId(orderId);
    setPinErrorByOrderId((prev) => {
      const next = { ...prev };
      delete next[orderId];
      return next;
    });
    const code = pinByOrderId[orderId] ?? "";
    try {
      const res = await fetch(
        `/api/admin/orders/${encodeURIComponent(orderId)}/deliver`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            handoffCode: bypassPin ? undefined : code,
            bypassPin,
            runnerName: runner.runnerName,
          }),
        }
      );
      const data = await res.json().catch(() => ({}));
      if (res.status === 401) {
        setToken("");
        return;
      }
      if (!res.ok) {
        const msg = t(data.error || "") || t("Тапсыру расталмады.");
        setPinErrorByOrderId((prev) => ({ ...prev, [orderId]: msg }));
        return;
      }
      setPinByOrderId((prev) => {
        const next = { ...prev };
        delete next[orderId];
        return next;
      });
      await loadOrders();
      setTab("done");
      flash(
        bypassPin
          ? t("Тапсырыс есік алдына қойылды")
          : t("Тапсырыс сәтті тапсырылды!")
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : t("Тапсыру расталмады.");
      setPinErrorByOrderId((prev) => ({ ...prev, [orderId]: msg }));
    } finally {
      setBusyId(null);
    }
  }

  async function handleCreateSampleOrder() {
    setCreatingDemo(true);
    try {
      const res = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customerName: "Әділет Серіков",
          phone: "+7 707 321 44 55",
          address: "Бас корпус, 3-қабат, 314-аудитория",
          serviceMode: "delivery",
          classroomDelivery: {
            buildingId: "main",
            floor: 3,
            room: "314",
            dropoffMode: "silent_door",
          },
          paymentMethod: "online",
          comment: "Лекция жүріп жатыр, есік алдына үнсіз қойыңыз",
          items: [
            { dishId: "canteen-samsa", quantity: 1 },
            { dishId: "urbo-cappuccino", quantity: 1, optionLabel: "0.3 л" },
          ],
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(t(data.error || "") || t("Демо-тапсырыс құру сәтсіз болды."));
      }
      await loadOrders();
      setTab("ready");
      flash(t("Демо-тапсырыс құрылды"));
    } catch (err) {
      flash(err instanceof Error ? err.message : "");
    } finally {
      setCreatingDemo(false);
    }
  }

  const deliveryOrders = useMemo(
    () => orders.filter((o) => o.serviceMode === "delivery"),
    [orders]
  );

  const readyOrdersAll = useMemo(
    () =>
      deliveryOrders.filter(
        (o) =>
          o.status === "received" ||
          o.status === "preparing" ||
          o.status === "packing"
      ),
    [deliveryOrders]
  );

  const activeOrdersAll = useMemo(
    () => deliveryOrders.filter((o) => o.status === "delivering"),
    [deliveryOrders]
  );

  const doneOrdersAll = useMemo(
    () => deliveryOrders.filter((o) => o.status === "delivered"),
    [deliveryOrders]
  );

  const courierBonusTotal = useMemo(
    () => doneOrdersAll.reduce((sum, o) => sum + getCourierBonus(o), 0),
    [doneOrdersAll]
  );

  const activeCountByBuilding = useMemo(() => {
    const map = new Map<CampusBuildingId, number>();
    for (const o of deliveryOrders) {
      if (o.status === "delivered") continue;
      const bId = getOrderBuildingId(o);
      map.set(bId, (map.get(bId) ?? 0) + 1);
    }
    return map;
  }, [deliveryOrders]);

  const filterByBuilding = useCallback(
    (list: Order[]) =>
      buildingFilter === "all"
        ? list
        : list.filter((o) => getOrderBuildingId(o) === buildingFilter),
    [buildingFilter]
  );

  const visibleOrders = useMemo(() => {
    if (tab === "ready") return filterByBuilding(readyOrdersAll);
    if (tab === "active") return filterByBuilding(activeOrdersAll);
    return filterByBuilding(doneOrdersAll);
  }, [tab, filterByBuilding, readyOrdersAll, activeOrdersAll, doneOrdersAll]);

  if (!token) {
    return (
      <StaffLoginCard
        title={t("Кампус курьері")}
        subtitle={t(
          "Аудиторияларға тапсырыс жеткізу панеліне кіру үшін қызметкер құпия сөзін енгізіңіз."
        )}
        icon="courier"
        password={password}
        onPasswordChange={setPassword}
        error={loginError}
        submitting={loggingIn}
        onSubmit={handleLogin}
        onDemoLogin={() => void submitLogin("admin123")}
      />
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
            <h1 className="font-display text-sm sm:text-lg font-extrabold tracking-tight truncate">
              {t("Кампус курьері")}
            </h1>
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
            <a
              href="#/kitchen"
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-bold bg-[#FFF6EC] border border-orange-200/80 text-[#231815] hover:border-[#F05A28] hover:text-[#F05A28] transition-colors"
            >
              <ChefHat className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{t("Ас үй / Бариста")}</span>
            </a>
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
            <div className="inline-flex rounded-full bg-[#FFF1E3] border border-orange-200/80 p-0.5 text-xs font-bold">
              {(["kk", "ru"] as const).map((l) => (
                <button
                  key={l}
                  type="button"
                  onClick={() => setLang(l)}
                  className={`px-2.5 py-1 rounded-full cursor-pointer transition-colors ${
                    lang === l ? "bg-[#F05A28] text-white" : "text-stone-600 hover:text-[#231815]"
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
              className="inline-flex items-center gap-1 text-xs font-semibold text-stone-600 hover:text-red-700 px-2.5 py-1.5 rounded-full hover:bg-red-50 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{t("Шығу")}</span>
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl w-full mx-auto px-3 sm:px-6 lg:px-8 py-5 sm:py-6 space-y-5 flex-1">
        {notice && (
          <div className="bg-emerald-600 text-white text-xs sm:text-sm font-semibold px-4 py-2.5 rounded-full shadow-xs">
            {notice}
          </div>
        )}

        {/* Runner Identity Bar */}
        <section className="food-card rounded-3xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-stone-600 mr-1">
              <UserCheck className="w-4 h-4 text-[#F05A28]" />
              <span>{t("Студент-курьер ауысымы:")}</span>
            </span>
            {CAMPUS_RUNNERS.map((preset) => {
              const active = runner.runnerId === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() =>
                    setRunner({
                      runnerId: preset.id,
                      runnerName: preset.name,
                      runnerPhone: preset.phone,
                    })
                  }
                  className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border text-xs font-bold transition-colors cursor-pointer ${
                    active
                      ? "bg-[#F05A28] text-white border-[#F05A28] shadow-sm"
                      : "bg-[#FFF6EC] text-[#231815] border-orange-200/80 hover:border-orange-300"
                  }`}
                >
                  <span>{preset.name}</span>
                  <span
                    className={`inline-flex items-center gap-0.5 font-mono text-[10px] ${
                      active ? "text-amber-200" : "text-amber-600"
                    }`}
                  >
                    <Star className="w-2.5 h-2.5 fill-current" />
                    {preset.rating.toFixed(1)}
                  </span>
                </button>
              );
            })}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              const clean = customRunnerInput.trim();
              if (clean.length < 2) return;
              setRunner({
                runnerId: "custom",
                runnerName: clean.slice(0, 60),
                runnerPhone: "+7 (7292) 78-87-88",
              });
              setCustomRunnerInput("");
            }}
            className="flex items-center gap-2"
          >
            <input
              type="text"
              value={customRunnerInput}
              onChange={(e) => setCustomRunnerInput(e.target.value)}
              placeholder={t("Өз атыңыз (мыс: Аслан · CS-23)")}
              aria-label={t("Өз курьер атыңыз")}
              className="px-3.5 py-1.5 text-xs bg-[#FFF6EC] border border-orange-200/80 rounded-full focus:outline-none focus:bg-white focus:border-[#F05A28] w-48 sm:w-56"
            />
            <button
              type="submit"
              className="px-3.5 py-1.5 rounded-full text-xs font-bold bg-[#231815] text-white hover:bg-stone-800 cursor-pointer shrink-0"
            >
              {t("Таңдау")}
            </button>
          </form>
        </section>

        {/* 4 Top KPI Cards */}
        <section className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="food-card rounded-3xl p-4">
            <p className="text-[11px] font-semibold text-stone-500">
              {t("Жеткізуді күтуде")}
            </p>
            <p className="font-mono text-2xl font-extrabold text-[#F05A28] tabular-nums mt-1">
              {readyOrdersAll.length}
            </p>
          </div>
          <div className="food-card rounded-3xl p-4">
            <p className="text-[11px] font-semibold text-stone-500">
              {t("Жолда")}
            </p>
            <p className="font-mono text-2xl font-extrabold text-amber-600 tabular-nums mt-1">
              {activeOrdersAll.length}
            </p>
          </div>
          <div className="food-card rounded-3xl p-4">
            <p className="text-[11px] font-semibold text-stone-500">
              {t("Бүгін жеткізілді")}
            </p>
            <p className="font-mono text-2xl font-extrabold text-emerald-600 tabular-nums mt-1">
              {doneOrdersAll.length}
            </p>
          </div>
          <div className="food-card rounded-3xl p-4">
            <div className="flex items-center justify-between text-[11px] font-semibold text-stone-500">
              <span>{t("Курьер бонусы")}</span>
              <Coins className="w-3.5 h-3.5 text-[#F05A28]" />
            </div>
            <p className="font-mono text-2xl font-extrabold text-[#231815] tabular-nums mt-1">
              {courierBonusTotal.toLocaleString("ru-RU")} ₸
            </p>
          </div>
        </section>

        {/* Building Filters & Tabs */}
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setBuildingFilter("all")}
                className={`px-3.5 py-1.5 rounded-full border text-xs font-bold transition-colors cursor-pointer ${
                  buildingFilter === "all"
                    ? "bg-[#231815] text-white border-[#231815]"
                    : "bg-white text-[#231815] border-orange-200/80 hover:border-orange-300"
                }`}
              >
                {t("Барлық корпустар")} (
                {readyOrdersAll.length + activeOrdersAll.length})
              </button>
              {CAMPUS_BUILDINGS.map((b) => {
                const count = activeCountByBuilding.get(b.id) ?? 0;
                const active = buildingFilter === b.id;
                return (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => setBuildingFilter(b.id)}
                    className={`px-3.5 py-1.5 rounded-full border text-xs font-bold transition-colors cursor-pointer ${
                      active
                        ? "bg-[#F05A28] text-white border-[#F05A28]"
                        : "bg-white text-[#231815] border-orange-200/80 hover:border-orange-300"
                    }`}
                  >
                    <span>{t(b.shortName)}</span>
                    <span
                      className={`ml-1.5 font-mono text-[11px] ${
                        active ? "text-white/85" : "text-stone-400"
                      }`}
                    >
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => void handleCreateSampleOrder()}
              disabled={creatingDemo}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border border-[#F05A28]/35 bg-[#FFF6EC] hover:bg-[#FFF1E3] text-xs font-bold text-[#F05A28] cursor-pointer disabled:opacity-50"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{t("Демо-тапсырыс құру (Бас корпус · 314-ауд.)")}</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                {
                  id: "ready",
                  label: t("Алуға дайын"),
                  count: filterByBuilding(readyOrdersAll).length,
                },
                {
                  id: "active",
                  label: t("Жолда"),
                  count: filterByBuilding(activeOrdersAll).length,
                },
                {
                  id: "done",
                  label: t("Жеткізілді"),
                  count: filterByBuilding(doneOrdersAll).length,
                },
              ] as const
            ).map((item) => {
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`inline-flex items-center gap-2 px-4 py-2 rounded-full border text-xs sm:text-sm font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                    active
                      ? "bg-[#F05A28] text-white border-[#F05A28] shadow-sm"
                      : "bg-white text-[#231815] border-orange-200/80 hover:border-orange-300"
                  }`}
                >
                  <span>{item.label}</span>
                  <span
                    className={`px-2 py-0.5 rounded-full font-mono text-[11px] ${
                      active
                        ? "bg-white/20 text-white"
                        : "bg-[#FFF6EC] text-stone-700"
                    }`}
                  >
                    {item.count}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Orders Grid */}
        {visibleOrders.length === 0 ? (
          <div className="food-card rounded-3xl py-12 px-6 text-center space-y-3">
            <Truck className="w-8 h-8 text-orange-300 mx-auto" />
            <p className="text-sm font-bold text-[#231815]">
              {t("Бұл бөлімде аудиторияға жеткізу тапсырыстары жоқ")}
            </p>
            <p className="text-xs text-stone-500 max-w-md mx-auto">
              {t(
                "Студент «Аудиторияға» тәсілімен тапсырыс бергенде, маршрут пен PIN-код осында бірден пайда болады."
              )}
            </p>
            <button
              type="button"
              onClick={() => void handleCreateSampleOrder()}
              disabled={creatingDemo}
              className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full btn-juicy text-white text-xs font-extrabold cursor-pointer disabled:opacity-50"
            >
              <Plus className="w-4 h-4" />
              <span>{t("Демо-тапсырыс құру (Бас корпус · 314-ауд.)")}</span>
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {visibleOrders.map((order) => {
              const cd = order.classroomDelivery;
              const bId = getOrderBuildingId(order);
              const building = getBuildingById(bId) ?? CAMPUS_BUILDINGS[0]!;
              const floor = getOrderFloor(order);
              const roomTitle = getOrderRoomTitle(order);
              const dropoff = getDropoffOption(cd?.dropoffMode);
              const stepMeta = DELIVERY_STEPS.find((s) => s.key === order.status);
              const isBusy = busyId === order.id;
              const pinErr = pinErrorByOrderId[order.id];
              const routeSteps = cd ? getClassroomRouteSteps(cd) : [];

              return (
                <article
                  key={order.id}
                  className="food-card rounded-3xl p-4 sm:p-5 space-y-3.5 flex flex-col justify-between"
                >
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-sm font-bold text-[#231815]">
                            #{order.id}
                          </span>
                          <span className="px-2.5 py-0.5 rounded-full bg-[#FFF1E3] text-[#D94618] text-[11px] font-bold">
                            {t(stepMeta?.title ?? order.status)}
                          </span>
                          {order.pickupSlot && (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#F05A28] text-white text-[11px] font-bold">
                              <Clock className="w-3 h-3" />
                              <span>
                                {t("Үзіліске: {slot}", { slot: order.pickupSlot })}
                              </span>
                            </span>
                          )}
                        </div>
                        <p className="inline-flex items-center gap-1.5 text-xs font-bold text-[#F05A28] mt-2">
                          <Building2 className="w-3.5 h-3.5 shrink-0" />
                          <span>
                            {t(building.name)} · {t("{n}-қабат", { n: floor })}
                          </span>
                        </p>
                        <h2 className="font-display text-lg font-extrabold text-[#231815] leading-snug break-words">
                          {roomTitle}
                        </h2>
                      </div>

                      <div className="text-right space-y-1 shrink-0">
                        <p className="font-mono font-extrabold text-base tabular-nums text-[#231815]">
                          {order.total.toLocaleString("ru-RU")} ₸
                        </p>
                        <p className="inline-flex items-center gap-1 text-[11px] font-mono text-stone-500">
                          <Navigation className="w-3 h-3 text-[#F05A28]" />
                          <span>
                            {t("~{min} мин жаяу", {
                              min: cd?.walkMinutes ?? order.estimatedMinutes,
                            })}
                          </span>
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#FFF6EC] border border-orange-200/80 font-semibold text-[#231815]">
                        <ShieldCheck className="w-3.5 h-3.5 text-[#F05A28]" />
                        <span>{t(dropoff.label)}</span>
                      </span>
                      <span
                        className={`px-2.5 py-1 rounded-full font-semibold ${
                          order.paymentStatus === "paid" ||
                          order.paymentMethod !== "online"
                            ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                            : "bg-amber-50 text-amber-800 border border-amber-200"
                        }`}
                      >
                        {order.paymentMethod === "online"
                          ? order.paymentStatus === "paid"
                            ? t("Kaspi төленді")
                            : t("Төлем күтілуде")
                          : order.paymentMethod === "cash"
                            ? t("Қолма-қол")
                            : t("Карта (терминал)")}
                      </span>
                    </div>

                    <div className="bg-[#FFF9F2] border border-orange-200/70 rounded-2xl p-3 space-y-1.5 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[#231815]">
                        <span className="font-bold">
                          {order.customerName}
                        </span>
                        <a
                          href={`tel:${order.phone}`}
                          className="inline-flex items-center gap-1 font-mono text-[#F05A28] hover:underline"
                        >
                          <Phone className="w-3 h-3" />
                          <span>{order.phone}</span>
                        </a>
                      </div>
                      {order.telegramHandle && (
                        <p className="inline-flex items-center gap-1 font-mono text-[11px] text-stone-600">
                          <Send className="w-3 h-3 text-[#F05A28]" />
                          <span>{order.telegramHandle}</span>
                        </p>
                      )}
                      {order.comment && (
                        <p className="text-[11px] text-stone-600 italic">
                          «{order.comment}»
                        </p>
                      )}
                      <ul className="pt-1.5 border-t border-orange-200/60 space-y-1 text-stone-700">
                        {order.items.map((it, idx) => (
                          <li
                            key={`${it.dishId}-${it.optionLabel ?? ""}-${idx}`}
                            className="flex justify-between gap-2"
                          >
                            <div className="min-w-0">
                              <p className="truncate">
                                {t(it.name)}
                                {it.optionLabel ? ` (${t(it.optionLabel)})` : ""}
                              </p>
                              {it.customDrink && (
                                <p className="text-[11px] font-medium text-[#E11D74] truncate">
                                  {it.customDrink.customName ? `«${it.customDrink.customName}» · ` : ""}
                                  {getCustomDrinkRecipeText(it.customDrink, t)}
                                </p>
                              )}
                            </div>
                            <span className="font-mono font-bold shrink-0 text-[#231815]">
                              ×{it.quantity}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    {tab === "active" && routeSteps.length > 0 && (
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                        {routeSteps.map((step, idx) => {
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
                          return (
                            <div
                              key={step.id}
                              className={`rounded-xl border px-2 py-1.5 text-[10px] ${
                                idx === 2
                                  ? "bg-[#FFF1E3] border-[#F05A28] text-[#231815] font-bold"
                                  : idx < 2
                                    ? "bg-emerald-50/70 border-emerald-200 text-emerald-950"
                                    : "bg-[#FFF9F2] border-orange-200/70 text-stone-600"
                              }`}
                            >
                              <p className="truncate font-semibold">
                                {idx + 1}. {stepLabel}
                              </p>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* Card Footer Action Area */}
                  <div className="pt-3 border-t border-orange-100 space-y-2.5">
                    {tab === "ready" && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleClaimOrder(order.id)}
                        className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-full btn-juicy text-white text-xs sm:text-sm font-extrabold cursor-pointer disabled:opacity-50"
                      >
                        <Truck className="w-4 h-4" />
                        <span>{t("Тапсырысты алу (Жолға шығу)")}</span>
                      </button>
                    )}

                    {tab === "active" && (
                      <div className="space-y-2">
                        <p className="text-[11px] text-stone-500">
                          {t("Курьер")}:{" "}
                          <span className="font-bold text-[#231815]">
                            {cd?.runnerName || order.courierName}
                          </span>
                        </p>
                        {cd?.handoffCode && (
                          <div className="flex flex-col sm:flex-row gap-2">
                            <div className="relative flex-1">
                              <KeyRound className="w-3.5 h-3.5 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                              <input
                                type="text"
                                inputMode="numeric"
                                maxLength={4}
                                value={pinByOrderId[order.id] ?? ""}
                                onChange={(e) => {
                                  const val = e.target.value.replace(/\D/g, "");
                                  setPinByOrderId((prev) => ({
                                    ...prev,
                                    [order.id]: val,
                                  }));
                                }}
                                placeholder={t("Студент PIN-коды (4 сан)")}
                                aria-label={t("Студент PIN-коды")}
                                className="w-full pl-9 pr-3 py-2 text-xs font-mono tracking-widest bg-[#FFF6EC] border border-orange-200/80 rounded-full focus:outline-none focus:bg-white focus:border-[#F05A28]"
                              />
                            </div>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                void handleDeliverOrder(order.id, false)
                              }
                              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer disabled:opacity-50 shrink-0 transition-colors"
                            >
                              <PackageCheck className="w-4 h-4" />
                              <span>{t("PIN арқылы тапсыру")}</span>
                            </button>
                          </div>
                        )}
                        {pinErr && (
                          <p
                            role="alert"
                            className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-2xl px-3 py-1.5"
                          >
                            {pinErr}
                          </p>
                        )}
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() =>
                            void handleDeliverOrder(order.id, true)
                          }
                          className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-full border border-orange-200/80 bg-white hover:border-[#F05A28] text-xs font-bold text-[#231815] hover:text-[#F05A28] cursor-pointer disabled:opacity-50 transition-colors"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>
                            {cd?.handoffCode
                              ? t("Есік алдына қалдырдым (PIN-сіз)")
                              : t("Аудиторияға тапсырылды")}
                          </span>
                        </button>
                      </div>
                    )}

                    {tab === "done" && (
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="inline-flex items-center gap-1.5 text-emerald-700 font-semibold">
                          <CheckCircle2 className="w-4 h-4" />
                          <span>
                            {cd?.deliveredMode === "silent_door"
                              ? t("Есік алдына қалдырылды")
                              : t("PIN арқылы расталды")}
                          </span>
                        </span>
                        <span className="font-mono font-bold text-[#F05A28]">
                          +{getCourierBonus(order).toLocaleString("ru-RU")} ₸{" "}
                          {t("бонус")}
                        </span>
                      </div>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
}
