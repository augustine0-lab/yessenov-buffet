// Типы и стартовые данные, общие для клиента (React) и сервера (server.ts).
// Сервер импортирует этот файл как "./src/data/menu.ts", поэтому здесь нельзя
// импортировать картинки: пути к фото — обычные строки ("/src/assets/..." бандлит
// плагин copy-unbundled-src-assets, "/assets/..." лежат в public/).
//
// Файл восстановлен по коду проекта и переводам (src/i18n/ru.ts): оригинал не попал
// в git из-за правила "data" в .gitignore. Цены URBO сверены с фото доски меню
// (public/assets/aistudio, 24.11.2026). Цены CANTEEN и YoGood, вес и БЖУ —
// ориентировочные: сверить с реальными перед защитой.

// ---------- Отделы, категории, зоны ----------

export const VENUES = ["Барлығы", "CANTEEN", "URBO coffee", "YoGood", "WeDrink"] as const;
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
  "WeDrink Сүтті шай & Кофе",
  "WeDrink Балмұздақ & Сандэ",
  "WeDrink Жеміс шайлары & Шырындар",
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

// ---------- Фото залов (public/assets/aistudio) ----------

const AISTUDIO = "/assets/aistudio";
export const HERO_IMAGE = `${AISTUDIO}/WhatsApp_Image_2026-11-25_at_09.46.06__3__e9ef166d.jpeg`;
export const VENUE_CANTEEN_IMAGE = `${AISTUDIO}/WhatsApp_Image_2026-11-25_at_09.46.19_0cbb184b.jpeg`;
export const VENUE_URBO_IMAGE = `${AISTUDIO}/WhatsApp_Image_2026-11-25_at_09.45.39_a767e7ec.jpeg`;
export const VENUE_YOGOOD_IMAGE = `${AISTUDIO}/WhatsApp_Image_2026-11-25_at_09.46.04__1__44dff63b.jpeg`;
export const VENUE_MICROWAVE_IMAGE = `${AISTUDIO}/WhatsApp_Image_2026-11-25_at_09.46.05__3__671482d2.jpeg`;
export const VENUE_ATRIUM_IMAGE = `${AISTUDIO}/WhatsApp_Image_2026-11-25_at_09.46.06_18bad893.jpeg`;
export const VENUE_URBO_MENU_IMAGE = `${AISTUDIO}/WhatsApp_Image_2026-11-24_at_10.28.24_50e86c56.jpeg`;
export const VENUE_YOGOOD_MENU_IMAGE = `${AISTUDIO}/WhatsApp_Image_2026-11-25_at_09.48.28_2acbfd5c.jpeg`;
/** WeDrink: фрагмент и полное фото доски меню (снято в WeDrink, 05.12.2026). */
export const VENUE_WEDRINK_IMAGE = `${AISTUDIO}/wedrink_top_stars.jpg`;
export const VENUE_WEDRINK_MENU_IMAGE = `${AISTUDIO}/wedrink_menu.jpg`;

// ---------- Типы меню ----------

export interface Nutrition {
  calories: number;
  protein: number;
  fat: number;
  carbs: number;
}

/** Вариант объёма/вкуса с отдельной ценой (справочно: в корзину идёт price товара). */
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
}

function remainingShelfMinutes(item: MenuItem, nowMs: number): number {
  if (item.expiresAt) {
    return Math.max(0, Math.floor((new Date(item.expiresAt).getTime() - nowMs) / 60000));
  }
  return Math.max(0, item.shelfLifeMinutes - item.preparedMinutesAgo);
}

/**
 * Итоговая цена товара. Скидки не суммируются, берётся бо́льшая:
 * −30 %, если до конца срока ≤ 45 мин (кроме «под заказ»), или скидка дня.
 */
export function getEffectiveDishPrice(item: MenuItem, nowMs: number = Date.now()): EffectivePrice {
  const basePrice = item.price;
  const remainingMinutes = item.isMadeToOrder ? item.shelfLifeMinutes : remainingShelfMinutes(item, nowMs);
  const freshnessPercent =
    !item.isMadeToOrder && remainingMinutes <= FRESHNESS_DISCOUNT_WINDOW_MINUTES
      ? FRESHNESS_DISCOUNT_PERCENT
      : 0;
  const dailyPercent = Math.min(50, Math.max(0, item.dailyDiscountPercent ?? 0));
  const percent = Math.max(freshnessPercent, dailyPercent);
  return {
    price: percent > 0 ? Math.round((basePrice * (100 - percent)) / 100) : basePrice,
    basePrice,
    isDiscounted: percent > 0,
    isDailySpecial: dailyPercent > 0 && dailyPercent >= freshnessPercent,
    remainingMinutes,
  };
}

// ---------- Доставка и баллы ----------

/** Доставка по кампусу бесплатна от этой суммы, ₸. */
export const FREE_DELIVERY_THRESHOLD = 3000;
/** Стоимость доставки в аудиторию, ₸. */
export const STANDARD_DELIVERY_FEE = 300;
/** Начисление: 5 % от суммы выданного заказа. */
export const LOYALTY_EARN_RATE = 0.05;
/** Баллами можно оплатить не более 30 % суммы (1 балл = 1 ₸). */
export const LOYALTY_MAX_SHARE = 0.3;

// ---------- Заказы ----------

export type ServiceMode = "dine_in" | "pickup" | "delivery";
export type PaymentMethod = "online" | "cash" | "card_courier";
export type DeliveryStatus = "received" | "preparing" | "packing" | "delivering" | "delivered";

export interface DeliveryStep {
  key: DeliveryStatus;
  title: string;
  description: string;
}

export const DELIVERY_STEPS: DeliveryStep[] = [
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
    description: "Тапсырыс сөреге қойылды (қажет болса микротолқында жылытуға болады).",
  },
  {
    key: "delivering",
    title: "Үстелге / Аудиторияға жолда",
    description: "Брондалған үстеліңізге апарылуда немесе кампус ішінде жеткізілуде.",
  },
  {
    key: "delivered",
    title: "Берілді",
    description: "Тапсырыс сәтті тапсырылды. Асыңыз дәмді болсын!",
  },
];

export interface OrderItem {
  dishId: string;
  name: string;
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
  paymentMethod: PaymentMethod;
  comment: string;
  items: OrderItem[];
  subtotal: number;
  deliveryFee: number;
  total: number;
  discount?: number;
  promoCode?: string;
  pointsUsed?: number;
  pointsEarned?: number;
  status: DeliveryStatus;
  courierName: string;
  courierPhone: string;
  estimatedMinutes: number;
  createdAt: string;
  timeline: OrderTimelineEntry[];
}

// ---------- Отзывы, промокоды, уведомления ----------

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
  /** Скидка в процентах или null. Задаётся ровно одно из percent / amount. */
  percent: number | null;
  /** Скидка в тенге или null. */
  amount: number | null;
  minTotal: number;
  active: boolean;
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

// ---------- Места в зале ----------

export type SeatStatus = "free" | "occupied" | "leaving";
export type SensorState = "empty" | "seated" | "departed";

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
  sensorState: SensorState;
}

// ---------- ИИ-анализ фото ----------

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

// ---------- Стартовое меню ----------

const IMG = "/src/assets/images";
const MENU_IMG = "/assets/menu";

