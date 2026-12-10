import { t, useLang } from "./i18n";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  Armchair,
  ArrowDownRight,
  BellRing,
  Camera,
  Clock,
  MapPin,
  Radio,
  X,
} from "lucide-react";
import {
  HERO_IMAGE,
  MENU_ITEMS,
  getDefaultMenuOption,
} from "./data/menu";
import type {
  DiningSeat,
  FreshBatchAlert,
  MealPlanItem,
  MenuItem,
  MenuOption,
  Order,
  StudentCombo,
  VenueName,
} from "./data/menu";
import { Header } from "./components/Header";
import { SafeImage } from "./components/SafeImage";
import { SeatBookingSection } from "./components/SeatBookingSection";
import { DishScanner } from "./components/DishScanner";
import { MealPlanner } from "./components/MealPlanner";
import { MenuSection } from "./components/MenuSection";
import { DishDetailModal } from "./components/DishDetailModal";
import { CartDrawer, getCartEntryKey } from "./components/CartDrawer";
import type { CartEntry } from "./components/CartDrawer";
import { DeliveryTracker } from "./components/DeliveryTracker";
import { CampusDiningSection } from "./components/CampusDiningSection";
import { KaspiQrModal } from "./components/KaspiQrModal";
import { HoursTable, OpenBadge } from "./components/OpeningHours";
import { subscribeLiveEvents } from "./lib/sse";
import { resolveAssetUrl } from "./lib/assets";
import {
  registerClientPushPreference,
  showLocalNotification,
} from "./lib/pwa";

const DEMO_ORDER_ID = "YU-1042";

function readSeatParamFromUrl(): string | null {
  try {
    const raw = new URLSearchParams(window.location.search).get("seat");
    if (!raw) return null;
    const normalized = raw.trim().toUpperCase();
    return /^T-\d{1,2}$/.test(normalized) ? normalized : null;
  } catch {
    return null;
  }
}

function readStoredList(key: string): string[] {
  try {
    const raw = localStorage.getItem(key);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((x) => typeof x === "string") : [];
  } catch {
    return [];
  }
}

function writeStoredList(key: string, list: string[]) {
  try {
    localStorage.setItem(key, JSON.stringify(list));
  } catch {
    // ignore (private mode)
  }
}

