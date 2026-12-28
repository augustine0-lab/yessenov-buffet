import { formatClassroomAddress } from "../data/classrooms.ts";
import { getDefaultMenuOption } from "../data/menu.ts";
import type { MenuItem } from "../data/menu.ts";
import type { StudentProfile } from "./studentProfile.ts";
import type { GamificationState } from "./gamification.ts";
import type { YusikState } from "./yusikPet.ts";

export const DEFENSE_EVENT_NAME = "yu:defense-action";
export const STAFF_TOKEN_EVENT_NAME = "yu:staff-token-updated";
export const DEFENSE_PENDING_KEY = "yu-defense-pending-v1";
export const DEFENSE_TOUR_STORAGE_KEY = "yu-defense-tour-v1";
export const DEMO_STAFF_PASSWORD = "admin123";
export const STAFF_TOKEN_STORAGE_KEY = "silo-admin-token";

export const DEMO_STORAGE_KEYS_TO_CLEAR: ReadonlyArray<string> = [
  "yu-student-profile-v1",
  "yu-cart-v1",
  "yu-gamification-v1",
  "yu-yusik-pet-v1",
  "yu-arcade-v1",
  "yu-group-order-v1",
  "silo-my-orders",
  "silo-favorites",
  "yu-standalone-state-v1",
];

export type DemoModalKey =
  | "voice"
  | "drink_builder"
  | "swipe"
  | "roulette"
  | "arcade"
  | "gift"
  | "group"
  | "battle"
  | "fortune"
  | "story"
  | "secret"
  | "cart"
  | "kaspi";

export type DemoStaffHash =
  | ""
  | "#/board"
  | "#/kitchen"
  | "#/courier"
  | "#/admin";

export type DemoActionPayload =
  | {
      type: "navigate_tab";
      tab: "menu" | "seats" | "orders" | "campus" | "profile";
      campusSubTab?: "locations" | "planner" | "scanner";
      scrollTo?: "top" | "wow" | "3d";
    }
  | { type: "open_modal"; modal: DemoModalKey }
  | { type: "toggle_panic" }
  | { type: "navigate_hash"; hash: DemoStaffHash; autoStaffLogin?: boolean }
  | { type: "seed_demo_order"; ensureOnly?: boolean }
  | { type: "boost_vip_profile"; openProfile?: boolean }
  | { type: "reset_demo" };

export interface DefenseTourStep {
  id: string;
  stepNumber: number;
  durationHint: string;
  title: string;
  badge: string;
  speakerTip: string;
  clickHint: string;
  action: DemoActionPayload;
  showStaffQuickSwitch?: boolean;
}

export type DemoCatalogGroupId =
  | "order_ai"
  | "social_delivery"
  | "games_wow"
  | "staff_ecosystem";

export interface DemoCatalogItem {
  id: string;
  group: DemoCatalogGroupId;
  emoji: string;
  title: string;
  subtitle: string;
  action: DemoActionPayload;
}

