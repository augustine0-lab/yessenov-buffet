import type { MenuItem } from "../data/menu.ts";
import type { StorageLike } from "./studentProfile.ts";

export const YUSIK_STORAGE_KEY = "yu-yusik-pet-v1";

export type YusikAccessoryId =
  | "none"
  | "scarf"
  | "boba_cup"
  | "glasses"
  | "headphones"
  | "grad_cap";

export type YusikMood =
  | "happy"
  | "coffee_sip"
  | "nom"
  | "excited"
  | "study_zen"
  | "panic_run"
  | "secret_vip";

export type YusikAction =
  | "pet"
  | "add_coffee"
  | "add_food"
  | "add_healthy"
  | "roulette"
  | "swipe_match"
  | "panic_on"
  | "cookie_cracked"
  | "secret_unlock"
  | "order_placed"
  | "arcade_win"
  | "gift_sent"
  | "group_order"
  | "battle_win"
  | "voice_order";

export interface YusikAccessoryDef {
  id: YusikAccessoryId;
  title: string;
  unlockHint: string;
  minXp: number;
}

export interface YusikState {
  satiety: number;
  caffeine: number;
  examLuck: number;
  petsCount: number;
  cookiesCracked: number;
  secretMenuUnlocked: boolean;
  equippedAccessory: YusikAccessoryId;
  mood: YusikMood;
  lastSpeech: string;
  lastUpdated: string;
}

export const YUSIK_ACCESSORIES: ReadonlyArray<YusikAccessoryDef> = [
  {
    id: "none",
    title: "Аксессуарсыз",
    unlockHint: "Табиғи түр",
    minXp: 0,
  },
  {
    id: "scarf",
    title: "Yessenov шарфы",
    unlockHint: "Бірден ашық",
    minXp: 0,
  },
  {
    id: "boba_cup",
    title: "WeDrink стақаны",
    unlockHint: "50 XP немесе 1 тапсырыс",
    minXp: 50,
  },
  {
    id: "glasses",
    title: "Сессия көзілдірігі",
    unlockHint: "120 XP немесе 3 рет сипалау",
    minXp: 120,
  },
  {
    id: "headphones",
    title: "Атриум құлаққабы",
    unlockHint: "200 XP",
    minXp: 200,
  },
  {
    id: "grad_cap",
    title: "Қызыл диплом қалпағы",
    unlockHint: "350 XP немесе Құпия мәзір",
    minXp: 350,
  },
];

export const YUSIK_PET_QUOTES: ReadonlyArray<string> = [
  "Бүгін лифт бос болады, ал самса ыстық шығады!",
  "Каспий желі айтады: бұл аптада А+ бағасы жақын!",
  "Егер код компиляцияланбаса — URBO айс-латте көмектеседі.",
  "Бүгін үзілісте 2-қабаттан бос үстел міндетті түрде табылады!",
  "Ұстаз бүгін үй тапсырмасын тексермей қалуы мүмкін... мүмкін!",
  "YoGood балмұздағы миды салқындатып, зейінді ашады.",
  "Мені сипалағаның үшін рақмет! Сессияда сәттілік +10%.",
  "305-аудиторияға дейін курьер желден де жылдам жетеді!",
  "Тапиокалы шай ішсең, кез келген зертханалық жұмыс оңай өтеді.",
  "Құпия кеңес: логотипті 5 рет бассаң, деканның рецептін көресің!",
];

export const DEFAULT_YUSIK_STATE: YusikState = {
  satiety: 65,
  caffeine: 55,
  examLuck: 70,
  petsCount: 0,
  cookiesCracked: 0,
  secretMenuUnlocked: false,
  equippedAccessory: "scarf",
  mood: "happy",
  lastSpeech: "Сәлем! Мен Юсикпін — 2-қабаттағы Каспий тюленімін!",
  lastUpdated: "",
};

const VALID_ACCESSORIES: ReadonlySet<YusikAccessoryId> = new Set([
  "none",
  "scarf",
  "boba_cup",
  "glasses",
  "headphones",
  "grad_cap",
]);

const VALID_MOODS: ReadonlySet<YusikMood> = new Set([
  "happy",
  "coffee_sip",
  "nom",
  "excited",
  "study_zen",
  "panic_run",
  "secret_vip",
]);

function clampMeter(value: unknown, fallback: number): number {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(0, Math.min(100, Math.round(num)));
}

function resolveStorage(storage?: StorageLike | null): StorageLike | null {
  if (storage !== undefined) return storage;
  try {
    return typeof localStorage !== "undefined" ? localStorage : null;
  } catch {
    return null;
  }
}

