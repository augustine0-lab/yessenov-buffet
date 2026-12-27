import { ALLERGEN_FILTER_RULES } from "../data/menu.ts";
import type { AllergenKey, MenuItem, VenueName } from "../data/menu.ts";

export type TasteBattleRound = "qf" | "sf" | "final" | "done";

export interface TasteBattleMatchRecord {
  round: "qf" | "sf" | "final";
  winner: MenuItem;
  loser: MenuItem;
}

export interface TasteBattleState {
  round: TasteBattleRound;
  matchIndex: number;
  contenders: MenuItem[];
  nextRoundWinners: MenuItem[];
  history: TasteBattleMatchRecord[];
  champion: MenuItem | null;
  runnerUp: MenuItem | null;
}

const BATTLE_VENUES: ReadonlyArray<VenueName> = [
  "CANTEEN",
  "URBO coffee",
  "YoGood",
  "WeDrink",
];

function createRng(seed: number): () => number {
  let s = Math.abs(Math.floor(seed)) % 2147483647;
  if (s === 0) s = 42;
  return () => {
    s = (s * 48271) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function shuffleWithRng<T>(arr: ReadonlyArray<T>, rng: () => number): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j]!, copy[i]!];
  }
  return copy;
}

function isDishSafe(
  dish: MenuItem,
  excludedAllergens: ReadonlyArray<AllergenKey>
): boolean {
  if (excludedAllergens.length === 0) return true;
  const hay = `${dish.allergens.join(" ")} ${dish.ingredients.join(" ")}`.toLowerCase();
  for (const key of excludedAllergens) {
    const rule = ALLERGEN_FILTER_RULES.find((r) => r.key === key);
    if (!rule) continue;
    if (rule.pattern.test(hay)) {
      return false;
    }
  }
  return true;
}

export function buildTasteBattleRoster(
  menuItems: ReadonlyArray<MenuItem>,
  excludedAllergens: ReadonlyArray<AllergenKey> = [],
  seed: number = Date.now()
): MenuItem[] {
  const rng = createRng(seed);
  const available = menuItems.filter((item) => item.available !== false);
  const safe = available.filter((item) => isDishSafe(item, excludedAllergens));
  const pool = safe.length >= 4 ? safe : available.length >= 4 ? available : [...menuItems];

  const byVenue = new Map<VenueName, MenuItem[]>();
  for (const venue of BATTLE_VENUES) {
    byVenue.set(
      venue,
      shuffleWithRng(
        pool.filter((item) => item.venue === venue),
        rng
      )
    );
  }

  const used = new Set<string>();
  const firstWave: MenuItem[] = [];
  const secondWave: MenuItem[] = [];

  for (const venue of BATTLE_VENUES) {
    const items = byVenue.get(venue) ?? [];
    if (items[0]) {
      firstWave.push(items[0]);
      used.add(items[0].id);
    }
    if (items[1]) {
      secondWave.push(items[1]);
      used.add(items[1].id);
    }
  }

  // Interleave so Round 1 pairs are cross-venue (e.g., CANTEEN vs URBO, YoGood vs WeDrink)
  const roster: MenuItem[] = [];
  for (let i = 0; i < 4; i++) {
    if (firstWave[i]) roster.push(firstWave[i]!);
    if (secondWave[(i + 1) % secondWave.length]) {
      const candidate = secondWave[(i + 1) % secondWave.length]!;
      if (!roster.some((r) => r.id === candidate.id)) {
        roster.push(candidate);
      }
    }
  }

  if (roster.length < 8) {
    const leftovers = shuffleWithRng(
      pool.filter((d) => !used.has(d.id)),
      rng
    );
    for (const d of leftovers) {
      if (roster.length >= 8) break;
      roster.push(d);
    }
  }

  // Keep even count (8 ideal, or 4/2 if catalog tiny)
  const evenCount = roster.length >= 8 ? 8 : roster.length >= 4 ? 4 : roster.length >= 2 ? 2 : roster.length;
  return roster.slice(0, evenCount);
}

export function createTasteBattleState(
  roster: ReadonlyArray<MenuItem>
): TasteBattleState {
  const contenders = [...roster];
  const initialRound: TasteBattleRound =
    contenders.length >= 8
      ? "qf"
      : contenders.length >= 4
        ? "sf"
        : contenders.length >= 2
          ? "final"
          : "done";
  return {
    round: initialRound,
    matchIndex: 0,
    contenders,
    nextRoundWinners: [],
    history: [],
    champion: initialRound === "done" ? contenders[0] ?? null : null,
    runnerUp: null,
  };
}

export function getCurrentBattlePair(
  state: TasteBattleState
): [MenuItem, MenuItem] | null {
  if (state.round === "done") return null;
  const idx = state.matchIndex * 2;
  const a = state.contenders[idx];
  const b = state.contenders[idx + 1];
  if (!a || !b) return null;
  return [a, b];
}

export function advanceTasteBattle(
  state: TasteBattleState,
  winnerId: string
): TasteBattleState {
  const pair = getCurrentBattlePair(state);
  if (!pair || state.round === "done") return state;

  const [left, right] = pair;
  const winner = right.id === winnerId ? right : left;
  const loser = winner.id === left.id ? right : left;

  const history: TasteBattleMatchRecord[] = [
    ...state.history,
    { round: state.round, winner, loser },
  ];
  const nextWinners = [...state.nextRoundWinners, winner];
  const totalMatchesInRound = Math.floor(state.contenders.length / 2);

  if (state.matchIndex + 1 < totalMatchesInRound) {
    return {
      ...state,
      matchIndex: state.matchIndex + 1,
      nextRoundWinners: nextWinners,
      history,
    };
  }

  // Round completed
  if (state.round === "final" || nextWinners.length === 1) {
    return {
      round: "done",
      matchIndex: 0,
      contenders: nextWinners,
      nextRoundWinners: [],
      history,
      champion: winner,
      runnerUp: loser,
    };
  }

  const nextRound: TasteBattleRound =
    nextWinners.length >= 4 ? "sf" : "final";

  return {
    round: nextRound,
    matchIndex: 0,
    contenders: nextWinners,
    nextRoundWinners: [],
    history,
    champion: null,
    runnerUp: null,
  };
}