export const DEFENSE_TOUR_STEPS: ReadonlyArray<DefenseTourStep> = [
  {
    id: "menu_overview",
    stepNumber: 1,
    durationHint: "~40 сек",
    title: "Витрина · 4 нүкте & 123 өнім",
    badge: "Бастау",
    speakerTip:
      "Бір платформада 4 кампус нүктесі біріктірілді: CANTEEN, URBO coffee, YoGood және WeDrink — барлығы 123 өнім, фотосуреттері және КБЖУ-мен.",
    clickHint:
      "Нүкте карточкаларын немесе −30% жаңа піскен партия белгісін көрсетіңіз.",
    action: { type: "navigate_tab", tab: "menu", scrollTo: "top" },
  },
  {
    id: "voice_barista",
    stepNumber: 2,
    durationHint: "~45 сек",
    title: "Дауыстық бариста (Голос + NLP)",
    badge: "AI / UX",
    speakerTip:
      "Студент қазақша не орысша айтады — жүйе тағамды, көлемді, мөлшерді және аудиторияны өзі танып, себетті толтырады.",
    clickHint:
      "Микрофонсыз тексеру үшін «2 самса + айс латте (314 ауд.)» демо-фразасын басыңыз.",
    action: { type: "open_modal", modal: "voice" },
  },
  {
    id: "drink_builder",
    stepNumber: 3,
    durationHint: "~40 сек",
    title: "2D авторлық сусын конструкторы",
    badge: "Интерактив",
    speakerTip:
      "Студент сүт түрін, сироп, боба топпингін таңдап, өз атауымен авторлық сусын құрастырады — бағасы мен калориясы лезде есептеледі.",
    clickHint:
      "Бірнеше қабат пен топпинг басып, стақанның 2D-анимациясын көрсетіңіз.",
    action: { type: "open_modal", modal: "drink_builder" },
  },
  {
    id: "hall_3d_radar",
    stepNumber: 4,
    durationHint: "~50 сек",
    title: "3D-зал (WebGL) + Свет + POV + Радар",
    badge: "3D",
    speakerTip:
      "2-қабат залының интерактивті 3D-сұлбасы, үзіліс кезегінің радары, 3 жарық режимі және үстелден көріну (POV) камерасы бар.",
    clickHint:
      "«Түнгі уют» және «Үстелден көрініс» батырмаларын басып, залды айналдырып көрсетіңіз.",
    action: { type: "navigate_tab", tab: "seats", scrollTo: "3d" },
  },
  {
    id: "group_order",
    stepNumber: 5,
    durationHint: "~45 сек",
    title: "Топтық тапсырыс + Kaspi Split Bill",
    badge: "Social",
    speakerTip:
      "Топ болып бір бөлмеде тапсырыс жинайды: 3 000 ₸ жиналса — жеткізу 0 ₸, ал Kaspi бойынша әркімнің үлесі дәл теңгеге дейін бөлінеді.",
    clickHint:
      "«+ Курстас қосу (демо)» батырмасын 2 рет басып, тегін жеткізу шкаласын көрсетіңіз.",
    action: { type: "open_modal", modal: "group" },
  },
  {
    id: "gift_coffee",
    stepNumber: 6,
    durationHint: "~40 сек",
    title: "Досыңа кофе сыйла + PNG открытка",
    badge: "Wow",
    speakerTip:
      "Кез келген аудиторияға досыңа немесе құпия түрде кофе жіберуге болады — жүйе 4:5 PNG открытка жасап, курьерге жазба қалдырады.",
    clickHint:
      "«Құпия жанкүйер ❤️» ауыстырғышын басып, открытканың өзгергенін көрсетіңіз.",
    action: { type: "open_modal", modal: "gift" },
  },
  {
    id: "taste_battle",
    stepNumber: 7,
    durationHint: "~40 сек",
    title: "Дәм шайқасы (1v1) & Геймификация",
    badge: "Ойын",
    speakerTip:
      "Не жеуді білмейтін студенттерге арналған 8 тағамнан тұратын 1v1 турнир. Жеңімпаз бір батырмамен себетке қосылады және XP береді.",
    clickHint:
      "Екі карточканың бірін басып, ширек финалдан финалға дейін жылдам өтіңіз.",
    action: { type: "open_modal", modal: "battle" },
  },
  {
    id: "classroom_delivery",
    stepNumber: 8,
    durationHint: "~50 сек",
    title: "59 аудиторияға жеткізу + Кампус картасы",
    badge: "Логистика",
    speakerTip:
      "Жеткізу 5 корпус пен 59 оқу аудиториясына жұмыс істейді. Сабаққа кедергі келтірмеу үшін «Үнсіз жеткізу» және PIN-код қолданылады.",
    clickHint:
      "Интерактивті бағыт картасын және «Келесі кезең (демо)» батырмасын көрсетіңіз.",
    action: { type: "seed_demo_order", ensureOnly: true },
  },
  {
    id: "profile_yusik",
    stepNumber: 9,
    durationHint: "~45 сек",
    title: "Профиль, Юсик маскоты & Факультеттер",
    badge: "Retention",
    speakerTip:
      "Каспий тюлені Юсик, деңгей жүйесі, 8 жетістік, факультеттер жарысы және құпия сессия мәзірі студенттерді қайта оралуға ынталандырады.",
    clickHint:
      "Юсикті сипалап көріңіз, аксессуарларды және факультеттер рейтингін көрсетіңіз.",
    action: { type: "boost_vip_profile", openProfile: true },
  },
  {
    id: "staff_ecosystem",
    stepNumber: 10,
    durationHint: "~60 сек",
    title: "Қызметкерлер экожүйесі: 4 панель",
    badge: "B2B",
    speakerTip:
      "Тек студент сайты емес, толық цифрлық экожүйе: Ас үй экраны (KDS), Курьер панелі, Тапсырыс таблосы және Әкімші панелі — нақты уақытта синхрондалады.",
    clickHint:
      "Төмендегі батырмалармен KDS → Курьер → Табло → Админ арасында 1 кликпен ауысыңыз.",
    action: { type: "navigate_hash", hash: "#/kitchen", autoStaffLogin: true },
    showStaffQuickSwitch: true,
  },
];