export function normalizeYusikState(raw: unknown): YusikState {
  if (!raw || typeof raw !== "object") {
    return { ...DEFAULT_YUSIK_STATE };
  }
  const obj = raw as Record<string, unknown>;
  const equippedAccessory =
    typeof obj.equippedAccessory === "string" &&
    VALID_ACCESSORIES.has(obj.equippedAccessory as YusikAccessoryId)
      ? (obj.equippedAccessory as YusikAccessoryId)
      : DEFAULT_YUSIK_STATE.equippedAccessory;

  const mood =
    typeof obj.mood === "string" && VALID_MOODS.has(obj.mood as YusikMood)
      ? (obj.mood as YusikMood)
      : DEFAULT_YUSIK_STATE.mood;

  const numCount = (v: unknown) =>
    Number.isFinite(Number(v)) && Number(v) >= 0
      ? Math.floor(Number(v))
      : 0;

  return {
    satiety: clampMeter(obj.satiety, DEFAULT_YUSIK_STATE.satiety),
    caffeine: clampMeter(obj.caffeine, DEFAULT_YUSIK_STATE.caffeine),
    examLuck: clampMeter(obj.examLuck, DEFAULT_YUSIK_STATE.examLuck),
    petsCount: numCount(obj.petsCount),
    cookiesCracked: numCount(obj.cookiesCracked),
    secretMenuUnlocked: Boolean(obj.secretMenuUnlocked),
    equippedAccessory,
    mood,
    lastSpeech:
      typeof obj.lastSpeech === "string" && obj.lastSpeech.trim()
        ? obj.lastSpeech
        : DEFAULT_YUSIK_STATE.lastSpeech,
    lastUpdated: typeof obj.lastUpdated === "string" ? obj.lastUpdated : "",
  };
}

export function loadYusikState(storage?: StorageLike | null): YusikState {
  const target = resolveStorage(storage);
  if (!target) return { ...DEFAULT_YUSIK_STATE };
  try {
    const raw = target.getItem(YUSIK_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_YUSIK_STATE };
    return normalizeYusikState(JSON.parse(raw));
  } catch {
    return { ...DEFAULT_YUSIK_STATE };
  }
}

export function saveYusikState(
  state: YusikState,
  storage?: StorageLike | null
): YusikState {
  const normalized = normalizeYusikState(state);
  const target = resolveStorage(storage);
  if (target) {
    try {
      target.setItem(YUSIK_STORAGE_KEY, JSON.stringify(normalized));
    } catch {
      // ignore storage errors
    }
  }
  return normalized;
}

export function isAccessoryUnlocked(
  def: YusikAccessoryDef,
  state: YusikState,
  gamificationXp: number,
  ordersCount: number
): boolean {
  if (def.id === "none" || def.id === "scarf") return true;
  if (def.id === "boba_cup") {
    return gamificationXp >= def.minXp || ordersCount >= 1;
  }
  if (def.id === "glasses") {
    return gamificationXp >= def.minXp || state.petsCount >= 3;
  }
  if (def.id === "grad_cap") {
    return gamificationXp >= def.minXp || state.secretMenuUnlocked;
  }
  return gamificationXp >= def.minXp;
}

export function classifyDishForYusik(
  dish: MenuItem
): "add_coffee" | "add_food" | "add_healthy" {
  if (
    dish.venue === "YoGood" ||
    /йогурт|смузи|фреш/i.test(dish.category)
  ) {
    return "add_healthy";
  }
  if (
    dish.venue === "URBO coffee" ||
    dish.venue === "WeDrink" ||
    /кофе|шай|латте|эспрессо/i.test(dish.name)
  ) {
    return "add_coffee";
  }
  return "add_food";
}

