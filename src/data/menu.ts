// Типы и стартовые данные, общие для клиента (React) и сервера (server.ts).
// Сервер импортирует этот файл как "./src/data/menu.ts", поэтому здесь нельзя
// импортировать картинки как ES-модули: пути к фото — обычные строки
// ("/src/assets/..." бандлит плагин copy-unbundled-src-assets, "/assets/..." лежат в public/).
//
// Цены URBO coffee и YoGood сверены с реальными досками меню в public/assets/aistudio.
// Цены CANTEEN (кроме самсы и круассана), вес и КБЖУ — ориентировочные.

import { WEDRINK_MENU_ITEMS } from "./wedrink.ts";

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
  "URBO Айс кофе, Смузи & Милкшейк",
  "URBO Авторлық шай",
  "YoGood Йогурт & Мұзды йогурт",
  "YoGood Балмұздақ & Сандей",
  "YoGood Жеміс & Сүтті шай",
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
export const VENUE_WEDRINK_IMAGE = "/assets/menu/wedrink/venue_wedrink.jpg";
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
      { dishId: "yogood-natural-yogurt", optionLabel: "Құлпынай", quantity: 1 },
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
    image: VENUE_CANTEEN_IMAGE,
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
    image: VENUE_CANTEEN_IMAGE,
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
    image: VENUE_CANTEEN_IMAGE,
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
    image: VENUE_CANTEEN_IMAGE,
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
    image: VENUE_CANTEEN_IMAGE,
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

  // URBO coffee
  {
    id: "urbo-cappuccino",
    venue: "URBO coffee",
    name: "Капучино",
    category: "URBO Кофе & Ыстық сусындар",
    price: 1190,
    weight: "300 мл",
    description:
      "Эспрессо және тығыз сүт көбігі. Көлемдері: 0.2 л — 890 ₸, 0.3 л — 1 190 ₸, 0.4 л — 1 290 ₸.",
    ingredients: ["100% Арабика эспрессо", "Табиғи сүт (3.2%)"],
    allergens: ["Сүт өнімдері (лактоза)"],
    nutrition: { calories: 135, protein: 7, fat: 6, carbs: 12 },
    prepMinutes: 4,
    image: "/src/assets/images/urbo_cappuccino_cup_1795582286473.jpg",
    visualKeywords: [
      "cappuccino",
      "hot coffee cup with foam",
      "latte art coffee",
    ],
    shelfLifeMinutes: 60,
    preparedMinutesAgo: 0,
    options: [
      { label: "0.2 л", price: 890 },
      { label: "0.3 л", price: 1190 },
      { label: "0.4 л", price: 1290 },
    ],
    canMicrowave: false,
    isMadeToOrder: true,
    available: true,
  },
  {
    id: "urbo-latte",
    venue: "URBO coffee",
    name: "Латте",
    category: "URBO Кофе & Ыстық сусындар",
    price: 1190,
    weight: "300 мл",
    description: "Жұмсақ сүтті кофе: 0.3 л — 1 190 ₸, 0.4 л — 1 390 ₸.",
    ingredients: ["Арабика эспрессо", "Бумен қыздырылған сүт"],
    allergens: ["Сүт өнімдері (лактоза)"],
    nutrition: { calories: 165, protein: 8, fat: 7, carbs: 16 },
    prepMinutes: 4,
    image: "/assets/menu/latte_art_cup.jpg",
    visualKeywords: ["caffe latte", "milk coffee", "coffee cup"],
    shelfLifeMinutes: 60,
    preparedMinutesAgo: 0,
    options: [
      { label: "0.3 л", price: 1190 },
      { label: "0.4 л", price: 1390 },
    ],
    canMicrowave: false,
    isMadeToOrder: true,
    available: true,
  },
  {
    id: "urbo-americano",
    venue: "URBO coffee",
    name: "Американо",
    category: "URBO Кофе & Ыстық сусындар",
    price: 790,
    weight: "200 мл",
    description:
      "URBO Coffee классикалық американосы: 0.2 л — 790 ₸, 0.3 л — 890 ₸, 0.4 л — 1 190 ₸.",
    ingredients: ["Жаңа тартылған Арабика дәні", "Ыстық тазартылған су"],
    allergens: [],
    nutrition: { calories: 10, protein: 0, fat: 0, carbs: 2 },
    prepMinutes: 3,
    image: "/assets/menu/askhana_americano.jpg",
    visualKeywords: ["americano", "black coffee", "espresso with water"],
    shelfLifeMinutes: 60,
    preparedMinutesAgo: 0,
    options: [
      { label: "0.2 л", price: 790 },
      { label: "0.3 л", price: 890 },
      { label: "0.4 л", price: 1190 },
    ],
    canMicrowave: false,
    isMadeToOrder: true,
    available: true,
  },
  {
    id: "urbo-espresso",
    venue: "URBO coffee",
    name: "Эспрессо",
    category: "URBO Кофе & Ыстық сусындар",
    price: 790,
    weight: "200 мл",
    description:
      "URBO Coffee мәзіріндегі 100% арабикадан дайындалған қанық эспрессо.",
    ingredients: ["Жаңа тартылған Арабика дәні"],
    allergens: [],
    nutrition: { calories: 5, protein: 0, fat: 0, carbs: 1 },
    prepMinutes: 2,
    image: VENUE_URBO_IMAGE,
    visualKeywords: ["espresso shot", "double espresso", "small coffee cup"],
    shelfLifeMinutes: 30,
    preparedMinutesAgo: 0,
    canMicrowave: false,
    isMadeToOrder: true,
    available: true,
  },
  {
    id: "urbo-raf",
    venue: "URBO coffee",
    name: "Раф кофе",
    category: "URBO Кофе & Ыстық сусындар",
    price: 1490,
    weight: "300 мл",
    description:
      "Кілегей мен ванильді қантпен шайқалған нәзік кофе: 0.3 л — 1 490 ₸, 0.4 л — 1 690 ₸.",
    ingredients: ["Арабика эспрессо", "Кілегей (10%)", "Ваниль шәрбаты"],
    allergens: ["Сүт өнімдері (лактоза)"],
    nutrition: { calories: 260, protein: 5, fat: 14, carbs: 28 },
    prepMinutes: 5,
    image: "/src/assets/images/urbo_cappuccino_cup_1795582286473.jpg",
    visualKeywords: ["raf coffee", "creamy vanilla coffee", "latte foam"],
    shelfLifeMinutes: 60,
    preparedMinutesAgo: 0,
    options: [
      { label: "0.3 л", price: 1490 },
      { label: "0.4 л", price: 1690 },
    ],
    canMicrowave: false,
    isMadeToOrder: true,
    available: true,
  },
  {
    id: "urbo-flat-white-mocha",
    venue: "URBO coffee",
    name: "Флэт уайт (0.2 л) / Моккачино (0.3 л)",
    category: "URBO Кофе & Ыстық сусындар",
    price: 1190,
    weight: "200 / 300 мл",
    description:
      "Қос эспрессолы Флэт уайт (0.2 л — 1 190 ₸) немесе шоколадты Моккачино (0.3 л — 1 290 ₸).",
    ingredients: [
      "Қос Арабика эспрессо",
      "Сүт",
      "Қара шоколад (Моккачинода)",
    ],
    allergens: ["Сүт өнімдері (лактоза)"],
    nutrition: { calories: 195, protein: 7, fat: 8, carbs: 23 },
    prepMinutes: 4,
    image: "/assets/menu/coffee_mocha_cup.jpg",
    visualKeywords: ["flat white", "mochaccino", "chocolate coffee"],
    shelfLifeMinutes: 60,
    preparedMinutesAgo: 0,
    options: [
      { label: "Флэт уайт 0.2 л", price: 1190 },
      { label: "Моккачино 0.3 л", price: 1290 },
    ],
    canMicrowave: false,
    isMadeToOrder: true,
    available: true,
  },
  {
    id: "urbo-cocoa-chocolate",
    venue: "URBO coffee",
    name: "Какао / Ыстық шоколад (0.3 л)",
    category: "URBO Кофе & Ыстық сусындар",
    price: 990,
    weight: "300 мл",
    description:
      "Кофеинсіз жылы сусындар: Какао (0.3 л — 990 ₸) және қою Ыстық шоколад (0.3 л — 1 190 ₸).",
    ingredients: ["Табиғи какао / ерітілген шоколад", "Ыстық сүт"],
    allergens: ["Сүт өнімдері (лактоза)"],
    nutrition: { calories: 250, protein: 8, fat: 10, carbs: 32 },
    prepMinutes: 4,
    image: "/assets/menu/coffee_mocha_cup.jpg",
    visualKeywords: ["hot cocoa", "hot chocolate", "chocolate drink"],
    shelfLifeMinutes: 60,
    preparedMinutesAgo: 0,
    options: [
      { label: "Какао 0.3 л", price: 990 },
      { label: "Ыстық шоколад 0.3 л", price: 1190 },
    ],
    canMicrowave: false,
    isMadeToOrder: true,
    available: true,
  },
  {
    id: "urbo-mocha-cup",
    venue: "URBO coffee",
    name: "Мокка (қағаз стақан)",
    category: "URBO Кофе & Ыстық сусындар",
    price: 1290,
    weight: "300 мл",
    description:
      "Эспрессо, ыстық сүт және шоколад қосылған жұмсақ мокка, жаныңызға ыңғайлы стақанда.",
    ingredients: ["Арабика эспрессо", "Ыстық сүт", "Шоколад сиропы"],
    allergens: ["Сүт өнімдері (лактоза)"],
    nutrition: { calories: 220, protein: 7, fat: 8, carbs: 29 },
    prepMinutes: 4,
    image: "/assets/menu/coffee_mocha_cup.jpg",
    visualKeywords: ["coffee mocha", "paper cup coffee", "chocolate mocha"],
    shelfLifeMinutes: 60,
    preparedMinutesAgo: 0,
    canMicrowave: false,
    isMadeToOrder: true,
    available: true,
  },
  {
    id: "urbo-latte-art",
    venue: "URBO coffee",
    name: "Латте (латте-арт, Good Coffee)",
    category: "URBO Кофе & Ыстық сусындар",
    price: 1190,
    weight: "300 мл",
    description:
      "Сүтті көбікпен безендірілген жұмсақ латте — Good Coffee, Good Day.",
    ingredients: ["Арабика эспрессо", "Бумен қыздырылған сүт"],
    allergens: ["Сүт өнімдері (лактоза)"],
    nutrition: { calories: 165, protein: 8, fat: 7, carbs: 16 },
    prepMinutes: 4,
    image: "/assets/menu/latte_art_cup.jpg",
    visualKeywords: ["latte art cup", "rosetta latte", "good coffee cup"],
    shelfLifeMinutes: 60,
    preparedMinutesAgo: 0,
    canMicrowave: false,
    isMadeToOrder: true,
    available: true,
  },
  {
    id: "urbo-ice-coffee",
    venue: "URBO coffee",
    name: "Айс Латте / Айс Капучино / Айс Американо (0.4 л)",
    category: "URBO Айс кофе, Смузи & Милкшейк",
    price: 1390,
    weight: "400 мл",
    description:
      "URBO салқын кофелері (0.4 л): Айс Американо — 1 290 ₸, Айс Латте — 1 390 ₸, Айс Капучино — 1 390 ₸.",
    ingredients: [
      "100% Арабика эспрессо",
      "Салқын сүт / су",
      "Тазартылған мұз",
    ],
    allergens: ["Сүт өнімдері (лактоза)"],
    nutrition: { calories: 150, protein: 6, fat: 5, carbs: 18 },
    prepMinutes: 4,
    image: "/src/assets/images/urbo_iced_latte_cup_1795582287599.jpg",
    visualKeywords: [
      "iced latte",
      "iced coffee clear cup",
      "cold coffee with ice",
    ],
    shelfLifeMinutes: 60,
    preparedMinutesAgo: 0,
    options: [
      { label: "Айс Американо", price: 1290 },
      { label: "Айс Латте", price: 1390 },
      { label: "Айс Капучино", price: 1390 },
    ],
    canMicrowave: false,
    isMadeToOrder: true,
    available: true,
  },
  {
    id: "urbo-frappuccino-bumble",
    venue: "URBO coffee",
    name: "Фраппучино / Бамбл / Айс фьюри урбечпен (0.4 л)",
    category: "URBO Айс кофе, Смузи & Милкшейк",
    price: 1890,
    weight: "400 мл",
    description:
      "URBO авторлық салқын коктейльдері (0.4 л): Фраппучино — 1 890 ₸, Бамбл — 2 290 ₸, Айс фьюри урбечпен — 2 490 ₸.",
    ingredients: [
      "Арабика эспрессо",
      "Апельсин шырыны / Сүт / Урбеч",
      "Мұз, карамель",
    ],
    allergens: ["Сүт өнімдері (лактоза)", "Жаңғақ (урбечте)"],
    nutrition: { calories: 290, protein: 5, fat: 11, carbs: 42 },
    prepMinutes: 5,
    image: "/src/assets/images/urbo_iced_latte_cup_1795582287599.jpg",
    visualKeywords: [
      "frappuccino",
      "bumble coffee orange",
      "iced coffee cocktail",
    ],
    shelfLifeMinutes: 60,
    preparedMinutesAgo: 0,
    options: [
      { label: "Фраппучино", price: 1890 },
      { label: "Бамбл (апельсин)", price: 2290 },
      { label: "Айс фьюри урбечпен", price: 2490 },
    ],
    canMicrowave: false,
    isMadeToOrder: true,
    available: true,
  },
  {
    id: "urbo-fresh-smoothie",
    venue: "URBO coffee",
    name: "Фрэш & Смузи (0.4 л)",
    category: "URBO Айс кофе, Смузи & Милкшейк",
    price: 2290,
    weight: "400 мл",
    description:
      "Жаңа сығылған Фрэш (Апельсин / Алма — 2 290 ₸) және табиғи Смузи (Киви-банан / Құлпынай-банан — 2 490 ₸).",
    ingredients: ["Жаңа апельсин / алма", "Киви, құлпынай, банан"],
    allergens: [],
    nutrition: { calories: 190, protein: 2, fat: 1, carbs: 44 },
    prepMinutes: 5,
    image: "/assets/menu/yogood_berry_smoothie.jpg",
    visualKeywords: ["fresh orange juice", "kiwi banana smoothie", "berry smoothie"],
    shelfLifeMinutes: 60,
    preparedMinutesAgo: 0,
    options: [
      { label: "Фрэш Апельсин", price: 2290 },
      { label: "Фрэш Алма", price: 2290 },
      { label: "Смузи Киви-банан", price: 2490 },
      { label: "Смузи Құлпынай-банан", price: 2490 },
    ],
    canMicrowave: false,
    isMadeToOrder: true,
    available: true,
  },
  {
    id: "urbo-milkshake",
    venue: "URBO coffee",
    name: "Милк шейк (Банан / Құлпынай / Oreo / Шоколад)",
    category: "URBO Айс кофе, Смузи & Милкшейк",
    price: 1990,
    weight: "400 мл",
    description:
      "URBO қою сүтті коктейльдері (0.4 л — 1 990 ₸): Банан, Құлпынай, Oreo немесе Шоколад дәмімен.",
    ingredients: [
      "Балмұздақ",
      "Салқын сүт",
      "Oreo / Банан / Құлпынай / Шоколад",
    ],
    allergens: ["Сүт өнімдері (лактоза)", "Глютен (Oreo-да)"],
    nutrition: { calories: 380, protein: 8, fat: 15, carbs: 53 },
    prepMinutes: 5,
    image: "/src/assets/images/urbo_iced_latte_cup_1795582287599.jpg",
    visualKeywords: ["milkshake", "oreo milkshake", "strawberry milkshake"],
    shelfLifeMinutes: 60,
    preparedMinutesAgo: 0,
    options: [
      { label: "Банан", price: 1990 },
      { label: "Құлпынай", price: 1990 },
      { label: "Oreo", price: 1990 },
      { label: "Шоколад", price: 1990 },
    ],
    canMicrowave: false,
    isMadeToOrder: true,
    available: true,
  },
  {
    id: "urbo-author-tea",
    venue: "URBO coffee",
    name: "URBO Авторлық шай (0.4 л)",
    category: "URBO Авторлық шай",
    price: 1190,
    weight: "400 мл",
    description:
      "URBO мәзіріндегі барлық авторлық шайлар 1 190 ₸ (0.4 л): Жидек, Қазақша, Мороккан, Ташкент, Шырғанақ, Алма-жебір.",
    ingredients: [
      "Жапырақты қара/көк шай",
      "Табиғи жидек / шырғанақ / лимон-апельсин",
      "Жалбыз, жебір, бал немесе сүт",
    ],
    allergens: [],
    nutrition: { calories: 95, protein: 1, fat: 0, carbs: 22 },
    prepMinutes: 5,
    image: "/src/assets/images/dish_berry_lemonade_1795495295073.jpg",
    visualKeywords: [
      "berry tea",
      "sea buckthorn tea",
      "tashkent tea",
      "fruit author tea",
    ],
    shelfLifeMinutes: 60,
    preparedMinutesAgo: 0,
    options: [
      { label: "Жидек шайы", price: 1190 },
      { label: "Қазақша шай", price: 1190 },
      { label: "Мороккан шайы", price: 1190 },
      { label: "Ташкент шайы", price: 1190 },
      { label: "Шырғанақ шайы", price: 1190 },
      { label: "Алма-жебір шайы", price: 1190 },
    ],
    canMicrowave: false,
    isMadeToOrder: true,
    available: true,
  },

  // YoGood
  {
    id: "yogood-cone",
    venue: "YoGood",
    name: "Кілегейлі / Қауын балмұздағы (Рожок)",
    category: "YoGood Балмұздақ & Сандей",
    price: 250,
    weight: "90 г",
    description:
      "YoGood бөлімінің ең танымал балмұздағы: Кілегейлі балмұздақ — 250 ₸, Қауын дәмді балмұздақ — 350 ₸.",
    ingredients: [
      "Табиғи сүт және кілегей",
      "Ваниль / Қауын сығындысы",
      "Вафли рожогы",
    ],
    allergens: ["Сүт өнімдері", "Глютен (вафли)"],
    nutrition: { calories: 195, protein: 4, fat: 9, carbs: 25 },
    prepMinutes: 2,
    image: "/assets/menu/yogood_softserve_cone.jpg",
    visualKeywords: ["ice cream cone", "soft serve cone", "waffle cone"],
    shelfLifeMinutes: 30,
    preparedMinutesAgo: 0,
    options: [
      { label: "Кілегейлі", price: 250 },
      { label: "Қауын дәмді", price: 350 },
    ],
    canMicrowave: false,
    isMadeToOrder: true,
    available: true,
  },
  {
    id: "yogood-alatau-sundae",
    venue: "YoGood",
    name: "«Алатау шыңы» Сандей балмұздағы",
    category: "YoGood Балмұздақ & Сандей",
    price: 690,
    weight: "180 г",
    description:
      "Стақандағы жұмсақ балмұздақ пен жеміс/Oreo топпингі — барлық дәмдері 690 ₸.",
    ingredients: [
      "Кілегейлі жұмсақ балмұздақ",
      "Жидек/Манго топпингі немесе Oreo/Тапиока",
    ],
    allergens: ["Сүт өнімдері", "Глютен (Oreo-да)"],
    nutrition: { calories: 290, protein: 5, fat: 12, carbs: 40 },
    prepMinutes: 3,
    image: "/src/assets/images/yogood_ice_cream_yogurt_1795582287990.jpg",
    visualKeywords: ["sundae cup", "soft ice cream cup", "oreo sundae"],
    shelfLifeMinutes: 30,
    preparedMinutesAgo: 0,
    options: [
      { label: "Қаражидек", price: 690 },
      { label: "Тапиока", price: 690 },
      { label: "Шабдалы", price: 690 },
      { label: "Манго", price: 690 },
      { label: "Oreo", price: 690 },
    ],
    canMicrowave: false,
    isMadeToOrder: true,
    available: true,
  },
  {
    id: "yogood-natural-yogurt",
    venue: "YoGood",
    name: "YoGood Фирмалық табиғи йогурты",
    category: "YoGood Йогурт & Мұзды йогурт",
    price: 990,
    weight: "300 мл",
    description:
      "Балғын жемістер мен С дәрумені қосылған табиғи йогурт (990 ₸): Құлпынай, Қаражидек, Манго, Ананас, Маракуйя, Апельсин, Шабдалы.",
    ingredients: [
      "Табиғи тірі йогурт",
      "Балғын жеміс пюресі",
      "С дәрумені",
    ],
    allergens: ["Сүт өнімдері"],
    nutrition: { calories: 210, protein: 8, fat: 5, carbs: 33 },
    prepMinutes: 3,
    image: "/src/assets/images/yogood_ice_cream_yogurt_1795582287990.jpg",
    visualKeywords: ["fruit yogurt cup", "fresh yogurt drink", "yogood yogurt"],
    shelfLifeMinutes: 60,
    preparedMinutesAgo: 0,
    options: [
      { label: "Құлпынай", price: 990 },
      { label: "Қаражидек", price: 990 },
      { label: "Манго", price: 990 },
      { label: "Ананас", price: 990 },
      { label: "Маракуйя", price: 990 },
      { label: "Апельсин", price: 990 },
      { label: "Шабдалы", price: 990 },
    ],
    canMicrowave: false,
    isMadeToOrder: true,
    available: true,
  },
  {
    id: "yogood-iced-yogurt",
    venue: "YoGood",
    name: "Мұзды YoGood топтамасы",
    category: "YoGood Йогурт & Мұзды йогурт",
    price: 990,
    weight: "350 / 500 мл",
    description:
      "Сергітетін мұзды йогурт сусыны (Құлпынай, Манго, Апельсин, Ананас, Маракуйя, Қаражидек, Жүзім): S — 990 ₸, M — 1 290 ₸.",
    ingredients: ["Табиғи йогурт", "Жеміс пюресі", "Ұсақталған мұз"],
    allergens: ["Сүт өнімдері"],
    nutrition: { calories: 205, protein: 6, fat: 4, carbs: 36 },
    prepMinutes: 3,
    image: "/assets/menu/yogood_berry_smoothie.jpg",
    visualKeywords: ["iced yogurt", "frozen yogurt smoothie", "mango yogurt"],
    shelfLifeMinutes: 45,
    preparedMinutesAgo: 0,
    options: [
      { label: "S · Құлпынай / Манго / Қаражидек", price: 990 },
      { label: "M · Құлпынай / Манго / Қаражидек", price: 1290 },
    ],
    canMicrowave: false,
    isMadeToOrder: true,
    available: true,
  },
  {
    id: "yogood-fruit-tea",
    venue: "YoGood",
    name: "YoGood Жеміс шайлары & Лимонад",
    category: "YoGood Жеміс & Сүтті шай",
    price: 390,
    weight: "500 мл",
    description:
      "YoGood сергітетін жеміс шайлары: Қарақат/Құлпынай-лайм — 390 ₸, Лимонад — 490 ₸, Лайм — 590 ₸, Манго/Маракуйя/Шабдалы — 750 ₸.",
    ingredients: ["Көк/жасыл шай", "Жеміс пюресі", "Лимон, жалбыз, мұз"],
    allergens: [],
    nutrition: { calories: 145, protein: 0, fat: 0, carbs: 36 },
    prepMinutes: 3,
    image: "/src/assets/images/dish_berry_lemonade_1795495295073.jpg",
    visualKeywords: ["fruit iced tea", "lemonade cup", "mango tea"],
    shelfLifeMinutes: 60,
    preparedMinutesAgo: 0,
    options: [
      { label: "Қарақат / Құлпынай-лайм", price: 390 },
      { label: "Лимонад", price: 490 },
      { label: "Лайм-лимонад", price: 590 },
      { label: "Манго / Маракуйя / Шабдалы", price: 750 },
    ],
    canMicrowave: false,
    isMadeToOrder: true,
    available: true,
  },
  {
    id: "yogood-milk-tea",
    venue: "YoGood",
    name: "Сүтті шай (Тапиока / Орео / Манго-жасмин)",
    category: "YoGood Жеміс & Сүтті шай",
    price: 800,
    weight: "400 / 500 мл",
    description:
      "Боба/тапиока және Oreo қосылған сүтті шайлар: S — 800 ₸, M — 900 ₸.",
    ingredients: [
      "Қара немесе жасмин шайы",
      "Табиғи сүт және кілегей",
      "Тапиока маржаны / Oreo үгіндісі",
    ],
    allergens: ["Сүт өнімдері", "Глютен (Oreo-да)"],
    nutrition: { calories: 310, protein: 5, fat: 9, carbs: 52 },
    prepMinutes: 4,
    image: "/assets/menu/yogood_passion_tapioca.jpg",
    visualKeywords: ["bubble milk tea", "boba tapioca tea", "oreo milk tea"],
    shelfLifeMinutes: 60,
    preparedMinutesAgo: 0,
    options: [
      { label: "S · Тапиока / Oreo / Манго", price: 800 },
      { label: "M · Тапиока / Oreo", price: 900 },
    ],
    canMicrowave: false,
    isMadeToOrder: true,
    available: true,
  },
  {
    id: "yogood-snowy-alatau",
    venue: "YoGood",
    name: "«Қарлы Алатау» балмұздақты кофе & шай",
    category: "YoGood Балмұздақ & Сандей",
    price: 650,
    weight: "400 мл",
    description:
      "Үстінде жұмсақ балмұздақ қалпағы бар салқын сусын: Кофе немесе Құлпынай шайы — 650 ₸, Қара шай — 900 ₸.",
    ingredients: [
      "Кофе немесе шай негізі",
      "YoGood кілегейлі балмұздағы",
      "Мұз",
    ],
    allergens: ["Сүт өнімдері"],
    nutrition: { calories: 255, protein: 5, fat: 9, carbs: 38 },
    prepMinutes: 4,
    image: "/src/assets/images/yogood_ice_cream_yogurt_1795582287990.jpg",
    visualKeywords: [
      "ice cream float",
      "iced tea with ice cream",
      "coffee with soft serve",
    ],
    shelfLifeMinutes: 30,
    preparedMinutesAgo: 0,
    options: [
      { label: "Балмұздақты кофе", price: 650 },
      { label: "Балмұздақты құлпынай шайы", price: 650 },
      { label: "Балмұздақты қара шай", price: 900 },
    ],
    canMicrowave: false,
    isMadeToOrder: true,
    available: true,
  },
  {
    id: "yogood-softserve-cone",
    venue: "YoGood",
    name: "Жұмсақ балмұздақ (вафли рожок)",
    category: "YoGood Балмұздақ & Сандей",
    price: 250,
    weight: "90 г",
    description:
      "Хрустящий вафли рожокқа салынған жұмсақ кілегейлі балмұздақ.",
    ingredients: ["Кілегейлі балмұздақ", "Вафли рожок"],
    allergens: ["Сүт өнімдері", "Глютен (вафли)"],
    nutrition: { calories: 190, protein: 4, fat: 9, carbs: 24 },
    prepMinutes: 2,
    image: "/assets/menu/yogood_softserve_cone.jpg",
    visualKeywords: ["soft serve cone", "vanilla waffle cone", "ice cream"],
    shelfLifeMinutes: 30,
    preparedMinutesAgo: 0,
    canMicrowave: false,
    isMadeToOrder: true,
    available: true,
  },
  {
    id: "yogood-passion-tapioca",
    venue: "YoGood",
    name: "Маракуйя шайы тапиокамен",
    category: "YoGood Жеміс & Сүтті шай",
    price: 750,
    weight: "500 мл",
    description:
      "Маракуйя шырынды салқын жеміс шайы, тапиока шариктерімен және мұзбен.",
    ingredients: ["Шай негізі", "Маракуйя", "Тапиока шариктері", "Мұз"],
    allergens: [],
    nutrition: { calories: 230, protein: 1, fat: 0, carbs: 56 },
    prepMinutes: 3,
    image: "/assets/menu/yogood_passion_tapioca.jpg",
    visualKeywords: [
      "passion fruit tea tapioca",
      "boba fruit tea",
      "yellow bubble tea",
    ],
    shelfLifeMinutes: 60,
    preparedMinutesAgo: 0,
    canMicrowave: false,
    isMadeToOrder: true,
    available: true,
  },
  {
    id: "yogood-berry-smoothie",
    venue: "YoGood",
    name: "Жидек смузиі",
    category: "YoGood Йогурт & Мұзды йогурт",
    price: 990,
    weight: "350 мл",
    description: "Жидектен жасалған қою, салқын смузи.",
    ingredients: ["Жидек қоспасы", "Йогурт", "Ұсақталған мұз"],
    allergens: ["Сүт өнімдері"],
    nutrition: { calories: 195, protein: 6, fat: 4, carbs: 34 },
    prepMinutes: 4,
    image: "/assets/menu/yogood_berry_smoothie.jpg",
    visualKeywords: ["berry smoothie", "pink yogurt smoothie", "strawberry berry drink"],
    shelfLifeMinutes: 45,
    preparedMinutesAgo: 0,
    canMicrowave: false,
    isMadeToOrder: true,
    available: true,
  },
  {
    id: "yogood-pineapple-smoothie",
    venue: "YoGood",
    name: "Ананас смузиі",
    category: "YoGood Йогурт & Мұзды йогурт",
    price: 990,
    weight: "350 мл",
    description:
      "Ананастың жаңа піскен тілімдерінен жасалған салқын тропикалық смузи.",
    ingredients: ["Ананас", "Табиғи йогурт", "Ұсақталған мұз"],
    allergens: ["Сүт өнімдері"],
    nutrition: { calories: 185, protein: 5, fat: 3, carbs: 34 },
    prepMinutes: 4,
    image: "/assets/menu/yogood_pineapple_smoothie.jpg",
    visualKeywords: ["pineapple smoothie", "yellow tropical smoothie"],
    shelfLifeMinutes: 45,
    preparedMinutesAgo: 0,
    canMicrowave: false,
    isMadeToOrder: true,
    available: true,
  },
  ...WEDRINK_MENU_ITEMS,
];
