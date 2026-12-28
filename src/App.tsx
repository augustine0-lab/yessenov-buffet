import { t, useLang } from "./i18n";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  BellRing,
  Armchair,
  Camera,
  Compass,
  ReceiptText,
  User,
  UtensilsCrossed,
  Wand2,
  X,
} from "lucide-react";
import {
  MENU_ITEMS,
  calculateComboSavings,
  getDefaultMenuOption,
  getEffectiveDishPrice,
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
import type { CustomDrinkOrderData } from "./data/drinkBuilder";
import { Header } from "./components/Header";
import type { AppTab } from "./components/Header";
import { SeatBookingSection } from "./components/SeatBookingSection";
import { DishScanner } from "./components/DishScanner";
import { MealPlanner } from "./components/MealPlanner";
import { MenuSection } from "./components/MenuSection";
import { DishDetailModal } from "./components/DishDetailModal";
import { DrinkBuilderModal } from "./components/DrinkBuilderModal";
import { BreakRouletteModal } from "./components/BreakRouletteModal";
import { CartDrawer, getCartEntryKey } from "./components/CartDrawer";
import type { CartEntry, CheckoutPrefill } from "./components/CartDrawer";
import { DeliveryTracker } from "./components/DeliveryTracker";
import { CampusDiningSection } from "./components/CampusDiningSection";
import { StudentProfileSection } from "./components/StudentProfileSection";
import { KaspiQrModal } from "./components/KaspiQrModal";
import { HoursTable, OpenBadge } from "./components/OpeningHours";
import { SwipeMenuModal } from "./components/SwipeMenuModal";
import { FortuneCookieModal } from "./components/FortuneCookieModal";
import { StoryReceiptModal } from "./components/StoryReceiptModal";
import { SecretMenuModal } from "./components/SecretMenuModal";
import { YusikArcadeModal } from "./components/YusikArcadeModal";
import { GiftCoffeeModal } from "./components/GiftCoffeeModal";
import { GroupOrderModal } from "./components/GroupOrderModal";
import { VoiceBaristaModal } from "./components/VoiceBaristaModal";
import { TasteBattleModal } from "./components/TasteBattleModal";
import { YusikFloatingCompanion } from "./components/YusikMascot";
import { subscribeLiveEvents } from "./lib/sse";
import { resolveAssetUrl } from "./lib/assets";
import {
  clearStudentProfile,
  hydrateCart,
  loadStudentProfile,
  saveCart,
  saveStudentProfile,
  syncCartWithMenu,
} from "./lib/studentProfile";
import type { StudentProfile } from "./lib/studentProfile";
import {
  applyGamificationEvent,
  computeGamificationSummary,
  loadGamificationState,
  saveGamificationState,
} from "./lib/gamification";
import type { FacultyId, GamificationState } from "./lib/gamification";
import {
  registerClientPushPreference,
  showLocalNotification,
} from "./lib/pwa";
import {
  isSoundEnabled,
  playSound,
  setSoundEnabled as persistSoundEnabled,
} from "./lib/soundFx";
import {
  applyYusikAction,
  classifyDishForYusik,
  equipYusikAccessory,
  loadYusikState,
  saveYusikState,
} from "./lib/yusikPet";
import type { YusikAccessoryId, YusikState } from "./lib/yusikPet";
import { PANIC_DURATION_SECONDS, PANIC_EXPRESS_COMBO_IDS } from "./lib/panicMode";
import { SECRET_LOGO_TAPS_REQUIRED } from "./lib/secretMenu";
import type { ResolvedSecretRecipe } from "./lib/secretMenu";
import { decodeGroupShareParam, saveGroupRoom } from "./lib/groupOrder";
import type { GroupOrderRoom } from "./lib/groupOrder";
import type { VoiceParseResult } from "./lib/voiceBarista";
import {
  DEFENSE_EVENT_NAME,
  buildDemoClassroomOrderPayload,
  buildVipDemoBundle,
  consumePendingDefenseAction,
} from "./lib/defenseDemo";
import type { DemoActionPayload } from "./lib/defenseDemo";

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
    return Array.isArray(parsed)
      ? parsed.filter((x): x is string => typeof x === "string")
      : [];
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
  const [wowToast, setWowToast] = useState<string | null>(null);
  const lastStatusRef = useRef<Record<string, string>>({});
  const latestAlertIdRef = useRef<string | null>(null);
  const qrScrolledRef = useRef(false);
  const logoTapCountRef = useRef(0);
  const logoTapTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [qrSeatParam] = useState<string | null>(() => readSeatParamFromUrl());

  const [activeTab, setActiveTab] = useState<AppTab>(() =>
    qrSeatParam ? "seats" : "menu"
  );
  const [campusSubTab, setCampusSubTab] = useState<
    "locations" | "planner" | "scanner"
  >("locations");

  const [studentProfile, setStudentProfile] = useState<StudentProfile>(() =>
    loadStudentProfile()
  );
  const [loyaltyPoints, setLoyaltyPoints] = useState(0);
  const [loyaltyLoading, setLoyaltyLoading] = useState(false);
  const [pendingPromoCode, setPendingPromoCode] = useState<string | null>(null);

  const [seats, setSeats] = useState<DiningSeat[]>([]);
  const [selectedSeatId, setSelectedSeatId] = useState<string>(
    () => qrSeatParam ?? "T-01"
  );
  const [cartSeatId, setCartSeatId] = useState<string | null>(qrSeatParam);

  const [cart, setCart] = useState<CartEntry[]>(() => hydrateCart(MENU_ITEMS));
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [selectedDish, setSelectedDish] = useState<MenuItem | null>(null);
  const [isDrinkBuilderOpen, setIsDrinkBuilderOpen] = useState(false);
  const [isRouletteOpen, setIsRouletteOpen] = useState(false);
  const [isSwipeOpen, setIsSwipeOpen] = useState(false);
  const [isSecretMenuOpen, setIsSecretMenuOpen] = useState(false);
  const [isArcadeOpen, setIsArcadeOpen] = useState(false);
  const [isGiftCoffeeOpen, setIsGiftCoffeeOpen] = useState(false);
  const [isGroupOrderOpen, setIsGroupOrderOpen] = useState(false);
  const [isVoiceBaristaOpen, setIsVoiceBaristaOpen] = useState(false);
  const [isTasteBattleOpen, setIsTasteBattleOpen] = useState(false);
  const [checkoutPrefill, setCheckoutPrefill] =
    useState<CheckoutPrefill | null>(null);
  const [sharedGroupRoom, setSharedGroupRoom] = useState<GroupOrderRoom | null>(
    null
  );
  const groupParamLoadedRef = useRef(false);
  const [fortuneModalTarget, setFortuneModalTarget] = useState<
    { mode: "order"; order: Order } | { mode: "profile" } | null
  >(null);
  const [storyModalPayload, setStoryModalPayload] = useState<{
    order: Order;
    fortuneText?: string;
  } | null>(null);
  const [lastFortuneText, setLastFortuneText] = useState<string | undefined>(
    undefined
  );

  const [soundEnabled, setSoundEnabled] = useState<boolean>(() =>
    isSoundEnabled()
  );
  const [panicModeActive, setPanicModeActive] = useState(false);
  const [panicSecondsLeft, setPanicSecondsLeft] = useState(
    PANIC_DURATION_SECONDS
  );

  const [gamification, setGamification] = useState<GamificationState>(() =>
    applyGamificationEvent(loadGamificationState(), "visit")
  );
  const [yusikState, setYusikState] = useState<YusikState>(() =>
    loadYusikState()
  );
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

  useEffect(() => {
    saveCart(cart);
  }, [cart]);

  useEffect(() => {
    saveGamificationState(gamification);
  }, [gamification]);

  useEffect(() => {
    saveYusikState(yusikState);
  }, [yusikState]);

  useEffect(() => {
    if (!panicModeActive) return;
    const timer = setInterval(() => {
      setPanicSecondsLeft((prev) => (prev <= 1 ? PANIC_DURATION_SECONDS : prev - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [panicModeActive]);

  useEffect(() => {
    if (!wowToast) return;
    const timer = setTimeout(() => setWowToast(null), 3600);
    return () => clearTimeout(timer);
  }, [wowToast]);

  useEffect(() => {
    if (groupParamLoadedRef.current || menuItems.length === 0) return;
    try {
      const encoded = new URLSearchParams(window.location.search).get("group");
      if (!encoded) {
        groupParamLoadedRef.current = true;
        return;
      }
      const decoded = decodeGroupShareParam(encoded, menuItems);
      groupParamLoadedRef.current = true;
      if (decoded) {
        saveGroupRoom(decoded);
        setSharedGroupRoom(decoded);
        setIsGroupOrderOpen(true);
        const cleanUrl = new URL(window.location.href);
        cleanUrl.searchParams.delete("group");
        window.history.replaceState({}, "", cleanUrl.toString());
      }
    } catch {
      groupParamLoadedRef.current = true;
    }
  }, [menuItems]);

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
        addToCart(dish, it.quantity, opt, it.customDrink);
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
          const nextItems = data.items as MenuItem[];
          setMenuItems(nextItems);
          setCart((prev) => syncCartWithMenu(prev, nextItems));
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

  const fetchLoyalty = useCallback(async (phoneValue: string) => {
    const digits = phoneValue.replace(/\D/g, "");
    if (digits.length < 10) {
      setLoyaltyPoints(0);
      return;
    }
    setLoyaltyLoading(true);
    try {
      const res = await fetch(
        `/api/loyalty?phone=${encodeURIComponent(phoneValue)}`
      );
      if (res.ok) {
        const data = await res.json();
        setLoyaltyPoints(typeof data.points === "number" ? data.points : 0);
      }
    } catch {
      // ignore offline
    } finally {
      setLoyaltyLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchLoyalty(studentProfile.phone);
  }, [studentProfile.phone, fetchLoyalty]);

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
      setActiveTab("seats");
      window.scrollTo({ top: 0, behavior: "smooth" });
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
        const msg = t("Тапсырыс #{id} дайын — сөреден алыңыз!", {
          id: order.id,
        });
        setReadyToast(msg);
        playSound("ding");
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
      throw new Error(
        t(data.error || "") || t("Үстелді брондау мүмкін болмады.")
      );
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
      throw new Error(
        t(data.error || "") || t("Орын күйін жаңарту сәтсіз аяқталды.")
      );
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
      throw new Error(
        t(data.error || "") || t("Орынды сақтау мүмкін болмады.")
      );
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
      setActiveTab("menu");
      window.scrollTo({ top: 0, behavior: "smooth" });
    } else {
      setIsCartOpen(true);
    }
  }

  function addToCart(
    dish: MenuItem,
    quantity = 1,
    option?: MenuOption,
    customDrink?: CustomDrinkOrderData,
    silent = false
  ) {
    if (!silent) {
      playSound("pop");
      setYusikState((prev) =>
        applyYusikAction(prev, classifyDishForYusik(dish))
      );
    }
    const resolvedOption = option ?? getDefaultMenuOption(dish);
    const key = getCartEntryKey(dish.id, resolvedOption?.label, customDrink);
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
        (e) =>
          getCartEntryKey(e.dish.id, e.option?.label, e.customDrink) === key
      );
      if (existing) {
        return prev.map((e) =>
          getCartEntryKey(e.dish.id, e.option?.label, e.customDrink) === key
            ? { ...e, quantity: e.quantity + addQty }
            : e
        );
      }
      return [
        ...prev,
        {
          dish,
          quantity: addQty,
          option: resolvedOption,
          ...(customDrink ? { customDrink } : {}),
        },
      ];
    });
  }

  function updateCartQuantity(entryKey: string, delta: number) {
    setCart((prev) => {
      const target = prev.find(
        (e) =>
          getCartEntryKey(e.dish.id, e.option?.label, e.customDrink) === entryKey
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
          if (
            getCartEntryKey(e.dish.id, e.option?.label, e.customDrink) !==
            entryKey
          ) {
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
        (e) =>
          getCartEntryKey(e.dish.id, e.option?.label, e.customDrink) !== entryKey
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
    setPanicModeActive(false);
    playSound("fanfare");
    setYusikState((prev) => applyYusikAction(prev, "order_placed"));
    void fetchMenu(false);
    const loyaltyTarget = studentProfile.phone || order.phone;
    if (loyaltyTarget) {
      void fetchLoyalty(loyaltyTarget);
    }
    if (order.paymentMethod === "online" && order.paymentStatus !== "paid") {
      setKaspiModalOrder(order);
    }
    setActiveTab("orders");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function handleSaveProfile(next: StudentProfile) {
    const saved = saveStudentProfile(next);
    setStudentProfile(saved);
  }

  function handleMergeProfile(patch: Partial<StudentProfile>) {
    setStudentProfile((prev) => {
      const next: StudentProfile = {
        ...prev,
        name: patch.name?.trim() ? patch.name.trim() : prev.name,
        phone: patch.phone?.trim() ? patch.phone.trim() : prev.phone,
        group: patch.group?.trim() ? patch.group.trim() : prev.group,
        defaultAddress: patch.defaultAddress?.trim()
          ? patch.defaultAddress.trim()
          : prev.defaultAddress,
        telegramHandle: patch.telegramHandle?.trim()
          ? patch.telegramHandle.trim()
          : prev.telegramHandle,
        defaultServiceMode: patch.defaultServiceMode ?? prev.defaultServiceMode,
      };
      return saveStudentProfile(next);
    });
  }

  function handleClearProfile() {
    setStudentProfile(clearStudentProfile());
    setLoyaltyPoints(0);
  }

  function handleClearCart() {
    setCart([]);
  }

  function handleAddCustomDrink(
    dish: MenuItem,
    customDrink: CustomDrinkOrderData
  ) {
    addToCart(dish, 1, undefined, customDrink, true);
    playSound("pour");
    setYusikState((prev) => applyYusikAction(prev, "add_coffee"));
    setGamification((prev) => applyGamificationEvent(prev, "custom_drink"));
    setIsCartOpen(true);
  }

  function handleApplyRouletteWin(wonItems: MenuItem[]) {
    for (const item of wonItems) {
      addToCart(item, 1, undefined, undefined, true);
    }
    playSound("fanfare");
    setYusikState((prev) => applyYusikAction(prev, "roulette"));
    setGamification((prev) => applyGamificationEvent(prev, "roulette_spin"));
    setPendingPromoCode("LUCKY5");
    setIsCartOpen(true);
  }

  function handleApplySwipeMatch(matchedItems: MenuItem[]) {
    for (const item of matchedItems) {
      addToCart(item, 1, undefined, undefined, true);
    }
    playSound("fanfare");
    setYusikState((prev) => applyYusikAction(prev, "swipe_match"));
    setIsCartOpen(true);
  }

  function handleCheerCourier() {
    playSound("pet");
    setGamification((prev) => applyGamificationEvent(prev, "courier_cheer"));
  }

  function handleSelectFaculty(facultyId: FacultyId) {
    setGamification((prev) => ({ ...prev, facultyId }));
  }

  function handleApplyPromoFromProfile(code: string) {
    setPendingPromoCode(code);
    if (cart.length > 0) {
      setIsCartOpen(true);
    } else {
      openTabAndScroll("menu");
    }
  }

  function handleRateDish(dishId: string) {
    const dish = menuItems.find((m) => m.id === dishId);
    if (dish) setSelectedDish(dish);
  }

  function handleToggleSound() {
    const next = !soundEnabled;
    persistSoundEnabled(next);
    setSoundEnabled(next);
    if (next) {
      playSound("pop");
    }
  }

  function handleTogglePanicMode() {
    if (!panicModeActive) {
      setPanicSecondsLeft(PANIC_DURATION_SECONDS);
      setPanicModeActive(true);
      playSound("alarm");
      setYusikState((prev) => applyYusikAction(prev, "panic_on"));
    } else {
      setPanicModeActive(false);
    }
  }

  function handleTriggerPanicExpressCombo() {
    for (const dishId of PANIC_EXPRESS_COMBO_IDS) {
      const dish = menuItems.find((m) => m.id === dishId);
      if (dish) addToCart(dish, 1, undefined, undefined, true);
    }
    playSound("alarm");
    setIsCartOpen(true);
  }

  function handlePetYusik() {
    playSound("pet");
    setYusikState((prev) => applyYusikAction(prev, "pet"));
  }

  function handleArcadeWinPromo(code: string, _score: number) {
    setPendingPromoCode(code);
    setGamification((prev) => applyGamificationEvent(prev, "arcade_win"));
    setYusikState((prev) => applyYusikAction(prev, "arcade_win"));
    playSound("fanfare");
    setWowToast(
      t("🎮 Жеңіс! {code} (−7%) промокоды қолдануға дайын!", { code })
    );
    if (cart.length > 0) {
      setIsCartOpen(true);
    } else {
      openTabAndScroll("menu");
    }
  }

  function handleSendGiftToCheckout(dish: MenuItem, prefill: CheckoutPrefill) {
    addToCart(dish, 1, undefined, undefined, true);
    setCheckoutPrefill(prefill);
    setGamification((prev) => applyGamificationEvent(prev, "gift_sent"));
    setYusikState((prev) => applyYusikAction(prev, "gift_sent"));
    playSound("fanfare");
    setWowToast(t("🎁 Сыйлық себетке қосылды! Аудиторияға жіберіңіз."));
    setIsCartOpen(true);
  }

  function handleCheckoutGroupOrder(
    groupItems: Array<{ dish: MenuItem; quantity: number; option?: MenuOption }>,
    prefill: CheckoutPrefill
  ) {
    for (const entry of groupItems) {
      addToCart(entry.dish, entry.quantity, entry.option, undefined, true);
    }
    setCheckoutPrefill(prefill);
    setGamification((prev) => applyGamificationEvent(prev, "group_order"));
    setYusikState((prev) => applyYusikAction(prev, "group_order"));
    playSound("fanfare");
    setWowToast(t("👥 Топтық тапсырыс себетке біріктірілді!"));
    setIsCartOpen(true);
  }

  function handleApplyVoiceOrder(result: VoiceParseResult) {
    for (const it of result.items) {
      addToCart(it.dish, it.quantity, it.option, undefined, true);
    }
    setGamification((prev) => applyGamificationEvent(prev, "voice_order"));
    setYusikState((prev) => applyYusikAction(prev, "voice_order"));
    playSound("pop");
    if (result.classroom) {
      setCheckoutPrefill({
        serviceMode: "delivery",
        buildingId: result.classroom.buildingId,
        floor: result.classroom.floor,
        room: result.classroom.room,
        dropoffMode: result.classroom.dropoffMode,
        comment: t("🎙️ Дауыстық бариста арқылы тапсырыс"),
      });
      setIsCartOpen(true);
    } else {
      setWowToast(
        t("🎙️ Дауыстық тапсырыс себетке қосылды ({n} өнім)!", {
          n: result.items.length,
        })
      );
    }
  }

  function handleSelectBattleChampion(champion: MenuItem) {
    addToCart(champion, 1, undefined, undefined, true);
    setGamification((prev) => applyGamificationEvent(prev, "battle_win"));
    setYusikState((prev) => applyYusikAction(prev, "battle_win"));
    playSound("fanfare");
    setWowToast(
      t("🏆 «{name}» — Дәм шайқасының чемпионы себетке қосылды!", {
        name: t(champion.name),
      })
    );
  }

  function closeAllModals() {
    setIsCartOpen(false);
    setSelectedDish(null);
    setIsDrinkBuilderOpen(false);
    setIsRouletteOpen(false);
    setIsSwipeOpen(false);
    setIsSecretMenuOpen(false);
    setIsArcadeOpen(false);
    setIsGiftCoffeeOpen(false);
    setIsGroupOrderOpen(false);
    setIsVoiceBaristaOpen(false);
    setIsTasteBattleOpen(false);
    setFortuneModalTarget(null);
    setStoryModalPayload(null);
    setKaspiModalOrder(null);
  }

  const defenseActionRef = useRef<(action: DemoActionPayload) => void>(() => {});
  const pendingDefenseHandledRef = useRef(false);

  defenseActionRef.current = (action: DemoActionPayload) => {
    const scrollTarget = (target?: "top" | "wow" | "3d") => {
      window.setTimeout(() => {
        if (!target || target === "top") {
          window.scrollTo({ top: 0, behavior: "smooth" });
          return;
        }
        const id = target === "3d" ? "hall-3d-anchor" : "wow-strip-anchor";
        const el = document.getElementById(id);
        if (el) {
          el.scrollIntoView({ behavior: "smooth", block: "start" });
        } else {
          window.scrollTo({ top: 0, behavior: "smooth" });
        }
      }, 90);
    };

    const seedClassroomOrder = async (ensureOnly?: boolean) => {
      if (ensureOnly) {
        const existing = orders.find(
          (o) =>
            Boolean(o.classroomDelivery) &&
            o.status !== "delivered"
        );
        if (existing) {
          rememberOrder(existing.id);
          setActiveOrderId(existing.id);
          setActiveTab("orders");
          scrollTarget("top");
          return;
        }
      }
      try {
        const payload = buildDemoClassroomOrderPayload(menuItems);
        const res = await fetch("/api/orders", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        const data = (await res.json()) as { order?: Order };
        if (res.ok && data.order) {
          const created = data.order;
          rememberOrder(created.id);
          setOrders((prev) => [
            created,
            ...prev.filter((o) => o.id !== created.id),
          ]);
          setActiveOrderId(created.id);
          handleMergeProfile({
            name: payload.customerName,
            phone: payload.phone,
            defaultAddress: payload.address,
            telegramHandle: payload.telegramHandle,
            defaultServiceMode: "delivery",
          });
          setActiveTab("orders");
          scrollTarget("top");
          playSound("fanfare");
          setWowToast(
            t("⚡ 314-аудиторияға демо-тапсырыс #{id} құрылды!", {
              id: created.id,
            })
          );
        }
      } catch {
        setActiveTab("orders");
        scrollTarget("top");
      }
    };

    if (action.type === "navigate_tab") {
      closeAllModals();
      setActiveTab(action.tab);
      if (action.campusSubTab) setCampusSubTab(action.campusSubTab);
      scrollTarget(action.scrollTo);
      return;
    }

    if (action.type === "toggle_panic") {
      closeAllModals();
      setActiveTab("menu");
      handleTogglePanicMode();
      scrollTarget("top");
      return;
    }

    if (action.type === "seed_demo_order") {
      closeAllModals();
      void seedClassroomOrder(action.ensureOnly);
      return;
    }

    if (action.type === "boost_vip_profile") {
      closeAllModals();
      const bundle = buildVipDemoBundle();
      setStudentProfile(saveStudentProfile(bundle.profile));
      setGamification(saveGamificationState(bundle.gamification));
      setYusikState(saveYusikState(bundle.yusik));
      if (favorites.length < 2) {
        const favIds = menuItems.slice(0, 4).map((m) => m.id);
        setFavorites(favIds);
        writeStoredList("silo-favorites", favIds);
      }
      playSound("fanfare");
      setWowToast(t("🏆 VIP-профиль, 5 күн стрик және Юсик VIP режимі қосылды!"));
      if (action.openProfile) {
        setActiveTab("profile");
        scrollTarget("top");
      }
      return;
    }

    if (action.type === "open_modal") {
      closeAllModals();
      switch (action.modal) {
        case "voice":
          setIsVoiceBaristaOpen(true);
          break;
        case "drink_builder":
          setIsDrinkBuilderOpen(true);
          break;
        case "swipe":
          setIsSwipeOpen(true);
          break;
        case "roulette":
          setIsRouletteOpen(true);
          break;
        case "arcade":
          setIsArcadeOpen(true);
          break;
        case "gift":
          setIsGiftCoffeeOpen(true);
          break;
        case "group":
          setIsGroupOrderOpen(true);
          break;
        case "battle":
          setIsTasteBattleOpen(true);
          break;
        case "secret":
          setYusikState((prev) => applyYusikAction(prev, "secret_unlock"));
          setIsSecretMenuOpen(true);
          break;
        case "fortune": {
          const latest = orders[0];
          setFortuneModalTarget(
            latest ? { mode: "order", order: latest } : { mode: "profile" }
          );
          break;
        }
        case "story": {
          const latest = orders[0];
          if (latest) {
            setStoryModalPayload({
              order: latest,
              fortuneText: lastFortuneText,
            });
          } else {
            void seedClassroomOrder(true);
          }
          break;
        }
        case "kaspi": {
          const target =
            orders.find((o) => o.paymentMethod === "online") ?? orders[0];
          if (target) {
            setKaspiModalOrder(target);
          } else {
            void seedClassroomOrder(false);
          }
          break;
        }
        case "cart": {
          if (cart.length === 0) {
            const samsa = menuItems.find((m) => /самса/i.test(m.name));
            const latte = menuItems.find(
              (m) => m.venue === "URBO coffee" && /айс.*латте|латте/i.test(m.name)
            );
            if (samsa) addToCart(samsa, 2, undefined, undefined, true);
            if (latte) addToCart(latte, 1, undefined, undefined, true);
          }
          setIsCartOpen(true);
          break;
        }
      }
    }
  };

  useEffect(() => {
    const onDefenseEvent = (ev: Event) => {
      const custom = ev as CustomEvent<DemoActionPayload>;
      if (custom.detail) {
        defenseActionRef.current(custom.detail);
      }
    };
    window.addEventListener(DEFENSE_EVENT_NAME, onDefenseEvent);
    return () => window.removeEventListener(DEFENSE_EVENT_NAME, onDefenseEvent);
  }, []);

  useEffect(() => {
    if (pendingDefenseHandledRef.current || menuItems.length === 0) return;
    pendingDefenseHandledRef.current = true;
    const pending = consumePendingDefenseAction();
    if (pending) {
      window.setTimeout(() => defenseActionRef.current(pending), 120);
    }
  }, [menuItems]);

  function handleEquipYusikAccessory(id: YusikAccessoryId) {
    playSound("pop");
    setYusikState((prev) =>
      equipYusikAccessory(
        prev,
        id,
        gamificationSummary.xp,
        orders.filter((o) => myOrderIds.includes(o.id)).length
      )
    );
  }

  function handleLogoTap() {
    if (logoTapTimerRef.current) {
      clearTimeout(logoTapTimerRef.current);
    }
    logoTapCountRef.current += 1;
    const count = logoTapCountRef.current;

    if (count >= SECRET_LOGO_TAPS_REQUIRED) {
      logoTapCountRef.current = 0;
      playSound("fanfare");
      setYusikState((prev) => applyYusikAction(prev, "secret_unlock"));
      setIsSecretMenuOpen(true);
      return;
    }

    if (count >= 3) {
      const left = SECRET_LOGO_TAPS_REQUIRED - count;
      setWowToast(
        t("Құпия мәзірге тағы {n} рет басу қалды 👀", { n: left })
      );
    }

    logoTapTimerRef.current = setTimeout(() => {
      logoTapCountRef.current = 0;
    }, 4000);
  }

  function handleOrderSecretRecipe(resolved: ResolvedSecretRecipe) {
    for (const item of resolved.resolvedItems) {
      addToCart(item.dish, 1, undefined, item.customDrink, true);
    }
    if (resolved.recipe.promoCode) {
      setPendingPromoCode(resolved.recipe.promoCode);
    }
    setIsCartOpen(true);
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
        if (updated.status === "delivered") {
          const loyaltyTarget = studentProfile.phone || updated.phone;
          if (loyaltyTarget) {
            void fetchLoyalty(loyaltyTarget);
          }
        }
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
  const cartSubtotal = cart.reduce((sum, entry) => {
    const { price } = getEffectiveDishPrice(
      entry.dish,
      Date.now(),
      entry.option?.price
    );
    return sum + (price + (entry.customDrink?.extraPrice ?? 0)) * entry.quantity;
  }, 0);
  const cartCombo = calculateComboSavings(
    cart.map((e) => ({ dishId: e.dish.id, quantity: e.quantity }))
  );
  const cartTotal = Math.max(0, cartSubtotal - cartCombo.discount);
  const freeSeatsCount = seats.filter((s) => s.status === "free").length;
  const activeOrdersCount = orders.filter(
    (o) => myOrderIds.includes(o.id) && o.status !== "delivered"
  ).length;
  const gamificationSummary = useMemo(
    () =>
      computeGamificationSummary(
        gamification,
        orders.filter((o) => myOrderIds.includes(o.id)),
        favorites.length,
        menuItems
      ),
    [gamification, orders, myOrderIds, favorites.length, menuItems]
  );

  function openTabAndScroll(tab: AppTab) {
    setActiveTab(tab);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  const mobileTabs: ReadonlyArray<{
    id: AppTab;
    label: string;
    icon: typeof UtensilsCrossed;
    badge?: number;
  }> = [
    { id: "menu", label: t("Мәзір"), icon: UtensilsCrossed },
    { id: "seats", label: t("Үстелдер"), icon: Armchair, badge: freeSeatsCount },
    {
      id: "orders",
      label: t("Тапсырыс"),
      icon: ReceiptText,
      badge: activeOrdersCount > 0 ? activeOrdersCount : undefined,
    },
    { id: "campus", label: t("Кампус"), icon: Compass },
    {
      id: "profile",
      label: t("Профиль"),
      icon: User,
      badge: loyaltyPoints > 0 ? loyaltyPoints : undefined,
    },
  ];

  return (
    <div id="top" className="min-h-screen flex flex-col bg-[#FFFBF5] text-[#231815]">
      <Header
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        freeSeatsCount={freeSeatsCount}
        activeOrdersCount={activeOrdersCount}
        loyaltyPoints={loyaltyPoints}
        cartCount={cartCount}
        cartTotal={cartTotal}
        onOpenCart={() => setIsCartOpen(true)}
        soundEnabled={soundEnabled}
        onToggleSound={handleToggleSound}
        onLogoTap={handleLogoTap}
      />

      {/* Live Fresh-Bake Notification Toast */}
      {toastAlert && (
        <div className="fixed bottom-24 md:bottom-6 right-4 z-40 max-w-sm bg-[#231815] text-white border border-orange-400/40 rounded-3xl shadow-xl p-4 flex items-start gap-3">
          <BellRing className="w-5 h-5 text-[#FBBF24] shrink-0 mt-0.5" />
          <div className="flex-1 min-w-0">
            <p className="text-xs font-bold text-[#FBBF24]">
              {toastAlert.venue} {t("· Жаңа піскен партия")}
            </p>
            <p className="mt-1 text-xs text-stone-200 leading-relaxed">
              {t("Жаңа піскен өнім: {name} ({qty} дана) — {venue} сөресінде!", {
                name: t(toastAlert.dishName),
                qty: toastAlert.quantity,
                venue: toastAlert.venue,
              })}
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
          className="fixed bottom-24 md:bottom-6 left-4 z-40 max-w-sm bg-emerald-700 text-white rounded-2xl shadow-xl p-4 flex items-start gap-3"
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

      {wowToast && (
        <div
          role="status"
          className="fixed top-20 left-1/2 -translate-x-1/2 z-50 px-5 py-2.5 rounded-full bg-[#231815] text-amber-300 border border-amber-400/40 shadow-xl text-xs sm:text-sm font-bold whitespace-nowrap animate-fade-in"
        >
          {wowToast}
        </div>
      )}

      {/* App Shell Active Screen */}
      <main
        className={`flex-1 ${
          cartCount > 0 && !isCartOpen ? "pb-36 md:pb-24" : "pb-24 md:pb-12"
        }`}
      >
        {activeTab === "menu" && (
          <MenuSection
            items={menuItems}
            cart={cart}
            freshAlerts={freshAlerts}
            notificationsEnabled={notificationsEnabled}
            onToggleNotifications={() => void handleToggleNotifications()}
            favorites={favorites}
            onToggleFavorite={toggleFavorite}
            onAddToCart={(dish) => addToCart(dish, 1)}
            onUpdateCartQuantity={updateCartQuantity}
            onAddCombo={handleAddCombo}
            onSelectDish={(dish) => setSelectedDish(dish)}
            freeSeatsCount={freeSeatsCount}
            onOpenSeats={() => openTabAndScroll("seats")}
            onOpenPlanner={() => {
              setCampusSubTab("planner");
              openTabAndScroll("campus");
            }}
            selectedVenue={selectedMenuVenue}
            onVenueChange={setSelectedMenuVenue}
            profileAllergens={studentProfile.excludedAllergens}
            autoApplyProfileAllergens={studentProfile.autoApplyAllergens}
            studentName={studentProfile.name}
            loyaltyPoints={loyaltyPoints}
            onOpenProfile={() => openTabAndScroll("profile")}
            onOpenDrinkBuilder={() => setIsDrinkBuilderOpen(true)}
            onOpenRoulette={() => setIsRouletteOpen(true)}
            gamificationSummary={gamificationSummary}
            panicModeActive={panicModeActive}
            panicSecondsLeft={panicSecondsLeft}
            onTogglePanicMode={handleTogglePanicMode}
            onTriggerPanicExpressCombo={handleTriggerPanicExpressCombo}
            onOpenSwipeMenu={() => setIsSwipeOpen(true)}
            secretMenuUnlocked={yusikState.secretMenuUnlocked}
            onOpenSecretMenu={() => setIsSecretMenuOpen(true)}
            yusikState={yusikState}
            onOpenArcade={() => setIsArcadeOpen(true)}
            onOpenGiftCoffee={() => setIsGiftCoffeeOpen(true)}
            onOpenGroupOrder={() => setIsGroupOrderOpen(true)}
            onOpenVoiceBarista={() => setIsVoiceBaristaOpen(true)}
            onOpenTasteBattle={() => setIsTasteBattleOpen(true)}
          />
        )}

        {activeTab === "seats" && (
          <SeatBookingSection
            seats={seats}
            orders={orders}
            selectedSeatId={selectedSeatId}
            qrSeatId={
              qrSeatParam && seats.some((s) => s.id === qrSeatParam)
                ? qrSeatParam
                : null
            }
            defaultBookedBy={studentProfile.name}
            defaultGroupOrPhone={studentProfile.group || studentProfile.phone}
            onSaveProfileHint={(bookedName, contactOrGroup) => {
              const trimmedContact = contactOrGroup.trim();
              const digitsCount = trimmedContact.replace(/\D/g, "").length;
              handleMergeProfile({
                name: bookedName,
                ...(trimmedContact
                  ? digitsCount >= 10
                    ? { phone: trimmedContact }
                    : { group: trimmedContact }
                  : {}),
              });
            }}
            onSelectSeat={(id) => setSelectedSeatId(id)}
            onBookSeat={handleBookSeat}
            onLeaveSeat={handleLeaveSeat}
            onStaySeat={handleStaySeat}
            onOrderToSeat={handleOrderToSeat}
          />
        )}

        {activeTab === "orders" && (
          <DeliveryTracker
            orders={orders}
            activeOrderId={activeOrderId}
            onSelectOrder={(id) => setActiveOrderId(id)}
            onAdvanceOrder={handleAdvanceOrder}
            onLookupOrder={handleLookupOrder}
            myOrderIds={myOrderIds}
            onReorder={handleReorder}
            onOpenKaspiQr={(o) => setKaspiModalOrder(o)}
            onRateDish={handleRateDish}
            onGoToMenu={() => openTabAndScroll("menu")}
            onCheerCourier={handleCheerCourier}
            onOpenFortuneCookie={(order) =>
              setFortuneModalTarget({ mode: "order", order })
            }
            onOpenStoryReceipt={(order) =>
              setStoryModalPayload({ order, fortuneText: lastFortuneText })
            }
            onOpenArcade={() => setIsArcadeOpen(true)}
          />
        )}

        {activeTab === "campus" && (
          <div className="bg-[#FFFBF5]">
            <div className="bg-white/95 border-b border-orange-200/70">
              <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 py-3 flex items-center gap-2 overflow-x-auto no-scrollbar">
                {(
                  [
                    { id: "locations", label: t("Кампус нүктелері"), icon: Compass },
                    { id: "planner", label: t("Ақылды таңдау"), icon: Wand2 },
                    { id: "scanner", label: t("Фото-сканер"), icon: Camera },
                  ] as const
                ).map((sub) => {
                  const Icon = sub.icon;
                  const active = campusSubTab === sub.id;
                  return (
                    <button
                      key={sub.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setCampusSubTab(sub.id)}
                      className={`inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs sm:text-sm font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        active
                          ? "bg-[#F05A28] text-white shadow-sm"
                          : "bg-[#FFF6EC] text-stone-700 hover:text-[#231815] border border-orange-200/70"
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                      <span>{sub.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {campusSubTab === "locations" && (
              <CampusDiningSection
                freeSeats={freeSeatsCount}
                totalSeats={seats.length}
                onOpenVenueMenu={(venue) => {
                  setSelectedMenuVenue(venue);
                  openTabAndScroll("menu");
                }}
                onOpenSeatBooking={() => openTabAndScroll("seats")}
              />
            )}

            {campusSubTab === "planner" && (
              <MealPlanner onAddMealPlan={handleAddMealPlan} />
            )}

            {campusSubTab === "scanner" && (
              <DishScanner
                menuItems={menuItems}
                onAddToCart={(dish) => addToCart(dish, 1)}
                onSelectDish={(dish) => setSelectedDish(dish)}
              />
            )}
          </div>
        )}

        {activeTab === "profile" && (
          <StudentProfileSection
            profile={studentProfile}
            onSaveProfile={handleSaveProfile}
            onClearProfile={handleClearProfile}
            loyaltyPoints={loyaltyPoints}
            loyaltyLoading={loyaltyLoading}
            onRefreshLoyalty={() => void fetchLoyalty(studentProfile.phone)}
            orders={orders}
            myOrderIds={myOrderIds}
            favorites={favorites}
            menuItems={menuItems}
            seats={seats}
            cartCount={cartCount}
            activePromoCode={pendingPromoCode}
            notificationsEnabled={notificationsEnabled}
            onToggleNotifications={() => void handleToggleNotifications()}
            onToggleFavorite={toggleFavorite}
            onAddToCart={(dish) => addToCart(dish, 1)}
            onSelectDish={(dish) => setSelectedDish(dish)}
            onReorder={handleReorder}
            onInspectOrder={(orderId) => {
              setActiveOrderId(orderId);
              openTabAndScroll("orders");
            }}
            onApplyPromoCode={handleApplyPromoFromProfile}
            onGoToMenu={() => openTabAndScroll("menu")}
            onGoToSeats={() => openTabAndScroll("seats")}
            gamificationSummary={gamificationSummary}
            onSelectFaculty={handleSelectFaculty}
            yusikState={yusikState}
            onPetYusik={handlePetYusik}
            onEquipYusikAccessory={handleEquipYusikAccessory}
            onOpenFortuneCookie={() => setFortuneModalTarget({ mode: "profile" })}
            onOpenSecretMenu={
              yusikState.secretMenuUnlocked
                ? () => setIsSecretMenuOpen(true)
                : undefined
            }
          />
        )}
      </main>

      {/* Compact Foodcourt Footer */}
      <footer
        className={`border-t border-orange-200/70 bg-white ${
          cartCount > 0 && !isCartOpen ? "pb-36 md:pb-24" : "pb-20 md:pb-4"
        }`}
      >
        <div
          id="hours"
          className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 pt-6 pb-2 grid grid-cols-1 sm:grid-cols-2 gap-6"
        >
          <div>
            <h3 className="font-display text-sm font-bold text-[#231815]">
              {t("Жұмыс уақыты")}
            </h3>
            <p className="mt-2">
              <OpenBadge />
            </p>
          </div>
          <HoursTable />
        </div>

        <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 py-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-stone-500 border-t border-orange-100 mt-4">
          <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2.5">
            <img
              src={resolveAssetUrl("/assets/aistudio/i_7ab7c0b3.webp")}
              alt="Yessenov University"
              className="h-6 w-auto object-contain"
            />
            <span aria-hidden="true">·</span>
            <span>{t("32-ші шағын аудан, 1, Ақтау · 4 нүкте: CANTEEN · URBO · YoGood · WeDrink")}</span>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2">
            <button
              type="button"
              onClick={() => openTabAndScroll("menu")}
              className="hover:text-[#F05A28] transition-colors cursor-pointer"
            >
              {t("Мәзір")}
            </button>
            <button
              type="button"
              onClick={() => openTabAndScroll("seats")}
              className="hover:text-[#F05A28] transition-colors cursor-pointer"
            >
              {t("Үстелдер")}
            </button>
            <button
              type="button"
              onClick={() => openTabAndScroll("campus")}
              className="hover:text-[#F05A28] transition-colors cursor-pointer"
            >
              {t("Кампус нүктелері")}
            </button>
            <button
              type="button"
              onClick={() => openTabAndScroll("profile")}
              className="hover:text-[#F05A28] transition-colors cursor-pointer"
            >
              {t("Профиль")}
            </button>
            <button
              type="button"
              onClick={() => {
                if (yusikState.secretMenuUnlocked) {
                  setIsSecretMenuOpen(true);
                } else {
                  setWowToast(t("Логотипті 5 рет жылдам басып көріңіз 👀"));
                }
              }}
              className="hover:text-[#F05A28] transition-colors cursor-pointer whitespace-nowrap"
            >
              {yusikState.secretMenuUnlocked
                ? t("🔑 Құпия мәзір")
                : t("Құпия мәзір бар ма?")}
            </button>
            <a
              href="#/board"
              className="hover:text-[#F05A28] transition-colors whitespace-nowrap"
            >
              {t("Тапсырыс таблосы")}
            </a>
            <a
              href="#/kitchen"
              className="hover:text-[#F05A28] transition-colors whitespace-nowrap"
            >
              {t("Ас үй экраны")}
            </a>
            <a
              href="#/courier"
              className="hover:text-[#F05A28] transition-colors whitespace-nowrap"
            >
              {t("Курьер панелі")}
            </a>
            <a
              href="#/admin"
              className="hover:text-[#F05A28] transition-colors whitespace-nowrap"
            >
              {t("Қызметкерлерге")}
            </a>
          </div>
        </div>
      </footer>

      {/* Desktop Yusik Floating Companion */}
      <YusikFloatingCompanion
        yusik={yusikState}
        panicModeActive={panicModeActive}
        onPet={handlePetYusik}
        onOpenProfile={() => openTabAndScroll("profile")}
      />

      {/* Floating Cart Pill Bar */}
      {cartCount > 0 && !isCartOpen && (
        <div className="fixed inset-x-3 bottom-[74px] md:bottom-6 z-30 flex justify-center pointer-events-none">
          <button
            type="button"
            onClick={() => setIsCartOpen(true)}
            className="pointer-events-auto w-full max-w-md btn-juicy text-white rounded-full px-5 py-3 flex items-center justify-between gap-3 cursor-pointer"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="inline-flex items-center justify-center w-7 h-7 rounded-full bg-white/20 font-mono tabular-nums text-xs font-extrabold shrink-0">
                {cartCount}
              </span>
              <div className="text-left min-w-0">
                <p className="text-xs sm:text-sm font-bold leading-tight truncate">
                  {t("Себетке өту")}
                </p>
                {cartCombo.discount > 0 && (
                  <p className="text-[11px] text-amber-100 font-mono tabular-nums truncate">
                    {t("Комбо −{n} ₸", {
                      n: cartCombo.discount.toLocaleString("ru-RU"),
                    })}
                  </p>
                )}
              </div>
            </div>
            <span className="font-mono tabular-nums text-sm sm:text-base font-extrabold shrink-0">
              {cartTotal.toLocaleString("ru-RU")} ₸ →
            </span>
          </button>
        </div>
      )}

      {/* Mobile Bottom Tab Navigation */}
      <nav
        aria-label={t("Негізгі бөлімдер")}
        className="md:hidden fixed inset-x-0 bottom-0 z-40 bg-[#FFFBF5]/95 backdrop-blur-md border-t border-orange-200/70 pb-[env(safe-area-inset-bottom)]"
      >
        <div className="grid grid-cols-5 h-16">
          {mobileTabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                aria-current={active ? "page" : undefined}
                onClick={() => openTabAndScroll(tab.id)}
                className={`relative flex flex-col items-center justify-center gap-1 min-w-0 px-0.5 text-[10px] font-bold transition-colors cursor-pointer ${
                  active ? "text-[#F05A28]" : "text-stone-500 hover:text-[#231815]"
                }`}
              >
                <div className="relative">
                  <Icon className="w-5 h-5" strokeWidth={active ? 2.2 : 1.75} />
                  {tab.badge !== undefined && (
                    <span className="absolute -top-1.5 -right-2.5 px-1 min-w-[16px] h-4 rounded-full bg-[#F05A28] text-white text-[9px] font-mono font-bold flex items-center justify-center">
                      {tab.badge}
                    </span>
                  )}
                </div>
                <span className="leading-tight truncate max-w-full">
                  {tab.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      <DishDetailModal
        key={selectedDish?.id ?? "closed"}
        dish={
          selectedDish
            ? menuItems.find((m) => m.id === selectedDish.id) ?? selectedDish
            : null
        }
        defaultAuthor={studentProfile.name}
        onClose={() => setSelectedDish(null)}
        onAddToCart={(dish, qty, opt) => addToCart(dish, qty, opt)}
        onReviewPosted={() => void fetchMenu(false)}
      />

      <CartDrawer
        isOpen={isCartOpen}
        items={cart}
        menuItems={menuItems}
        seats={seats}
        initialSeatId={cartSeatId}
        profile={studentProfile}
        initialPromoCode={pendingPromoCode}
        checkoutPrefill={checkoutPrefill}
        panicModeActive={panicModeActive}
        onConsumeInitialPromo={() => setPendingPromoCode(null)}
        onConsumeCheckoutPrefill={() => setCheckoutPrefill(null)}
        onClose={() => setIsCartOpen(false)}
        onUpdateQuantity={updateCartQuantity}
        onRemoveItem={removeCartItem}
        onQuickAddDish={(dish) => addToCart(dish, 1)}
        onClearCart={handleClearCart}
        onSaveProfileFromCheckout={handleMergeProfile}
        onOpenProfile={() => openTabAndScroll("profile")}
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

      <DrinkBuilderModal
        isOpen={isDrinkBuilderOpen}
        menuItems={menuItems}
        onClose={() => setIsDrinkBuilderOpen(false)}
        onAddCustomDrink={handleAddCustomDrink}
      />

      <BreakRouletteModal
        isOpen={isRouletteOpen}
        menuItems={menuItems}
        excludedAllergens={studentProfile.excludedAllergens}
        onClose={() => setIsRouletteOpen(false)}
        onApplyRouletteWin={handleApplyRouletteWin}
      />

      <SwipeMenuModal
        isOpen={isSwipeOpen}
        menuItems={menuItems}
        excludedAllergens={studentProfile.excludedAllergens}
        onClose={() => setIsSwipeOpen(false)}
        onApplySwipeMatch={handleApplySwipeMatch}
        onPlaySound={playSound}
      />

      <FortuneCookieModal
        isOpen={fortuneModalTarget !== null}
        seed={
          fortuneModalTarget?.mode === "order"
            ? fortuneModalTarget.order.id
            : studentProfile.name || "yessenov-student"
        }
        order={
          fortuneModalTarget?.mode === "order"
            ? fortuneModalTarget.order
            : null
        }
        menuItems={menuItems}
        onClose={() => setFortuneModalTarget(null)}
        onApplyPromo={(code) => {
          setPendingPromoCode(code);
          if (cart.length > 0) {
            setIsCartOpen(true);
          } else {
            openTabAndScroll("menu");
          }
        }}
        onCracked={(fortuneText) => {
          setLastFortuneText(fortuneText);
          setYusikState((prev) => applyYusikAction(prev, "cookie_cracked"));
        }}
        onOpenStoryReceipt={(order, fortuneText) => {
          setStoryModalPayload({ order, fortuneText });
        }}
        onPlaySound={playSound}
      />

      <StoryReceiptModal
        isOpen={storyModalPayload !== null}
        order={storyModalPayload?.order ?? null}
        studentName={studentProfile.name}
        facultyName={
          gamificationSummary.leaderboard.find((f) => f.isUserFaculty)?.name
        }
        rankLabel={`Lv.${gamificationSummary.rank.level} · ${t(gamificationSummary.rank.title)}`}
        fortuneText={storyModalPayload?.fortuneText}
        yusikMoodLabel={yusikState.lastSpeech}
        onClose={() => setStoryModalPayload(null)}
        onPlaySound={playSound}
      />

      <SecretMenuModal
        isOpen={isSecretMenuOpen}
        menuItems={menuItems}
        onClose={() => setIsSecretMenuOpen(false)}
        onOrderSecretRecipe={handleOrderSecretRecipe}
        onPlaySound={playSound}
      />

      <YusikArcadeModal
        isOpen={isArcadeOpen}
        onClose={() => setIsArcadeOpen(false)}
        onWinPromo={handleArcadeWinPromo}
        onPlaySound={playSound}
      />

      <GiftCoffeeModal
        isOpen={isGiftCoffeeOpen}
        menuItems={menuItems}
        defaultSenderName={studentProfile.name}
        defaultAddress={studentProfile.defaultAddress}
        onClose={() => setIsGiftCoffeeOpen(false)}
        onSendGiftToCheckout={handleSendGiftToCheckout}
        onPlaySound={playSound}
      />

      <GroupOrderModal
        isOpen={isGroupOrderOpen}
        menuItems={menuItems}
        studentName={studentProfile.name}
        defaultAddress={studentProfile.defaultAddress}
        initialRoom={sharedGroupRoom}
        onClose={() => setIsGroupOrderOpen(false)}
        onCheckoutGroupOrder={handleCheckoutGroupOrder}
        onPlaySound={playSound}
      />

      <VoiceBaristaModal
        isOpen={isVoiceBaristaOpen}
        menuItems={menuItems}
        onClose={() => setIsVoiceBaristaOpen(false)}
        onApplyVoiceOrder={handleApplyVoiceOrder}
        onPlaySound={playSound}
      />

      <TasteBattleModal
        isOpen={isTasteBattleOpen}
        menuItems={menuItems}
        excludedAllergens={studentProfile.excludedAllergens}
        onClose={() => setIsTasteBattleOpen(false)}
        onSelectChampion={handleSelectBattleChampion}
        onPlaySound={playSound}
      />
    </div>
  );
}
