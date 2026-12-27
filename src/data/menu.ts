// Типы и стартовые данные, общие для клиента (React) и сервера (server.ts).
// Сервер импортирует этот файл как "./src/data/menu.ts", поэтому здесь нельзя
// импортировать картинки как ES-модули: пути к фото — обычные строки
// ("/src/assets/..." бандлит плагин copy-unbundled-src-assets, "/assets/..." лежат в public/).
//
// Цены URBO coffee и YoGood сверены с реальными досками меню в public/assets/aistudio.
// Цены CANTEEN (кроме самсы и круассана), вес и КБЖУ — ориентировочные.

import { URBO_MENU_ITEMS } from "./urbo.ts";
import { YOGOOD_MENU_ITEMS } from "./yogood.ts";
import { WEDRINK_MENU_ITEMS } from "./wedrink.ts";
import type { ClassroomDeliveryInfo } from "./classrooms.ts";
import type { CustomDrinkOrderData } from "./drinkBuilder.ts";
export type { ClassroomDeliveryInfo } from "./classrooms.ts";
export type { CustomDrinkOrderData } from "./drinkBuilder.ts";

// ---------- Отделы, категории, зоны ----------

export const VENUES = [
  "Барлығы",
  "CANTEEN",
  "URBO coffee",
  "YoGood",
  "WeDrink",
] as const;
export type VenueName = Exclude<(typeof VENUES)[number], "Барлығы">;

export const CATEGORIES = [
  "Барлығы",
  "Пісірмелер & Сэндвичтер",
  "Сусындар & Снэктер",
  "URBO Кофе & Ыстық сусындар",
  "URBO Айс кофе",
  "URBO Фреш, Смузи & Милкшейк",
  "URBO Авторлық шай",
  "YoGood Фирмалық йогурттар",
  "YoGood Мұзды йогурт",
  "YoGood Балмұздақ & Сандей",
  "YoGood Жеміс шайлары",
  "YoGood Сүтті шай",
  "YoGood Қарлы Алатау",
  "WeDrink Балмұздақ & Сандэ",
  "WeDrink Ірімшік көбікті шай",
  "WeDrink Кофе",
  "WeDrink Сүтті шай",
  "WeDrink Жеміс шайлары",
  "WeDrink Милкшейк & Қарлы десерт",
] as const;
export type DishCategory = Exclude<(typeof CATEGORIES)[number], "Барлығы">;

export const SEAT_ZONES = [
  "Барлық аймақ",
  "URBO диван аймағы",
  "Атриум балюстрадасы",
  "Терезе & микротолқын",
  "YoGood аймағы",
] as const;
export type SeatZone = Exclude<(typeof SEAT_ZONES)[number], "Барлық аймақ">;

// ---------- Фото залов и досок меню (public/assets/aistudio) ----------

const AISTUDIO = "/assets/aistudio";
export const HERO_IMAGE = `${AISTUDIO}/WhatsApp_Image_2026-11-25_at_09.46.06__3__e9ef166d.jpeg`;
export const VENUE_CANTEEN_IMAGE = `${AISTUDIO}/WhatsApp_Image_2026-11-25_at_09.46.19_0cbb184b.jpeg`;
export const VENUE_URBO_IMAGE = `${AISTUDIO}/WhatsApp_Image_2026-11-25_at_09.46.06__2__01b5a406.jpeg`;
export const VENUE_YOGOOD_IMAGE = `${AISTUDIO}/WhatsApp_Image_2026-11-25_at_09.46.04__1__44dff63b.jpeg`;
export const VENUE_WEDRINK_IMAGE = "/assets/menu/wedrink/venue_wedrink_corner.jpg";
export const VENUE_MICROWAVE_IMAGE = `${AISTUDIO}/WhatsApp_Image_2026-11-25_at_09.46.05__3__671482d2.jpeg`;
export const VENUE_ATRIUM_IMAGE = `${AISTUDIO}/WhatsApp_Image_2026-11-25_at_09.46.06_18bad893.jpeg`;
export const VENUE_URBO_MENU_IMAGE = `${AISTUDIO}/WhatsApp_Image_2026-11-24_at_10.28.24_50e86c56.jpeg`;
export const VENUE_YOGOOD_MENU_IMAGE = `${AISTUDIO}/WhatsApp_Image_2026-11-25_at_09.48.28_2acbfd5c.jpeg`;