export const DEMO_FEATURE_CATALOG: ReadonlyArray<DemoCatalogItem> = [
  // order_ai
  {
    id: "cat_menu",
    group: "order_ai",
    emoji: "🍽️",
    title: "Мәзір (123 өнім)",
    subtitle: "4 нүкте, сүзгілер, комбо",
    action: { type: "navigate_tab", tab: "menu", scrollTo: "top" },
  },
  {
    id: "cat_voice",
    group: "order_ai",
    emoji: "🎙️",
    title: "Дауыстық бариста",
    subtitle: "Қазақша/орысша + 314 ауд.",
    action: { type: "open_modal", modal: "voice" },
  },
  {
    id: "cat_drink",
    group: "order_ai",
    emoji: "🧋",
    title: "2D сусын конструкторы",
    subtitle: "Сироп, боба, өз атауы",
    action: { type: "open_modal", modal: "drink_builder" },
  },
  {
    id: "cat_panic",
    group: "order_ai",
    emoji: "⚡",
    title: "Паника режимі (5 мин)",
    subtitle: "Тек 1–2 мин дайын өнімдер",
    action: { type: "toggle_panic" },
  },
  {
    id: "cat_scanner",
    group: "order_ai",
    emoji: "📸",
    title: "AI Фото-сканер",
    subtitle: "Фото бойынша тағам табу",
    action: {
      type: "navigate_tab",
      tab: "campus",
      campusSubTab: "scanner",
      scrollTo: "top",
    },
  },
  {
    id: "cat_planner",
    group: "order_ai",
    emoji: "🧠",
    title: "Ақылды таңдау",
    subtitle: "Бюджет & калория жоспары",
    action: {
      type: "navigate_tab",
      tab: "campus",
      campusSubTab: "planner",
      scrollTo: "top",
    },
  },

  // social_delivery
  {
    id: "cat_3d",
    group: "social_delivery",
    emoji: "🪑",
    title: "3D-зал & Кезек радары",
    subtitle: "Таң / Закат / Түн + POV",
    action: { type: "navigate_tab", tab: "seats", scrollTo: "3d" },
  },
  {
    id: "cat_gift",
    group: "social_delivery",
    emoji: "🎁",
    title: "Досыңа кофе сыйла",
    subtitle: "Құпия + PNG открытка",
    action: { type: "open_modal", modal: "gift" },
  },
  {
    id: "cat_group",
    group: "social_delivery",
    emoji: "👥",
    title: "Топтық тапсырыс",
    subtitle: "3 000 ₸ тегін + Split Bill",
    action: { type: "open_modal", modal: "group" },
  },
  {
    id: "cat_tracker",
    group: "social_delivery",
    emoji: "🛵",
    title: "Жеткізу трекері",
    subtitle: "314 аудитория + карта",
    action: { type: "seed_demo_order", ensureOnly: true },
  },
  {
    id: "cat_cart",
    group: "social_delivery",
    emoji: "🛍️",
    title: "Себет (Checkout)",
    subtitle: "Промокод, балл, уақыт",
    action: { type: "open_modal", modal: "cart" },
  },
  {
    id: "cat_kaspi",
    group: "social_delivery",
    emoji: "💳",
    title: "Kaspi QR чек",
    subtitle: "Төлем QR және растау",
    action: { type: "open_modal", modal: "kaspi" },
  },

  // games_wow
  {
    id: "cat_arcade",
    group: "games_wow",
    emoji: "🎮",
    title: "Юсик аркадасы",
    subtitle: "Canvas ойын + YUSIK7 (−7%)",
    action: { type: "open_modal", modal: "arcade" },
  },
  {
    id: "cat_battle",
    group: "games_wow",
    emoji: "🏆",
    title: "Дәм шайқасы (1v1)",
    subtitle: "8 тағам турнир",
    action: { type: "open_modal", modal: "battle" },
  },
  {
    id: "cat_swipe",
    group: "games_wow",
    emoji: "🔥",
    title: "Свайп-меню",
    subtitle: "Оңға-солға мэтч",
    action: { type: "open_modal", modal: "swipe" },
  },
  {
    id: "cat_roulette",
    group: "games_wow",
    emoji: "🎰",
    title: "Үзіліс рулеткасы",
    subtitle: "LUCKY5 (−5%) промокоды",
    action: { type: "open_modal", modal: "roulette" },
  },
  {
    id: "cat_fortune",
    group: "games_wow",
    emoji: "🥠",
    title: "Сәттілік печеньесі",
    subtitle: "Сессия болжамы",
    action: { type: "open_modal", modal: "fortune" },
  },
  {
    id: "cat_story",
    group: "games_wow",
    emoji: "✨",
    title: "Сторис-чек (PNG)",
    subtitle: "Instagram 9:16 карта",
    action: { type: "open_modal", modal: "story" },
  },
  {
    id: "cat_secret",
    group: "games_wow",
    emoji: "🔑",
    title: "Құпия сессия мәзірі",
    subtitle: "VIP рецепттер ашық",
    action: { type: "open_modal", modal: "secret" },
  },
  {
    id: "cat_profile",
    group: "games_wow",
    emoji: "🦭",
    title: "Профиль & Юсик",
    subtitle: "XP, 8 бейдж, факультеттер",
    action: { type: "boost_vip_profile", openProfile: true },
  },

  // staff_ecosystem
  {
    id: "cat_student",
    group: "staff_ecosystem",
    emoji: "🏠",
    title: "Студент витринасы (#/)",
    subtitle: "Негізгі сайтқа оралу",
    action: { type: "navigate_hash", hash: "" },
  },
  {
    id: "cat_kitchen",
    group: "staff_ecosystem",
    emoji: "🍳",
    title: "Ас үй экраны KDS (#/kitchen)",
    subtitle: "Авто-кіру · FIFO чектер",
    action: { type: "navigate_hash", hash: "#/kitchen", autoStaffLogin: true },
  },
  {
    id: "cat_courier",
    group: "staff_ecosystem",
    emoji: "🏃",
    title: "Курьер панелі (#/courier)",
    subtitle: "Авто-кіру · Аудитория PIN",
    action: { type: "navigate_hash", hash: "#/courier", autoStaffLogin: true },
  },
  {
    id: "cat_board",
    group: "staff_ecosystem",
    emoji: "📺",
    title: "Тапсырыс таблосы (#/board)",
    subtitle: "ТВ экран · Дайын нөмірлер",
    action: { type: "navigate_hash", hash: "#/board" },
  },
  {
    id: "cat_admin",
    group: "staff_ecosystem",
    emoji: "⚙️",
    title: "Әкімші панелі (#/admin)",
    subtitle: "Авто-кіру · Мәзір, аналитика",
    action: { type: "navigate_hash", hash: "#/admin", autoStaffLogin: true },
  },
];

