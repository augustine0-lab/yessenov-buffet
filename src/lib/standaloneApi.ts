import { getCampusLocationsWithStatus } from "../data/campus";
import { isValidBreakSlot } from "../data/hours";
import {
  ALLERGEN_FILTER_RULES,
  CATEGORIES,
  DELIVERY_STEPS,
  FREE_DELIVERY_THRESHOLD,
  LOYALTY_EARN_RATE,
  LOYALTY_MAX_SHARE,
  MENU_ITEMS,
  STANDARD_DELIVERY_FEE,
  STUDENT_COMBOS,
  VENUES,
  VENUE_CANTEEN_IMAGE,
  calculateComboSavings,
  getDefaultMenuOption,
  getEffectiveDishPrice,
} from "../data/menu";
import {
  estimateClassroomDeliveryMinutes,
  formatClassroomAddress,
  generateHandoffCode,
  getClassroomDeliveryFee,
  getDropoffOption,
  validateClassroomDeliveryInput,
} from "../data/classrooms";
import type { ClassroomDeliveryInfo } from "../data/classrooms";
import { calculateCustomDrinkSpec } from "../data/drinkBuilder";
import type { CustomDrinkOrderData } from "../data/drinkBuilder";
import type {
  AllergenKey,
  BoardOrderEntry,
  DeliveryStatus,
  DiningSeat,
  DishAnalysisResult,
  FreshBatchAlert,
  KaspiQrInfo,
  MealGoal,
  MealPlanItem,
  MealPlanResponse,
  MealPlanSuggestion,
  MenuItem,
  MenuOption,
  Order,
  OrderItem,
  PromoCode,
  Review,
  ServiceMode,
  TelegramLogEntry,
  VenueName,
} from "../data/menu";
import type {
  LiveEventsHandlers,
  LiveMenuEventPayload,
  LiveOrderEventPayload,
} from "./sse";

export const STANDALONE_STORAGE_KEY = "yessenov-buffet-standalone-v1";
const BROADCAST_CHANNEL_NAME = "yessenov-buffet-live";
const ADMIN_TOKEN_TTL_MS = 8 * 60 * 60 * 1000;
const STATUS_SEQUENCE: ReadonlyArray<DeliveryStatus> = [
  "received",
  "preparing",
  "packing",
  "delivering",
  "delivered",
];
const HERO_IMAGE_FALLBACK =
  "/assets/aistudio/WhatsApp_Image_2026-11-25_at_09.46.06__3__e9ef166d.jpeg";
const VENUE_VALUES: ReadonlyArray<string> = VENUES.filter(
  (v) => v !== "Барлығы"
);
const CATEGORY_VALUES: ReadonlyArray<string> = CATEGORIES.filter(
  (c) => c !== "Барлығы"
);

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface StandaloneRequest {
  method: string;
  pathname: string;
  searchParams: URLSearchParams;
  headers: Record<string, string>;
  body: unknown;
}

export interface StandaloneResponse {
  status: number;
  body: unknown;
}

export type StandaloneLiveEvent =
  | { type: "seats"; reason: string; seats: DiningSeat[] }
  | { type: "menu"; payload: LiveMenuEventPayload }
  | { type: "order"; payload: LiveOrderEventPayload };

export interface StandaloneHandlerOptions {
  scheduleTimers?: boolean;
  onEvent?: (event: StandaloneLiveEvent) => void;
}

interface PushSubscriptionRecord {
  endpoint: string;
  p256dh: string | null;
  auth: string | null;
  topics: string[];
  createdAt: string;
}

interface StandaloneState {
  menu: MenuItem[];
  deletedMenuIds: string[];
  freshAlerts: FreshBatchAlert[];
  seats: DiningSeat[];
  orders: Order[];
  reviews: Review[];
  promos: PromoCode[];
  loyalty: Record<string, number>;
  adminSessions: Record<string, number>;
  pushSubscriptions: PushSubscriptionRecord[];
  telegramLogs: TelegramLogEntry[];
  orderCounter: number;
  batchCounter: number;
}

const SEED_PROMOS: PromoCode[] = [
  { code: "STUDENT10", percent: 10, amount: null, minTotal: 0, active: true },
  { code: "WELCOME", percent: null, amount: 300, minTotal: 1500, active: true },
  { code: "LUCKY5", percent: 5, amount: null, minTotal: 0, active: true },
  { code: "YUSIK7", percent: 7, amount: null, minTotal: 0, active: true },
];

export function isStandaloneMode(): boolean {
  return (
    (import.meta as unknown as { env?: { VITE_STANDALONE?: string } }).env
      ?.VITE_STANDALONE === "true"
  );
}

function formatTime(date: Date): string {
  return date.toLocaleTimeString("kk-KZ", {
    hour: "2-digit",
    minute: "2-digit",
  });
}

function phoneKey(phone: string): string {
  return phone.replace(/\D/g, "").slice(-10);
}

function maskPhone(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  if (digits.length < 7) return "***";
  return `+${digits.slice(0, 1)} ${digits.slice(1, 4)} *** ** ${digits.slice(-2)}`;
}

function publicOrder(order: Order): Order {
  return { ...order, phone: maskPhone(order.phone) };
}

function calcPromoDiscount(promo: PromoCode, subtotal: number): number {
  if (!promo.active || subtotal < promo.minTotal) return 0;
  const raw =
    promo.percent !== null
      ? Math.round((subtotal * promo.percent) / 100)
      : promo.amount ?? 0;
  return Math.min(subtotal, Math.max(0, raw));
}

function randomHex(byteCount: number): string {
  if (
    typeof crypto !== "undefined" &&
    typeof crypto.getRandomValues === "function"
  ) {
    const bytes = new Uint8Array(byteCount);
    crypto.getRandomValues(bytes);
    return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  }
  let out = "";
  for (let i = 0; i < byteCount * 2; i++) {
    out += Math.floor(Math.random() * 16).toString(16);
  }
  return out;
}

function buildSeedMenuItems(nowMs: number): {
  items: MenuItem[];
  alerts: FreshBatchAlert[];
  nextBatchCounter: number;
} {
  let batchCounter = 105;
  const items: MenuItem[] = MENU_ITEMS.map((item) => {
    const preparedMs = nowMs - item.preparedMinutesAgo * 60 * 1000;
    const expiresMs = preparedMs + item.shelfLifeMinutes * 60 * 1000;
    return {
      ...item,
      ingredients: [...item.ingredients],
      allergens: [...item.allergens],
      nutrition: { ...item.nutrition },
      visualKeywords: [...item.visualKeywords],
      ...(item.options
        ? { options: item.options.map((o) => ({ ...o })) }
        : {}),
      preparedAt: new Date(preparedMs).toISOString(),
      expiresAt: new Date(expiresMs).toISOString(),
      batchCode: item.isMadeToOrder ? "LIVE" : `B-${batchCounter++}`,
      stockCount: item.isMadeToOrder ? 99 : 14,
    };
  });

  const alerts: FreshBatchAlert[] = [];
  const croissant = items.find((i) => i.id === "canteen-croissant");
  const samsa = items.find((i) => i.id === "canteen-samsa");

  if (croissant) {
    alerts.push({
      id: "alert-1",
      dishId: croissant.id,
      dishName: croissant.name,
      venue: croissant.venue,
      announcedAt:
        croissant.preparedAt || new Date(nowMs - 12 * 60000).toISOString(),
      message: `Жаңа піскен партия: ${croissant.name} (${croissant.stockCount} дана) — CANTEEN сөресінде!`,
      quantity: croissant.stockCount || 14,
    });
  }
  if (samsa) {
    alerts.push({
      id: "alert-2",
      dishId: samsa.id,
      dishName: samsa.name,
      venue: samsa.venue,
      announcedAt:
        samsa.preparedAt || new Date(nowMs - 18 * 60000).toISOString(),
      message: `Жаңа ғана пештен шықты: ${samsa.name} — микротолқында жылыту қолжетімді.`,
      quantity: samsa.stockCount || 14,
    });
  }

  return { items, alerts, nextBatchCounter: batchCounter };
}

function buildSeedSeats(nowMs: number): DiningSeat[] {
  return [
    {
      id: "T-01",
      label: "Үстел №01",
      zone: "URBO диван аймағы",
      capacity: 2,
      maxMinutes: 45,
      status: "free",
      bookedBy: null,
      groupOrPhone: null,
      guests: 0,
      durationMinutes: 0,
      bookedAt: null,
      expiresAt: null,
      leavingReleaseAt: null,
      sensorState: "empty",
    },
    {
      id: "T-02",
      label: "Үстел №02",
      zone: "URBO диван аймағы",
      capacity: 4,
      maxMinutes: 45,
      status: "occupied",
      bookedBy: "Айбек Төлегенов",
      groupOrPhone: "ИС-23-1",
      guests: 2,
      durationMinutes: 30,
      bookedAt: new Date(nowMs - 12 * 60 * 1000).toISOString(),
      expiresAt: new Date(nowMs + 18 * 60 * 1000).toISOString(),
      leavingReleaseAt: null,
      sensorState: "seated",
    },
    {
      id: "T-03",
      label: "Үстел №03",
      zone: "URBO диван аймағы",
      capacity: 4,
      maxMinutes: 45,
      status: "free",
      bookedBy: null,
      groupOrPhone: null,
      guests: 0,
      durationMinutes: 0,
      bookedAt: null,
      expiresAt: null,
      leavingReleaseAt: null,
      sensorState: "empty",
    },
    {
      id: "T-04",
      label: "Үстел №04",
      zone: "Атриум балюстрадасы",
      capacity: 4,
      maxMinutes: 45,
      status: "free",
      bookedBy: null,
      groupOrPhone: null,
      guests: 0,
      durationMinutes: 0,
      bookedAt: null,
      expiresAt: null,
      leavingReleaseAt: null,
      sensorState: "empty",
    },
    {
      id: "T-05",
      label: "Үстел №05",
      zone: "Атриум балюстрадасы",
      capacity: 4,
      maxMinutes: 45,
      status: "occupied",
      bookedBy: "Мәдина Сапарова",
      groupOrPhone: "НД-22-2",
      guests: 3,
      durationMinutes: 45,
      bookedAt: new Date(nowMs - 28 * 60 * 1000).toISOString(),
      expiresAt: new Date(nowMs + 17 * 60 * 1000).toISOString(),
      leavingReleaseAt: null,
      sensorState: "seated",
    },
    {
      id: "T-06",
      label: "Үстел №06",
      zone: "Атриум балюстрадасы",
      capacity: 4,
      maxMinutes: 45,
      status: "free",
      bookedBy: null,
      groupOrPhone: null,
      guests: 0,
      durationMinutes: 0,
      bookedAt: null,
      expiresAt: null,
      leavingReleaseAt: null,
      sensorState: "empty",
    },
    {
      id: "T-07",
      label: "Бар №07",
      zone: "Терезе & микротолқын",
      capacity: 2,
      maxMinutes: 25,
      status: "free",
      bookedBy: null,
      groupOrPhone: null,
      guests: 0,
      durationMinutes: 0,
      bookedAt: null,
      expiresAt: null,
      leavingReleaseAt: null,
      sensorState: "empty",
    },
    {
      id: "T-08",
      label: "Бар №08",
      zone: "Терезе & микротолқын",
      capacity: 2,
      maxMinutes: 25,
      status: "free",
      bookedBy: null,
      groupOrPhone: null,
      guests: 0,
      durationMinutes: 0,
      bookedAt: null,
      expiresAt: null,
      leavingReleaseAt: null,
      sensorState: "empty",
    },
    {
      id: "T-09",
      label: "Үстел №09",
      zone: "Терезе & микротолқын",
      capacity: 4,
      maxMinutes: 45,
      status: "free",
      bookedBy: null,
      groupOrPhone: null,
      guests: 0,
      durationMinutes: 0,
      bookedAt: null,
      expiresAt: null,
      leavingReleaseAt: null,
      sensorState: "empty",
    },
    {
      id: "T-10",
      label: "Үстел №10",
      zone: "YoGood аймағы",
      capacity: 2,
      maxMinutes: 25,
      status: "occupied",
      bookedBy: "Ерасыл Мәйтжан",
      groupOrPhone: "ВТ-24-1",
      guests: 1,
      durationMinutes: 20,
      bookedAt: new Date(nowMs - 14 * 60 * 1000).toISOString(),
      expiresAt: new Date(nowMs + 6 * 60 * 1000).toISOString(),
      leavingReleaseAt: null,
      sensorState: "seated",
    },
    {
      id: "T-11",
      label: "Үстел №11",
      zone: "YoGood аймағы",
      capacity: 2,
      maxMinutes: 25,
      status: "free",
      bookedBy: null,
      groupOrPhone: null,
      guests: 0,
      durationMinutes: 0,
      bookedAt: null,
      expiresAt: null,
      leavingReleaseAt: null,
      sensorState: "empty",
    },
    {
      id: "T-12",
      label: "Үстел №12",
      zone: "YoGood аймағы",
      capacity: 4,
      maxMinutes: 30,
      status: "free",
      bookedBy: null,
      groupOrPhone: null,
      guests: 0,
      durationMinutes: 0,
      bookedAt: null,
      expiresAt: null,
      leavingReleaseAt: null,
      sensorState: "empty",
    },
  ];
}