// ---------- Типы меню ----------

export interface Nutrition {
  calories: number;
  protein: number;
  fat: number;
  carbs: number;
}

/** Вариант объёма или вкуса с отдельной ценой. */
export interface MenuOption {
  label: string;
  price: number;
}

export interface MenuItem {
  id: string;
  venue: VenueName;
  name: string;
  category: DishCategory;
  /** Базовая цена, ₸ (без скидок). */
  price: number;
  weight: string;
  description: string;
  ingredients: string[];
  allergens: string[];
  nutrition: Nutrition;
  /** Время приготовления под заказ, мин. */
  prepMinutes: number;
  image: string;
  /** Английские подсказки для Gemini при распознавании фото. */
  visualKeywords: string[];
  /** Срок годности после приготовления, мин (5…1440). */
  shelfLifeMinutes: number;
  /** Сколько минут назад приготовлена стартовая партия (для seed). */
  preparedMinutesAgo: number;
  options?: MenuOption[];
  canMicrowave?: boolean;
  /** Готовится под заказ: нет партии и срока годности, нет скидки за свежесть. */
  isMadeToOrder?: boolean;
  available?: boolean;
  /** «Предложение дня», 0–50 %. */
  dailyDiscountPercent?: number;
  // Заполняет сервер:
  preparedAt?: string;
  expiresAt?: string;
  batchCode?: string;
  stockCount?: number;
  rating?: { avg: number; count: number };
}

export interface FreshBatchAlert {
  id: string;
  dishId: string;
  dishName: string;
  venue: VenueName;
  announcedAt: string;
  message: string;
  quantity: number;
}

// ---------- Типы зала и бронирования ----------

export type SeatStatus = "free" | "occupied" | "leaving";

export interface DiningSeat {
  id: string;
  label: string;
  zone: SeatZone;
  capacity: number;
  maxMinutes: number;
  status: SeatStatus;
  bookedBy: string | null;
  groupOrPhone: string | null;
  guests: number;
  durationMinutes: number;
  bookedAt: string | null;
  expiresAt: string | null;
  leavingReleaseAt: string | null;
  sensorState: "empty" | "seated" | "departed";
}

// ---------- Типы заказов и доставки ----------

export type ServiceMode = "dine_in" | "pickup" | "delivery";

export type PaymentStatus = "pending" | "paid";

export type DeliveryStatus =
  | "received"
  | "preparing"
  | "packing"
  | "delivering"
  | "delivered";

export interface OrderItem {
  dishId: string;
  name: string;
  optionLabel?: string;
  customDrink?: CustomDrinkOrderData;
  price: number;
  quantity: number;
  image: string;
}

export interface OrderTimelineEntry {
  status: DeliveryStatus;
  timestamp: string;
  note: string;
}

export interface Order {
  id: string;
  customerName: string;
  phone: string;
  address: string;
  serviceMode: ServiceMode;
  classroomDelivery?: ClassroomDeliveryInfo;
  paymentMethod: "online" | "cash" | "card_courier";
  paymentStatus?: PaymentStatus;
  kaspiRef?: string;
  paidAt?: string;
  telegramHandle?: string;
  comment: string;
  pickupSlot?: string;
  items: OrderItem[];
  subtotal: number;
  deliveryFee: number;
  total: number;
  comboDiscount?: number;
  appliedCombos?: string[];
  discount?: number;
  promoCode?: string;
  pointsUsed?: number;
  pointsEarned?: number;
  status: DeliveryStatus;
  courierName: string;
  courierPhone: string;
  estimatedMinutes: number;
  createdAt: string;
  updatedAt?: string;
  timeline: OrderTimelineEntry[];
}

