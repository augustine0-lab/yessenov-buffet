import type { StorageLike } from "./studentProfile.ts";

export const ARCADE_STORAGE_KEY = "yu-arcade-v1";
export const ARCADE_PROMO_CODE = "YUSIK7";
export const ARCADE_WIN_SCORE = 120;
export const ARCADE_DURATION_SEC = 35;
export const ARCADE_MAX_LIVES = 3;

export type ArcadeItemKind =
  | "samsa"
  | "boba"
  | "latte"
  | "yogood"
  | "golden_samsa"
  | "exam_f"
  | "spilled_coffee";

export interface ArcadeItemDef {
  kind: ArcadeItemKind;
  label: string;
  emoji: string;
  points: number;
  isHazard: boolean;
  color: string;
  ringColor: string;
  weight: number;
  speedScale: number;
  radius: number;
}

export interface ArcadeStats {
  highScore: number;
  gamesPlayed: number;
  totalCaught: number;
  promoUnlocked: boolean;
}

export interface ArcadeCatchState {
  score: number;
  combo: number;
  lives: number;
}

export interface ArcadeCatchOutcome extends ArcadeCatchState {
  deltaPoints: number;
  comboBoosted: boolean;
  lostLife: boolean;
}

export const ARCADE_ITEMS: ReadonlyArray<ArcadeItemDef> = [
  {
    kind: "samsa",
    label: "Самса",
    emoji: "🥟",
    points: 15,
    isHazard: false,
    color: "#FFF1E3",
    ringColor: "#F05A28",
    weight: 28,
    speedScale: 1.0,
    radius: 22,
  },
  {
    kind: "boba",
    label: "WeDrink боба",
    emoji: "🧋",
    points: 18,
    isHazard: false,
    color: "#FCE7F3",
    ringColor: "#E11D74",
    weight: 20,
    speedScale: 1.08,
    radius: 22,
  },
  {
    kind: "latte",
    label: "URBO латте",
    emoji: "☕",
    points: 15,
    isHazard: false,
    color: "#FEF3C7",
    ringColor: "#B45309",
    weight: 20,
    speedScale: 1.05,
    radius: 21,
  },
  {
    kind: "yogood",
    label: "YoGood",
    emoji: "🍦",
    points: 20,
    isHazard: false,
    color: "#E0F2FE",
    ringColor: "#0284C7",
    weight: 16,
    speedScale: 1.12,
    radius: 21,
  },
  {
    kind: "golden_samsa",
    label: "Алтын самса",
    emoji: "🌟",
    points: 45,
    isHazard: false,
    color: "#FEF9C3",
    ringColor: "#D97706",
    weight: 7,
    speedScale: 1.32,
    radius: 24,
  },
  {
    kind: "exam_f",
    label: "Пересдача (F)",
    emoji: "📉",
    points: 0,
    isHazard: true,
    color: "#FEE2E2",
    ringColor: "#DC2626",
    weight: 11,
    speedScale: 1.2,
    radius: 22,
  },
  {
    kind: "spilled_coffee",
    label: "Төгілген кофе",
    emoji: "💦",
    points: 0,
    isHazard: true,
    color: "#F3E8FF",
    ringColor: "#7E22CE",
    weight: 8,
    speedScale: 1.14,
    radius: 20,
  },
];

export const DEFAULT_ARCADE_STATS: ArcadeStats = {
  highScore: 0,
  gamesPlayed: 0,
  totalCaught: 0,
  promoUnlocked: false,
};

function resolveStorage(storage?: StorageLike | null): StorageLike | null {
  if (storage !== undefined) return storage;
  try {
    return typeof localStorage !== "undefined" ? localStorage : null;
  } catch {
    return null;
  }
}

export function normalizeArcadeStats(raw: unknown): ArcadeStats {
  if (!raw || typeof raw !== "object") {
    return { ...DEFAULT_ARCADE_STATS };
  }
  const obj = raw as Record<string, unknown>;
  const nonNeg = (v: unknown) =>
    Number.isFinite(Number(v)) && Number(v) >= 0 ? Math.floor(Number(v)) : 0;
  return {
    highScore: nonNeg(obj.highScore),
    gamesPlayed: nonNeg(obj.gamesPlayed),
    totalCaught: nonNeg(obj.totalCaught),
    promoUnlocked: Boolean(obj.promoUnlocked),
  };
}

export function loadArcadeStats(storage?: StorageLike | null): ArcadeStats {
  const target = resolveStorage(storage);
  if (!target) return { ...DEFAULT_ARCADE_STATS };
  try {
    const raw = target.getItem(ARCADE_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_ARCADE_STATS };
    return normalizeArcadeStats(JSON.parse(raw));
  } catch {
    return { ...DEFAULT_ARCADE_STATS };
  }
}

export function saveArcadeStats(
  stats: ArcadeStats,
  storage?: StorageLike | null
): ArcadeStats {
  const normalized = normalizeArcadeStats(stats);
  const target = resolveStorage(storage);
  if (target) {
    try {
      target.setItem(ARCADE_STORAGE_KEY, JSON.stringify(normalized));
    } catch {
      // ignore storage errors
    }
  }
  return normalized;
}

export function pickRandomArcadeItem(rng: () => number = Math.random): ArcadeItemDef {
  const totalWeight = ARCADE_ITEMS.reduce((sum, item) => sum + item.weight, 0);
  let cursor = rng() * totalWeight;
  for (const item of ARCADE_ITEMS) {
    cursor -= item.weight;
    if (cursor <= 0) return item;
  }
  return ARCADE_ITEMS[0]!;
}

export function applyCatchOutcome(
  current: ArcadeCatchState,
  item: ArcadeItemDef
): ArcadeCatchOutcome {
  if (item.isHazard) {
    return {
      score: current.score,
      combo: 0,
      lives: Math.max(0, current.lives - 1),
      deltaPoints: 0,
      comboBoosted: false,
      lostLife: true,
    };
  }
  const nextCombo = current.combo + 1;
  const comboBoosted = nextCombo >= 3 && item.kind !== "golden_samsa";
  const multiplier = comboBoosted ? 2 : 1;
  const deltaPoints = item.points * multiplier;
  return {
    score: current.score + deltaPoints,
    combo: nextCombo,
    lives: current.lives,
    deltaPoints,
    comboBoosted,
    lostLife: false,
  };
}

export function recordArcadeGameResult(
  stats: ArcadeStats,
  finalScore: number,
  caughtCount: number
): ArcadeStats {
  const safeScore = Math.max(0, Math.floor(finalScore));
  const safeCaught = Math.max(0, Math.floor(caughtCount));
  return {
    highScore: Math.max(stats.highScore, safeScore),
    gamesPlayed: stats.gamesPlayed + 1,
    totalCaught: stats.totalCaught + safeCaught,
    promoUnlocked: stats.promoUnlocked || safeScore >= ARCADE_WIN_SCORE,
  };
}

export function computeArcadeXpBonus(score: number): number {
  if (score >= ARCADE_WIN_SCORE * 2) return 40;
  if (score >= ARCADE_WIN_SCORE) return 25;
  return 10;
}