function buildSeedInitialOrder(nowMs: number): Order {
  const created = new Date(nowMs - 10 * 60 * 1000);
  const preparingAt = new Date(nowMs - 7 * 60 * 1000);
  const packingAt = new Date(nowMs - 3 * 60 * 1000);
  const deliveringAt = new Date(nowMs - 1 * 60 * 1000);

  return {
    id: "YU-1042",
    customerName: "Айгерім Нұрланова",
    phone: "+7 701 555 24 19",
    address: "Yessenov University, 2-қабат · Атриум балюстрадасы · Үстел №05",
    serviceMode: "dine_in",
    paymentMethod: "online",
    comment: "Самсаны микротолқында сәл жылытып беріңіз",
    items: [
      {
        dishId: "canteen-samsa",
        name: "Сиыр етімен самса",
        price: 450,
        quantity: 2,
        image: "/src/assets/images/canteen_samsa_pastry_1795582286061.jpg",
      },
      {
        dishId: "urbo-cappuccino",
        name: "URBO Капучино (0.3 л)",
        price: 1190,
        quantity: 1,
        image: "/assets/menu/urbo/urbo_cappuccino.jpg",
      },
    ],
    subtotal: 2090,
    deliveryFee: 0,
    total: 2090,
    status: "delivering",
    courierName: "2-қабат CANTEEN & URBO қызметі",
    courierPhone: "+7 (7292) 78-87-88",
    estimatedMinutes: 3,
    createdAt: created.toISOString(),
    updatedAt: deliveringAt.toISOString(),
    timeline: [
      {
        status: "received",
        timestamp: formatTime(created),
        note: "Тапсырыс жүйеде тіркелді",
      },
      {
        status: "preparing",
        timestamp: formatTime(preparingAt),
        note: "URBO кофе дайындалды, самса оралды",
      },
      {
        status: "packing",
        timestamp: formatTime(packingAt),
        note: "Сөреде дайын тұр",
      },
      {
        status: "delivering",
        timestamp: formatTime(deliveringAt),
        note: "Үстел №05-ке апарылуда",
      },
    ],
  };
}

function buildInitialState(nowMs: number = Date.now()): StandaloneState {
  const seed = buildSeedMenuItems(nowMs);
  return {
    menu: seed.items,
    deletedMenuIds: [],
    freshAlerts: seed.alerts,
    seats: buildSeedSeats(nowMs),
    orders: [buildSeedInitialOrder(nowMs)],
    reviews: [],
    promos: SEED_PROMOS.map((p) => ({ ...p })),
    loyalty: {},
    adminSessions: {},
    pushSubscriptions: [],
    telegramLogs: [],
    orderCounter: 1043,
    batchCounter: seed.nextBatchCounter,
  };
}

function createMemoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem(key: string) {
      return map.get(key) ?? null;
    },
    setItem(key: string, value: string) {
      map.set(key, value);
    },
    removeItem(key: string) {
      map.delete(key);
    },
  };
}

function getDefaultStorage(): StorageLike {
  if (typeof window !== "undefined") {
    try {
      const testKey = "__yessenov_test__";
      window.localStorage.setItem(testKey, "1");
      window.localStorage.removeItem(testKey);
      return window.localStorage;
    } catch {
      // Fallback when storage is blocked
    }
  }
  return createMemoryStorage();
}

function applyMenuFields(
  item: MenuItem,
  body: Record<string, unknown>
): string | null {
  if (body.name !== undefined) {
    if (typeof body.name !== "string" || body.name.trim().length < 2) {
      return "Атауы кемінде 2 таңба болуы керек.";
    }
    item.name = body.name.trim().slice(0, 120);
  }
  if (body.description !== undefined) {
    if (typeof body.description !== "string") return "Сипаттама қате.";
    item.description = body.description.trim().slice(0, 600);
  }
  if (body.price !== undefined) {
    const price = Number(body.price);
    if (!Number.isFinite(price) || price < 0 || price > 100000) {
      return "Баға 0-ден 100 000 ₸-ге дейін болуы керек.";
    }
    item.price = Math.round(price);
  }
  if (body.weight !== undefined && typeof body.weight === "string") {
    item.weight = body.weight.trim().slice(0, 40);
  }
  if (body.venue !== undefined) {
    if (!VENUE_VALUES.includes(String(body.venue))) return "Бөлім қате.";
    item.venue = body.venue as MenuItem["venue"];
  }
  if (body.category !== undefined) {
    if (!CATEGORY_VALUES.includes(String(body.category))) return "Санат қате.";
    item.category = body.category as MenuItem["category"];
  }
  if (body.dailyDiscountPercent !== undefined) {
    const n = Number(body.dailyDiscountPercent);
    if (!Number.isFinite(n) || n < 0 || n > 50) {
      return "Күн жеңілдігі 0–50% аралығында болуы керек.";
    }
    item.dailyDiscountPercent = Math.round(n);
  }
  if (body.available !== undefined) item.available = Boolean(body.available);
  if (body.canMicrowave !== undefined) {
    item.canMicrowave = Boolean(body.canMicrowave);
  }
  if (body.isMadeToOrder !== undefined) {
    item.isMadeToOrder = Boolean(body.isMadeToOrder);
  }
  if (body.stockCount !== undefined) {
    const n = Number(body.stockCount);
    if (!Number.isFinite(n) || n < 0 || n > 999) return "Қалдық саны қате.";
    item.stockCount = Math.round(n);
  }
  if (body.shelfLifeMinutes !== undefined) {
    const n = Number(body.shelfLifeMinutes);
    if (!Number.isFinite(n) || n < 5 || n > 24 * 60) {
      return "Жарамдылық мерзімі қате.";
    }
    item.shelfLifeMinutes = Math.round(n);
  }
  if (body.calories !== undefined) {
    const n = Number(body.calories);
    if (!Number.isFinite(n) || n < 0 || n > 5000) return "Калория қате.";
    item.nutrition = { ...item.nutrition, calories: Math.round(n) };
  }
  if (
    body.image !== undefined &&
    typeof body.image === "string" &&
    body.image.trim()
  ) {
    const img = body.image.trim();
    if (!/^(\/|https?:\/\/)/.test(img)) return "Сурет сілтемесі қате.";
    item.image = img.slice(0, 500);
  }
  return null;
}