export interface KaspiQrInfo {
  orderId: string;
  kaspiRef: string;
  amount: number;
  merchantName: string;
  payUrl: string;
  paymentStatus: PaymentStatus;
  paidAt?: string;
}

export interface TelegramLogEntry {
  id: string;
  eventType: string;
  target: string;
  status: "sent" | "demo" | "error";
  message: string;
  createdAt: string;
}

export interface BoardOrderEntry {
  id: string;
  status: Exclude<DeliveryStatus, "delivered">;
  serviceMode: ServiceMode;
  pickupSlot?: string;
  venues: VenueName[];
  updatedAt: string;
}

export interface StudentComboItem {
  dishId: string;
  optionLabel?: string;
  quantity: number;
}

export interface StudentCombo {
  id: string;
  name: string;
  badge: string;
  description: string;
  discount: number;
  items: StudentComboItem[];
}

export type MealGoal =
  | "filling"
  | "protein"
  | "light"
  | "coffee_break"
  | "sweet";

export type AllergenKey = "lactose" | "gluten" | "nuts" | "eggs";

export interface MealPlanItem {
  dishId: string;
  name: string;
  venue: VenueName;
  optionLabel?: string;
  price: number;
  quantity: number;
  image: string;
  calories: number;
}

export interface MealPlanSuggestion {
  id: string;
  title: string;
  rationale: string;
  items: MealPlanItem[];
  basePrice: number;
  comboDiscount: number;
  totalPrice: number;
  nutrition: Nutrition;
  appliedCombos: string[];
}

export interface MealPlanResponse {
  source: "gemini" | "smart";
  suggestions: MealPlanSuggestion[];
}

export const FREE_DELIVERY_THRESHOLD = 3000;
export const STANDARD_DELIVERY_FEE = 300;
export const LOYALTY_EARN_RATE = 0.05;
export const LOYALTY_MAX_SHARE = 0.3;

export const DELIVERY_STEPS: ReadonlyArray<{
  key: DeliveryStatus;
  title: string;
  description: string;
}> = [
  {
    key: "received",
    title: "Тапсырыс қабылданды",
    description: "2-қабат буфет/кофехана операторы тапсырысты тіркеді.",
  },
  {
    key: "preparing",
    title: "Әзірленуде / Жинақталуда",
    description: "Пісірме оралуда немесе кофе/йогурт дайындалуда.",
  },
  {
    key: "packing",
    title: "Сөреде дайын",
    description:
      "Тапсырыс сөреге қойылды (қажет болса микротолқында жылытуға болады).",
  },
  {
    key: "delivering",
    title: "Үстелге / Аудиторияға жолда",
    description:
      "Брондалған үстеліңізге апарылуда немесе кампус ішінде жеткізілуде.",
  },
  {
    key: "delivered",
    title: "Берілді",
    description: "Тапсырыс сәтті тапсырылды. Асыңыз дәмді болсын!",
  },
];

// ---------- ИИ фото-анализ, отзывы и промокоды ----------

export interface DishAnalysisResult {
  isFromMenu: boolean;
  matchedDish: MenuItem | null;
  suggestedAlternative: MenuItem | null;
  confidence: number;
  detectedName: string;
  cookingMethod: string;
  dietaryTags: string[];
  estimatedIngredients: string[];
  estimatedAllergens: string[];
  estimatedNutrition: Nutrition;
  estimatedWeight: string;
  estimatedPriceNote: string;
  culinaryNote: string;
}

export interface Review {
  id: string;
  dishId: string;
  author: string;
  rating: number;
  text: string;
  createdAt: string;
}

export interface PromoCode {
  code: string;
  percent: number | null;
  amount: number | null;
  minTotal: number;
  active: boolean;
}

// ---------- Свежесть и цена ----------