export function hasDefenseUrlFlag(search: string): boolean {
  if (!search) return false;
  try {
    const params = new URLSearchParams(search.startsWith("?") ? search : `?${search}`);
    const values = [
      params.get("demo"),
      params.get("defense"),
      params.get("present"),
    ];
    return values.some((v) => v === "1" || v === "true");
  } catch {
    return false;
  }
}

export function formatPresenterTimer(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function getNextTourIndex(
  current: number,
  delta: number,
  total: number = DEFENSE_TOUR_STEPS.length
): number {
  if (total <= 0) return 0;
  const normalized = ((current + delta) % total + total) % total;
  return normalized;
}

export function isStaffHash(hash: string): boolean {
  return (
    hash.startsWith("#/admin") ||
    hash.startsWith("#/kitchen") ||
    hash.startsWith("#/courier") ||
    hash.startsWith("#/board")
  );
}

export function normalizeStaffHash(hash: string): DemoStaffHash {
  if (hash.startsWith("#/admin")) return "#/admin";
  if (hash.startsWith("#/kitchen")) return "#/kitchen";
  if (hash.startsWith("#/courier")) return "#/courier";
  if (hash.startsWith("#/board")) return "#/board";
  return "";
}

export interface DemoOrderRequestPayload {
  customerName: string;
  phone: string;
  address: string;
  serviceMode: "delivery";
  classroomDelivery: {
    buildingId: "main";
    floor: 3;
    room: "314";
    dropoffMode: "silent_door";
  };
  paymentMethod: "online";
  telegramHandle: string;
  comment: string;
  items: Array<{
    dishId: string;
    quantity: number;
    optionLabel?: string;
  }>;
}

export function buildDemoClassroomOrderPayload(
  menuItems: ReadonlyArray<MenuItem>
): DemoOrderRequestPayload {
  const pool = menuItems.filter((item) => item.available !== false);
  const fallbackPool = pool.length > 0 ? pool : [...menuItems];
  const picked: MenuItem[] = [];
  const used = new Set<string>();

  const pickMatch = (venue: MenuItem["venue"], pattern: RegExp) => {
    const found =
      fallbackPool.find(
        (d) => !used.has(d.id) && d.venue === venue && pattern.test(d.name)
      ) ?? fallbackPool.find((d) => !used.has(d.id) && d.venue === venue);
    if (found) {
      used.add(found.id);
      picked.push(found);
    }
  };

  pickMatch("CANTEEN", /самса/i);
  pickMatch("URBO coffee", /айс.*латте|латте/i);
  pickMatch("WeDrink", /боба|тапиока|ірімшік көбік|сүтті шай/i);

  for (const d of fallbackPool) {
    if (picked.length >= 3) break;
    if (used.has(d.id)) continue;
    used.add(d.id);
    picked.push(d);
  }

  return {
    customerName: "Алихан Нұрлан",
    phone: "+7 707 555 23 23",
    address: formatClassroomAddress("main", 3, "314"),
    serviceMode: "delivery",
    classroomDelivery: {
      buildingId: "main",
      floor: 3,
      room: "314",
      dropoffMode: "silent_door",
    },
    paymentMethod: "online",
    telegramHandle: "@alikhan_is23",
    comment: "🎓 Қорғау демо-тапсырысы · 314-аудиторияға үнсіз",
    items: picked.map((dish, idx) => {
      const opt = getDefaultMenuOption(dish);
      return {
        dishId: dish.id,
        quantity: idx === 0 ? 2 : 1,
        ...(opt ? { optionLabel: opt.label } : {}),
      };
    }),
  };
}

export function buildVipDemoBundle(now: Date = new Date()): {
  profile: StudentProfile;
  gamification: GamificationState;
  yusik: YusikState;
} {
  const today = now.toISOString().slice(0, 10);
  return {
    profile: {
      name: "Алихан Нұрлан",
      phone: "+7 707 555 23 23",
      group: "ИС-23",
      defaultAddress: formatClassroomAddress("main", 3, "314"),
      telegramHandle: "@alikhan_is23",
      defaultServiceMode: "delivery",
      excludedAllergens: [],
      autoApplyAllergens: true,
    },
    gamification: {
      facultyId: "engineering",
      customDrinksCreated: 2,
      rouletteSpins: 2,
      courierCheers: 3,
      streakDays: 5,
      lastActiveDay: today,
      arcadeWins: 1,
      giftsSent: 1,
      groupOrders: 1,
      battlesWon: 1,
      voiceOrders: 1,
    },
    yusik: {
      satiety: 94,
      caffeine: 88,
      examLuck: 100,
      petsCount: 5,
      cookiesCracked: 3,
      secretMenuUnlocked: true,
      equippedAccessory: "grad_cap",
      mood: "secret_vip",
      lastSpeech: "Уау! Құпия сессия мәзірі табылды — VIP режим!",
      lastUpdated: now.toISOString(),
    },
  };
}

export function savePendingDefenseAction(action: DemoActionPayload): void {
  try {
    sessionStorage.setItem(DEFENSE_PENDING_KEY, JSON.stringify(action));
  } catch {
    // ignore private browsing errors
  }
}

export function consumePendingDefenseAction(): DemoActionPayload | null {
  try {
    const raw = sessionStorage.getItem(DEFENSE_PENDING_KEY);
    if (!raw) return null;
    sessionStorage.removeItem(DEFENSE_PENDING_KEY);
    const parsed = JSON.parse(raw) as DemoActionPayload;
    return parsed && typeof parsed === "object" && "type" in parsed
      ? parsed
      : null;
  } catch {
    return null;
  }
}

export async function ensureDemoStaffAuth(): Promise<boolean> {
  try {
    if (sessionStorage.getItem(STAFF_TOKEN_STORAGE_KEY)) {
      window.dispatchEvent(new Event(STAFF_TOKEN_EVENT_NAME));
      return true;
    }
    const res = await fetch("/api/admin/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password: DEMO_STAFF_PASSWORD }),
    });
    if (!res.ok) return false;
    const data = (await res.json()) as { token?: string };
    if (data.token) {
      sessionStorage.setItem(STAFF_TOKEN_STORAGE_KEY, data.token);
      window.dispatchEvent(new Event(STAFF_TOKEN_EVENT_NAME));
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

export async function dispatchDefenseAction(
  action: DemoActionPayload
): Promise<void> {
  if (typeof window === "undefined") return;

  if (action.type === "reset_demo") {
    for (const key of DEMO_STORAGE_KEYS_TO_CLEAR) {
      try {
        localStorage.removeItem(key);
      } catch {
        // ignore
      }
    }
    try {
      sessionStorage.removeItem(STAFF_TOKEN_STORAGE_KEY);
      sessionStorage.removeItem(DEFENSE_PENDING_KEY);
    } catch {
      // ignore
    }
    if (window.location.hash) {
      window.location.hash = "";
    }
    window.location.reload();
    return;
  }

  if (action.type === "navigate_hash") {
    if (action.autoStaffLogin) {
      await ensureDemoStaffAuth();
    }
    if (window.location.hash === action.hash || (action.hash === "" && !window.location.hash)) {
      if (action.autoStaffLogin) {
        window.dispatchEvent(new Event(STAFF_TOKEN_EVENT_NAME));
      }
      return;
    }
    window.location.hash = action.hash;
    return;
  }

  if (isStaffHash(window.location.hash)) {
    savePendingDefenseAction(action);
    window.location.hash = "";
    return;
  }

  window.dispatchEvent(
    new CustomEvent<DemoActionPayload>(DEFENSE_EVENT_NAME, { detail: action })
  );
}
