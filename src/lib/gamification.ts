import type { MenuItem, Order } from "../data/menu.ts";
import type { StorageLike } from "./studentProfile.ts";

export const GAMIFICATION_STORAGE_KEY = "yu-gamification-v1";

export type FacultyId =
  | "engineering"
  | "business"
  | "maritime"
  | "pedagogy"
  | "tourism";

export interface CampusFaculty {
  id: FacultyId;
  name: string;
  shortName: string;
  basePoints: number;
  color: string;
}

export interface StudentRank {
  level: number;
  title: string;
  minXp: number;
}

export type AchievementId =
  | "first_order"
  | "silent_lecture"
  | "custom_barista"
  | "lucky_spinner"
  | "fresh_hunter"
  | "four_venues"
  | "courier_hero"
  | "streak_keeper";

export interface AchievementDef {
  id: AchievementId;
  title: string;
  description: string;
  xp: number;
}

export interface UnlockedAchievement extends AchievementDef {
  unlocked: boolean;
  progressLabel?: string;
}

export interface FacultyLeaderboardRow extends CampusFaculty {
  totalPoints: number;
  isUserFaculty: boolean;
  rankIndex: number;
}

export interface GamificationState {
  facultyId: FacultyId;
  customDrinksCreated: number;
  rouletteSpins: number;
  courierCheers: number;
  streakDays: number;
  lastActiveDay: string;
  arcadeWins?: number;
  giftsSent?: number;
  groupOrders?: number;
  battlesWon?: number;
  voiceOrders?: number;
}

export interface GamificationSummary {
  state: GamificationState;
  xp: number;
  rank: StudentRank;
  nextRank: StudentRank | null;
  progressPercent: number;
  unlockedCount: number;
  totalAchievements: number;
  achievements: UnlockedAchievement[];
  leaderboard: FacultyLeaderboardRow[];
}

export const CAMPUS_FACULTIES: ReadonlyArray<CampusFaculty> = [
  {
    id: "engineering",
    name: "Инженерия мектебі",
    shortName: "Инженерия",
    basePoints: 2480,
    color: "#F05A28",
  },
  {
    id: "business",
    name: "Бизнес және құқық мектебі",
    shortName: "Бизнес",
    basePoints: 2210,
    color: "#0D9488",
  },
  {
    id: "maritime",
    name: "Теңіз академиясы",
    shortName: "Теңіз акад.",
    basePoints: 1960,
    color: "#2563EB",
  },
  {
    id: "pedagogy",
    name: "Білім және ғылым мектебі",
    shortName: "Педагогика",
    basePoints: 1840,
    color: "#F59E0B",
  },
  {
    id: "tourism",
    name: "Туризм және сервис мектебі",
    shortName: "Туризм",
    basePoints: 1590,
    color: "#E11D74",
  },
];

export const STUDENT_RANKS: ReadonlyArray<StudentRank> = [
  { level: 1, title: "Самса жаңашылы", minXp: 0 },
  { level: 2, title: "Үзіліс стратегі", minXp: 100 },
  { level: 3, title: "Кофеин магистрі", minXp: 250 },
  { level: 4, title: "Кампус гурманы", minXp: 500 },
  { level: 5, title: "2-қабат аңызы", minXp: 900 },
  { level: 6, title: "Yessenov MVP", minXp: 1500 },
];

export const CAMPUS_ACHIEVEMENTS: ReadonlyArray<AchievementDef> = [
  {
    id: "first_order",
    title: "Алғашқы тапсырыс",
    description: "Кемінде 1 тапсырыс рәсімдеңіз",
    xp: 50,
  },
  {
    id: "silent_lecture",
    title: "Сабаққа кедергісіз",
    description: "Аудиторияға үнсіз жеткізу тапсырысы",
    xp: 60,
  },
  {
    id: "custom_barista",
    title: "Авторлық бариста",
    description: "2D конструкторында авторлық сусын жасаңыз",
    xp: 65,
  },
  {
    id: "lucky_spinner",
    title: "Сәттілік дөңгелегі",
    description: "Үзіліс рулеткасын айналдырыңыз",
    xp: 45,
  },
  {
    id: "fresh_hunter",
    title: "−30% аңшысы",
    description: "Жеңілдік, комбо немесе промокод қолданыңыз",
    xp: 55,
  },
  {
    id: "four_venues",
    title: "4 нүктені көрдім",
    description: "Барлық 4 нүктеден тапсырыс беріп көріңіз",
    xp: 80,
  },
  {
    id: "courier_hero",
    title: "Курьерге рақмет",
    description: "Кампус картасында курьерді қолдаңыз",
    xp: 40,
  },
  {
    id: "streak_keeper",
    title: "Үзіліс стригі",
    description: "Қатарынан 2+ күн немесе 2+ тапсырыс жасаңыз",
    xp: 70,
  },
];