export function applyYusikAction(
  current: YusikState,
  action: YusikAction,
  now: Date = new Date()
): YusikState {
  const next: YusikState = {
    ...current,
    lastUpdated: now.toISOString(),
  };

  switch (action) {
    case "pet": {
      const idx = next.petsCount % YUSIK_PET_QUOTES.length;
      next.petsCount += 1;
      next.examLuck = clampMeter(next.examLuck + 4, 70);
      next.mood = "happy";
      next.lastSpeech =
        YUSIK_PET_QUOTES[idx] ?? DEFAULT_YUSIK_STATE.lastSpeech;
      break;
    }
    case "add_coffee":
      next.caffeine = clampMeter(next.caffeine + 12, 55);
      next.examLuck = clampMeter(next.examLuck + 2, 70);
      next.mood = "coffee_sip";
      next.lastSpeech = "Ммм, кофеин келді! Код пен дәріске толық қуат бар!";
      break;
    case "add_food":
      next.satiety = clampMeter(next.satiety + 14, 65);
      next.mood = "nom";
      next.lastSpeech = "Ыстық тамақ! Юсиктің қуанышы шексіз.";
      break;
    case "add_healthy":
      next.satiety = clampMeter(next.satiety + 10, 65);
      next.examLuck = clampMeter(next.examLuck + 5, 70);
      next.mood = "study_zen";
      next.lastSpeech = "Табиғи йогурт пен дәрумен — миға нағыз суперкүш!";
      break;
    case "roulette":
      next.examLuck = clampMeter(next.examLuck + 8, 70);
      next.mood = "excited";
      next.lastSpeech = "Ого, рулетка айналды! Сәттілік сен жақта!";
      break;
    case "swipe_match":
      next.satiety = clampMeter(next.satiety + 6, 65);
      next.examLuck = clampMeter(next.examLuck + 6, 70);
      next.mood = "excited";
      next.lastSpeech = "100% дәмді мэтч! Керемет таңдау жасадың!";
      break;
    case "panic_on":
      next.caffeine = clampMeter(next.caffeine + 8, 55);
      next.mood = "panic_run";
      next.lastSpeech = "Тезірек! Жүгіреміз — тек 1–2 минуттық өнімдер қалды!";
      break;
    case "cookie_cracked":
      next.cookiesCracked += 1;
      next.examLuck = clampMeter(next.examLuck + 7, 70);
      next.mood = "excited";
      next.lastSpeech = "Печенье жарылды! Бүгінгі болжам саған сәттілік әкеледі!";
      break;
    case "secret_unlock":
      next.secretMenuUnlocked = true;
      next.examLuck = 100;
      next.mood = "secret_vip";
      next.lastSpeech = "Уау! Құпия сессия мәзірі табылды — VIP режим!";
      break;
    case "order_placed":
      next.satiety = clampMeter(next.satiety + 18, 65);
      next.caffeine = clampMeter(next.caffeine + 10, 55);
      next.examLuck = clampMeter(next.examLuck + 10, 70);
      next.mood = "excited";
      next.lastSpeech = "Тапсырыс рәсімделді! Ас болсын, Yessenov батыры!";
      break;
    case "arcade_win":
      next.satiety = clampMeter(next.satiety + 12, 65);
      next.examLuck = clampMeter(next.examLuck + 9, 70);
      next.mood = "excited";
      next.lastSpeech = "Аркадада чемпион болдың! YUSIK7 (−7%) сенікі!";
      break;
    case "gift_sent":
      next.caffeine = clampMeter(next.caffeine + 6, 55);
      next.examLuck = clampMeter(next.examLuck + 10, 70);
      next.mood = "coffee_sip";
      next.lastSpeech = "Қандай жылы сыйлық! Досыңның көңіл-күйі көтеріледі ❤️";
      break;
    case "group_order":
      next.satiety = clampMeter(next.satiety + 15, 65);
      next.examLuck = clampMeter(next.examLuck + 7, 70);
      next.mood = "nom";
      next.lastSpeech = "Бүкіл топпен бірге — арзанырақ әрі қызығырақ!";
      break;
    case "battle_win":
      next.satiety = clampMeter(next.satiety + 8, 65);
      next.examLuck = clampMeter(next.examLuck + 6, 70);
      next.mood = "excited";
      next.lastSpeech = "Дәм шайқасының жеңімпазы таңдалды! Керемет талғам!";
      break;
    case "voice_order":
      next.caffeine = clampMeter(next.caffeine + 5, 55);
      next.examLuck = clampMeter(next.examLuck + 5, 70);
      next.mood = "happy";
      next.lastSpeech = "Дауысыңды бірден түсіндім! Міне, себетің дайын!";
      break;
  }

  return next;
}

export function equipYusikAccessory(
  current: YusikState,
  accessoryId: YusikAccessoryId,
  gamificationXp: number,
  ordersCount: number
): YusikState {
  const def = YUSIK_ACCESSORIES.find((a) => a.id === accessoryId);
  if (!def || !isAccessoryUnlocked(def, current, gamificationXp, ordersCount)) {
    return current;
  }
  return {
    ...current,
    equippedAccessory: accessoryId,
    mood: "happy",
    lastSpeech: "Жаңа стиль жарасып тұр ма? Маған қатты ұнады!",
  };
}