export function createStandaloneHandler(
  storage: StorageLike = getDefaultStorage(),
  options: StandaloneHandlerOptions = {}
) {
  const startedAtMs = Date.now();
  const scheduleTimers = options.scheduleTimers !== false;
  let memoryFallbackState: StandaloneState | null = null;

  function loadState(): StandaloneState {
    const nowMs = Date.now();
    try {
      const raw = storage.getItem(STANDALONE_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<StandaloneState>;
        const base = buildInitialState(nowMs);
        const deletedSet = new Set(
          Array.isArray(parsed.deletedMenuIds) ? parsed.deletedMenuIds : []
        );
        const existingMenu = Array.isArray(parsed.menu)
          ? parsed.menu
          : base.menu;
        const seedById = new Map(base.menu.map((m) => [m.id, m]));
        let changed = false;
        const migratedMenu = existingMenu.map((item) => {
          const seedItem = seedById.get(item.id);
          if (
            item.image === VENUE_CANTEEN_IMAGE &&
            seedItem &&
            seedItem.image !== VENUE_CANTEEN_IMAGE
          ) {
            changed = true;
            return { ...item, image: seedItem.image };
          }
          return item;
        });
        const existingIds = new Set(migratedMenu.map((m) => m.id));
        const mergedMenu = [...migratedMenu];
        let seedBatchCounter = Number.isFinite(Number(parsed.batchCounter))
          ? Number(parsed.batchCounter)
          : base.batchCounter;

        for (const seedItem of base.menu) {
          if (!existingIds.has(seedItem.id) && !deletedSet.has(seedItem.id)) {
            changed = true;
            mergedMenu.push({
              ...seedItem,
              batchCode: seedItem.isMadeToOrder
                ? "LIVE"
                : `B-${seedBatchCounter++}`,
            });
          }
        }

        let mergedPromos = base.promos;
        if (Array.isArray(parsed.promos)) {
          const existingCodes = new Set(
            parsed.promos
              .filter(
                (promo): promo is PromoCode =>
                  Boolean(promo) && typeof promo.code === "string"
              )
              .map((promo) => promo.code.toUpperCase())
          );
          const missingPromos = SEED_PROMOS.filter(
            (seed) => !existingCodes.has(seed.code.toUpperCase())
          );
          if (missingPromos.length === 0) {
            mergedPromos = parsed.promos;
          } else {
            changed = true;
            mergedPromos = [...parsed.promos, ...missingPromos];
          }
        }

        const state: StandaloneState = {
          menu: mergedMenu,
          deletedMenuIds: Array.from(deletedSet),
          freshAlerts: Array.isArray(parsed.freshAlerts)
            ? parsed.freshAlerts
            : base.freshAlerts,
          seats: Array.isArray(parsed.seats) ? parsed.seats : base.seats,
          orders: Array.isArray(parsed.orders) ? parsed.orders : base.orders,
          reviews: Array.isArray(parsed.reviews) ? parsed.reviews : [],
          promos: mergedPromos,
          loyalty:
            parsed.loyalty && typeof parsed.loyalty === "object"
              ? parsed.loyalty
              : {},
          adminSessions:
            parsed.adminSessions && typeof parsed.adminSessions === "object"
              ? parsed.adminSessions
              : {},
          pushSubscriptions: Array.isArray(parsed.pushSubscriptions)
            ? parsed.pushSubscriptions
            : [],
          telegramLogs: Array.isArray(parsed.telegramLogs)
            ? parsed.telegramLogs
            : [],
          orderCounter: Number.isFinite(Number(parsed.orderCounter))
            ? Number(parsed.orderCounter)
            : 1043,
          batchCounter: seedBatchCounter,
        };
        memoryFallbackState = state;
        if (changed) {
          saveState(state);
        }
        return state;
      }
    } catch {
      if (memoryFallbackState) return memoryFallbackState;
    }

    const fresh = buildInitialState(nowMs);
    saveState(fresh);
    return fresh;
  }

  function saveState(state: StandaloneState): void {
    memoryFallbackState = state;
    try {
      storage.setItem(STANDALONE_STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore quota / storage-disabled errors cleanly
    }
  }

  function emit(event: StandaloneLiveEvent): void {
    options.onEvent?.(event);
  }

  function resetSeatToFree(seat: DiningSeat): void {
    seat.status = "free";
    seat.bookedBy = null;
    seat.groupOrPhone = null;
    seat.guests = 0;
    seat.durationMinutes = 0;
    seat.bookedAt = null;
    seat.expiresAt = null;
    seat.leavingReleaseAt = null;
    seat.sensorState = "empty";
  }

  function sweepExpiredSeats(state: StandaloneState): boolean {
    const now = Date.now();
    let changed = false;
    for (const seat of state.seats) {
      const expired =
        seat.status !== "free" &&
        seat.expiresAt !== null &&
        new Date(seat.expiresAt).getTime() <= now;
      const departedTimeout =
        seat.status === "leaving" &&
        seat.leavingReleaseAt !== null &&
        new Date(seat.leavingReleaseAt).getTime() <= now;

      if (expired || departedTimeout) {
        resetSeatToFree(seat);
        changed = true;
      }
    }
    return changed;
  }

  function getOrderVenues(state: StandaloneState, order: Order): VenueName[] {
    const menuById = new Map(state.menu.map((m) => [m.id, m.venue]));
    const seen = new Set<VenueName>();
    for (const item of order.items) {
      const venue = menuById.get(item.dishId);
      if (venue) seen.add(venue);
    }
    return seen.size > 0 ? Array.from(seen) : ["CANTEEN"];
  }

  function toBoardOrder(
    state: StandaloneState,
    order: Order
  ): BoardOrderEntry {
    return {
      id: order.id,
      status: order.status as BoardOrderEntry["status"],
      serviceMode: order.serviceMode,
      ...(order.pickupSlot ? { pickupSlot: order.pickupSlot } : {}),
      venues: getOrderVenues(state, order),
      updatedAt: order.updatedAt || order.createdAt,
    };
  }

  function emitOrderEvent(state: StandaloneState, order: Order): void {
    emit({
      type: "order",
      payload: {
        id: order.id,
        status: order.status,
        serviceMode: order.serviceMode,
        ...(order.pickupSlot ? { pickupSlot: order.pickupSlot } : {}),
        venues: getOrderVenues(state, order),
        updatedAt: order.updatedAt || order.createdAt,
      },
    });
  }

  function emitMenuEvent(reason: string, alert?: FreshBatchAlert): void {
    emit({
      type: "menu",
      payload: { reason, ...(alert ? { alert } : {}) },
    });
  }

  function emitSeatsEvent(state: StandaloneState, reason: string): void {
    emit({
      type: "seats",
      reason,
      seats: state.seats.map((s) => ({ ...s })),
    });
  }

  function getRating(
    state: StandaloneState,
    dishId: string
  ): { avg: number; count: number } | undefined {
    const matching = state.reviews.filter((r) => r.dishId === dishId);
    if (matching.length === 0) return undefined;
    const sum = matching.reduce((acc, r) => acc + r.rating, 0);
    return {
      avg: Math.round((sum / matching.length) * 10) / 10,
      count: matching.length,
    };
  }

  function advanceOrderInMemory(state: StandaloneState, order: Order): boolean {
    const currentIdx = STATUS_SEQUENCE.indexOf(order.status);
    if (currentIdx === -1 || currentIdx >= STATUS_SEQUENCE.length - 1) {
      return false;
    }
    const nextStatus = STATUS_SEQUENCE[currentIdx + 1];
    if (!nextStatus) return false;
    const stepMeta = DELIVERY_STEPS.find((s) => s.key === nextStatus);
    const etaByStatus: Record<DeliveryStatus, number> = {
      received: 12,
      preparing: 8,
      packing: 4,
      delivering: 2,
      delivered: 0,
    };

    order.status = nextStatus;
    order.estimatedMinutes = etaByStatus[nextStatus];
    order.updatedAt = new Date().toISOString();

    if (nextStatus === "delivered") {
      if (order.paymentStatus !== "paid") {
        order.paymentStatus = "paid";
        order.paidAt = order.updatedAt;
      }
      if (order.pointsEarned === undefined) {
        const earned = Math.floor(order.total * LOYALTY_EARN_RATE);
        order.pointsEarned = earned;
        const key = phoneKey(order.phone);
        if (key.length >= 7 && earned > 0) {
          state.loyalty[key] = (state.loyalty[key] ?? 0) + earned;
        }
      }
    }

    order.timeline.push({
      status: nextStatus,
      timestamp: formatTime(new Date()),
      note: stepMeta ? stepMeta.title : nextStatus,
    });
    return true;
  }

  function addTelegramLog(
    state: StandaloneState,
    eventType: string,
    target: string,
    message: string
  ): TelegramLogEntry {
    const entry: TelegramLogEntry = {
      id: `tg-${Date.now().toString(36)}-${randomHex(2)}`,
      eventType,
      target: target === "staff" ? "staff-demo" : target,
      status: "demo",
      message,
      createdAt: new Date().toISOString(),
    };
    state.telegramLogs = [entry, ...state.telegramLogs].slice(0, 50);
    return entry;
  }

  function isValidAdminRequest(
    state: StandaloneState,
    headers: Record<string, string>
  ): { valid: boolean; pruned: boolean; token: string } {
    const authHeader =
      headers.authorization ?? headers.Authorization ?? "";
    const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : "";
    const now = Date.now();
    let pruned = false;
    for (const [k, exp] of Object.entries(state.adminSessions)) {
      if (exp < now) {
        delete state.adminSessions[k];
        pruned = true;
      }
    }
    if (!token) return { valid: false, pruned, token: "" };
    const exp = state.adminSessions[token];
    if (exp === undefined || exp < now) {
      return { valid: false, pruned, token };
    }
    return { valid: true, pruned, token };
  }

  function jsonResponse(status: number, body: unknown): StandaloneResponse {
    return { status, body };
  }

  function generateSmartMealPlans(
    state: StandaloneState,
    rawBody: Record<string, unknown>
  ): StandaloneResponse {
    const {
      budget,
      goal,
      excludeAllergens,
      venue,
      maxCalories,
      note,
      lang,
    } = rawBody;

    const numericBudget = Number(budget);
    if (
      !Number.isFinite(numericBudget) ||
      numericBudget < 250 ||
      numericBudget > 20000
    ) {
      return jsonResponse(400, {
        error: "Бюджет 250–20 000 ₸ аралығында болуы керек.",
      });
    }

    const validGoals: MealGoal[] = [
      "filling",
      "protein",
      "light",
      "coffee_break",
      "sweet",
    ];
    const validGoal: MealGoal = validGoals.includes(goal as MealGoal)
      ? (goal as MealGoal)
      : "filling";
    const uiLang: "kk" | "ru" = lang === "ru" ? "ru" : "kk";
    const excludeKeys: AllergenKey[] = Array.isArray(excludeAllergens)
      ? excludeAllergens.filter((k): k is AllergenKey =>
          ALLERGEN_FILTER_RULES.some((r) => r.key === k)
        )
      : [];
    const venueFilter =
      venue === "CANTEEN" ||
      venue === "URBO coffee" ||
      venue === "YoGood" ||
      venue === "WeDrink"
        ? (venue as VenueName)
        : null;
    const calorieCap =
      maxCalories !== undefined &&
      maxCalories !== null &&
      maxCalories !== "" &&
      Number.isFinite(Number(maxCalories)) &&
      Number(maxCalories) > 0
        ? Math.round(Number(maxCalories))
        : null;
    const noteText =
      typeof note === "string" ? note.trim().toLowerCase() : "";

    const nowMs = Date.now();
    const availableItems = state.menu.filter((item) => {
      if (item.available === false) return false;
      if (
        !item.isMadeToOrder &&
        typeof item.stockCount === "number" &&
        item.stockCount <= 0
      ) {
        return false;
      }
      if (venueFilter && item.venue !== venueFilter) return false;
      for (const key of excludeKeys) {
        const rule = ALLERGEN_FILTER_RULES.find((r) => r.key === key);
        if (rule && item.allergens.some((a) => rule.pattern.test(a))) {
          return false;
        }
      }
      return true;
    });

    if (availableItems.length === 0) {
      return jsonResponse(200, {
        source: "smart",
        suggestions: [],
      } satisfies MealPlanResponse);
    }

    const availableById = new Map(availableItems.map((i) => [i.id, i]));

    function buildSuggestion(
      id: string,
      title: string,
      rationale: string,
      rawItems: Array<{
        dishId: string;
        optionLabel?: string;
        quantity: number;
      }>
    ): MealPlanSuggestion | null {
      if (!Array.isArray(rawItems) || rawItems.length === 0) return null;
      const mergedQty = new Map<string, number>();
      const planItems: MealPlanItem[] = [];
      let basePrice = 0;
      const nutrition = { calories: 0, protein: 0, fat: 0, carbs: 0 };

      for (const raw of rawItems) {
        const dish = availableById.get(raw.dishId);
        const qty = Number(raw.quantity) || 1;
        if (!dish || !Number.isInteger(qty) || qty < 1 || qty > 5) return null;

        const nextDishTotal = (mergedQty.get(dish.id) ?? 0) + qty;
        if (
          !dish.isMadeToOrder &&
          typeof dish.stockCount === "number" &&
          nextDishTotal > dish.stockCount
        ) {
          return null;
        }
        mergedQty.set(dish.id, nextDishTotal);

        const opt =
          (raw.optionLabel
            ? dish.options?.find((o) => o.label === raw.optionLabel)
            : undefined) ?? getDefaultMenuOption(dish);
        const unitPrice = getEffectiveDishPrice(dish, nowMs, opt?.price).price;

        basePrice += unitPrice * qty;
        nutrition.calories += dish.nutrition.calories * qty;
        nutrition.protein += dish.nutrition.protein * qty;
        nutrition.fat += dish.nutrition.fat * qty;
        nutrition.carbs += dish.nutrition.carbs * qty;

        planItems.push({
          dishId: dish.id,
          name: dish.name,
          venue: dish.venue,
          ...(opt ? { optionLabel: opt.label } : {}),
          price: unitPrice,
          quantity: qty,
          image: dish.image,
          calories: dish.nutrition.calories,
        });
      }

      const { discount: comboDiscount, appliedCombos } =
        calculateComboSavings(planItems);
      const totalPrice = Math.max(0, basePrice - comboDiscount);
      if (totalPrice > numericBudget) return null;
      if (calorieCap !== null && nutrition.calories > calorieCap) return null;

      return {
        id,
        title,
        rationale,
        items: planItems,
        basePrice,
        comboDiscount,
        totalPrice,
        nutrition,
        appliedCombos,
      };
    }

    function isDrinkItem(item: MenuItem): boolean {
      return (
        item.id === "canteen-cold-drinks" ||
        item.id === "canteen-askhana-americano" ||
        (item.venue === "WeDrink" &&
          item.category !== "WeDrink Балмұздақ & Сандэ") ||
        item.category.includes("Кофе") ||
        item.category.includes("шай") ||
        item.category.includes("Смузи")
      );
    }

    function isSweetItem(item: MenuItem): boolean {
      return (
        item.venue === "YoGood" ||
        item.category === "WeDrink Балмұздақ & Сандэ" ||
        item.id === "canteen-croissant" ||
        item.id === "canteen-snacks" ||
        item.category.includes("Милкшейк")
      );
    }

    function isCoffeeBreakItem(item: MenuItem): boolean {
      return (
        item.venue === "URBO coffee" ||
        item.id === "canteen-askhana-americano" ||
        item.id === "canteen-croissant" ||
        item.category.includes("шай")
      );
    }

    function scoreDish(item: MenuItem, price: number): number {
      let score = 0;
      const n = item.nutrition;
      if (validGoal === "filling") {
        score =
          n.calories * 0.55 + n.protein * 9 + (isDrinkItem(item) ? 10 : 65);
      } else if (validGoal === "protein") {
        score = n.protein * 26 - n.carbs * 0.4 + (n.calories <= 600 ? 30 : 0);
      } else if (validGoal === "light") {
        score = n.protein * 8 - n.calories * 0.3 + (n.calories <= 350 ? 60 : 0);
      } else if (validGoal === "coffee_break") {
        score =
          (isCoffeeBreakItem(item) ? 140 : 20) +
          (item.id === "canteen-croissant" || item.id === "canteen-samsa"
            ? 50
            : 0);
      } else if (validGoal === "sweet") {
        score = (isSweetItem(item) ? 150 : 10) + n.protein * 4;
      }

      if (noteText) {
        const hay = `${item.name} ${item.description} ${item.venue}`.toLowerCase();
        for (const word of noteText.split(/\s+/)) {
          if (word.length >= 3 && hay.includes(word)) score += 90;
        }
      }
      score -= price * 0.02;
      return score;
    }

    function scorePlan(plan: MealPlanSuggestion): number {
      let s = 0;
      const n = plan.nutrition;
      if (validGoal === "filling") {
        s = n.calories * 0.45 + n.protein * 8;
      } else if (validGoal === "protein") {
        s = n.protein * 28 - n.fat * 1.5;
      } else if (validGoal === "light") {
        s = 400 - n.calories * 0.45 + n.protein * 10;
      } else if (validGoal === "coffee_break") {
        s = plan.items.reduce((acc, it) => {
          const item = availableById.get(it.dishId);
          return acc + (item && isCoffeeBreakItem(item) ? 120 : 20);
        }, 0);
      } else if (validGoal === "sweet") {
        s = plan.items.reduce((acc, it) => {
          const item = availableById.get(it.dishId);
          return acc + (item && isSweetItem(item) ? 120 : 10);
        }, 0);
      }

      const venuesCount = new Set(plan.items.map((i) => i.venue)).size;
      const hasDrink = plan.items.some((i) => {
        const item = availableById.get(i.dishId);
        return item ? isDrinkItem(item) : false;
      });
      const hasFood = plan.items.some((i) => {
        const item = availableById.get(i.dishId);
        return item ? !isDrinkItem(item) : false;
      });
      if (hasDrink && hasFood) s += 95;
      if (venuesCount > 1) s += 35;
      s += plan.comboDiscount * 0.8;
      s += (plan.totalPrice / Math.max(numericBudget, 1)) * 45;
      if (noteText) {
        const hay = plan.items
          .map((i) => availableById.get(i.dishId))
          .filter((d): d is MenuItem => Boolean(d))
          .map((d) => `${d.name} ${d.description} ${d.venue}`)
          .join(" ")
          .toLowerCase();
        for (const word of noteText.split(/\s+/)) {
          if (word.length >= 3 && hay.includes(word)) s += 110;
        }
      }
      return s;
    }

    const candidates: MealPlanSuggestion[] = [];
    const seenSigs = new Set<string>();

    const pushCandidate = (plan: MealPlanSuggestion | null) => {
      if (!plan) return;
      const sig = plan.items
        .map((i) => `${i.dishId}:${i.optionLabel ?? ""}:${i.quantity}`)
        .sort()
        .join("|");
      if (seenSigs.has(sig)) return;
      seenSigs.add(sig);
      candidates.push(plan);
    };

    const comboRuNames: Record<string, string> = {
      "combo-morning": "Комбо «Утренняя бодрость»",
      "combo-break": "Комбо «Большая перемена»",
      "combo-budget": "Комбо «Студенческий эконом»",
      "combo-sweet": "Комбо «Сладкий перерыв»",
    };

    for (const combo of STUDENT_COMBOS) {
      const title =
        uiLang === "ru"
          ? comboRuNames[combo.id] || combo.name
          : `Комбо «${combo.name}»`;
      const rationale =
        uiLang === "ru"
          ? `Готовое студенческое комбо со скидкой −${combo.discount} ₸.`
          : `Дайын студенттік комбо (−${combo.discount} ₸ үнемдеу).`;
      pushCandidate(
        buildSuggestion(`plan-${combo.id}`, title, rationale, combo.items)
      );
    }

    interface DishPick {
      item: MenuItem;
      optionLabel?: string;
      price: number;
      score: number;
      isDrink: boolean;
    }

    const picks: DishPick[] = [];
    for (const item of availableItems) {
      const rawOpts: MenuOption[] = [];
      const defOpt = getDefaultMenuOption(item);
      if (defOpt) rawOpts.push(defOpt);
      const minOpt =
        item.options && item.options.length > 0
          ? [...item.options].sort((a, b) => a.price - b.price)[0]
          : undefined;
      if (minOpt && !rawOpts.some((x) => x.label === minOpt.label)) {
        rawOpts.push(minOpt);
      }
      const opts: Array<MenuOption | undefined> =
        rawOpts.length > 0 ? rawOpts : [undefined];

      for (const opt of opts) {
        const price = getEffectiveDishPrice(item, nowMs, opt?.price).price;
        if (price > numericBudget) continue;
        if (calorieCap !== null && item.nutrition.calories > calorieCap) {
          continue;
        }
        picks.push({
          item,
          optionLabel: opt?.label,
          price,
          score: scoreDish(item, price),
          isDrink: isDrinkItem(item),
        });
      }
    }

    const topFoods = picks
      .filter((p) => !p.isDrink)
      .sort((a, b) => b.score - a.score)
      .slice(0, 10);
    const topDrinks = picks
      .filter((p) => p.isDrink)
      .sort((a, b) => b.score - a.score)
      .slice(0, 10);
    const topAll = [...picks]
      .sort((a, b) => b.score - a.score)
      .slice(0, 10);

    let counter = 1;
    const makeSummaryRationale = (
      hasCombo: boolean,
      itemsCount: number
    ): string => {
      if (uiLang === "ru") {
        return hasCombo
          ? `Набор из ${itemsCount} поз. с автоматической комбо-скидкой под ваш запрос.`
          : `Сбалансированный набор из ${itemsCount} поз. в пределах бюджета ${numericBudget.toLocaleString("ru-RU")} ₸.`;
      }
      return hasCombo
        ? `Комбо-жеңілдігі бар ${itemsCount} өнімнен тұратын тиімді жиынтық.`
        : `${numericBudget.toLocaleString("ru-RU")} ₸ бюджетіне сай ${itemsCount} өнімдік теңгерімді таңдау.`;
    };

    const pairTitle = (idx: number) => {
      if (uiLang === "ru") {
        return idx === 1
          ? "Оптимальный набор по бюджету"
          : `Вариант #${idx} на перерыв`;
      }
      return idx === 1
        ? "Бюджетке сай оңтайлы жиынтық"
        : `Үзіліске #${idx}-нұсқа`;
    };

    for (const f of topFoods) {
      for (const d of topDrinks) {
        if (f.item.id === d.item.id) continue;
        const comboCheck = calculateComboSavings([
          { dishId: f.item.id, quantity: 1 },
          { dishId: d.item.id, quantity: 1 },
        ]);
        const idx = counter++;
        const plan = buildSuggestion(
          `smart-${idx}`,
          pairTitle(idx),
          makeSummaryRationale(comboCheck.discount > 0, 2),
          [
            {
              dishId: f.item.id,
              ...(f.optionLabel ? { optionLabel: f.optionLabel } : {}),
              quantity: 1,
            },
            {
              dishId: d.item.id,
              ...(d.optionLabel ? { optionLabel: d.optionLabel } : {}),
              quantity: 1,
            },
          ]
        );
        pushCandidate(plan);
      }
    }

    for (const p of topAll.slice(0, 5)) {
      const title =
        uiLang === "ru"
          ? "Лёгкий перекус в бюджет"
          : "Бюджетке шақ жеңіл таңдау";
      const rationale =
        uiLang === "ru"
          ? "Оптимальная позиция по вашим параметрам и бюджету."
          : "Талаптарыңыз бен бюджетке сай ең тиімді өнім.";
      pushCandidate(
        buildSuggestion(`single-${counter++}`, title, rationale, [
          {
            dishId: p.item.id,
            ...(p.optionLabel ? { optionLabel: p.optionLabel } : {}),
            quantity: 1,
          },
        ])
      );
    }

    if (
      numericBudget >= 1400 &&
      topFoods.length >= 2 &&
      topDrinks.length >= 1
    ) {
      for (let i = 0; i < Math.min(3, topFoods.length); i++) {
        for (let j = i + 1; j < Math.min(4, topFoods.length); j++) {
          const f1 = topFoods[i];
          const f2 = topFoods[j];
          const d = topDrinks[0];
          if (!f1 || !f2 || !d || f1.item.id === f2.item.id) continue;
          const title =
            uiLang === "ru"
              ? "Сытный сет на большую перемену"
              : "Үлкен үзіліске толық сет";
          const rationale =
            uiLang === "ru"
              ? "Два блюда и напиток в рамках заданного бюджета."
              : "Көрсетілген бюджет аясында екі тағам мен сусын.";
          pushCandidate(
            buildSuggestion(`triple-${counter++}`, title, rationale, [
              {
                dishId: f1.item.id,
                ...(f1.optionLabel ? { optionLabel: f1.optionLabel } : {}),
                quantity: 1,
              },
              {
                dishId: f2.item.id,
                ...(f2.optionLabel ? { optionLabel: f2.optionLabel } : {}),
                quantity: 1,
              },
              {
                dishId: d.item.id,
                ...(d.optionLabel ? { optionLabel: d.optionLabel } : {}),
                quantity: 1,
              },
            ])
          );
        }
      }
    }

    candidates.sort((a, b) => scorePlan(b) - scorePlan(a));

    const chosen: MealPlanSuggestion[] = [];
    const dishSets = new Set<string>();
    for (const cand of candidates) {
      const key = cand.items
        .map((i) => i.dishId)
        .sort()
        .join("+");
      if (dishSets.has(key)) continue;
      dishSets.add(key);
      chosen.push(cand);
      if (chosen.length >= 3) break;
    }

    return jsonResponse(200, {
      source: "smart",
      suggestions: chosen,
    } satisfies MealPlanResponse);
  }

  function sweepAndSaveIfNeeded(): boolean {
    const state = loadState();
    const changed = sweepExpiredSeats(state);
    if (changed) {
      saveState(state);
      emitSeatsEvent(state, "expire");
    }
    return changed;
  }

  async function handle(req: StandaloneRequest): Promise<StandaloneResponse> {
    const method = req.method.toUpperCase();
    const pathname = req.pathname;
    const bodyObj =
      req.body && typeof req.body === "object" && !Array.isArray(req.body)
        ? (req.body as Record<string, unknown>)
        : {};
    const state = loadState();

    // GET /api/health
    if (method === "GET" && pathname === "/api/health") {
      return jsonResponse(200, {
        ok: true,
        db: "localStorage",
        mode: "standalone",
        uptimeSec: Math.round((Date.now() - startedAtMs) / 1000),
      });
    }

    // GET /api/campus
    if (method === "GET" && pathname === "/api/campus") {
      const swept = sweepExpiredSeats(state);
      if (swept) saveState(state);
      const freeSeats = state.seats.filter((s) => s.status === "free").length;
      const floor2Count = state.menu.filter(
        (m) => m.venue !== "WeDrink"
      ).length;
      const wedrinkCount = state.menu.filter(
        (m) => m.venue === "WeDrink"
      ).length;
      const locations = getCampusLocationsWithStatus().map((loc) => {
        if (loc.id === "floor2-buffet") {
          return {
            ...loc,
            freeSeats,
            totalSeats: state.seats.length,
            menuItemsCount: floor2Count,
          };
        }
        if (loc.id === "wedrink") {
          return {
            ...loc,
            menuItemsCount: wedrinkCount,
          };
        }
        return loc;
      });
      return jsonResponse(200, { locations });
    }

    // GET /api/menu
    if (method === "GET" && pathname === "/api/menu") {
      const items = state.menu.map((item) => ({
        ...item,
        rating: getRating(state, item.id),
      }));
      const freshAlerts = [...state.freshAlerts]
        .sort((a, b) => b.announcedAt.localeCompare(a.announcedAt))
        .slice(0, 6);
      return jsonResponse(200, { items, freshAlerts });
    }

    // POST /api/menu/:id/fresh-batch
    const freshBatchMatch = /^\/api\/menu\/([^/]+)\/fresh-batch$/.exec(
      pathname
    );
    if (method === "POST" && freshBatchMatch?.[1]) {
      const auth = isValidAdminRequest(state, req.headers);
      if (auth.pruned) saveState(state);
      if (!auth.valid) {
        return jsonResponse(401, {
          error: "Әкімші құқығы қажет. Қайта кіріңіз.",
        });
      }
      const dishId = decodeURIComponent(freshBatchMatch[1]);
      const item = state.menu.find((m) => m.id === dishId);
      if (!item) {
        return jsonResponse(404, { error: "Өнім табылмады." });
      }
      const now = Date.now();
      const quantity = Math.min(
        50,
        Math.max(4, Number(bodyObj.quantity) || 16)
      );
      const preparedAt = new Date(now).toISOString();
      const expiresAt = new Date(
        now + item.shelfLifeMinutes * 60 * 1000
      ).toISOString();

      item.preparedMinutesAgo = 0;
      item.preparedAt = preparedAt;
      item.expiresAt = expiresAt;
      item.batchCode = `B-${state.batchCounter++}`;
      item.stockCount = quantity;
      item.available = true;

      const alert: FreshBatchAlert = {
        id: `alert-${now}`,
        dishId: item.id,
        dishName: item.name,
        venue: item.venue,
        announcedAt: preparedAt,
        message: `Жаңа піскен өнім: ${item.name} (${quantity} дана) — ${item.venue} сөресіне жаңа қойылды!`,
        quantity,
      };
      state.freshAlerts = [alert, ...state.freshAlerts].slice(0, 10);
      addTelegramLog(
        state,
        "fresh_batch",
        "staff",
        `Жаңа піскен партия: ${alert.dishName} (${alert.quantity} дана) — ${alert.venue}`
      );
      saveState(state);
      emitMenuEvent("fresh-batch", alert);
      return jsonResponse(201, { item, alert });
    }

    // GET /api/seats
    if (method === "GET" && pathname === "/api/seats") {
      if (sweepExpiredSeats(state)) saveState(state);
      return jsonResponse(200, { seats: state.seats });
    }

    // POST /api/seats/:id/book
    const seatBookMatch = /^\/api\/seats\/([^/]+)\/book$/.exec(pathname);
    if (method === "POST" && seatBookMatch?.[1]) {
      const seatId = decodeURIComponent(seatBookMatch[1]);
      const swept = sweepExpiredSeats(state);
      const bookedBy = bodyObj.bookedBy;
      if (typeof bookedBy !== "string" || bookedBy.trim().length < 2) {
        if (swept) saveState(state);
        return jsonResponse(400, { error: "Аты-жөніңізді енгізіңіз." });
      }
      const seat = state.seats.find((s) => s.id === seatId);
      if (!seat) {
        if (swept) saveState(state);
        return jsonResponse(404, { error: "Орын табылмады." });
      }
      if (seat.status !== "free") {
        if (swept) saveState(state);
        return jsonResponse(409, {
          error: "Бұл орын қазір бос емес. Басқа бос үстелді таңдаңыз.",
        });
      }
      const parsedGuests = Number(bodyObj.guests);
      if (
        !Number.isInteger(parsedGuests) ||
        parsedGuests < 1 ||
        parsedGuests > seat.capacity
      ) {
        if (swept) saveState(state);
        return jsonResponse(400, {
          error: `Қонақ саны 1-ден ${seat.capacity}-ге дейін болуы керек.`,
        });
      }
      const parsedDuration = Number(bodyObj.durationMinutes);
      if (
        !Number.isFinite(parsedDuration) ||
        parsedDuration < 1 ||
        parsedDuration > seat.maxMinutes
      ) {
        if (swept) saveState(state);
        return jsonResponse(400, {
          error: `Бұл орынның максималды отыру уақыты — ${seat.maxMinutes} минут.`,
        });
      }

      const now = Date.now();
      seat.status = "occupied";
      seat.bookedBy = bookedBy.trim().slice(0, 80);
      seat.groupOrPhone =
        typeof bodyObj.groupOrPhone === "string" &&
        bodyObj.groupOrPhone.trim()
          ? bodyObj.groupOrPhone.trim().slice(0, 40)
          : "Студент";
      seat.guests = parsedGuests;
      seat.durationMinutes = parsedDuration;
      seat.bookedAt = new Date(now).toISOString();
      seat.expiresAt = new Date(now + parsedDuration * 60 * 1000).toISOString();
      seat.leavingReleaseAt = null;
      seat.sensorState = "seated";

      saveState(state);
      emitSeatsEvent(state, "book");
      return jsonResponse(201, { seat });
    }

    // POST /api/seats/:id/leave
    const seatLeaveMatch = /^\/api\/seats\/([^/]+)\/leave$/.exec(pathname);
    if (method === "POST" && seatLeaveMatch?.[1]) {
      const seatId = decodeURIComponent(seatLeaveMatch[1]);
      const immediate = Boolean(bodyObj.immediate);
      const swept = sweepExpiredSeats(state);
      const seat = state.seats.find((s) => s.id === seatId);
      if (!seat) {
        if (swept) saveState(state);
        return jsonResponse(404, { error: "Орын табылмады." });
      }
      if (seat.status === "free") {
        if (swept) saveState(state);
        return jsonResponse(200, { seat });
      }

      if (immediate) {
        resetSeatToFree(seat);
        saveState(state);
        emitSeatsEvent(state, "leave");
        return jsonResponse(200, { seat });
      }

      seat.status = "leaving";
      seat.sensorState = "departed";
      seat.leavingReleaseAt = new Date(Date.now() + 10 * 1000).toISOString();
      saveState(state);
      emitSeatsEvent(state, "leaving");
      return jsonResponse(200, { seat });
    }

    // POST /api/seats/:id/stay
    const seatStayMatch = /^\/api\/seats\/([^/]+)\/stay$/.exec(pathname);
    if (method === "POST" && seatStayMatch?.[1]) {
      const seatId = decodeURIComponent(seatStayMatch[1]);
      const swept = sweepExpiredSeats(state);
      const seat = state.seats.find((s) => s.id === seatId);
      if (!seat) {
        if (swept) saveState(state);
        return jsonResponse(404, { error: "Орын табылмады." });
      }
      let changed = false;
      if (seat.status === "leaving") {
        seat.status = "occupied";
        seat.sensorState = "seated";
        seat.leavingReleaseAt = null;
        changed = true;
      }
      if (swept || changed) saveState(state);
      if (changed) emitSeatsEvent(state, "stay");
      return jsonResponse(200, { seat });
    }

    // POST /api/orders/lookup
    if (method === "POST" && pathname === "/api/orders/lookup") {
      const ids = bodyObj.ids;
      if (!Array.isArray(ids)) {
        return jsonResponse(400, { error: "Тапсырыс нөмірлері қате." });
      }
      const uniqueIds = new Set(
        ids
          .slice(0, 30)
          .map((id) => String(id).toUpperCase().replace(/^#/, ""))
          .filter(Boolean)
      );
      const orders = state.orders
        .filter((o) => uniqueIds.has(o.id))
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .map(publicOrder);
      return jsonResponse(200, { orders });
    }

    // POST /api/orders
    if (method === "POST" && pathname === "/api/orders") {
      const {
        customerName,
        phone,
        address,
        serviceMode,
        classroomDelivery,
        paymentMethod,
        telegramHandle,
        comment,
        pickupSlot,
        items,
        promoCode,
        usePoints,
      } = bodyObj;

      const validServiceMode: ServiceMode =
        serviceMode === "dine_in" ||
        serviceMode === "pickup" ||
        serviceMode === "delivery"
          ? serviceMode
          : "dine_in";

      let resolvedClassroom: ClassroomDeliveryInfo | undefined;
      if (
        validServiceMode === "delivery" &&
        classroomDelivery !== undefined &&
        classroomDelivery !== null
      ) {
        const validated = validateClassroomDeliveryInput(classroomDelivery);
        if (!validated.ok) {
          return jsonResponse(400, { error: validated.error });
        }
        resolvedClassroom = {
          ...validated.value,
          handoffCode: generateHandoffCode(),
        };
      }

      const resolvedAddress = resolvedClassroom
        ? formatClassroomAddress(
            resolvedClassroom.buildingId,
            resolvedClassroom.floor,
            resolvedClassroom.room
          )
        : typeof address === "string"
          ? address.trim().slice(0, 240)
          : "";

      if (
        typeof customerName !== "string" ||
        customerName.trim().length < 2 ||
        typeof phone !== "string" ||
        phone.trim().length < 6 ||
        resolvedAddress.length < 3
      ) {
        return jsonResponse(400, {
          error:
            "Аты-жөніңізді, телефон нөміріңізді және орын/жеткізу орнын толық енгізіңіз.",
        });
      }

      if (
        pickupSlot !== undefined &&
        pickupSlot !== null &&
        typeof pickupSlot !== "string"
      ) {
        return jsonResponse(400, { error: "Үзіліс уақыты қате таңдалды." });
      }
      const rawPickupSlot =
        typeof pickupSlot === "string" ? pickupSlot.trim() : "";
      let resolvedPickupSlot: string | undefined;
      if (rawPickupSlot && rawPickupSlot.toLowerCase() !== "asap") {
        if (!isValidBreakSlot(rawPickupSlot)) {
          return jsonResponse(400, { error: "Үзіліс уақыты қате таңдалды." });
        }
        resolvedPickupSlot = rawPickupSlot;
      }

      if (!Array.isArray(items) || items.length === 0) {
        return jsonResponse(400, {
          error: "Себет бос. Кемінде бір өнім таңдаңыз.",
        });
      }

      const menuById = new Map(state.menu.map((m) => [m.id, m]));
      const validatedItems: OrderItem[] = [];
      const requestedByDish = new Map<string, number>();
      let subtotal = 0;

      for (const rawEntry of items) {
        const rawItem =
          rawEntry && typeof rawEntry === "object"
            ? (rawEntry as Record<string, unknown>)
            : {};
        const dish =
          typeof rawItem.dishId === "string"
            ? menuById.get(rawItem.dishId) ?? null
            : null;
        const qty = Number(rawItem.quantity);
        if (!dish || !Number.isInteger(qty) || qty < 1 || qty > 50) {
          return jsonResponse(400, {
            error: "Тапсырыс құрамында қате деректер бар.",
          });
        }
        if (dish.available === false) {
          return jsonResponse(409, {
            error: `«${dish.name}» қазір қолжетімсіз. Себеттен алып тастаңыз.`,
          });
        }

        const rawOptionLabel = rawItem.optionLabel;
        if (
          rawOptionLabel !== undefined &&
          rawOptionLabel !== null &&
          typeof rawOptionLabel !== "string"
        ) {
          return jsonResponse(400, { error: "Таңдалған нұсқа табылмады." });
        }
        const trimmedOptionLabel =
          typeof rawOptionLabel === "string" ? rawOptionLabel.trim() : "";

        let price: number;
        let resolvedOptionLabel: string | undefined;
        if (trimmedOptionLabel) {
          const matchedOption = dish.options?.find(
            (o) => o.label === trimmedOptionLabel
          );
          if (!matchedOption) {
            return jsonResponse(400, { error: "Таңдалған нұсқа табылмады." });
          }
          price = getEffectiveDishPrice(
            dish,
            Date.now(),
            matchedOption.price
          ).price;
          resolvedOptionLabel = matchedOption.label;
        } else {
          price = getEffectiveDishPrice(dish).price;
        }

        let customDrinkData: CustomDrinkOrderData | undefined;
        if (rawItem?.customDrink !== undefined && rawItem?.customDrink !== null) {
          const drinkCheck = calculateCustomDrinkSpec(rawItem.customDrink, price);
          if (!drinkCheck.ok) {
            return jsonResponse(400, { error: drinkCheck.error });
          }
          customDrinkData = drinkCheck.data;
          price = drinkCheck.totalPrice;
        }

        subtotal += price * qty;
        requestedByDish.set(dish.id, (requestedByDish.get(dish.id) ?? 0) + qty);
        validatedItems.push({
          dishId: dish.id,
          name: dish.name,
          ...(resolvedOptionLabel ? { optionLabel: resolvedOptionLabel } : {}),
          ...(customDrinkData ? { customDrink: customDrinkData } : {}),
          price,
          quantity: qty,
          image: dish.image,
        });
      }

      for (const [dishId, totalQty] of requestedByDish) {
        const dish = menuById.get(dishId);
        if (!dish) continue;
        if (!dish.isMadeToOrder && typeof dish.stockCount === "number") {
          if (dish.stockCount <= 0) {
            return jsonResponse(409, {
              error: `«${dish.name}» қазір қолжетімсіз. Себеттен алып тастаңыз.`,
              dishId: dish.id,
              availableStock: 0,
            });
          }
          if (totalQty > dish.stockCount) {
            return jsonResponse(409, {
              error: "Тауар қалдығы жеткіліксіз.",
              dishId: dish.id,
              availableStock: dish.stockCount,
            });
          }
        }
      }

      const isDineInOrPickup =
        validServiceMode === "dine_in" || validServiceMode === "pickup";
      const deliveryFee =
        isDineInOrPickup || subtotal >= FREE_DELIVERY_THRESHOLD
          ? 0
          : getClassroomDeliveryFee(
              resolvedClassroom?.buildingId,
              subtotal,
              FREE_DELIVERY_THRESHOLD,
              STANDARD_DELIVERY_FEE
            );

      const { discount: comboDiscount, appliedCombos } =
        calculateComboSavings(validatedItems);
      const afterCombo = Math.max(0, subtotal - comboDiscount);

      let discount = 0;
      let appliedPromo: string | undefined;
      if (typeof promoCode === "string" && promoCode.trim()) {
        const codeUpper = promoCode.trim().toUpperCase();
        const promo = state.promos.find((p) => p.code === codeUpper);
        if (!promo || !promo.active) {
          return jsonResponse(400, {
            error: "Промокод табылмады немесе жарамсыз.",
          });
        }
        if (subtotal < promo.minTotal) {
          return jsonResponse(400, {
            error: `Бұл промокод ${promo.minTotal} ₸-ден жоғары тапсырысқа жарайды.`,
          });
        }
        discount = Math.min(afterCombo, calcPromoDiscount(promo, subtotal));
        appliedPromo = promo.code;
      }

      let pointsUsed = 0;
      const lKey = phoneKey(phone);
      if (usePoints && lKey.length >= 7) {
        const balance = state.loyalty[lKey] ?? 0;
        pointsUsed = Math.max(
          0,
          Math.min(
            balance,
            Math.floor((afterCombo - discount) * LOYALTY_MAX_SHARE)
          )
        );
        if (pointsUsed > 0) {
          state.loyalty[lKey] = balance - pointsUsed;
        }
      }

      const total =
        Math.max(0, afterCombo - discount - pointsUsed) + deliveryFee;
      const id = `YU-${state.orderCounter++}`;
      const now = new Date();

      const validPayment =
        paymentMethod === "online" ||
        paymentMethod === "cash" ||
        paymentMethod === "card_courier"
          ? paymentMethod
          : "online";

      const resolvedTelegram =
        typeof telegramHandle === "string" && telegramHandle.trim()
          ? telegramHandle.trim().slice(0, 64)
          : undefined;
      const kaspiRef =
        validPayment === "online"
          ? `KP-${id.replace("-", "")}-${randomHex(2).toUpperCase()}`
          : undefined;
      const maxPrepMinutes = Math.max(
        4,
        ...validatedItems.map((it) => menuById.get(it.dishId)?.prepMinutes ?? 4)
      );
      const estimatedMinutes = resolvedClassroom
        ? estimateClassroomDeliveryMinutes(
            resolvedClassroom.buildingId,
            resolvedClassroom.floor,
            maxPrepMinutes
          )
        : isDineInOrPickup
          ? 6
          : 15;

      const initialNote = resolvedPickupSlot
        ? `Тапсырыс қабылданды (${resolvedPickupSlot} үзілісіне дайындалады)`
        : resolvedClassroom
          ? `${resolvedClassroom.buildingName}, ${resolvedClassroom.floor}-қабат, ${resolvedClassroom.room} · ${getDropoffOption(resolvedClassroom.dropoffMode).label}`
          : "Тапсырыс қабылданды, 2-қабат сөресіне берілді";

      const newOrder: Order = {
        id,
        customerName: customerName.trim().slice(0, 120),
        phone: phone.trim().slice(0, 40),
        address: resolvedAddress,
        serviceMode: validServiceMode,
        ...(resolvedClassroom ? { classroomDelivery: resolvedClassroom } : {}),
        paymentMethod: validPayment,
        paymentStatus: "pending",
        ...(kaspiRef ? { kaspiRef } : {}),
        ...(resolvedTelegram ? { telegramHandle: resolvedTelegram } : {}),
        comment:
          typeof comment === "string" ? comment.trim().slice(0, 300) : "",
        ...(resolvedPickupSlot ? { pickupSlot: resolvedPickupSlot } : {}),
        items: validatedItems,
        subtotal,
        deliveryFee,
        total,
        ...(comboDiscount > 0 ? { comboDiscount, appliedCombos } : {}),
        discount,
        promoCode: appliedPromo,
        pointsUsed,
        status: "received",
        courierName: isDineInOrPickup
          ? validatedItems.length > 0 &&
            validatedItems.every(
              (it) => menuById.get(it.dishId)?.venue === "WeDrink"
            )
            ? "3-қабат WeDrink сөресі"
            : "CANTEEN · URBO · YoGood · WeDrink"
          : "Кампус курьері",
        courierPhone: "+7 (7292) 78-87-88",
        estimatedMinutes,
        createdAt: now.toISOString(),
        updatedAt: now.toISOString(),
        timeline: [
          {
            status: "received",
            timestamp: formatTime(now),
            note: initialNote,
          },
        ],
      };

      for (const [dishId, totalQty] of requestedByDish) {
        const dish = menuById.get(dishId);
        if (!dish) continue;
        if (!dish.isMadeToOrder && typeof dish.stockCount === "number") {
          dish.stockCount = Math.max(0, dish.stockCount - totalQty);
          if (dish.stockCount === 0) {
            dish.available = false;
          }
        }
      }

      state.orders.unshift(newOrder);
      addTelegramLog(
        state,
        "new_order",
        "staff",
        `Жаңа тапсырыс #${newOrder.id} (${newOrder.total.toLocaleString("ru-RU")} ₸) — ${newOrder.address}`
      );
      saveState(state);

      emitOrderEvent(state, newOrder);
      emitMenuEvent("stock");

      if (scheduleTimers && typeof setTimeout === "function") {
        const timer = setTimeout(() => {
          const curState = loadState();
          const curOrder = curState.orders.find((o) => o.id === newOrder.id);
          if (curOrder && curOrder.status === "received") {
            if (advanceOrderInMemory(curState, curOrder)) {
              saveState(curState);
              emitOrderEvent(curState, curOrder);
            }
          }
        }, 6000);
        if (typeof timer === "object" && timer !== null && "unref" in timer) {
          (timer as { unref?: () => void }).unref?.();
        }
      }

      return jsonResponse(201, { order: publicOrder(newOrder) });
    }

    // POST /api/orders/:id/advance
    const orderAdvanceMatch = /^\/api\/orders\/([^/]+)\/advance$/.exec(
      pathname
    );
    if (method === "POST" && orderAdvanceMatch?.[1]) {
      const id = decodeURIComponent(orderAdvanceMatch[1])
        .toUpperCase()
        .replace(/^#/, "");
      const order = state.orders.find((o) => o.id === id);
      if (!order) {
        return jsonResponse(404, { error: "Тапсырыс табылмады." });
      }
      const changed = advanceOrderInMemory(state, order);
      if (changed) {
        if (order.status === "packing") {
          addTelegramLog(
            state,
            "order_ready",
            order.telegramHandle || "staff",
            `Тапсырыс #${order.id} сөреде дайын! Студент ала алады.`
          );
        }
        saveState(state);
        emitOrderEvent(state, order);
      }
      return jsonResponse(200, { order: publicOrder(order) });
    }

    // GET /api/orders/:id/kaspi-qr
    const kaspiQrMatch = /^\/api\/orders\/([^/]+)\/kaspi-qr$/.exec(pathname);
    if (method === "GET" && kaspiQrMatch?.[1]) {
      const id = decodeURIComponent(kaspiQrMatch[1])
        .toUpperCase()
        .replace(/^#/, "");
      const order = state.orders.find((o) => o.id === id);
      if (!order) {
        return jsonResponse(404, { error: "Тапсырыс табылмады." });
      }
      const kaspiRef = order.kaspiRef || `KP-${order.id.replace("-", "")}`;
      const payUrl = `https://kaspi.kz/pay/YessenovBuffet?order=${encodeURIComponent(order.id)}&ref=${encodeURIComponent(kaspiRef)}&amount=${order.total}`;
      const info: KaspiQrInfo = {
        orderId: order.id,
        kaspiRef,
        amount: order.total,
        merchantName: "Yessenov Buffet · 2-қабат",
        payUrl,
        paymentStatus: order.paymentStatus ?? "pending",
        ...(order.paidAt ? { paidAt: order.paidAt } : {}),
      };
      return jsonResponse(200, info);
    }

    // POST /api/orders/:id/confirm-payment
    const confirmPayMatch =
      /^\/api\/orders\/([^/]+)\/confirm-payment$/.exec(pathname);
    if (method === "POST" && confirmPayMatch?.[1]) {
      const id = decodeURIComponent(confirmPayMatch[1])
        .toUpperCase()
        .replace(/^#/, "");
      const order = state.orders.find((o) => o.id === id);
      if (!order) {
        return jsonResponse(404, { error: "Тапсырыс табылмады." });
      }
      if (order.paymentMethod !== "online") {
        return jsonResponse(400, {
          error: "Бұл тапсырыс онлайн-төлемге арналмаған.",
        });
      }
      const expectedRef = order.kaspiRef || `KP-${order.id.replace("-", "")}`;
      const kaspiRefInput =
        typeof bodyObj.kaspiRef === "string" ? bodyObj.kaspiRef.trim() : "";
      if (kaspiRefInput !== expectedRef) {
        return jsonResponse(400, { error: "Төлем коды сәйкес келмейді." });
      }
      if (order.paymentStatus === "paid") {
        return jsonResponse(200, { order: publicOrder(order) });
      }
      const now = new Date();
      order.kaspiRef = expectedRef;
      order.paymentStatus = "paid";
      order.paidAt = now.toISOString();
      order.updatedAt = now.toISOString();
      order.timeline.push({
        status: order.status,
        timestamp: formatTime(now),
        note: `Kaspi QR төлемі расталды (${order.total.toLocaleString("ru-RU")} ₸)`,
      });
      addTelegramLog(
        state,
        "payment_confirmed",
        "staff",
        `Kaspi QR төлем расталды: #${order.id} · ${order.total.toLocaleString("ru-RU")} ₸ (${order.kaspiRef ?? ""})`
      );
      saveState(state);
      emitOrderEvent(state, order);
      return jsonResponse(200, { order: publicOrder(order) });
    }

    // GET /api/orders/:id
    const orderGetMatch = /^\/api\/orders\/([^/]+)$/.exec(pathname);
    if (method === "GET" && orderGetMatch?.[1]) {
      const id = decodeURIComponent(orderGetMatch[1])
        .toUpperCase()
        .replace(/^#/, "");
      const order = state.orders.find((o) => o.id === id);
      if (!order) {
        return jsonResponse(404, {
          error: "Мұндай нөмірлі тапсырыс табылмады.",
        });
      }
      return jsonResponse(200, { order: publicOrder(order) });
    }

    // GET /api/menu/:id/reviews & POST /api/menu/:id/reviews
    const reviewMatch = /^\/api\/menu\/([^/]+)\/reviews$/.exec(pathname);
    if (reviewMatch?.[1]) {
      const dishId = decodeURIComponent(reviewMatch[1]);
      if (method === "GET") {
        const reviews = state.reviews
          .filter((r) => r.dishId === dishId)
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
          .slice(0, 50);
        return jsonResponse(200, {
          reviews,
          rating: getRating(state, dishId) ?? null,
        });
      }
      if (method === "POST") {
        if (!state.menu.some((m) => m.id === dishId)) {
          return jsonResponse(404, { error: "Өнім табылмады." });
        }
        const author = bodyObj.author;
        const stars = Number(bodyObj.rating);
        const text = bodyObj.text;
        if (typeof author !== "string" || author.trim().length < 2) {
          return jsonResponse(400, { error: "Атыңызды енгізіңіз." });
        }
        if (!Number.isInteger(stars) || stars < 1 || stars > 5) {
          return jsonResponse(400, { error: "Бағаны 1-ден 5-ке дейін таңдаңыз." });
        }
        const now = Date.now();
        const review: Review = {
          id: `rv-${now.toString(36)}${Math.floor(Math.random() * 1000)}`,
          dishId,
          author: author.trim().slice(0, 40),
          rating: stars,
          text: typeof text === "string" ? text.trim().slice(0, 300) : "",
          createdAt: new Date(now).toISOString(),
        };
        state.reviews.unshift(review);
        saveState(state);
        emitMenuEvent("review");
        return jsonResponse(201, {
          review,
          rating: getRating(state, dishId),
        });
      }
    }

    // POST /api/promo/validate
    if (method === "POST" && pathname === "/api/promo/validate") {
      const code = String(bodyObj.code ?? "")
        .trim()
        .toUpperCase();
      const subtotal = Number(bodyObj.subtotal) || 0;
      const promo = state.promos.find((p) => p.code === code);
      if (!promo || !promo.active) {
        return jsonResponse(404, {
          error: "Промокод табылмады немесе жарамсыз.",
        });
      }
      if (subtotal < promo.minTotal) {
        return jsonResponse(400, {
          error: `Бұл промокод ${promo.minTotal} ₸-ден жоғары тапсырысқа жарайды.`,
        });
      }
      return jsonResponse(200, {
        code: promo.code,
        discount: calcPromoDiscount(promo, subtotal),
      });
    }

    // GET /api/loyalty
    if (method === "GET" && pathname === "/api/loyalty") {
      const phone = req.searchParams.get("phone") ?? "";
      const key = phoneKey(phone);
      return jsonResponse(200, {
        points: key.length >= 7 ? state.loyalty[key] ?? 0 : 0,
      });
    }

    // GET /api/board
    if (method === "GET" && pathname === "/api/board") {
      if (sweepExpiredSeats(state)) saveState(state);
      const orders = state.orders
        .filter((o) => o.status !== "delivered")
        .sort((a, b) =>
          (b.updatedAt || b.createdAt).localeCompare(a.updatedAt || a.createdAt)
        )
        .map((o) => toBoardOrder(state, o));
      const freeSeats = state.seats.filter((s) => s.status === "free").length;
      return jsonResponse(200, {
        orders,
        freshAlerts: [...state.freshAlerts]
          .sort((a, b) => b.announcedAt.localeCompare(a.announcedAt))
          .slice(0, 3),
        freeSeats,
        totalSeats: state.seats.length,
      });
    }

    // Push endpoints
    if (method === "GET" && pathname === "/api/push/status") {
      return jsonResponse(200, {
        supported: true,
        subscriptionsCount: state.pushSubscriptions.length,
      });
    }

    if (method === "POST" && pathname === "/api/push/subscribe") {
      const subRaw =
        bodyObj.subscription && typeof bodyObj.subscription === "object"
          ? (bodyObj.subscription as Record<string, unknown>)
          : bodyObj;
      const endpoint =
        typeof subRaw.endpoint === "string" ? subRaw.endpoint.trim() : "";
      if (
        !endpoint ||
        !/^https:\/\/|^http:\/\/(localhost|127\.0\.0\.1)\b/i.test(endpoint)
      ) {
        return jsonResponse(400, { error: "Push-жазылым мекенжайы қате." });
      }
      const topics = Array.isArray(bodyObj.topics)
        ? bodyObj.topics
            .filter((x): x is string => typeof x === "string")
            .slice(0, 10)
        : ["orders", "fresh-batch"];
      const keysObj =
        subRaw.keys && typeof subRaw.keys === "object"
          ? (subRaw.keys as Record<string, unknown>)
          : {};
      const record: PushSubscriptionRecord = {
        endpoint: endpoint.slice(0, 500),
        p256dh:
          typeof keysObj.p256dh === "string"
            ? keysObj.p256dh.slice(0, 300)
            : null,
        auth:
          typeof keysObj.auth === "string" ? keysObj.auth.slice(0, 300) : null,
        topics,
        createdAt: new Date().toISOString(),
      };
      state.pushSubscriptions = [
        record,
        ...state.pushSubscriptions.filter((s) => s.endpoint !== record.endpoint),
      ];
      saveState(state);
      return jsonResponse(201, {
        ok: true,
        subscriptionsCount: state.pushSubscriptions.length,
      });
    }

    if (method === "POST" && pathname === "/api/push/unsubscribe") {
      const subRaw =
        bodyObj.subscription && typeof bodyObj.subscription === "object"
          ? (bodyObj.subscription as Record<string, unknown>)
          : {};
      const endpoint = String(
        bodyObj.endpoint ?? subRaw.endpoint ?? ""
      ).trim();
      if (!endpoint) {
        return jsonResponse(400, { error: "Push-жазылым мекенжайы қате." });
      }
      state.pushSubscriptions = state.pushSubscriptions.filter(
        (s) => s.endpoint !== endpoint
      );
      saveState(state);
      return jsonResponse(200, {
        ok: true,
        subscriptionsCount: state.pushSubscriptions.length,
      });
    }

    // GET /api/telegram/bot-info
    if (method === "GET" && pathname === "/api/telegram/bot-info") {
      return jsonResponse(200, {
        configured: false,
        botUsername: null,
      });
    }

    // GET /api/ai-status
    if (method === "GET" && pathname === "/api/ai-status") {
      return jsonResponse(200, { configured: false });
    }

    // POST /api/analyze-dish
    if (method === "POST" && pathname === "/api/analyze-dish") {
      const imageBase64 = bodyObj.imageBase64;
      if (typeof imageBase64 !== "string" || imageBase64.length === 0) {
        return jsonResponse(400, { error: "Тағам фотосы жіберілмеді." });
      }
      const sampleId =
        typeof bodyObj.sampleDishId === "string" ? bodyObj.sampleDishId : "";
      const sampleDish = sampleId
        ? state.menu.find((m) => m.id === sampleId) ?? null
        : null;
      if (sampleDish) {
        const priced = getEffectiveDishPrice(sampleDish);
        const demo: DishAnalysisResult = {
          isFromMenu: true,
          matchedDish: sampleDish,
          suggestedAlternative: null,
          confidence: 96,
          detectedName: sampleDish.name,
          cookingMethod: "Демо-режим: өнім мәзір деректерінен алынды",
          dietaryTags: [],
          estimatedIngredients: sampleDish.ingredients,
          estimatedAllergens: sampleDish.allergens,
          estimatedNutrition: sampleDish.nutrition,
          estimatedWeight: sampleDish.weight,
          estimatedPriceNote: `${priced.price.toLocaleString("ru-RU")} ₸`,
          culinaryNote:
            "Бұл демо-нәтиже: Gemini кілті қосылмаған, сондықтан үлгі сурет мәзір деректерімен салыстырылды.",
        };
        return jsonResponse(200, demo);
      }
      return jsonResponse(503, {
        error:
          "Дербес (GitHub Pages) режимінде Gemini API кілті жоқ. Дайын үлгі өнім батырмаларының бірін басып тексеріңіз.",
      });
    }

    // POST /api/meal-planner
    if (method === "POST" && pathname === "/api/meal-planner") {
      return generateSmartMealPlans(state, bodyObj);
    }

    // Admin auth endpoints
    if (method === "POST" && pathname === "/api/admin/login") {
      const password =
        typeof bodyObj.password === "string" ? bodyObj.password : "";
      if (password !== "admin123") {
        return jsonResponse(401, { error: "Құпия сөз қате." });
      }
      const token = randomHex(24);
      state.adminSessions[token] = Date.now() + ADMIN_TOKEN_TTL_MS;
      saveState(state);
      return jsonResponse(200, { token });
    }

    if (method === "POST" && pathname === "/api/admin/logout") {
      const auth = isValidAdminRequest(state, req.headers);
      if (!auth.valid) {
        if (auth.pruned) saveState(state);
        return jsonResponse(401, {
          error: "Әкімші құқығы қажет. Қайта кіріңіз.",
        });
      }
      delete state.adminSessions[auth.token];
      saveState(state);
      return jsonResponse(200, { ok: true });
    }

    if (method === "GET" && pathname === "/api/admin/check") {
      const auth = isValidAdminRequest(state, req.headers);
      if (auth.pruned) saveState(state);
      if (!auth.valid) {
        return jsonResponse(401, {
          error: "Әкімші құқығы қажет. Қайта кіріңіз.",
        });
      }
      return jsonResponse(200, { ok: true });
    }

    // All remaining /api/admin/* routes require admin token
    if (pathname.startsWith("/api/admin/")) {
      const auth = isValidAdminRequest(state, req.headers);
      if (auth.pruned) saveState(state);
      if (!auth.valid) {
        return jsonResponse(401, {
          error: "Әкімші құқығы қажет. Қайта кіріңіз.",
        });
      }

      if (method === "GET" && pathname === "/api/admin/orders") {
        const orders = [...state.orders].sort((a, b) =>
          b.createdAt.localeCompare(a.createdAt)
        );
        return jsonResponse(200, { orders });
      }

      const orderStatusMatch =
        /^\/api\/admin\/orders\/([^/]+)\/status$/.exec(pathname);
      if (method === "POST" && orderStatusMatch?.[1]) {
        const requestedStatus = bodyObj.status as DeliveryStatus;
        if (!STATUS_SEQUENCE.includes(requestedStatus)) {
          return jsonResponse(400, { error: "Мәртебе қате." });
        }
        const id = decodeURIComponent(orderStatusMatch[1])
          .toUpperCase()
          .replace(/^#/, "");
        const order = state.orders.find((o) => o.id === id);
        if (!order) {
          return jsonResponse(404, { error: "Тапсырыс табылмады." });
        }
        const targetIdx = STATUS_SEQUENCE.indexOf(requestedStatus);
        let changed = false;
        while (STATUS_SEQUENCE.indexOf(order.status) < targetIdx) {
          if (!advanceOrderInMemory(state, order)) break;
          changed = true;
        }
        if (changed) {
          if (order.status === "packing") {
            addTelegramLog(
              state,
              "order_ready",
              order.telegramHandle || "staff",
              `Тапсырыс #${order.id} сөреде дайын! Студент ала алады.`
            );
          }
          saveState(state);
          emitOrderEvent(state, order);
        }
        return jsonResponse(200, { order });
      }

      const assignCourierMatch =
        /^\/api\/admin\/orders\/([^/]+)\/assign-courier$/.exec(pathname);
      if (method === "POST" && assignCourierMatch?.[1]) {
        const id = decodeURIComponent(assignCourierMatch[1])
          .toUpperCase()
          .replace(/^#/, "");
        const order = state.orders.find((o) => o.id === id);
        if (!order) {
          return jsonResponse(404, { error: "Тапсырыс табылмады." });
        }
        if (order.serviceMode !== "delivery") {
          return jsonResponse(400, {
            error: "Бұл тапсырыс аудиторияға жеткізуге жатпайды.",
          });
        }
        if (order.status === "delivered") {
          return jsonResponse(409, {
            error: "Бұл тапсырыс әлдеқашан тапсырылған.",
          });
        }
        const runnerName =
          typeof bodyObj.runnerName === "string"
            ? bodyObj.runnerName.trim().slice(0, 80)
            : "";
        if (runnerName.length < 2) {
          return jsonResponse(400, { error: "Курьер атын енгізіңіз." });
        }

        order.courierName = runnerName;
        if (typeof bodyObj.runnerPhone === "string" && bodyObj.runnerPhone.trim()) {
          order.courierPhone = bodyObj.runnerPhone.trim().slice(0, 40);
        }
        if (order.classroomDelivery) {
          order.classroomDelivery.runnerName = runnerName;
          if (typeof bodyObj.runnerId === "string" && bodyObj.runnerId.trim()) {
            order.classroomDelivery.runnerId = bodyObj.runnerId
              .trim()
              .slice(0, 40);
          }
        }

        const deliveringIdx = STATUS_SEQUENCE.indexOf("delivering");
        const startDelivering = bodyObj.startDelivering !== false;
        if (
          startDelivering &&
          STATUS_SEQUENCE.indexOf(order.status) < deliveringIdx
        ) {
          while (STATUS_SEQUENCE.indexOf(order.status) < deliveringIdx) {
            if (!advanceOrderInMemory(state, order)) break;
          }
          const last = order.timeline[order.timeline.length - 1];
          if (last && last.status === "delivering") {
            last.note = `Курьер ${runnerName} аудиторияға жолға шықты`;
          }
        } else {
          const now = new Date();
          order.updatedAt = now.toISOString();
          order.timeline.push({
            status: order.status,
            timestamp: formatTime(now),
            note: `Курьер тағайындалды: ${runnerName}`,
          });
        }

        addTelegramLog(
          state,
          "classroom_delivery",
          order.telegramHandle || "staff",
          `Тапсырыс #${order.id} курьерге берілді (${runnerName}) — ${order.address}`
        );
        saveState(state);
        emitOrderEvent(state, order);
        return jsonResponse(200, { order });
      }

      const deliverOrderMatch =
        /^\/api\/admin\/orders\/([^/]+)\/deliver$/.exec(pathname);
      if (method === "POST" && deliverOrderMatch?.[1]) {
        const id = decodeURIComponent(deliverOrderMatch[1])
          .toUpperCase()
          .replace(/^#/, "");
        const order = state.orders.find((o) => o.id === id);
        if (!order) {
          return jsonResponse(404, { error: "Тапсырыс табылмады." });
        }
        const expectedPin = order.classroomDelivery?.handoffCode;
        const bypassPin = Boolean(bodyObj.bypassPin);
        const enteredPin =
          typeof bodyObj.handoffCode === "string"
            ? bodyObj.handoffCode.trim()
            : "";
        if (expectedPin && !bypassPin) {
          if (!enteredPin) {
            return jsonResponse(400, {
              error: "4 таңбалы PIN-кодты енгізіңіз.",
            });
          }
          if (enteredPin !== expectedPin) {
            return jsonResponse(400, {
              error:
                "PIN-код сәйкес келмейді. Студенттің экранындағы 4 таңбалы кодты тексеріңіз.",
            });
          }
        }

        const cleanRunner =
          typeof bodyObj.runnerName === "string" ? bodyObj.runnerName.trim() : "";
        if (
          cleanRunner.length >= 2 &&
          (!order.courierName || order.courierName === "Кампус курьері")
        ) {
          order.courierName = cleanRunner.slice(0, 80);
          if (order.classroomDelivery) {
            order.classroomDelivery.runnerName = cleanRunner.slice(0, 80);
          }
        }

        if (order.classroomDelivery) {
          order.classroomDelivery.deliveredMode = bypassPin
            ? "silent_door"
            : "pin";
        }

        const deliveredIdx = STATUS_SEQUENCE.indexOf("delivered");
        while (STATUS_SEQUENCE.indexOf(order.status) < deliveredIdx) {
          if (!advanceOrderInMemory(state, order)) break;
        }
        const last = order.timeline[order.timeline.length - 1];
        if (last && last.status === "delivered") {
          last.note = bypassPin
            ? "Тапсырыс есік алдына үнсіз қойылды (PIN-сіз)"
            : "PIN-код расталды · Аудиторияға сәтті тапсырылды";
        }

        addTelegramLog(
          state,
          "classroom_delivery",
          order.telegramHandle || "staff",
          `Тапсырыс #${order.id} сәтті тапсырылды — ${order.address}`
        );
        saveState(state);
        emitOrderEvent(state, order);
        return jsonResponse(200, { order });
      }

      if (method === "GET" && pathname === "/api/admin/stats") {
        const menuById = new Map(state.menu.map((m) => [m.id, m]));
        const revenue = state.orders.reduce((sum, o) => sum + o.total, 0);
        const byStatus: Record<string, number> = {};
        const byVenue: Record<string, number> = {};
        const dishTotals = new Map<
          string,
          { name: string; quantity: number; revenue: number }
        >();

        for (const o of state.orders) {
          byStatus[o.status] = (byStatus[o.status] || 0) + 1;
          for (const it of o.items) {
            const v = menuById.get(it.dishId)?.venue ?? "—";
            byVenue[v] = (byVenue[v] || 0) + it.price * it.quantity;
            const cur = dishTotals.get(it.dishId) ?? {
              name: it.name,
              quantity: 0,
              revenue: 0,
            };
            cur.quantity += it.quantity;
            cur.revenue += it.price * it.quantity;
            dishTotals.set(it.dishId, cur);
          }
        }

        const topDishes = Array.from(dishTotals.entries())
          .map(([dishId, v]) => ({ dishId, ...v }))
          .sort((a, b) => b.quantity - a.quantity)
          .slice(0, 5);

        return jsonResponse(200, {
          totalOrders: state.orders.length,
          revenue,
          avgCheck: state.orders.length
            ? Math.round(revenue / state.orders.length)
            : 0,
          byStatus,
          byVenue,
          topDishes,
        });
      }

      if (method === "POST" && pathname === "/api/admin/menu") {
        if (typeof bodyObj.name !== "string" || bodyObj.price === undefined) {
          return jsonResponse(400, { error: "Атауы мен бағасын енгізіңіз." });
        }
        const now = Date.now();
        const item: MenuItem = {
          id: `custom-${now.toString(36)}`,
          venue: "CANTEEN",
          name: "",
          category: "Пісірмелер & Сэндвичтер",
          price: 0,
          weight: "",
          description: "",
          ingredients: [],
          allergens: [],
          nutrition: { calories: 0, protein: 0, fat: 0, carbs: 0 },
          prepMinutes: 5,
          image: HERO_IMAGE_FALLBACK,
          visualKeywords: [],
          shelfLifeMinutes: 240,
          preparedMinutesAgo: 0,
          preparedAt: new Date(now).toISOString(),
          expiresAt: new Date(now + 240 * 60000).toISOString(),
          batchCode: `B-${state.batchCounter++}`,
          stockCount: 10,
          available: true,
        };
        const err = applyMenuFields(item, bodyObj);
        if (err) {
          return jsonResponse(400, { error: err });
        }
        item.expiresAt = new Date(
          now + item.shelfLifeMinutes * 60000
        ).toISOString();
        state.deletedMenuIds = state.deletedMenuIds.filter(
          (id) => id !== item.id
        );
        state.menu.push(item);
        saveState(state);
        emitMenuEvent("menu-edit");
        return jsonResponse(201, { item });
      }

      const menuPutDeleteMatch = /^\/api\/admin\/menu\/([^/]+)$/.exec(
        pathname
      );
      if (menuPutDeleteMatch?.[1]) {
        const id = decodeURIComponent(menuPutDeleteMatch[1]);
        if (method === "PUT") {
          const item = state.menu.find((m) => m.id === id);
          if (!item) {
            return jsonResponse(404, { error: "Өнім табылмады." });
          }
          const err = applyMenuFields(item, bodyObj);
          if (err) {
            return jsonResponse(400, { error: err });
          }
          if (item.preparedAt && !item.isMadeToOrder) {
            item.expiresAt = new Date(
              new Date(item.preparedAt).getTime() +
                item.shelfLifeMinutes * 60000
            ).toISOString();
          }
          saveState(state);
          emitMenuEvent("menu-edit");
          return jsonResponse(200, { item });
        }
        if (method === "DELETE") {
          const beforeLen = state.menu.length;
          state.menu = state.menu.filter((m) => m.id !== id);
          if (state.menu.length === beforeLen) {
            return jsonResponse(404, { error: "Өнім табылмады." });
          }
          if (!state.deletedMenuIds.includes(id)) {
            state.deletedMenuIds.push(id);
          }
          saveState(state);
          emitMenuEvent("menu-edit");
          return jsonResponse(200, { ok: true });
        }
      }

      if (method === "GET" && pathname === "/api/admin/promos") {
        return jsonResponse(200, { promos: state.promos });
      }

      if (method === "POST" && pathname === "/api/admin/promos") {
        const code = String(bodyObj.code ?? "")
          .trim()
          .toUpperCase();
        const percent =
          bodyObj.percent === null || bodyObj.percent === ""
            ? null
            : Number(bodyObj.percent);
        const amount =
          bodyObj.amount === null || bodyObj.amount === ""
            ? null
            : Number(bodyObj.amount);
        const minTotal = Number(bodyObj.minTotal) || 0;
        if (!/^[A-Z0-9_-]{3,20}$/.test(code)) {
          return jsonResponse(400, {
            error: "Код 3–20 таңба: латын әріптері мен сандар.",
          });
        }
        const validPercent =
          percent !== null &&
          Number.isFinite(percent) &&
          percent > 0 &&
          percent <= 90;
        const validAmount =
          amount !== null &&
          Number.isFinite(amount) &&
          amount > 0 &&
          amount <= 100000;
        if (validPercent === validAmount) {
          return jsonResponse(400, {
            error: "Пайызды немесе соманы көрсетіңіз (біреуін ғана).",
          });
        }
        const promo: PromoCode = {
          code,
          percent: validPercent ? Math.round(percent) : null,
          amount: validAmount ? Math.round(amount) : null,
          minTotal: Math.max(0, Math.round(minTotal)),
          active: true,
        };
        const existingIdx = state.promos.findIndex((p) => p.code === code);
        if (existingIdx >= 0) {
          state.promos[existingIdx] = promo;
        } else {
          state.promos.push(promo);
        }
        saveState(state);
        return jsonResponse(201, { promo });
      }

      const promoItemMatch = /^\/api\/admin\/promos\/([^/]+)$/.exec(pathname);
      if (promoItemMatch?.[1]) {
        const code = decodeURIComponent(promoItemMatch[1]).toUpperCase();
        if (method === "PUT") {
          const promo = state.promos.find((p) => p.code === code);
          if (!promo) {
            return jsonResponse(404, { error: "Промокод табылмады." });
          }
          promo.active = Boolean(bodyObj.active);
          saveState(state);
          return jsonResponse(200, { promo });
        }
        if (method === "DELETE") {
          const beforeLen = state.promos.length;
          state.promos = state.promos.filter((p) => p.code !== code);
          if (state.promos.length === beforeLen) {
            return jsonResponse(404, { error: "Промокод табылмады." });
          }
          saveState(state);
          return jsonResponse(200, { ok: true });
        }
      }

      if (method === "GET" && pathname === "/api/admin/reviews") {
        const menuById = new Map(state.menu.map((m) => [m.id, m.name]));
        const reviews = [...state.reviews]
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
          .slice(0, 200)
          .map((r) => ({
            ...r,
            dishName: menuById.get(r.dishId) ?? r.dishId,
          }));
        return jsonResponse(200, { reviews });
      }

      const reviewDelMatch = /^\/api\/admin\/reviews\/([^/]+)$/.exec(
        pathname
      );
      if (method === "DELETE" && reviewDelMatch?.[1]) {
        const id = decodeURIComponent(reviewDelMatch[1]);
        const beforeLen = state.reviews.length;
        state.reviews = state.reviews.filter((r) => r.id !== id);
        if (state.reviews.length === beforeLen) {
          return jsonResponse(404, { error: "Пікір табылмады." });
        }
        saveState(state);
        emitMenuEvent("review");
        return jsonResponse(200, { ok: true });
      }

      if (method === "GET" && pathname === "/api/admin/telegram/status") {
        return jsonResponse(200, {
          configured: false,
          hasStaffChat: false,
          botUsername: null,
          logs: state.telegramLogs.slice(0, 20),
          pushSubscriptionsCount: state.pushSubscriptions.length,
        });
      }

      if (method === "POST" && pathname === "/api/admin/telegram/test") {
        const nowStr = new Date().toLocaleTimeString("kk-KZ", {
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
        });
        const entry = addTelegramLog(
          state,
          "test",
          "staff",
          `Yessenov 2-қабат буфеті: Telegram байланысы тексерілді (${nowStr}).`
        );
        saveState(state);
        return jsonResponse(200, { ok: true, entry });
      }
    }

    return jsonResponse(404, { error: "API маршруты табылмады." });
  }

  return { handle, sweepAndSaveIfNeeded };
}

// ---------- Browser Live Event Hub + fetch() interceptor ----------

const subscribers = new Set<LiveEventsHandlers>();
let broadcastChannel: BroadcastChannel | null = null;
let apiInstalled = false;

function dispatchToSubscribers(event: StandaloneLiveEvent): void {
  for (const h of subscribers) {
    if (event.type === "seats") {
      h.onSeats?.(event.seats);
    } else if (event.type === "menu") {
      h.onMenu?.(event.payload);
    } else if (event.type === "order") {
      h.onOrder?.(event.payload);
    }
  }
}

function getBroadcastChannel(): BroadcastChannel | null {
  if (broadcastChannel) return broadcastChannel;
  if (typeof BroadcastChannel === "undefined") return null;
  try {
    const ch = new BroadcastChannel(BROADCAST_CHANNEL_NAME);
    ch.addEventListener("message", (evt: MessageEvent) => {
      const data = evt.data as StandaloneLiveEvent | null | undefined;
      if (data && typeof data === "object" && "type" in data) {
        dispatchToSubscribers(data);
      }
    });
    broadcastChannel = ch;
    return ch;
  } catch {
    return null;
  }
}

function publishLiveEvent(event: StandaloneLiveEvent): void {
  dispatchToSubscribers(event);
  try {
    getBroadcastChannel()?.postMessage(event);
  } catch {
    // Ignore cross-tab channel posting errors
  }
}

export function subscribeStandaloneEvents(
  handlers: LiveEventsHandlers
): () => void {
  getBroadcastChannel();
  subscribers.add(handlers);
  if (typeof queueMicrotask === "function") {
    queueMicrotask(() => {
      if (subscribers.has(handlers)) {
        handlers.onOpen?.();
      }
    });
  } else {
    Promise.resolve()
      .then(() => {
        if (subscribers.has(handlers)) {
          handlers.onOpen?.();
        }
      })
      .catch(() => undefined);
  }
  return () => {
    subscribers.delete(handlers);
  };
}

function extractHeaders(init?: RequestInit): Record<string, string> {
  const out: Record<string, string> = {};
  if (!init?.headers) return out;
  if (init.headers instanceof Headers) {
    init.headers.forEach((v, k) => {
      out[k] = v;
    });
  } else if (Array.isArray(init.headers)) {
    for (const pair of init.headers) {
      if (pair[0] !== undefined && pair[1] !== undefined) {
        out[pair[0]] = pair[1];
      }
    }
  } else {
    for (const [k, v] of Object.entries(init.headers)) {
      if (typeof v === "string") {
        out[k] = v;
      }
    }
  }
  return out;
}

export function installStandaloneApi(): void {
  if (apiInstalled || typeof window === "undefined") return;
  apiInstalled = true;

  getBroadcastChannel();
  const originalFetch = window.fetch.bind(window);
  const { handle, sweepAndSaveIfNeeded } = createStandaloneHandler(
    getDefaultStorage(),
    {
      scheduleTimers: true,
      onEvent: publishLiveEvent,
    }
  );

  const sweepTimer = setInterval(() => {
    sweepAndSaveIfNeeded();
  }, 1000);
  if (
    typeof sweepTimer === "object" &&
    sweepTimer !== null &&
    "unref" in sweepTimer
  ) {
    (sweepTimer as { unref?: () => void }).unref?.();
  }

  window.fetch = async (
    input: RequestInfo | URL,
    init?: RequestInit
  ): Promise<Response> => {
    const rawUrl =
      typeof input === "string"
        ? input
        : input instanceof URL
          ? input.href
          : input.url;

    let parsedUrl: URL;
    try {
      parsedUrl = new URL(rawUrl, window.location.href);
    } catch {
      return originalFetch(input, init);
    }

    if (
      parsedUrl.origin !== window.location.origin ||
      !parsedUrl.pathname.startsWith("/api/")
    ) {
      return originalFetch(input, init);
    }

    const method = (
      init?.method ??
      (input instanceof Request ? input.method : "GET")
    ).toUpperCase();

    const reqHeaders =
      input instanceof Request
        ? (() => {
            const merged: Record<string, string> = {};
            input.headers.forEach((v, k) => {
              merged[k] = v;
            });
            return { ...merged, ...extractHeaders(init) };
          })()
        : extractHeaders(init);

    let parsedBody: unknown = undefined;
    if (typeof init?.body === "string" && init.body.trim()) {
      try {
        parsedBody = JSON.parse(init.body);
      } catch {
        parsedBody = undefined;
      }
    } else if (input instanceof Request && method !== "GET" && method !== "HEAD") {
      try {
        const text = await input.clone().text();
        if (text.trim()) {
          parsedBody = JSON.parse(text);
        }
      } catch {
        parsedBody = undefined;
      }
    }

    const res = await handle({
      method,
      pathname: parsedUrl.pathname,
      searchParams: parsedUrl.searchParams,
      headers: reqHeaders,
      body: parsedBody,
    });

    return new Response(JSON.stringify(res.body), {
      status: res.status,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "private, no-store",
      },
    });
  };
}