export const DEFAULT_GAMIFICATION_STATE: GamificationState = {
  facultyId: "engineering",
  customDrinksCreated: 0,
  rouletteSpins: 0,
  courierCheers: 0,
  streakDays: 1,
  lastActiveDay: "",
  arcadeWins: 0,
  giftsSent: 0,
  groupOrders: 0,
  battlesWon: 0,
  voiceOrders: 0,
};

const VALID_FACULTIES: ReadonlySet<FacultyId> = new Set([
  "engineering",
  "business",
  "maritime",
  "pedagogy",
  "tourism",
]);

function resolveStorage(storage?: StorageLike | null): StorageLike | null {
  if (storage !== undefined) return storage;
  try {
    return typeof localStorage !== "undefined" ? localStorage : null;
  } catch {
    return null;
  }
}

export function normalizeGamificationState(raw: unknown): GamificationState {
  if (!raw || typeof raw !== "object") {
    return { ...DEFAULT_GAMIFICATION_STATE };
  }
  const obj = raw as Record<string, unknown>;
  const fId =
    typeof obj.facultyId === "string" &&
    VALID_FACULTIES.has(obj.facultyId as FacultyId)
      ? (obj.facultyId as FacultyId)
      : DEFAULT_GAMIFICATION_STATE.facultyId;

  const numOr = (val: unknown, fallback = 0) =>
    Number.isFinite(Number(val)) && Number(val) >= 0
      ? Math.floor(Number(val))
      : fallback;

  return {
    facultyId: fId,
    customDrinksCreated: numOr(obj.customDrinksCreated),
    rouletteSpins: numOr(obj.rouletteSpins),
    courierCheers: numOr(obj.courierCheers),
    streakDays: Math.max(1, numOr(obj.streakDays, 1)),
    lastActiveDay:
      typeof obj.lastActiveDay === "string" ? obj.lastActiveDay : "",
    arcadeWins: numOr(obj.arcadeWins),
    giftsSent: numOr(obj.giftsSent),
    groupOrders: numOr(obj.groupOrders),
    battlesWon: numOr(obj.battlesWon),
    voiceOrders: numOr(obj.voiceOrders),
  };
}

export function loadGamificationState(
  storage?: StorageLike | null
): GamificationState {
  const target = resolveStorage(storage);
  if (!target) return { ...DEFAULT_GAMIFICATION_STATE };
  try {
    const raw = target.getItem(GAMIFICATION_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_GAMIFICATION_STATE };
    return normalizeGamificationState(JSON.parse(raw));
  } catch {
    return { ...DEFAULT_GAMIFICATION_STATE };
  }
}

export function saveGamificationState(
  state: GamificationState,
  storage?: StorageLike | null
): GamificationState {
  const normalized = normalizeGamificationState(state);
  const target = resolveStorage(storage);
  if (!target) return normalized;
  try {
    target.setItem(GAMIFICATION_STORAGE_KEY, JSON.stringify(normalized));
  } catch {
    // ignore storage errors
  }
  return normalized;
}

function getDayString(now: Date): string {
  return now.toISOString().slice(0, 10);
}

export function applyGamificationEvent(
  current: GamificationState,
  event:
    | "custom_drink"
    | "roulette_spin"
    | "courier_cheer"
    | "visit"
    | "arcade_win"
    | "gift_sent"
    | "group_order"
    | "battle_win"
    | "voice_order",
  now: Date = new Date()
): GamificationState {
  const next = { ...current };
  const today = getDayString(now);
  if (next.lastActiveDay && next.lastActiveDay !== today) {
    const prevMs = new Date(next.lastActiveDay).getTime();
    const todayMs = new Date(today).getTime();
    const diffDays = Math.round((todayMs - prevMs) / 86400000);
    if (diffDays === 1) {
      next.streakDays += 1;
    } else if (diffDays > 1) {
      next.streakDays = 1;
    }
  }
  next.lastActiveDay = today;

  if (event === "custom_drink") next.customDrinksCreated += 1;
  if (event === "roulette_spin") next.rouletteSpins += 1;
  if (event === "courier_cheer") next.courierCheers += 1;
  if (event === "arcade_win") next.arcadeWins = (next.arcadeWins ?? 0) + 1;
  if (event === "gift_sent") next.giftsSent = (next.giftsSent ?? 0) + 1;
  if (event === "group_order") next.groupOrders = (next.groupOrders ?? 0) + 1;
  if (event === "battle_win") next.battlesWon = (next.battlesWon ?? 0) + 1;
  if (event === "voice_order") next.voiceOrders = (next.voiceOrders ?? 0) + 1;
  return next;
}