export const FRESHNESS_DISCOUNT_PERCENT = 30;
export const FRESHNESS_DISCOUNT_WINDOW_MINUTES = 45;

export interface EffectivePrice {
  /** Цена к оплате, ₸. */
  price: number;
  /** Цена без скидок, ₸. */
  basePrice: number;
  isDiscounted: boolean;
  /** Скидка пришла из «Предложения дня» (а не из срока годности). */
  isDailySpecial: boolean;
  /** Минут до конца срока годности (0, если истёк). */
  remainingMinutes: number;
  isExpired: boolean;
}

export function getDefaultMenuOption(item: MenuItem): MenuOption | undefined {
  if (!item.options || item.options.length === 0) return undefined;
  return item.options.find((o) => o.price === item.price) ?? item.options[0];
}

export function getEffectiveDishPrice(
  item: MenuItem,
  nowMs: number = Date.now(),
  optionPrice?: number
): EffectivePrice {
  const basePrice = typeof optionPrice === "number" ? optionPrice : item.price;
  const dailyPercent = Math.min(
    50,
    Math.max(0, Math.round(item.dailyDiscountPercent ?? 0))
  );

  let remainingMinutes = item.shelfLifeMinutes;
  let freshnessPercent = 0;
  let isExpired = false;

  if (!item.isMadeToOrder) {
    if (item.expiresAt) {
      remainingMinutes = Math.max(
        0,
        Math.round((new Date(item.expiresAt).getTime() - nowMs) / 60000)
      );
    } else {
      remainingMinutes = Math.max(
        0,
        item.shelfLifeMinutes - item.preparedMinutesAgo
      );
    }
    isExpired = remainingMinutes <= 0;
    if (
      remainingMinutes > 0 &&
      remainingMinutes <= FRESHNESS_DISCOUNT_WINDOW_MINUTES
    ) {
      freshnessPercent = FRESHNESS_DISCOUNT_PERCENT;
    }
  }

  const discountPercent = Math.max(dailyPercent, freshnessPercent);
  const isDailySpecial = dailyPercent > 0 && dailyPercent >= freshnessPercent;
  const isDiscounted = discountPercent > 0;
  const price =
    discountPercent > 0
      ? Math.round((basePrice * (100 - discountPercent)) / 100)
      : basePrice;

  return {
    price,
    basePrice,
    isDiscounted,
    isDailySpecial,
    remainingMinutes,
    isExpired,
  };
}

export const ALLERGEN_FILTER_RULES: ReadonlyArray<{
  key: AllergenKey;
  label: string;
  pattern: RegExp;
}> = [
  { key: "lactose", label: "Лактозасыз", pattern: /сүт|лактоза/i },
  { key: "gluten", label: "Глютенсіз", pattern: /глютен/i },
  { key: "nuts", label: "Жаңғақсыз", pattern: /жаңғақ/i },
  { key: "eggs", label: "Жұмыртқасыз", pattern: /жұмыртқа/i },
];

export const STUDENT_COMBOS: ReadonlyArray<StudentCombo> = [
  {
    id: "combo-morning",
    name: "Таңғы сергектік",
    badge: "CANTEEN + URBO",
    description:
      "Шоколадты круассан мен 0.3 л капучино — дәріс алдындағы сергітетін таңғы ас.",
    discount: 200,
    items: [
      { dishId: "canteen-croissant", quantity: 1 },
      { dishId: "urbo-cappuccino", optionLabel: "0.3 л", quantity: 1 },
    ],
  },
  {
    id: "combo-break",
    name: "Үлкен үзіліс",
    badge: "Тойымды сет",
    description:
      "Самса, тауық сэндвичі және салқын шай — түскі үзілісте толық тою үшін.",
    discount: 200,
    items: [
      { dishId: "canteen-samsa", quantity: 1 },
      { dishId: "canteen-chicken-sandwich", quantity: 1 },
      { dishId: "canteen-cold-drinks", optionLabel: "Maxi/Fuse 0.5л", quantity: 1 },
    ],
  },
  {
    id: "combo-budget",
    name: "Студенттік эконом",
    badge: "1 000 ₸ дейін",
    description:
      "Ыстық самса мен Askhana қара кофесі — студенттік бюджетке арналған тиімді жұп.",
    discount: 150,
    items: [
      { dishId: "canteen-samsa", quantity: 1 },
      { dishId: "canteen-askhana-americano", quantity: 1 },
    ],
  },
  {
    id: "combo-sweet",
    name: "Тәтті үзіліс",
    badge: "CANTEEN + YoGood",
    description:
      "Қытырлақ круассан мен құлпынай қосылған табиғи йогурт — жеңіл тәтті үзіліс.",
    discount: 180,
    items: [
      { dishId: "canteen-croissant", quantity: 1 },
      { dishId: "yogood-yogurt-strawberry", quantity: 1 },
    ],
  },
];