export const MENU_ITEMS: MenuItem[] = [
  // ===== CANTEEN: выпечка и сэндвичи =====
  {
    id: "canteen-samsa",
    venue: "CANTEEN",
    name: "Сиыр етімен самса",
    category: "Пісірмелер & Сэндвичтер",
    price: 450,
    weight: "150 г",
    description:
      "Қатпарлы алтын түсті қамыр, туралған сиыр еті, пияз және күнжіт дәні. Терезе жанындағы микротолқынды пеште 40 сек жылытуға болады.",
    ingredients: ["Сиыр еті", "Қатпарлы бидай қамыры", "Сары пияз және сары май", "Күнжіт дәні, зира, тұз"],
    allergens: ["Глютен", "Сүт өнімдері", "Күнжіт"],
    nutrition: { calories: 420, protein: 15, fat: 24, carbs: 36 },
    prepMinutes: 2,
    image: `${IMG}/canteen_samsa_pastry_1795582286061.jpg`,
    visualKeywords: ["samsa", "triangular puff pastry", "sesame seeds", "golden baked pastry", "meat pie"],
    shelfLifeMinutes: 360,
    preparedMinutesAgo: 18,
    canMicrowave: true,
  },
  {
    id: "canteen-sosiska",
    venue: "CANTEEN",
    name: "Қамырдағы сосиска",
    category: "Пісірмелер & Сэндвичтер",
    price: 450,
    weight: "120 г",
    description:
      "Жұмсақ ашытқылы қамырға оралған тауық/сиыр сосискасы. Студенттер арасындағы ең тиімді әрі тез тіскебасар.",
    ingredients: ["Бидай ұны", "Тауық-сиыр сосискасы", "Сүт, жұмыртқа", "Өсімдік майы"],
    allergens: ["Глютен", "Сүт өнімдері", "Жұмыртқа"],
    nutrition: { calories: 340, protein: 11, fat: 17, carbs: 35 },
    prepMinutes: 2,
    image: HERO_IMAGE,
    visualKeywords: ["sausage roll", "sausage in dough", "baked bun", "hot dog pastry"],
    shelfLifeMinutes: 360,
    preparedMinutesAgo: 95,
    canMicrowave: true,
  },
  {
    id: "canteen-pirozhki",
    venue: "CANTEEN",
    name: "Картоп пен ет бәліші (Пирожки)",
    category: "Пісірмелер & Сэндвичтер",
    price: 450,
    weight: "130 г",
    description: "Жұмсақ пеште пісірілген бәліш. Микротолқында тез жылытуға ыңғайлы.",
    ingredients: ["Бидай ұны", "Картоп езбесі", "Сиыр еті", "Қуырылған пияз", "Ашытқы, тұз"],
    allergens: ["Глютен", "Жұмыртқа"],
    nutrition: { calories: 310, protein: 9, fat: 12, carbs: 42 },
    prepMinutes: 2,
    image: HERO_IMAGE,
    visualKeywords: ["pirozhki", "baked pie", "oval bun", "potato and meat pastry"],
    // Демонстрация скидки −30%: при старте до конца срока ≈ 30 минут.
    shelfLifeMinutes: 360,
    preparedMinutesAgo: 330,
    canMicrowave: true,
  },
  {
    id: "canteen-croissant",
    venue: "CANTEEN",
    name: "Шоколадты круассан",
    category: "Пісірмелер & Сэндвичтер",
    price: 450,
    weight: "90 г",
    description:
      "Таңертең пісірілген қытырлақ қатпарлы круассан, ішінде еріген қара шоколад салмасы.",
    ingredients: ["Бидай ұны", "Сары май (82.5%)", "Қара шоколад", "Жұмыртқа, қант"],
    allergens: ["Глютен", "Сүт өнімдері", "Жұмыртқа"],
    nutrition: { calories: 360, protein: 6, fat: 20, carbs: 39 },
    prepMinutes: 1,
    image: `${IMG}/canteen_chocolate_croissant_1795582286506.jpg`,
    visualKeywords: ["croissant", "chocolate croissant", "pain au chocolat", "flaky pastry"],
    shelfLifeMinutes: 480,
    preparedMinutesAgo: 12,
    canMicrowave: true,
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
    ingredients: ["Тұтас дәнді тост наны", "Пісірілген тауық филесі", "Чеддер ірімшігі", "Қызанақ, салат жапырағы"],
    allergens: ["Глютен", "Сүт өнімдері"],
    nutrition: { calories: 410, protein: 26, fat: 16, carbs: 38 },
    prepMinutes: 2,
    image: `${IMG}/canteen_chicken_sandwich_1795582286202.jpg`,
    visualKeywords: ["sandwich", "chicken sandwich", "toast", "cheddar", "lettuce", "tomato"],
    shelfLifeMinutes: 720,
    preparedMinutesAgo: 60,
    canMicrowave: true,
  },
  {
    id: "canteen-chicken-burger",
    venue: "CANTEEN",
    name: "Тауық котлетімен бургер",
    category: "Пісірмелер & Сэндвичтер",
    price: 650,
    weight: "200 г",
    description:
      "Күнжітті тоқаш, тауық котлеті, ірімшік, маринадталған қияр және соус. Микротолқынды пеште 45 сек жылытуға арналған.",
    ingredients: ["Бургер тоқашы", "Тауық котлеті", "Ірімшік", "Қияр, соус"],
    allergens: ["Глютен", "Сүт өнімдері", "Жұмыртқа", "Күнжіт"],
    nutrition: { calories: 480, protein: 22, fat: 21, carbs: 48 },
    prepMinutes: 2,
    image: HERO_IMAGE,
    visualKeywords: ["burger", "chicken burger", "sesame bun", "cutlet", "cheese"],
    shelfLifeMinutes: 720,
    preparedMinutesAgo: 120,
    canMicrowave: true,
  },

  // ===== CANTEEN: напитки и снеки =====
  {
    id: "canteen-cold-drinks",
    venue: "CANTEEN",
    name: "Салқын сусындар (Coca-Cola / Maxi Чай / Fuse Tea)",
    category: "Сусындар & Снэктер",
    price: 250,
    weight: "0.5 л",
    description: "CANTEEN тоңазытқыш сөресіндегі салқын газдалған сусындар, мұзды шай және ауыз су.",
    ingredients: ["Тазартылған су", "Табиғи шай/цитрус сығындысы"],
    allergens: [],
    nutrition: { calories: 120, protein: 0, fat: 0, carbs: 30 },
    prepMinutes: 1,
    image: VENUE_CANTEEN_IMAGE,
    visualKeywords: ["soda bottle", "coca-cola", "iced tea bottle", "water bottle", "plastic bottle"],
    shelfLifeMinutes: 1440,
    preparedMinutesAgo: 0,
    options: [
      { label: "Су 0.5л", price: 250 },
      { label: "Maxi/Fuse 0.5л", price: 450 },
      { label: "Cola/Fanta 0.5л", price: 500 },
    ],
  },
  {
    id: "canteen-snacks",
    venue: "CANTEEN",
    name: "Шоколад батончик / Снэк (Snickers / Twix / Lays)",
    category: "Сусындар & Снэктер",
    price: 400,
    weight: "50 г",
    description: "Сөредегі жылдам тәтті немесе тұзды тіскебасарлар: шоколад батончиктері, печенье, чипсы.",
    ingredients: ["Сүтті шоколад / картоп", "Қуырылған жержаңғақ / карамель"],
    allergens: ["Жержаңғақ", "Сүт өнімдері", "Глютен"],
    nutrition: { calories: 250, protein: 4, fat: 12, carbs: 31 },
    prepMinutes: 1,
    image: VENUE_CANTEEN_IMAGE,
    visualKeywords: ["chocolate bar", "snickers", "twix", "chips bag", "snack"],
    shelfLifeMinutes: 1440,
    preparedMinutesAgo: 0,
  },
  {
    id: "canteen-askhana-americano",
    venue: "CANTEEN",
    name: "Askhana Американо (қара кофе)",
    category: "Сусындар & Снэктер",
    price: 500,
    weight: "0.3 л",
    description: "Askhana кофе дәнінен жасалған күшті қара кофе.",
    ingredients: ["Арабика эспрессо", "Ыстық су"],
    allergens: [],
    nutrition: { calories: 10, protein: 0, fat: 0, carbs: 1 },
    prepMinutes: 3,
    image: `${MENU_IMG}/askhana_americano.jpg`,
    visualKeywords: ["black coffee", "americano", "paper cup", "takeaway coffee"],
    shelfLifeMinutes: 30,
    preparedMinutesAgo: 0,
    isMadeToOrder: true,
  },

  // ===== URBO coffee: кофе и горячие напитки (цены — доска URBO) =====
  {
    id: "urbo-espresso",
    venue: "URBO coffee",
    name: "Эспрессо",
    category: "URBO Кофе & Ыстық сусындар",
    price: 790,
    weight: "0.2 л",
    description: "URBO Coffee мәзіріндегі 100% арабикадан дайындалған қанық эспрессо.",
    ingredients: ["Жаңа тартылған Арабика дәні"],
    allergens: [],
    nutrition: { calories: 5, protein: 0, fat: 0, carbs: 1 },
    prepMinutes: 2,
    image: `${MENU_IMG}/askhana_americano.jpg`,
    visualKeywords: ["espresso", "small coffee cup", "crema"],
    shelfLifeMinutes: 30,
    preparedMinutesAgo: 0,
    isMadeToOrder: true,
  },
  {
    id: "urbo-americano",
    venue: "URBO coffee",
    name: "Американо",
    category: "URBO Кофе & Ыстық сусындар",
    price: 890,
    weight: "0.3 л",
    description: "URBO Coffee классикалық американосы: 0.2 л — 790 ₸, 0.3 л — 890 ₸, 0.4 л — 1 190 ₸.",
    ingredients: ["100% Арабика эспрессо", "Ыстық тазартылған су"],
    allergens: [],
    nutrition: { calories: 10, protein: 0, fat: 0, carbs: 1 },
    prepMinutes: 3,
    image: `${MENU_IMG}/askhana_americano.jpg`,
    visualKeywords: ["americano", "black coffee", "coffee cup"],
    shelfLifeMinutes: 30,
    preparedMinutesAgo: 0,
    isMadeToOrder: true,
    options: [
      { label: "0.2 л", price: 790 },
      { label: "0.3 л", price: 890 },
      { label: "0.4 л", price: 1190 },
    ],
  },
  {
    id: "urbo-cappuccino",
    venue: "URBO coffee",
    name: "Капучино",
    category: "URBO Кофе & Ыстық сусындар",
    price: 1190,
    weight: "0.3 л",
    description: "Эспрессо және тығыз сүт көбігі. Көлемдері: 0.2 л — 890 ₸, 0.3 л — 1 190 ₸, 0.4 л — 1 290 ₸.",
    ingredients: ["100% Арабика эспрессо", "Табиғи сүт (3.2%)"],
    allergens: ["Сүт өнімдері (лактоза)"],
    nutrition: { calories: 110, protein: 6, fat: 5, carbs: 9 },
    prepMinutes: 3,
    image: `${IMG}/urbo_cappuccino_cup_1795582286473.jpg`,
    visualKeywords: ["cappuccino", "milk foam", "latte art", "coffee cup"],
    shelfLifeMinutes: 30,
    preparedMinutesAgo: 0,
    isMadeToOrder: true,
    options: [
      { label: "0.2 л", price: 890 },
      { label: "0.3 л", price: 1190 },
      { label: "0.4 л", price: 1290 },
    ],
  },
  {
    id: "urbo-latte",
    venue: "URBO coffee",
    name: "Латте",
    category: "URBO Кофе & Ыстық сусындар",
    price: 1190,
    weight: "0.3 л",
    description: "Жұмсақ сүтті кофе: 0.3 л — 1 190 ₸, 0.4 л — 1 390 ₸.",
    ingredients: ["Арабика эспрессо", "Бумен қыздырылған сүт"],
    allergens: ["Сүт өнімдері (лактоза)"],
    nutrition: { calories: 150, protein: 8, fat: 7, carbs: 12 },
    prepMinutes: 3,
    image: `${MENU_IMG}/latte_art_cup.jpg`,
    visualKeywords: ["latte", "tall milk coffee", "latte art"],
    shelfLifeMinutes: 30,
    preparedMinutesAgo: 0,
    isMadeToOrder: true,
    options: [
      { label: "0.3 л", price: 1190 },
      { label: "0.4 л", price: 1390 },
    ],
  },
  {
    id: "urbo-raf",
    venue: "URBO coffee",
    name: "Раф кофе",
    category: "URBO Кофе & Ыстық сусындар",
    price: 1490,
    weight: "0.3 л",
    description: "Кілегей мен ванильді қантпен шайқалған нәзік кофе: 0.3 л — 1 490 ₸, 0.4 л — 1 690 ₸.",
    ingredients: ["Арабика эспрессо", "Кілегей (10%)", "Ваниль шәрбаты"],
    allergens: ["Сүт өнімдері (лактоза)"],
    nutrition: { calories: 240, protein: 5, fat: 14, carbs: 22 },
    prepMinutes: 4,
    image: `${MENU_IMG}/latte_art_cup.jpg`,
    visualKeywords: ["raf coffee", "creamy coffee", "vanilla coffee"],
    shelfLifeMinutes: 30,
    preparedMinutesAgo: 0,
    isMadeToOrder: true,
    options: [
      { label: "0.3 л", price: 1490 },
      { label: "0.4 л", price: 1690 },
    ],
  },
  {
    id: "urbo-flatwhite-mochaccino",
    venue: "URBO coffee",
    name: "Флэт уайт (0.2 л) / Моккачино (0.3 л)",
    category: "URBO Кофе & Ыстық сусындар",
    price: 1190,
    weight: "0.2 л",
    description:
      "Қос эспрессолы Флэт уайт (0.2 л — 1 190 ₸) немесе шоколадты Моккачино (0.3 л — 1 290 ₸).",
    ingredients: ["Қос Арабика эспрессо", "Сүт", "Қара шоколад (Моккачинода)"],
    allergens: ["Сүт өнімдері (лактоза)"],
    nutrition: { calories: 160, protein: 8, fat: 8, carbs: 14 },
    prepMinutes: 3,
    image: `${IMG}/urbo_cappuccino_cup_1795582286473.jpg`,
    visualKeywords: ["flat white", "mochaccino", "small milk coffee"],
    shelfLifeMinutes: 30,
    preparedMinutesAgo: 0,
    isMadeToOrder: true,
    options: [
      { label: "Флэт уайт 0.2 л", price: 1190 },
      { label: "Моккачино 0.3 л", price: 1290 },
    ],
  },
  {
    id: "urbo-cocoa-hot-chocolate",
    venue: "URBO coffee",
    name: "Какао / Ыстық шоколад (0.3 л)",
    category: "URBO Кофе & Ыстық сусындар",
    price: 990,
    weight: "0.3 л",
    description:
      "Кофеинсіз жылы сусындар: Какао (0.3 л — 990 ₸) және қою Ыстық шоколад (0.3 л — 1 190 ₸).",
    ingredients: ["Табиғи какао / ерітілген шоколад", "Ыстық сүт"],
    allergens: ["Сүт өнімдері"],
    nutrition: { calories: 230, protein: 8, fat: 9, carbs: 30 },
    prepMinutes: 3,
    image: `${MENU_IMG}/coffee_mocha_cup.jpg`,
    visualKeywords: ["cocoa", "hot chocolate", "brown drink", "mug"],
    shelfLifeMinutes: 30,
    preparedMinutesAgo: 0,
    isMadeToOrder: true,
    options: [
      { label: "Какао 0.3 л", price: 990 },
      { label: "Ыстық шоколад 0.3 л", price: 1190 },
    ],
  },
  {
    id: "urbo-mocha-cup",
    venue: "URBO coffee",
    name: "Мокка (қағаз стақан)",
    category: "URBO Кофе & Ыстық сусындар",
    price: 1290,
    weight: "0.3 л",
    description: "Эспрессо, ыстық сүт және шоколад қосылған жұмсақ мокка, жаныңызға ыңғайлы стақанда.",
    ingredients: ["Арабика эспрессо", "Ыстық сүт", "Шоколад сиропы"],
    allergens: ["Сүт өнімдері (лактоза)"],
    nutrition: { calories: 220, protein: 7, fat: 9, carbs: 27 },
    prepMinutes: 3,
    image: `${MENU_IMG}/coffee_mocha_cup.jpg`,
    visualKeywords: ["mocha", "paper coffee cup", "takeaway cup", "chocolate coffee"],
    shelfLifeMinutes: 30,
    preparedMinutesAgo: 0,
    isMadeToOrder: true,
  },
  {
    id: "urbo-latte-art",
    venue: "URBO coffee",
    name: "Латте (латте-арт, Good Coffee)",
    category: "URBO Кофе & Ыстық сусындар",
    price: 1390,
    weight: "0.4 л",
    description: "Сүтті көбікпен безендірілген жұмсақ латте — Good Coffee, Good Day.",
    ingredients: ["Арабика эспрессо", "Бумен қыздырылған сүт"],
    allergens: ["Сүт өнімдері (лактоза)"],
    nutrition: { calories: 190, protein: 10, fat: 9, carbs: 15 },
    prepMinutes: 4,
    image: `${MENU_IMG}/latte_art_cup.jpg`,
    visualKeywords: ["latte art", "heart foam", "ceramic cup", "latte"],
    shelfLifeMinutes: 30,
    preparedMinutesAgo: 0,
    isMadeToOrder: true,
  },

  // ===== URBO coffee: холодный кофе, смузи, милкшейки =====
  {
    id: "urbo-iced-coffee",
    venue: "URBO coffee",
    name: "Айс Латте / Айс Капучино / Айс Американо (0.4 л)",
    category: "URBO Айс кофе, Смузи & Милкшейк",
    price: 1290,
    weight: "0.4 л",
    description:
      "URBO салқын кофелері (0.4 л): Айс Американо — 1 290 ₸, Айс Латте — 1 390 ₸, Айс Капучино — 1 390 ₸.",
    ingredients: ["Арабика эспрессо", "Салқын сүт / су", "Тазартылған мұз"],
    allergens: ["Сүт өнімдері (лактоза)"],
    nutrition: { calories: 140, protein: 6, fat: 6, carbs: 14 },
    prepMinutes: 3,
    image: `${IMG}/urbo_iced_latte_cup_1795582287599.jpg`,
    visualKeywords: ["iced latte", "iced coffee", "plastic cup with ice", "layered milk coffee"],
    shelfLifeMinutes: 30,
    preparedMinutesAgo: 0,
    isMadeToOrder: true,
    options: [
      { label: "Айс Американо", price: 1290 },
      { label: "Айс Латте", price: 1390 },
      { label: "Айс Капучино", price: 1390 },
    ],
  },
  {
    id: "urbo-signature-cold",
    venue: "URBO coffee",
    name: "Фраппучино / Бамбл / Айс фьюри урбечпен (0.4 л)",
    category: "URBO Айс кофе, Смузи & Милкшейк",
    price: 1890,
    weight: "0.4 л",
    description:
      "URBO авторлық салқын коктейльдері (0.4 л): Фраппучино — 1 890 ₸, Бамбл — 2 290 ₸, Айс фьюри урбечпен — 2 490 ₸.",
    ingredients: ["Арабика эспрессо", "Апельсин шырыны / Сүт / Урбеч", "Мұз, карамель"],
    allergens: ["Сүт өнімдері", "Жаңғақ (урбечте)"],
    nutrition: { calories: 260, protein: 6, fat: 9, carbs: 38 },
    prepMinutes: 4,
    image: `${IMG}/urbo_iced_latte_cup_1795582287599.jpg`,
    visualKeywords: ["frappuccino", "bumble coffee", "orange juice coffee", "blended iced coffee"],
    shelfLifeMinutes: 30,
    preparedMinutesAgo: 0,
    isMadeToOrder: true,
    options: [
      { label: "Фраппучино", price: 1890 },
      { label: "Бамбл (апельсин)", price: 2290 },
      { label: "Айс фьюри урбечпен", price: 2490 },
    ],
  },
  {
    id: "urbo-fresh-smoothie",
    venue: "URBO coffee",
    name: "Фрэш & Смузи (0.4 л)",
    category: "URBO Айс кофе, Смузи & Милкшейк",
    price: 2290,
    weight: "0.4 л",
    description:
      "Жаңа сығылған Фрэш (Апельсин / Алма — 2 290 ₸) және табиғи Смузи (Киви-банан / Құлпынай-банан — 2 490 ₸).",
    ingredients: ["Жаңа апельсин / алма", "Киви, құлпынай, банан"],
    allergens: [],
    nutrition: { calories: 190, protein: 2, fat: 1, carbs: 44 },
    prepMinutes: 4,
    image: `${MENU_IMG}/yogood_berry_smoothie.jpg`,
    visualKeywords: ["fresh juice", "orange juice", "smoothie", "fruit drink"],
    shelfLifeMinutes: 30,
    preparedMinutesAgo: 0,
    isMadeToOrder: true,
    options: [
      { label: "Фрэш Апельсин", price: 2290 },
      { label: "Фрэш Алма", price: 2290 },
      { label: "Смузи Киви-банан", price: 2490 },
      { label: "Смузи Құлпынай-банан", price: 2490 },
    ],
  },
  {
    id: "urbo-milkshake",
    venue: "URBO coffee",
    name: "Милк шейк (Банан / Құлпынай / Oreo / Шоколад)",
    category: "URBO Айс кофе, Смузи & Милкшейк",
    price: 1990,
    weight: "0.4 л",
    description: "URBO қою сүтті коктейльдері (0.4 л — 1 990 ₸): Банан, Құлпынай, Oreo немесе Шоколад дәмімен.",
    ingredients: ["Балмұздақ", "Салқын сүт", "Oreo / Банан / Құлпынай / Шоколад"],
    allergens: ["Сүт өнімдері", "Глютен (Oreo-да)"],
    nutrition: { calories: 420, protein: 10, fat: 16, carbs: 58 },
    prepMinutes: 4,
    image: `${MENU_IMG}/yogood_berry_smoothie.jpg`,
    visualKeywords: ["milkshake", "thick shake", "whipped cream", "oreo shake"],
    shelfLifeMinutes: 30,
    preparedMinutesAgo: 0,
    isMadeToOrder: true,
    options: [
      { label: "Банан", price: 1990 },
      { label: "Құлпынай", price: 1990 },
      { label: "Oreo", price: 1990 },
      { label: "Шоколад", price: 1990 },
    ],
  },

  // ===== URBO coffee: авторский чай =====
  {
    id: "urbo-author-tea",
    venue: "URBO coffee",
    name: "URBO Авторлық шай (0.4 л)",
    category: "URBO Авторлық шай",
    price: 1190,
    weight: "0.4 л",
    description:
      "URBO мәзіріндегі барлық авторлық шайлар 1 190 ₸ (0.4 л): Жидек, Қазақша, Мороккан, Ташкент, Шырғанақ, Алма-жебір.",
    ingredients: [
      "Жапырақты қара/көк шай",
      "Табиғи жидек / шырғанақ / лимон-апельсин",
      "Жалбыз, жебір, бал немесе сүт",
    ],
    allergens: [],
    nutrition: { calories: 90, protein: 0, fat: 0, carbs: 22 },
    prepMinutes: 4,
    image: VENUE_URBO_MENU_IMAGE,
    visualKeywords: ["tea pot", "glass teapot", "berry tea", "sea buckthorn tea", "hot tea"],
    shelfLifeMinutes: 30,
    preparedMinutesAgo: 0,
    isMadeToOrder: true,
    options: [
      { label: "Жидек шайы", price: 1190 },
      { label: "Қазақша шай", price: 1190 },
      { label: "Мороккан шайы", price: 1190 },
      { label: "Ташкент шайы", price: 1190 },
      { label: "Шырғанақ шайы", price: 1190 },
      { label: "Алма-жебір шайы", price: 1190 },
    ],
  },

  // ===== YoGood: мороженое и санде =====
  {
    id: "yogood-cone",
    venue: "YoGood",
    name: "Кілегейлі / Қауын балмұздағы (Рожок)",
    category: "YoGood Балмұздақ & Сандей",
    price: 250,
    weight: "90 г",
    description:
      "YoGood бөлімінің ең танымал балмұздағы: Кілегейлі балмұздақ — 250 ₸, Қауын дәмді балмұздақ — 350 ₸.",
    ingredients: ["Табиғи сүт және кілегей", "Ваниль / Қауын сығындысы", "Вафли рожогы"],
    allergens: ["Сүт өнімдері", "Глютен (вафли)"],
    nutrition: { calories: 180, protein: 4, fat: 8, carbs: 23 },
    prepMinutes: 1,
    image: `${IMG}/yogood_ice_cream_yogurt_1795582287990.jpg`,
    visualKeywords: ["ice cream cone", "soft serve", "waffle cone", "melon ice cream"],
    shelfLifeMinutes: 15,
    preparedMinutesAgo: 0,
    isMadeToOrder: true,
    options: [
      { label: "Кілегейлі", price: 250 },
      { label: "Қауын дәмді", price: 350 },
    ],
  },
  {
    id: "yogood-softserve-cone",
    venue: "YoGood",
    name: "Жұмсақ балмұздақ (вафли рожок)",
    category: "YoGood Балмұздақ & Сандей",
    price: 350,
    weight: "110 г",
    description: "Хрустящий вафли рожокқа салынған жұмсақ кілегейлі балмұздақ.",
    ingredients: ["Кілегейлі балмұздақ", "Вафли рожок"],
    allergens: ["Сүт өнімдері", "Глютен (вафли)"],
    nutrition: { calories: 210, protein: 5, fat: 9, carbs: 27 },
    prepMinutes: 1,
    image: `${MENU_IMG}/yogood_softserve_cone.jpg`,
    visualKeywords: ["soft serve cone", "swirl ice cream", "waffle cone"],
    shelfLifeMinutes: 15,
    preparedMinutesAgo: 0,
    isMadeToOrder: true,
  },
  {
    id: "yogood-sundae",
    venue: "YoGood",
    name: "«Алатау шыңы» Сандей балмұздағы",
    category: "YoGood Балмұздақ & Сандей",
    price: 690,
    weight: "150 г",
    description: "Стақандағы жұмсақ балмұздақ пен жеміс/Oreo топпингі — барлық дәмдері 690 ₸.",
    ingredients: ["Кілегейлі жұмсақ балмұздақ", "Жидек/Манго топпингі немесе Oreo/Тапиока"],
    allergens: ["Сүт өнімдері", "Глютен (Oreo-да)"],
    nutrition: { calories: 290, protein: 6, fat: 11, carbs: 42 },
    prepMinutes: 2,
    image: `${IMG}/yogood_ice_cream_yogurt_1795582287990.jpg`,
    visualKeywords: ["sundae", "ice cream cup", "fruit topping", "oreo crumbs"],
    shelfLifeMinutes: 15,
    preparedMinutesAgo: 0,
    isMadeToOrder: true,
    options: [
      { label: "Қаражидек", price: 690 },
      { label: "Тапиока", price: 690 },
      { label: "Шабдалы", price: 690 },
      { label: "Манго", price: 690 },
      { label: "Құлпынай", price: 690 },
      { label: "Шоколад", price: 690 },
    ],
  },

  // ===== YoGood: йогурт и ледяной йогурт =====
  {
    id: "yogood-yogurt",
    venue: "YoGood",
    name: "YoGood Фирмалық табиғи йогурты",
    category: "YoGood Йогурт & Мұзды йогурт",
    price: 990,
    weight: "250 г",
    description:
      "Балғын жемістер мен С дәрумені қосылған табиғи йогурт (990 ₸): Құлпынай, Қаражидек, Манго, Ананас, Маракуйя, Апельсин, Шабдалы.",
    ingredients: ["Табиғи тірі йогурт", "Балғын жеміс пюресі", "С дәрумені"],
    allergens: ["Сүт өнімдері"],
    nutrition: { calories: 210, protein: 8, fat: 6, carbs: 31 },
    prepMinutes: 2,
    image: `${IMG}/yogood_ice_cream_yogurt_1795582287990.jpg`,
    visualKeywords: ["yogurt cup", "fruit yogurt", "parfait", "berry yogurt"],
    shelfLifeMinutes: 30,
    preparedMinutesAgo: 0,
    isMadeToOrder: true,
    options: [
      { label: "Құлпынай", price: 990 },
      { label: "Қаражидек", price: 990 },
      { label: "Манго", price: 990 },
      { label: "Ананас", price: 990 },
      { label: "Маракуйя", price: 990 },
      { label: "Апельсин", price: 990 },
      { label: "Шабдалы", price: 990 },
    ],
  },
  {
    id: "yogood-frozen-yogurt",
    venue: "YoGood",
    name: "Мұзды YoGood топтамасы",
    category: "YoGood Йогурт & Мұзды йогурт",
    price: 990,
    weight: "0.4 л",
    description:
      "Сергітетін мұзды йогурт сусыны (Құлпынай, Манго, Апельсин, Ананас, Маракуйя, Қаражидек, Жүзім): S — 990 ₸, M — 1 290 ₸.",
    ingredients: ["Табиғи йогурт", "Жеміс пюресі", "Ұсақталған мұз"],
    allergens: ["Сүт өнімдері"],
    nutrition: { calories: 230, protein: 7, fat: 4, carbs: 42 },
    prepMinutes: 3,
    image: `${MENU_IMG}/yogood_berry_smoothie.jpg`,
    visualKeywords: ["frozen yogurt drink", "yogurt smoothie", "plastic cup", "pink drink"],
    shelfLifeMinutes: 30,
    preparedMinutesAgo: 0,
    isMadeToOrder: true,
    options: [
      { label: "S · Құлпынай / Манго / Қаражидек", price: 990 },
      { label: "M · Құлпынай / Манго / Қаражидек", price: 1290 },
    ],
  },
  {
    id: "yogood-berry-smoothie",
    venue: "YoGood",
    name: "Жидек смузиі",
    category: "YoGood Йогурт & Мұзды йогурт",
    price: 1190,
    weight: "0.4 л",
    description: "Жидектен жасалған қою, салқын смузи.",
    ingredients: ["Жидек қоспасы", "Йогурт", "Мұз"],
    allergens: ["Сүт өнімдері"],
    nutrition: { calories: 210, protein: 5, fat: 3, carbs: 40 },
    prepMinutes: 3,
    image: `${MENU_IMG}/yogood_berry_smoothie.jpg`,
    visualKeywords: ["berry smoothie", "purple smoothie", "thick fruit drink"],
    shelfLifeMinutes: 30,
    preparedMinutesAgo: 0,
    isMadeToOrder: true,
  },
  {
    id: "yogood-pineapple-smoothie",
    venue: "YoGood",
    name: "Ананас смузиі",
    category: "YoGood Йогурт & Мұзды йогурт",
    price: 1190,
    weight: "0.4 л",
    description: "Ананастың жаңа піскен тілімдерінен жасалған салқын тропикалық смузи.",
    ingredients: ["Ананас", "Йогурт", "Мұз"],
    allergens: ["Сүт өнімдері"],
    nutrition: { calories: 200, protein: 4, fat: 2, carbs: 41 },
    prepMinutes: 3,
    image: `${MENU_IMG}/yogood_pineapple_smoothie.jpg`,
    visualKeywords: ["pineapple smoothie", "yellow smoothie", "tropical drink"],
    shelfLifeMinutes: 30,
    preparedMinutesAgo: 0,
    isMadeToOrder: true,
  },

  // ===== YoGood: фруктовый и молочный чай =====
  {
    id: "yogood-fruit-tea",
    venue: "YoGood",
    name: "YoGood Жеміс шайлары & Лимонад",
    category: "YoGood Жеміс & Сүтті шай",
    price: 390,
    weight: "0.5 л",
    description:
      "YoGood сергітетін жеміс шайлары: Қарақат/Құлпынай-лайм — 390 ₸, Лимонад — 490 ₸, Лайм — 590 ₸, Манго/Маракуйя/Шабдалы — 750 ₸.",
    ingredients: ["Көк/жасыл шай", "Жеміс пюресі", "Лимон, жалбыз, мұз"],
    allergens: [],
    nutrition: { calories: 120, protein: 0, fat: 0, carbs: 30 },
    prepMinutes: 2,
    image: VENUE_YOGOOD_MENU_IMAGE,
    visualKeywords: ["fruit tea", "iced tea", "lemonade", "plastic cup with straw"],
    shelfLifeMinutes: 30,
    preparedMinutesAgo: 0,
    isMadeToOrder: true,
    options: [
      { label: "Қарақат / Құлпынай-лайм", price: 390 },
      { label: "Лимонад", price: 490 },
      { label: "Лайм-лимонад", price: 590 },
      { label: "Манго / Маракуйя / Шабдалы", price: 750 },
    ],
  },
  {
    id: "yogood-passion-tapioca",
    venue: "YoGood",
    name: "Маракуйя шайы тапиокамен",
    category: "YoGood Жеміс & Сүтті шай",
    price: 750,
    weight: "0.5 л",
    description: "Маракуйя шырынды салқын жеміс шайы, тапиока шариктерімен және мұзбен.",
    ingredients: ["Шай негізі", "Маракуйя", "Тапиока шариктері", "Мұз"],
    allergens: [],
    nutrition: { calories: 190, protein: 1, fat: 0, carbs: 46 },
    prepMinutes: 3,
    image: `${MENU_IMG}/yogood_passion_tapioca.jpg`,
    visualKeywords: ["passion fruit tea", "bubble tea", "tapioca pearls", "orange iced tea"],
    shelfLifeMinutes: 30,
    preparedMinutesAgo: 0,
    isMadeToOrder: true,
  },
  {
    id: "yogood-milk-tea",
    venue: "YoGood",
    name: "Сүтті шай (Тапиока / Орео / Манго-жасмин)",
    category: "YoGood Жеміс & Сүтті шай",
    price: 800,
    weight: "0.5 л",
    description: "Боба/тапиока және Oreo қосылған сүтті шайлар: S — 800 ₸, M — 900 ₸.",
    ingredients: ["Қара немесе жасмин шайы", "Сүт", "Тапиока маржаны / Oreo үгіндісі"],
    allergens: ["Сүт өнімдері", "Глютен (Oreo-да)"],
    nutrition: { calories: 280, protein: 4, fat: 7, carbs: 50 },
    prepMinutes: 3,
    image: `${MENU_IMG}/yogood_passion_tapioca.jpg`,
    visualKeywords: ["milk tea", "bubble milk tea", "boba", "oreo milk tea"],
    shelfLifeMinutes: 30,
    preparedMinutesAgo: 0,
    isMadeToOrder: true,
    options: [
      { label: "S · Тапиока / Oreo / Манго", price: 800 },
      { label: "M · Тапиока / Oreo", price: 900 },
    ],
  },
  {
    id: "yogood-ice-cream-drinks",
    venue: "YoGood",
    name: "«Қарлы Алатау» балмұздақты кофе & шай",
    category: "YoGood Жеміс & Сүтті шай",
    price: 650,
    weight: "0.4 л",
    description:
      "Үстінде жұмсақ балмұздақ қалпағы бар салқын сусын: Кофе немесе Құлпынай шайы — 650 ₸, Қара шай — 900 ₸.",
    ingredients: ["Кофе немесе шай негізі", "YoGood кілегейлі балмұздағы", "Мұз"],
    allergens: ["Сүт өнімдері"],
    nutrition: { calories: 230, protein: 4, fat: 8, carbs: 34 },
    prepMinutes: 3,
    image: `${IMG}/urbo_iced_latte_cup_1795582287599.jpg`,
    visualKeywords: ["ice cream float", "coffee with ice cream", "tea with soft serve cap"],
    shelfLifeMinutes: 30,
    preparedMinutesAgo: 0,
    isMadeToOrder: true,
    options: [
      { label: "Балмұздақты кофе", price: 650 },
      { label: "Балмұздақты құлпынай шайы", price: 650 },
      { label: "Балмұздақты қара шай", price: 900 },
    ],
  },

  // ===== WeDrink (цены — фото доски меню в WeDrink, 05.12.2026; вес и БЖУ ориентировочные) =====
  {
    id: "wedrink-milk-tea",
    venue: "WeDrink",
    name: "WeDrink сүтті шайы (Классикалық / Тапиока / Кокос / Қос дәмді)",
    category: "WeDrink Сүтті шай & Кофе",
    price: 700,
    weight: "0.5 л",
    description:
      "Ыстық немесе салқын сүтті шай: Қара қантты тапиока — 700/900 ₸, Кокос және Қос дәмді — 800/900 ₸, Классикалық — 800 ₸.",
    ingredients: ["Қара немесе жасмин шайы", "Сүт", "Тапиока шариктері / кокос"],
    allergens: ["Сүт өнімдері"],
    nutrition: { calories: 290, protein: 4, fat: 8, carbs: 50 },
    prepMinutes: 3,
    image: VENUE_WEDRINK_MENU_IMAGE,
    visualKeywords: ["bubble milk tea", "boba", "milk tea cup", "coconut milk tea", "wedrink cup"],
    shelfLifeMinutes: 30,
    preparedMinutesAgo: 0,
    isMadeToOrder: true,
    options: [
      { label: "Қара қантты тапиока шайы", price: 700 },
      { label: "Қара қантты тапиока шайы (үлкен)", price: 900 },
      { label: "Кокос сүт шайы", price: 800 },
      { label: "Кокос сүт шайы (үлкен)", price: 900 },
      { label: "Қос дәмді сүт шайы", price: 800 },
      { label: "Қос дәмді сүт шайы (үлкен)", price: 900 },
      { label: "Классикалық сүт шайы", price: 800 },
    ],
  },
  {
    id: "wedrink-peach-milk-tea",
    venue: "WeDrink",
    name: "Шабдалы сүт шайы",
    category: "WeDrink Сүтті шай & Кофе",
    price: 800,
    weight: "0.5 л",
    description: "WeDrink «Top Stars» хиті: шабдалы дәмді нәзік сүтті шай, ыстық немесе салқын.",
    ingredients: ["Шай негізі", "Сүт", "Шабдалы"],
    allergens: ["Сүт өнімдері"],
    nutrition: { calories: 270, protein: 4, fat: 7, carbs: 47 },
    prepMinutes: 3,
    image: VENUE_WEDRINK_MENU_IMAGE,
    visualKeywords: ["peach milk tea", "pink milk tea", "peach drink"],
    shelfLifeMinutes: 30,
    preparedMinutesAgo: 0,
    isMadeToOrder: true,
  },
  {
    id: "wedrink-signature-milk-tea",
    venue: "WeDrink",
    name: "Жаңа сүтті шайлар (Шоколад-кокос / Құлпынай-кокос / Орео / Сүтті-Трио)",
    category: "WeDrink Сүтті шай & Кофе",
    price: 750,
    weight: "0.5 л",
    description:
      "WeDrink жаңалықтары: Шоколад-кокос және Құлпынай-кокос шайы — 900 ₸, Орео сүтті шайы — 800/900 ₸, Сүтті-Трио — 750/850 ₸.",
    ingredients: ["Шай негізі", "Сүт", "Кокос / құлпынай / шоколад / Oreo", "Тапиока шариктері"],
    allergens: ["Сүт өнімдері", "Глютен (Oreo-да)"],
    nutrition: { calories: 340, protein: 5, fat: 10, carbs: 58 },
    prepMinutes: 3,
    image: VENUE_WEDRINK_MENU_IMAGE,
    visualKeywords: ["oreo milk tea", "strawberry coconut drink", "chocolate milk tea", "milk tea trio"],
    shelfLifeMinutes: 30,
    preparedMinutesAgo: 0,
    isMadeToOrder: true,
    options: [
      { label: "Сүтті-Трио", price: 750 },
      { label: "Сүтті-Трио (үлкен)", price: 850 },
      { label: "Орео сүтті шайы", price: 800 },
      { label: "Орео сүтті шайы (үлкен)", price: 900 },
      { label: "Шоколад-кокос шайы", price: 900 },
      { label: "Құлпынай-кокос шайы", price: 900 },
    ],
  },
  {
    id: "wedrink-tonton",
    venue: "WeDrink",
    name: "«Тон-тон» сүт патшасы",
    category: "WeDrink Сүтті шай & Кофе",
    price: 1200,
    weight: "0.7 л",
    description: "WeDrink-тің ең үлкен фирмалық сүтті шайы: тапиока және басқа топпингтермен, ыстық немесе салқын.",
    ingredients: ["Шай негізі", "Сүт", "Тапиока шариктері"],
    allergens: ["Сүт өнімдері"],
    nutrition: { calories: 420, protein: 6, fat: 11, carbs: 74 },
    prepMinutes: 4,
    image: VENUE_WEDRINK_MENU_IMAGE,
    visualKeywords: ["large milk tea", "milk tea with toppings", "boba pearls", "jelly"],
    shelfLifeMinutes: 30,
    preparedMinutesAgo: 0,
    isMadeToOrder: true,
  },
  {
    id: "wedrink-coffee",
    venue: "WeDrink",
    name: "WeDrink Латте / Капучино",
    category: "WeDrink Сүтті шай & Кофе",
    price: 600,
    weight: "0.4 л",
    description: "Ыстық немесе салқын Латте және Капучино — екеуі де 600 ₸.",
    ingredients: ["Арабика эспрессо", "Бумен қыздырылған сүт"],
    allergens: ["Сүт өнімдері (лактоза)"],
    nutrition: { calories: 150, protein: 7, fat: 7, carbs: 13 },
    prepMinutes: 3,
    image: VENUE_WEDRINK_MENU_IMAGE,
    visualKeywords: ["latte", "cappuccino", "plastic cup coffee", "iced latte"],
    shelfLifeMinutes: 30,
    preparedMinutesAgo: 0,
    isMadeToOrder: true,
    options: [
      { label: "Латте", price: 600 },
      { label: "Капучино", price: 600 },
    ],
  },
  {
    id: "wedrink-cone",
    venue: "WeDrink",
    name: "Қытырлақ рожоктағы балмұздақ",
    category: "WeDrink Балмұздақ & Сандэ",
    price: 300,
    weight: "100 г",
    description: "WeDrink-тің ең танымал өнімі: қытырлақ вафли рожоктағы жұмсақ балмұздақ (ваниль, матча немесе жаңа шоколад дәмі) — 300 ₸.",
    ingredients: ["Кілегейлі жұмсақ балмұздақ", "Вафли рожок"],
    allergens: ["Сүт өнімдері", "Глютен (вафли)"],
    nutrition: { calories: 200, protein: 4, fat: 8, carbs: 28 },
    prepMinutes: 1,
    image: VENUE_WEDRINK_IMAGE,
    visualKeywords: ["soft serve cone", "matcha ice cream", "vanilla ice cream", "teal cone wrapper"],
    shelfLifeMinutes: 15,
    preparedMinutesAgo: 0,
    isMadeToOrder: true,
  },
  {
    id: "wedrink-sundae",
    venue: "WeDrink",
    name: "WeDrink сандэ (Шоколад / Құлпынай / Шабдалы / Көкжидек / Орео / Про макс)",
    category: "WeDrink Балмұздақ & Сандэ",
    price: 650,
    weight: "200 г",
    description:
      "Жұмсақ балмұздақ пен топпинг: Шоколадты, Құлпынай, Шабдалы, Көкжидек, Шоколадты Орео, Қызыл бұршақ-матча, Қара қантты тапиока және жаңа «Сандэ про макс» — барлығы 650 ₸.",
    ingredients: ["Кілегейлі жұмсақ балмұздақ", "Жидек/Манго топпингі немесе Oreo/Тапиока"],
    allergens: ["Сүт өнімдері", "Глютен (Oreo-да)"],
    nutrition: { calories: 310, protein: 6, fat: 11, carbs: 46 },
    prepMinutes: 2,
    image: VENUE_WEDRINK_IMAGE,
    visualKeywords: ["sundae cup", "ice cream with topping", "oreo sundae", "berry sundae", "matcha red bean"],
    shelfLifeMinutes: 15,
    preparedMinutesAgo: 0,
    isMadeToOrder: true,
    options: [
      { label: "Шоколадты сандэ", price: 650 },
      { label: "Сандэ про макс", price: 650 },
      { label: "Құлпынай сандэ", price: 650 },
      { label: "Шабдалы сандэ", price: 650 },
      { label: "Көкжидек сандэ", price: 650 },
      { label: "Шоколадты Орео сандэ", price: 650 },
      { label: "Қызыл бұршақ-матча сандэ", price: 650 },
      { label: "Қара қантты тапиока сандэ", price: 650 },
    ],
  },
  {
    id: "wedrink-snow-dessert",
    venue: "WeDrink",
    name: "Қарлы десерт (Кофе / Шоколадты Орео / Манго)",
    category: "WeDrink Балмұздақ & Сандэ",
    price: 650,
    weight: "0.4 л",
    description: "Ұсақталған мұз бен балмұздақтан жасалған салқын десерт: Кофе немесе Шоколадты Орео — 650 ₸, Манго — 800 ₸.",
    ingredients: ["Кілегейлі жұмсақ балмұздақ", "Ұсақталған мұз", "Кофе / шоколад, Oreo"],
    allergens: ["Сүт өнімдері", "Глютен (Oreo-да)"],
    nutrition: { calories: 330, protein: 5, fat: 12, carbs: 50 },
    prepMinutes: 3,
    image: VENUE_WEDRINK_MENU_IMAGE,
    visualKeywords: ["frozen dessert cup", "coffee slush", "oreo frappe", "blended ice cream"],
    shelfLifeMinutes: 15,
    preparedMinutesAgo: 0,
    isMadeToOrder: true,
    options: [
      { label: "Кофе қарлы десерт", price: 650 },
      { label: "Шоколадты Орео қарлы десерт", price: 650 },
      { label: "Манго-қарлы десерт", price: 800 },
    ],
  },
  {
    id: "wedrink-milkshake",
    venue: "WeDrink",
    name: "Сүт шарбаты (Құлпынай / Матча / Боба)",
    category: "WeDrink Балмұздақ & Сандэ",
    price: 650,
    weight: "0.5 л",
    description: "Шайқалған салқын сүт коктейлі: Құлпынай, Матча немесе Боба — 650 ₸.",
    ingredients: ["Балмұздақ", "Салқын сүт", "Құлпынай / матча / тапиока"],
    allergens: ["Сүт өнімдері"],
    nutrition: { calories: 380, protein: 9, fat: 13, carbs: 56 },
    prepMinutes: 3,
    image: VENUE_WEDRINK_MENU_IMAGE,
    visualKeywords: ["milkshake", "strawberry milkshake", "matcha milkshake", "boba milkshake"],
    shelfLifeMinutes: 15,
    preparedMinutesAgo: 0,
    isMadeToOrder: true,
    options: [
      { label: "Құлпынай", price: 650 },
      { label: "Матча", price: 650 },
      { label: "Боба", price: 650 },
    ],
  },
  {
    id: "wedrink-lemonade",
    venue: "WeDrink",
    name: "Лимонад & Лимонды шай",
    category: "WeDrink Жеміс шайлары & Шырындар",
    price: 400,
    weight: "0.5 л",
    description: "Мұздай лимонад — 400 ₸, Лимонды қара шай және Мұздай маракуйя шайы — 600 ₸.",
    ingredients: ["Шай негізі", "Лимон, жалбыз, мұз", "Маракуйя"],
    allergens: [],
    nutrition: { calories: 130, protein: 0, fat: 0, carbs: 32 },
    prepMinutes: 2,
    image: VENUE_WEDRINK_MENU_IMAGE,
    visualKeywords: ["lemonade", "lemon tea", "passion fruit tea", "yellow iced drink"],
    shelfLifeMinutes: 30,
    preparedMinutesAgo: 0,
    isMadeToOrder: true,
    options: [
      { label: "Мұздай лимонад", price: 400 },
      { label: "Лимонды қара шай", price: 600 },
      { label: "Мұздай маракуйя шайы", price: 600 },
    ],
  },
  {
    id: "wedrink-fruit-tea",
    venue: "WeDrink",
    name: "Жеміс шайлары (Көкжидек / Алты жүзім / Жүзім-лимон / Таңқурай-апельсин)",
    category: "WeDrink Жеміс шайлары & Шырындар",
    price: 650,
    weight: "0.5 л",
    description:
      "Жеміс кесектері бар шайлар: Көкжидек — 650 ₸, Алты жүзім — 700 ₸, Жүзім-лимон және Таңқурай-апельсин — 800 ₸, Супер жеміс шайы — 1 200 ₸.",
    ingredients: ["Көк/жасыл шай", "Жеміс пюресі", "Жидек кесектері"],
    allergens: [],
    nutrition: { calories: 150, protein: 0, fat: 0, carbs: 37 },
    prepMinutes: 3,
    image: VENUE_WEDRINK_MENU_IMAGE,
    visualKeywords: ["fruit tea", "grape tea", "blueberry tea", "purple iced tea", "fruit pieces"],
    shelfLifeMinutes: 30,
    preparedMinutesAgo: 0,
    isMadeToOrder: true,
    options: [
      { label: "Көкжидек шайы", price: 650 },
      { label: "Алты жүзім шайы", price: 700 },
      { label: "Жүзім-лимон шайы", price: 800 },
      { label: "Таңқурай-апельсин шайы", price: 800 },
      { label: "Супер жеміс шайы", price: 1200 },
    ],
  },
  {
    id: "wedrink-fruit-cocktail",
    venue: "WeDrink",
    name: "Жеміс коктейльдері (Қос маракуйя / Манго-грейпфрут)",
    category: "WeDrink Жеміс шайлары & Шырындар",
    price: 750,
    weight: "0.5 л",
    description: "Тропикалық коктейльдер: Қос дәмді маракуйя — 750 ₸, Манго-грейпфрут — 800 ₸.",
    ingredients: ["Шай негізі", "Маракуйя / манго / грейпфрут", "Мұз"],
    allergens: [],
    nutrition: { calories: 170, protein: 1, fat: 0, carbs: 41 },
    prepMinutes: 3,
    image: VENUE_WEDRINK_MENU_IMAGE,
    visualKeywords: ["passion fruit cocktail", "mango grapefruit drink", "orange iced drink", "seeds"],
    shelfLifeMinutes: 30,
    preparedMinutesAgo: 0,
    isMadeToOrder: true,
    options: [
      { label: "Қос дәмді маракуйя коктейлі", price: 750 },
      { label: "Манго-грейпфрут коктейлі", price: 800 },
    ],
  },
  {
    id: "wedrink-juice",
    venue: "WeDrink",
    name: "Апельсин шырындары",
    category: "WeDrink Жеміс шайлары & Шырындар",
    price: 500,
    weight: "0.5 л",
    description: "Қуатты апельсин шырыны — 500 ₸, Жаңа апельсин миксі — 1 200 ₸.",
    ingredients: ["Жаңа апельсин / алма", "Мұз"],
    allergens: [],
    nutrition: { calories: 160, protein: 1, fat: 0, carbs: 39 },
    prepMinutes: 2,
    image: VENUE_WEDRINK_MENU_IMAGE,
    visualKeywords: ["orange juice", "fresh orange", "orange drink cup"],
    shelfLifeMinutes: 30,
    preparedMinutesAgo: 0,
    isMadeToOrder: true,
    options: [
      { label: "Қуатты апельсин шырыны", price: 500 },
      { label: "Жаңа апельсин миксі", price: 1200 },
    ],
  },
];