export function computeGamificationSummary(
  state: GamificationState,
  orders: ReadonlyArray<Order>,
  _favoritesCount: number,
  menuItems: ReadonlyArray<MenuItem>
): GamificationSummary {
  const venueByDishId = new Map(menuItems.map((m) => [m.id, m.venue]));
  const distinctVenues = new Set<string>();
  let hasSilentLecture = false;
  let hasCustomDrinkOrder = false;
  let hasDiscountOrder = false;
  let hasRouletteOrder = false;

  for (const order of orders) {
    if (order.classroomDelivery?.dropoffMode === "silent_door") {
      hasSilentLecture = true;
    }
    if ((order.discount ?? 0) > 0 || (order.comboDiscount ?? 0) > 0) {
      hasDiscountOrder = true;
    }
    if (order.promoCode === "LUCKY5") {
      hasRouletteOrder = true;
    }
    for (const item of order.items) {
      const venue = venueByDishId.get(item.dishId);
      if (venue) distinctVenues.add(venue);
      if (item.customDrink) hasCustomDrinkOrder = true;
    }
  }

  const unlockedMap: Record<AchievementId, boolean> = {
    first_order: orders.length >= 1,
    silent_lecture: hasSilentLecture,
    custom_barista: state.customDrinksCreated >= 1 || hasCustomDrinkOrder,
    lucky_spinner: state.rouletteSpins >= 1 || hasRouletteOrder,
    fresh_hunter: hasDiscountOrder,
    four_venues: distinctVenues.size >= 4,
    courier_hero: state.courierCheers >= 1,
    streak_keeper: state.streakDays >= 2 || orders.length >= 2,
  };

  let xp =
    orders.length * 40 +
    state.customDrinksCreated * 20 +
    state.rouletteSpins * 15 +
    state.courierCheers * 15 +
    (state.arcadeWins ?? 0) * 25 +
    (state.giftsSent ?? 0) * 20 +
    (state.groupOrders ?? 0) * 20 +
    (state.battlesWon ?? 0) * 20 +
    (state.voiceOrders ?? 0) * 15;

  const achievements: UnlockedAchievement[] = CAMPUS_ACHIEVEMENTS.map((def) => {
    const unlocked = unlockedMap[def.id];
    if (unlocked) xp += def.xp;
    return {
      ...def,
      unlocked,
      ...(def.id === "four_venues"
        ? { progressLabel: `${Math.min(4, distinctVenues.size)}/4` }
        : {}),
    };
  });

  const unlockedCount = achievements.filter((a) => a.unlocked).length;

  let rank = STUDENT_RANKS[0]!;
  let nextRank: StudentRank | null = null;
  for (let i = 0; i < STUDENT_RANKS.length; i++) {
    const r = STUDENT_RANKS[i]!;
    if (xp >= r.minXp) {
      rank = r;
      nextRank = STUDENT_RANKS[i + 1] ?? null;
    }
  }

  const progressPercent = nextRank
    ? Math.min(
        100,
        Math.max(
          0,
          Math.round(
            ((xp - rank.minXp) / Math.max(1, nextRank.minXp - rank.minXp)) * 100
          )
        )
      )
    : 100;

  const leaderboard: FacultyLeaderboardRow[] = CAMPUS_FACULTIES.map((fac) => ({
    ...fac,
    totalPoints:
      fac.basePoints + (fac.id === state.facultyId ? xp : 0),
    isUserFaculty: fac.id === state.facultyId,
    rankIndex: 0,
  }))
    .sort((a, b) => b.totalPoints - a.totalPoints)
    .map((row, idx) => ({ ...row, rankIndex: idx + 1 }));

  return {
    state,
    xp,
    rank,
    nextRank,
    progressPercent,
    unlockedCount,
    totalAchievements: achievements.length,
    achievements,
    leaderboard,
  };
}