export function calculateComboSavings(
  items: ReadonlyArray<{ dishId: string; quantity: number }>
): { discount: number; appliedCombos: string[] } {
  const counts = new Map<string, number>();
  for (const item of items) {
    if (!item.dishId || item.quantity <= 0) continue;
    counts.set(item.dishId, (counts.get(item.dishId) ?? 0) + item.quantity);
  }

  let discount = 0;
  const appliedCombos: string[] = [];
  const sortedCombos = [...STUDENT_COMBOS].sort(
    (a, b) => b.discount - a.discount
  );

  for (const combo of sortedCombos) {
    while (
      combo.items.every((req) => (counts.get(req.dishId) ?? 0) >= req.quantity)
    ) {
      for (const req of combo.items) {
        counts.set(req.dishId, (counts.get(req.dishId) ?? 0) - req.quantity);
      }
      discount += combo.discount;
      appliedCombos.push(combo.id);
    }
  }

  return { discount, appliedCombos };
}

// ---------- Стартовое меню ----------

export const MENU_ITEMS: MenuItem[] = [
  // CANTEEN
  {
    id: "canteen-samsa",
    venue: "CANTEEN",
    name: "Сиыр етімен самса",
    category: "Пісірмелер & Сэндвичтер",
    price: 450,
    weight: "140 г",
    description:
      "Қатпарлы алтын түсті қамыр, туралған сиыр еті, пияз және күнжіт дәні. Терезе жанындағы микротолқынды пеште 40 сек жылытуға болады.",
    ingredients: [
      "Сиыр еті",
      "Қатпарлы бидай қамыры",
      "Сары пияз және сары май",
      "Күнжіт дәні, зира, тұз",
    ],
    allergens: ["Глютен", "Сүт өнімдері", "Күнжіт"],
    nutrition: { calories: 360, protein: 14, fat: 19, carbs: 33 },
    prepMinutes: 3,
    image: "/src/assets/images/canteen_samsa_pastry_1795582286061.jpg",
    visualKeywords: [
      "samsa",
      "baked meat pastry",
      "puff pastry triangle",
      "sesame pastry",
    ],
    shelfLifeMinutes: 240,
    preparedMinutesAgo: 18,
    canMicrowave: true,
    isMadeToOrder: false,
    available: true,
  },
  {
    id: "canteen-croissant",
    venue: "CANTEEN",
    name: "Шоколадты круассан",
    category: "Пісірмелер & Сэндвичтер",
    price: 450,
    weight: "110 г",
    description:
      "Таңертең пісірілген қытырлақ қатпарлы круассан, ішінде еріген қара шоколад салмасы.",
    ingredients: [
      "Қатпарлы бидай қамыры",
      "Сары май (82.5%)",
      "Қара шоколад",
      "Жұмыртқа, қант",
    ],
    allergens: ["Глютен", "Сүт өнімдері", "Жұмыртқа"],
    nutrition: { calories: 380, protein: 6, fat: 21, carbs: 42 },
    prepMinutes: 2,
    image: "/src/assets/images/canteen_chocolate_croissant_1795582286506.jpg",
    visualKeywords: [
      "chocolate croissant",
      "pain au chocolat",
      "flaky pastry",
      "bakery croissant",
    ],
    shelfLifeMinutes: 240,
    preparedMinutesAgo: 12,
    canMicrowave: true,
    isMadeToOrder: false,
    available: true,
  },
  {
    id: "canteen-chicken-sandwich",
    venue: "CANTEEN",
    name: "Тауық филесі мен ірімшік сэндвичі",
    category: "Пісірмелер & Сэндвичтер",
    price: 650,
    weight: "190 г",
    description:
      "Дәнді тост наны, пісірілген тауық төс еті, чеддер ірімшігі, қызанақ және салат жапырағы.",
    ingredients: [
      "Тұтас дәнді тост наны",
      "Пісірілген тауық филесі",
      "Чеддер ірімшігі",
      "Қызанақ, салат жапырағы",
    ],
    allergens: ["Глютен", "Сүт өнімдері"],
    nutrition: { calories: 410, protein: 24, fat: 14, carbs: 45 },
    prepMinutes: 3,
    image: "/src/assets/images/canteen_chicken_sandwich_1795582286202.jpg",
    visualKeywords: [
      "chicken sandwich",
      "club sandwich",
      "toast sandwich",
      "cheese lettuce tomato sandwich",
    ],
    shelfLifeMinutes: 300,
    preparedMinutesAgo: 40,
    canMicrowave: true,
    isMadeToOrder: false,
    available: true,
  },
  {
    id: "canteen-sausage-roll",
    venue: "CANTEEN",
    name: "Қамырдағы сосиска",
    category: "Пісірмелер & Сэндвичтер",
    price: 450,
    weight: "120 г",
    description:
      "Жұмсақ ашытқылы қамырға оралған тауық/сиыр сосискасы. Студенттер арасындағы ең тиімді әрі тез тіскебасар.",
    ingredients: [
      "Бидай ұны",
      "Тауық-сиыр сосискасы",
      "Сүт, жұмыртқа",
      "Өсімдік майы",
    ],
    allergens: ["Глютен", "Сүт өнімдері", "Жұмыртқа"],
    nutrition: { calories: 330, protein: 11, fat: 17, carbs: 32 },
    prepMinutes: 2,
    image: "/assets/menu/canteen/canteen_sausage_roll.jpg",
    visualKeywords: ["sausage in dough", "sausage roll", "baked hotdog bun"],
    shelfLifeMinutes: 240,
    preparedMinutesAgo: 210,
    canMicrowave: true,
    isMadeToOrder: false,
    available: true,
  },
  {
    id: "canteen-pirozhki",
    venue: "CANTEEN",
    name: "Картоп пен ет бәліші (Пирожки)",
    category: "Пісірмелер & Сэндвичтер",
    price: 450,
    weight: "130 г",
    description:
      "Жұмсақ пеште пісірілген бәліш. Микротолқында тез жылытуға ыңғайлы.",
    ingredients: [
      "Бидай ұны",
      "Картоп езбесі",
      "Сиыр еті",
      "Қуырылған пияз",
      "Ашытқы, тұз",
    ],
    allergens: ["Глютен"],
    nutrition: { calories: 310, protein: 9, fat: 11, carbs: 43 },
    prepMinutes: 2,
    image: "/assets/menu/canteen/canteen_pirozhki.jpg",
    visualKeywords: ["pirozhki", "baked bun", "potato meat patty"],
    shelfLifeMinutes: 240,
    preparedMinutesAgo: 205,
    canMicrowave: true,
    isMadeToOrder: false,
    available: true,
  },
  {
    id: "canteen-burger",
    venue: "CANTEEN",
    name: "Тауық котлетімен бургер",
    category: "Пісірмелер & Сэндвичтер",
    price: 650,
    weight: "210 г",
    description:
      "Күнжітті тоқаш, тауық котлеті, ірімшік, маринадталған қияр және соус. Микротолқынды пеште 45 сек жылытуға арналған.",
    ingredients: ["Бургер тоқашы", "Тауық котлеті", "Ірімшік", "Қияр, соус"],
    allergens: ["Глютен", "Сүт өнімдері", "Күнжіт"],
    nutrition: { calories: 470, protein: 22, fat: 21, carbs: 46 },
    prepMinutes: 4,
    image: "/assets/menu/canteen/canteen_burger.jpg",
    visualKeywords: ["chicken burger", "sesame bun burger", "fast food burger"],
    shelfLifeMinutes: 240,
    preparedMinutesAgo: 60,
    canMicrowave: true,
    isMadeToOrder: false,
    available: true,
  },
  {
    id: "canteen-cold-drinks",
    venue: "CANTEEN",
    name: "Салқын сусындар (Coca-Cola / Maxi Чай / Fuse Tea)",
    category: "Сусындар & Снэктер",
    price: 450,
    weight: "500 мл",
    description:
      "CANTEEN тоңазытқыш сөресіндегі салқын газдалған сусындар, мұзды шай және ауыз су.",
    ingredients: ["Тазартылған су", "Табиғи шай/цитрус сығындысы"],
    allergens: [],
    nutrition: { calories: 160, protein: 0, fat: 0, carbs: 40 },
    prepMinutes: 1,
    image: "/assets/menu/canteen/canteen_cold_drinks.jpg",
    visualKeywords: ["cola bottle", "iced tea bottle", "bottled water"],
    shelfLifeMinutes: 1440,
    preparedMinutesAgo: 60,
    options: [
      { label: "Су 0.5л", price: 250 },
      { label: "Maxi/Fuse 0.5л", price: 450 },
      { label: "Cola/Fanta 0.5л", price: 500 },
    ],
    canMicrowave: false,
    isMadeToOrder: false,
    available: true,
  },
  {
    id: "canteen-snacks",
    venue: "CANTEEN",
    name: "Шоколад батончик / Снэк (Snickers / Twix / Lays)",
    category: "Сусындар & Снэктер",
    price: 450,
    weight: "70 г",
    description:
      "Сөредегі жылдам тәтті немесе тұзды тіскебасарлар: шоколад батончиктері, печенье, чипсы.",
    ingredients: [
      "Сүтті шоколад / картоп",
      "Қуырылған жержаңғақ / карамель",
    ],
    allergens: ["Глютен", "Сүт өнімдері", "Жержаңғақ"],
    nutrition: { calories: 340, protein: 5, fat: 18, carbs: 41 },
    prepMinutes: 1,
    image: "/assets/menu/canteen/canteen_snacks.jpg",
    visualKeywords: ["chocolate bar", "snickers", "chips pack", "snack"],
    shelfLifeMinutes: 1440,
    preparedMinutesAgo: 60,
    canMicrowave: false,
    isMadeToOrder: false,
    available: true,
  },
  {
    id: "canteen-askhana-americano",
    venue: "CANTEEN",
    name: "Askhana Американо (қара кофе)",
    category: "Сусындар & Снэктер",
    price: 550,
    weight: "250 мл",
    description: "Askhana кофе дәнінен жасалған күшті қара кофе.",
    ingredients: ["Жаңа тартылған Арабика дәні", "Ыстық су"],
    allergens: [],
    nutrition: { calories: 10, protein: 0, fat: 0, carbs: 2 },
    prepMinutes: 3,
    image: "/assets/menu/askhana_americano.jpg",
    visualKeywords: [
      "black coffee",
      "americano paper cup",
      "hot black coffee cup",
    ],
    shelfLifeMinutes: 60,
    preparedMinutesAgo: 0,
    canMicrowave: false,
    isMadeToOrder: true,
    available: true,
  },

  ...URBO_MENU_ITEMS,
  ...YOGOOD_MENU_ITEMS,
  ...WEDRINK_MENU_ITEMS,
];