export default function App() {
  useLang(); // re-render the whole tree when the language changes
  const [menuItems, setMenuItems] = useState<MenuItem[]>(MENU_ITEMS);
  const [freshAlerts, setFreshAlerts] = useState<FreshBatchAlert[]>([]);
  const [notificationsEnabled, setNotificationsEnabled] = useState(false);
  const [toastAlert, setToastAlert] = useState<FreshBatchAlert | null>(null);
  const [readyToast, setReadyToast] = useState<string | null>(null);
  const lastStatusRef = useRef<Record<string, string>>({});
  const latestAlertIdRef = useRef<string | null>(null);
  const qrScrolledRef = useRef(false);
  const [qrSeatParam] = useState<string | null>(() => readSeatParamFromUrl());

  const [seats, setSeats] = useState<DiningSeat[]>([]);
  const [selectedSeatId, setSelectedSeatId] = useState<string>(
    () => qrSeatParam ?? "T-01"
  );
  const [cartSeatId, setCartSeatId] = useState<string | null>(qrSeatParam);

  const [cart, setCart] = useState<CartEntry[]>([]);
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [selectedDish, setSelectedDish] = useState<MenuItem | null>(null);
  const [kaspiModalOrder, setKaspiModalOrder] = useState<Order | null>(null);
  const [selectedMenuVenue, setSelectedMenuVenue] = useState<
    "Барлығы" | VenueName
  >("Барлығы");

  const [orders, setOrders] = useState<Order[]>([]);
  const [activeOrderId, setActiveOrderId] = useState<string>(DEMO_ORDER_ID);

  // Orders placed from this browser (kept in localStorage — orders are private)
  const [myOrderIds, setMyOrderIds] = useState<string[]>(() =>
    readStoredList("silo-my-orders")
  );
  const [favorites, setFavorites] = useState<string[]>(() =>
    readStoredList("silo-favorites")
  );

  function rememberOrder(id: string) {
    setMyOrderIds((prev) => {
      if (prev.includes(id)) return prev;
      const next = [id, ...prev].slice(0, 30);
      writeStoredList("silo-my-orders", next);
      return next;
    });
  }

  function toggleFavorite(dishId: string) {
    setFavorites((prev) => {
      const next = prev.includes(dishId)
        ? prev.filter((id) => id !== dishId)
        : [...prev, dishId];
      writeStoredList("silo-favorites", next);
      return next;
    });
  }

  function handleReorder(order: Order) {
    let added = 0;
    for (const it of order.items) {
      const dish = menuItems.find((m) => m.id === it.dishId);
      const inStock =
        dish &&
        dish.available !== false &&
        (dish.isMadeToOrder ||
          typeof dish.stockCount !== "number" ||
          dish.stockCount > 0);
      if (dish && inStock) {
        const opt = it.optionLabel
          ? dish.options?.find((o) => o.label === it.optionLabel)
          : undefined;
        addToCart(dish, it.quantity, opt);
        added += 1;
      }
    }
    if (added > 0) setIsCartOpen(true);
  }

  const showFreshToast = useCallback(
    (alert: FreshBatchAlert, pushBrowserNotice: boolean) => {
      setToastAlert(alert);
      if (pushBrowserNotice) {
        void showLocalNotification(
          t("Yessenov 2-қабат · Жаңа піскен өнім"),
          t("Жаңа піскен өнім: {name} ({qty} дана) — {venue} сөресінде!", {
            name: t(alert.dishName),
            qty: alert.quantity,
            venue: alert.venue,
          })
        );
      }
    },
    []
  );

  const fetchMenu = useCallback(
    async (notifyIfNew = false) => {
      try {
        const res = await fetch("/api/menu");
        if (!res.ok) return;
        const data = await res.json();
        if (Array.isArray(data.items)) {
          setMenuItems(data.items as MenuItem[]);
        }
        if (Array.isArray(data.freshAlerts)) {
          const alerts = data.freshAlerts as FreshBatchAlert[];
          setFreshAlerts(alerts);
          const topAlert = alerts[0];
          if (topAlert) {
            if (
              notifyIfNew &&
              latestAlertIdRef.current &&
              latestAlertIdRef.current !== topAlert.id &&
              notificationsEnabled
            ) {
              showFreshToast(topAlert, true);
            }
            latestAlertIdRef.current = topAlert.id;
          }
        }
      } catch {
        // Silent background sync retry on next poll
      }
    },
    [notificationsEnabled, showFreshToast]
  );

  const fetchSeats = useCallback(async () => {
    try {
      const res = await fetch("/api/seats");
      if (!res.ok) return;
      const data = await res.json();
      if (Array.isArray(data.seats)) {
        setSeats(data.seats as DiningSeat[]);
      }
    } catch {
      // Silent background sync retry on next poll
    }
  }, []);

  const fetchOrders = useCallback(async () => {
    try {
      const res = await fetch("/api/orders/lookup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids: [DEMO_ORDER_ID, ...myOrderIds] }),
      });
      if (!res.ok) return;
      const data = await res.json();
      if (Array.isArray(data.orders)) {
        setOrders(data.orders as Order[]);
      }
    } catch {
      // Silent background sync retry on next poll
    }
  }, [myOrderIds]);

  const myOrderIdsRef = useRef(myOrderIds);
  myOrderIdsRef.current = myOrderIds;
  const fetchMenuRef = useRef(fetchMenu);
  fetchMenuRef.current = fetchMenu;
  const fetchSeatsRef = useRef(fetchSeats);
  fetchSeatsRef.current = fetchSeats;
  const fetchOrdersRef = useRef(fetchOrders);
  fetchOrdersRef.current = fetchOrders;
  const connectedOnceRef = useRef(false);

  useEffect(() => {
    void fetchMenuRef.current(false);
    void fetchSeatsRef.current();
    void fetchOrdersRef.current();

    const unsubscribe = subscribeLiveEvents({
      onOpen: () => {
        if (connectedOnceRef.current) {
          void fetchMenuRef.current(false);
          void fetchSeatsRef.current();
          void fetchOrdersRef.current();
        }
        connectedOnceRef.current = true;
      },
      onSeats: (nextSeats) => {
        setSeats(nextSeats);
      },
      onMenu: () => {
        void fetchMenuRef.current(true);
      },
      onOrder: (payload) => {
        if (
          payload.id === DEMO_ORDER_ID ||
          myOrderIdsRef.current.includes(payload.id)
        ) {
          void fetchOrdersRef.current();
        }
      },
    });

    const fallbackInterval = setInterval(() => {
      void fetchSeatsRef.current();
      void fetchOrdersRef.current();
      void fetchMenuRef.current(true);
    }, 30000);

    return () => {
      unsubscribe();
      clearInterval(fallbackInterval);
    };
  }, []);

  useEffect(() => {
    if (!qrSeatParam || qrScrolledRef.current || seats.length === 0) return;
    qrScrolledRef.current = true;
    if (seats.some((s) => s.id === qrSeatParam)) {
      document.getElementById("booking")?.scrollIntoView({ behavior: "smooth" });
    } else {
      const firstSeat = seats[0];
      if (firstSeat) setSelectedSeatId(firstSeat.id);
      setCartSeatId(null);
    }
  }, [qrSeatParam, seats]);

  // Tell the student when their own order is ready on the counter
  useEffect(() => {
    for (const order of orders) {
      if (!myOrderIds.includes(order.id)) continue;
      const prev = lastStatusRef.current[order.id];
      lastStatusRef.current[order.id] = order.status;
      if (prev && prev !== order.status && order.status === "packing") {
        const msg = t("Тапсырыс #{id} дайын — сөреден алыңыз!", { id: order.id });
        setReadyToast(msg);
        void showLocalNotification(t("Yessenov · 2-қабат"), msg);
      }
    }
  }, [orders, myOrderIds]);

  async function handleToggleNotifications() {
    if (!notificationsEnabled) {
      if (typeof window !== "undefined" && "Notification" in window) {
        if (Notification.permission === "default") {
          try {
            await Notification.requestPermission();
          } catch {
            // In-app notifications still work cleanly
          }
        }
      }
      setNotificationsEnabled(true);
      void registerClientPushPreference(["orders", "fresh-batch"]);
      if (freshAlerts[0]) {
        showFreshToast(freshAlerts[0], true);
      }
    } else {
      setNotificationsEnabled(false);
      setToastAlert(null);
    }
  }

  async function handleBookSeat(
    seatId: string,
    payload: {
      bookedBy: string;
      groupOrPhone: string;
      guests: number;
      durationMinutes: number;
    }
  ) {
    const res = await fetch(`/api/seats/${encodeURIComponent(seatId)}/book`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(t(data.error || "") || t("Үстелді брондау мүмкін болмады."));
    }
    if (data.seat) {
      const updated = data.seat as DiningSeat;
      setSeats((prev) =>
        prev.map((s) => (s.id === updated.id ? updated : s))
      );
    }
    await fetchSeats();
  }

  async function handleLeaveSeat(seatId: string, immediate: boolean) {
    const res = await fetch(`/api/seats/${encodeURIComponent(seatId)}/leave`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ immediate }),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(t(data.error || "") || t("Орын күйін жаңарту сәтсіз аяқталды."));
    }
    if (data.seat) {
      const updated = data.seat as DiningSeat;
      setSeats((prev) =>
        prev.map((s) => (s.id === updated.id ? updated : s))
      );
    }
    await fetchSeats();
  }

  async function handleStaySeat(seatId: string) {
    const res = await fetch(`/api/seats/${encodeURIComponent(seatId)}/stay`, {
      method: "POST",
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(t(data.error || "") || t("Орынды сақтау мүмкін болмады."));
    }
    if (data.seat) {
      const updated = data.seat as DiningSeat;
      setSeats((prev) =>
        prev.map((s) => (s.id === updated.id ? updated : s))
      );
    }
    await fetchSeats();
  }

  function handleOrderToSeat(seat: DiningSeat) {
    setCartSeatId(seat.id);
    if (cart.length === 0) {
      document.getElementById("menu")?.scrollIntoView({ behavior: "smooth" });
    } else {
      setIsCartOpen(true);
    }
  }

  function addToCart(dish: MenuItem, quantity = 1, option?: MenuOption) {
    const resolvedOption = option ?? getDefaultMenuOption(dish);
    const key = getCartEntryKey(dish.id, resolvedOption?.label);
    setCart((prev) => {
      if (dish.available === false) return prev;
      const maxTotal = dish.isMadeToOrder
        ? 20
        : Math.min(
            20,
            typeof dish.stockCount === "number" ? dish.stockCount : 20
          );
      if (maxTotal <= 0) return prev;
      const currentDishTotal = prev
        .filter((e) => e.dish.id === dish.id)
        .reduce((sum, e) => sum + e.quantity, 0);
      const roomLeft = Math.max(0, maxTotal - currentDishTotal);
      if (roomLeft === 0) return prev;
      const addQty = Math.min(quantity, roomLeft);

      const existing = prev.find(
        (e) => getCartEntryKey(e.dish.id, e.option?.label) === key
      );
      if (existing) {
        return prev.map((e) =>
          getCartEntryKey(e.dish.id, e.option?.label) === key
            ? { ...e, quantity: e.quantity + addQty }
            : e
        );
      }
      return [...prev, { dish, quantity: addQty, option: resolvedOption }];
    });
  }

  function updateCartQuantity(entryKey: string, delta: number) {
    setCart((prev) => {
      const target = prev.find(
        (e) => getCartEntryKey(e.dish.id, e.option?.label) === entryKey
      );
      if (!target) return prev;
      const maxTotal = target.dish.isMadeToOrder
        ? 20
        : Math.min(
            20,
            typeof target.dish.stockCount === "number"
              ? target.dish.stockCount
              : 20
          );
      const currentDishTotal = prev
        .filter((e) => e.dish.id === target.dish.id)
        .reduce((sum, e) => sum + e.quantity, 0);
      if (delta > 0 && currentDishTotal >= maxTotal) return prev;

      return prev
        .map((e) => {
          if (getCartEntryKey(e.dish.id, e.option?.label) !== entryKey) {
            return e;
          }
          const nextQty =
            delta > 0
              ? Math.min(
                  e.quantity + delta,
                  maxTotal - (currentDishTotal - e.quantity)
                )
              : e.quantity + delta;
          return { ...e, quantity: nextQty };
        })
        .filter((e) => e.quantity > 0);
    });
  }

  function removeCartItem(entryKey: string) {
    setCart((prev) =>
      prev.filter(
        (e) => getCartEntryKey(e.dish.id, e.option?.label) !== entryKey
      )
    );
  }

  function handleAddCombo(combo: StudentCombo) {
    for (const req of combo.items) {
      const dish = menuItems.find((m) => m.id === req.dishId);
      if (!dish) continue;
      const opt = req.optionLabel
        ? dish.options?.find((o) => o.label === req.optionLabel)
        : undefined;
      addToCart(dish, req.quantity, opt);
    }
  }

  function handleAddMealPlan(planItems: MealPlanItem[]) {
    for (const req of planItems) {
      const dish = menuItems.find((m) => m.id === req.dishId);
      if (!dish) continue;
      const opt = req.optionLabel
        ? dish.options?.find((o) => o.label === req.optionLabel)
        : undefined;
      addToCart(dish, req.quantity, opt);
    }
  }

  function handleOrderCreated(order: Order) {
    rememberOrder(order.id);
    setOrders((prev) => [order, ...prev.filter((o) => o.id !== order.id)]);
    setActiveOrderId(order.id);
    setCart([]);
    setIsCartOpen(false);
    void fetchMenu(false);
    if (order.paymentMethod === "online" && order.paymentStatus !== "paid") {
      setKaspiModalOrder(order);
    }
    document.getElementById("delivery")?.scrollIntoView({ behavior: "smooth" });
  }

  async function handleAdvanceOrder(id: string) {
    const res = await fetch(`/api/orders/${encodeURIComponent(id)}/advance`, {
      method: "POST",
    });
    if (res.ok) {
      const data = await res.json();
      if (data?.order) {
        const updated = data.order as Order;
        setOrders((prev) =>
          prev.map((o) => (o.id === updated.id ? updated : o))
        );
      }
    }
  }

  async function handleLookupOrder(id: string): Promise<string | null> {
    const res = await fetch(`/api/orders/${encodeURIComponent(id)}`);
    if (!res.ok) {
      return t("Мұндай нөмірлі тапсырыс табылмады.");
    }
    const data = await res.json();
    if (data?.order) {
      const found = data.order as Order;
      rememberOrder(found.id);
      setOrders((prev) =>
        prev.some((o) => o.id === found.id)
          ? prev.map((o) => (o.id === found.id ? found : o))
          : [found, ...prev]
      );
      setActiveOrderId(found.id);
      return null;
    }
    return t("Тапсырыс деректерін оқу мүмкін болмады.");
  }

  const cartCount = cart.reduce((sum, item) => sum + item.quantity, 0);
  const freeSeatsCount = seats.filter((s) => s.status === "free").length;

  return (
    <div id="top" className="min-h-screen flex flex-col bg-[#F7F5F4] text-[#181416]">
      <Header cartCount={cartCount} onOpenCart={() => setIsCartOpen(true)} />

      {/* Live Fresh-Bake Notification Toast */}
      {toastAlert && (
        <div className="fixed bottom-5 right-5 z-40 max-w-sm bg-[#181416] text-white border border-stone-700 rounded-xl shadow-xl p-4 flex items-start gap-3">
          <BellRing className="w-5 h-5 text-[#F4B8C4] shrink-0 mt-0.5" />
          <div className="flex-1 min-w-0">
            <p className="text-xs font-semibold text-[#F4B8C4]">
              {toastAlert.venue} {t("· Жаңа піскен партия")}
            </p>
            <p className="mt-1 text-xs text-stone-200 leading-relaxed">
              {t("Жаңа піскен өнім: {name} ({qty} дана) — {venue} сөресінде!", { name: t(toastAlert.dishName), qty: toastAlert.quantity, venue: toastAlert.venue })}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setToastAlert(null)}
            aria-label={t("Хабарламаны жабу")}
            className="text-stone-400 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {readyToast && (
        <div
          role="status"
          className="fixed bottom-5 left-5 z-40 max-w-sm bg-emerald-700 text-white rounded-xl shadow-xl p-4 flex items-start gap-3"
        >
          <BellRing className="w-5 h-5 shrink-0 mt-0.5" />
          <p className="flex-1 text-sm font-semibold">{readyToast}</p>
          <button
            type="button"
            onClick={() => setReadyToast(null)}
            aria-label={t("Хабарламаны жабу")}
            className="text-emerald-100 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      <main className="flex-1">
        {/* URBO Burgundy Architectural Split Hero */}
        <section className="bg-white pt-10 pb-12 sm:pt-14 sm:pb-16">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
              <div className="lg:col-span-6 flex flex-col justify-center py-2">
                <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-[#6B1D2F] mb-3">
                  <span>{t("Yessenov University · 2-қабат")}</span>
                  <span aria-hidden="true">·</span>
                  <span>CANTEEN · URBO coffee · YoGood</span>
                </div>
                <h1 className="font-display text-3xl sm:text-4xl lg:text-[2.65rem] font-bold text-[#181416] leading-[1.15] tracking-tight text-balance">
                  {t("2-қабаттағы тиімді буфет, кофе және ақылды орын брондау")}
                </h1>
                <p className="mt-5 text-base text-stone-600 leading-relaxed max-w-xl">
                  {t("Бұл қабатта ыстық тамақтар жоқ — CANTEEN-нен жаңа піскен самса, круассан мен сэндвич (микротолқында жылыту бар), URBO-дан кофе және YoGood-тан балмұздақ пен йогурт алыңыз. Өнімдердің дайындалған уақыты мен срогы нақты уақытта көрсетіледі.")}
                </p>

                <div className="mt-8 flex flex-wrap items-center gap-3.5">
                  <a
                    href="#booking"
                    className="inline-flex items-center gap-2 px-6 py-3 text-sm font-semibold text-white bg-[#6B1D2F] hover:bg-[#521422] rounded-lg transition-colors whitespace-nowrap shrink-0"
                  >
                    <Armchair className="w-4 h-4" />
                    <span>{t("Орын брондау")}</span>
                    <ArrowDownRight className="w-4 h-4" />
                  </a>
                  <a
                    href="#scanner"
                    className="inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold text-[#181416] bg-[#F7F5F4] border border-stone-200 hover:border-stone-300 rounded-lg transition-colors whitespace-nowrap shrink-0"
                  >
                    <Camera className="w-4 h-4 text-[#6B1D2F]" />
                    <span>{t("ЖИ фото-талдау")}</span>
                  </a>
                </div>
              </div>

              <div className="lg:col-span-6">
                <div className="relative aspect-[16/10] lg:aspect-auto lg:h-full min-h-[200px] sm:min-h-[290px] rounded-xl overflow-hidden bg-[#181416] border border-stone-200">
                  <SafeImage
                    src={HERO_IMAGE}
                    alt={t("Yessenov University 2-қабат URBO coffee және тамақтану залы")}
                    fallbackTitle={t("Yessenov University 2-қабат")}
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/40 to-transparent p-5 flex items-end justify-between gap-4 text-white">
                    <div>
                      <p className="text-xs text-stone-200">
                        {t("2-қабат залы · URBO × CANTEEN × YoGood")}
                      </p>
                      <p className="font-display text-base sm:text-lg font-semibold mt-0.5">
                        {seats.length > 0
                          ? t("Қазір {freeSeatsCount} бос үстел ашық", { freeSeatsCount })
                          : t("12 үстел онлайн бақылауда")}
                      </p>
                    </div>
                    <span className="shrink-0">
                      <OpenBadge onDark />
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* 4-column Architectural Strip */}
            <div
              id="order-flow"
              className="mt-10 bg-[#F7F5F4] border border-stone-200 rounded-xl grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-stone-200"
            >
              <div className="p-4 sm:p-5 flex items-start gap-3">
                <MapPin
                  className="w-5 h-5 text-[#6B1D2F] shrink-0 mt-0.5"
                  strokeWidth={1.75}
                />
                <div>
                  <p className="text-xs text-stone-500">{t("3 бөлім бір жерде")}</p>
                  <p className="mt-0.5 text-sm font-semibold text-[#181416]">
                    CANTEEN · URBO · YoGood
                  </p>
                </div>
              </div>
              <div className="p-4 sm:p-5 flex items-start gap-3">
                <Clock
                  className="w-5 h-5 text-[#6B1D2F] shrink-0 mt-0.5"
                  strokeWidth={1.75}
                />
                <div>
                  <p className="text-xs text-stone-500">{t("Балғындық & Срок")}</p>
                  <p className="mt-0.5 text-sm font-semibold text-[#181416] tabular-nums">
                    {t("Дайындалу уақыты + хабарлама")}
                  </p>
                </div>
              </div>
              <div className="p-4 sm:p-5 flex items-start gap-3">
                <Radio
                  className="w-5 h-5 text-[#6B1D2F] shrink-0 mt-0.5"
                  strokeWidth={1.75}
                />
                <div>
                  <p className="text-xs text-stone-500">{t("Орын брондау (25–45 м)")}</p>
                  <p className="mt-0.5 text-sm font-semibold text-[#181416]">
                    {t("Тұрғанда автоматты босайды")}
                  </p>
                </div>
              </div>
              <div className="p-4 sm:p-5 flex items-start gap-3">
                <Camera
                  className="w-5 h-5 text-[#6B1D2F] shrink-0 mt-0.5"
                  strokeWidth={1.75}
                />
                <div>
                  <p className="text-xs text-stone-500">{t("ЖИ фото-талдау")}</p>
                  <p className="mt-0.5 text-sm font-semibold text-[#181416]">
                    {t("Құрам, калория, баға")}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 2nd-Floor Seat Booking & Auto-Release Section */}
        <SeatBookingSection
          seats={seats}
          selectedSeatId={selectedSeatId}
          qrSeatId={
            qrSeatParam && seats.some((s) => s.id === qrSeatParam)
              ? qrSeatParam
              : null
          }
          onSelectSeat={(id) => setSelectedSeatId(id)}
          onBookSeat={handleBookSeat}
          onLeaveSeat={handleLeaveSeat}
          onStaySeat={handleStaySeat}
          onOrderToSeat={handleOrderToSeat}
        />

        {/* AI Dish Photo Recognition */}
        <DishScanner
          menuItems={menuItems}
          onAddToCart={(dish) => addToCart(dish, 1)}
          onSelectDish={(dish) => setSelectedDish(dish)}
        />

        {/* Smart / AI Meal Planner by Budget & Nutrition */}
        <MealPlanner onAddMealPlan={handleAddMealPlan} />

        {/* Interactive Menu + Freshness & Outlets */}
        <MenuSection
          items={menuItems}
          freshAlerts={freshAlerts}
          notificationsEnabled={notificationsEnabled}
          onToggleNotifications={() => void handleToggleNotifications()}
          favorites={favorites}
          onToggleFavorite={toggleFavorite}
          onAddToCart={(dish) => addToCart(dish, 1)}
          onAddCombo={handleAddCombo}
          onSelectDish={(dish) => setSelectedDish(dish)}
          selectedVenue={selectedMenuVenue}
          onVenueChange={setSelectedMenuVenue}
        />

        {/* Live Order & Delivery Status Tracker */}
        <DeliveryTracker
          orders={orders}
          activeOrderId={activeOrderId}
          onSelectOrder={(id) => setActiveOrderId(id)}
          onAdvanceOrder={handleAdvanceOrder}
          onLookupOrder={handleLookupOrder}
          myOrderIds={myOrderIds}
          onReorder={handleReorder}
          onOpenKaspiQr={(o) => setKaspiModalOrder(o)}
        />

        {/* Campus-Wide Dining Locations */}
        <CampusDiningSection
          freeSeats={freeSeatsCount}
          totalSeats={seats.length}
          onOpenVenueMenu={(venue) => setSelectedMenuVenue(venue)}
        />
      </main>

      {/* Quiet Editorial Footer with Official Yessenov University Logo */}
      <footer className="border-t border-stone-200 bg-white">
        <div
          id="hours"
          className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-8 pb-2 grid grid-cols-1 sm:grid-cols-2 gap-6"
        >
          <div>
            <h3 className="font-display text-sm font-semibold text-[#181416]">
              {t("Жұмыс уақыты")}
            </h3>
            <p className="mt-2">
              <OpenBadge />
            </p>
          </div>
          <HoursTable />
        </div>
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-stone-500">
          <div className="flex flex-wrap items-center gap-3">
            <img
              src={resolveAssetUrl("/assets/aistudio/i_7ab7c0b3.webp")}
              alt="Yessenov University"
              className="h-7 w-auto object-contain"
            />
            <span aria-hidden="true">·</span>
            <span>{t("32-ші шағын аудан, 1, Ақтау · 2-қабат: CANTEEN · URBO · YoGood")}</span>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2">
            <a
              href="#booking"
              className="hover:text-[#6B1D2F] transition-colors whitespace-nowrap"
            >
              {t("Орын брондау")}
            </a>
            <a
              href="#scanner"
              className="hover:text-[#6B1D2F] transition-colors whitespace-nowrap"
            >
              {t("Фото-талдау")}
            </a>
            <a
              href="#menu"
              className="hover:text-[#6B1D2F] transition-colors whitespace-nowrap"
            >
              {t("Мәзір")}
            </a>
            <a
              href="#campus"
              className="hover:text-[#6B1D2F] transition-colors whitespace-nowrap"
            >
              {t("Кампус нүктелері")}
            </a>
            <a
              href="#/board"
              className="hover:text-[#6B1D2F] transition-colors whitespace-nowrap"
            >
              {t("Тапсырыс таблосы")}
            </a>
            <a
              href="#/kitchen"
              className="hover:text-[#6B1D2F] transition-colors whitespace-nowrap"
            >
              {t("Ас үй экраны")}
            </a>
            <a
              href="#/admin"
              className="hover:text-[#6B1D2F] transition-colors whitespace-nowrap"
            >
              {t("Қызметкерлерге")}
            </a>
            <button
              type="button"
              onClick={() => setIsCartOpen(true)}
              className="hover:text-[#6B1D2F] transition-colors cursor-pointer whitespace-nowrap"
            >
              {t("Себет (")}{cartCount})
            </button>
          </div>
        </div>
      </footer>

      <DishDetailModal
        key={selectedDish?.id ?? "closed"}
        dish={
          selectedDish
            ? menuItems.find((m) => m.id === selectedDish.id) ?? selectedDish
            : null
        }
        onClose={() => setSelectedDish(null)}
        onAddToCart={(dish, qty, opt) => addToCart(dish, qty, opt)}
        onReviewPosted={() => void fetchMenu(false)}
      />

      <CartDrawer
        isOpen={isCartOpen}
        items={cart}
        seats={seats}
        initialSeatId={cartSeatId}
        onClose={() => setIsCartOpen(false)}
        onUpdateQuantity={updateCartQuantity}
        onRemoveItem={removeCartItem}
        onOrderCreated={handleOrderCreated}
      />

      <KaspiQrModal
        order={
          kaspiModalOrder
            ? orders.find((o) => o.id === kaspiModalOrder.id) ?? kaspiModalOrder
            : null
        }
        onClose={() => setKaspiModalOrder(null)}
        onPaymentConfirmed={(updated) => {
          setOrders((prev) =>
            prev.map((o) => (o.id === updated.id ? updated : o))
          );
          setKaspiModalOrder(updated);
        }}
      />
    </div>
  );
}
