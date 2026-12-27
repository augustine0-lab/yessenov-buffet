import { useEffect, useState } from "react";
import { Clock, Flame, RotateCcw, ShoppingBag, Trophy, X, Zap } from "lucide-react";
import { t } from "../i18n";
import { getEffectiveDishPrice } from "../data/menu";
import type { AllergenKey, MenuItem } from "../data/menu";
import type { SoundFxName } from "../lib/soundFx";
import {
  advanceTasteBattle,
  buildTasteBattleRoster,
  createTasteBattleState,
  getCurrentBattlePair,
} from "../lib/tasteBattle";
import type { TasteBattleState } from "../lib/tasteBattle";
import { getVenueTheme } from "../lib/venueTheme";
import { SafeImage } from "./SafeImage";

interface TasteBattleModalProps {
  isOpen: boolean;
  menuItems: MenuItem[];
  excludedAllergens: AllergenKey[];
  onClose: () => void;
  onSelectChampion: (dish: MenuItem) => void;
  onPlaySound?: (name: SoundFxName) => void;
}

function getRoundLabel(state: TasteBattleState): string {
  if (state.round === "qf") return `${t("Ширек финал")} · ${state.matchIndex + 1}/4`;
  if (state.round === "sf") return `${t("Жартылай финал")} · ${state.matchIndex + 1}/2`;
  if (state.round === "final") return t("ФИНАЛ 🏆");
  return t("Чемпион анықталды!");
}

export function TasteBattleModal({
  isOpen,
  menuItems,
  excludedAllergens,
  onClose,
  onSelectChampion,
  onPlaySound,
}: TasteBattleModalProps) {
  const [state, setState] = useState<TasteBattleState>(() =>
    createTasteBattleState(buildTasteBattleRoster(menuItems, excludedAllergens, 1))
  );

  const startFreshBattle = () => {
    const seed = Date.now() + Math.floor(Math.random() * 10000);
    const roster = buildTasteBattleRoster(menuItems, excludedAllergens, seed);
    setState(createTasteBattleState(roster));
    onPlaySound?.("whoosh");
  };

  useEffect(() => {
    if (!isOpen) return;
    startFreshBattle();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  if (!isOpen) return null;

  const pair = getCurrentBattlePair(state);
  const completedCount = state.history.length;
  const totalMatches = Math.max(1, completedCount + (state.round === "done" ? 0 : state.contenders.length - 1));

  const handleVote = (dishId: string) => {
    const next = advanceTasteBattle(state, dishId);
    setState(next);
    if (next.round === "done") {
      onPlaySound?.("fanfare");
    } else {
      onPlaySound?.("pop");
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t("Дәм шайқасы")}
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-[#231815]/65 backdrop-blur-sm animate-fade-in"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="relative w-full max-w-3xl bg-[#FFFBF5] rounded-3xl border border-amber-200 shadow-2xl overflow-hidden max-h-[92vh] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-5 py-4 bg-gradient-to-r from-[#F59E0B] via-[#F05A28] to-[#DC2626] text-white">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-white/20 flex items-center justify-center shrink-0">
              <Trophy className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-base sm:text-lg font-extrabold truncate">
                {t("Дәм шайқасы · 8 тағам")}
              </h2>
              <p className="text-[11px] text-white/85 truncate">
                {t("1v1 турнир арқылы бүгінгі үзіліс чемпионын таңдаңыз")}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t("Жабу")}
            className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 sm:p-6 overflow-y-auto space-y-4">
          {/* Progress + Round indicator */}
          <div className="flex items-center justify-between gap-3">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-100 text-amber-800 text-xs font-extrabold">
              <Flame className="w-3.5 h-3.5" />
              {getRoundLabel(state)}
            </span>
            <button
              type="button"
              onClick={startFreshBattle}
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white border border-orange-200 hover:border-[#F05A28] text-xs font-bold text-[#231815] cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>{t("Қайта бастау")}</span>
            </button>
          </div>

          <div className="h-2 rounded-full bg-orange-100 overflow-hidden">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#F59E0B] via-[#F05A28] to-[#DC2626] transition-all duration-300"
              style={{
                width: `${Math.min(100, Math.round((completedCount / Math.min(7, totalMatches)) * 100))}%`,
              }}
            />
          </div>

          {pair ? (
            <div className="relative grid grid-cols-1 sm:grid-cols-2 gap-4 items-stretch">
              {pair.map((dish, idx) => {
                const venueTheme = getVenueTheme(dish.venue);
                const dp = getEffectiveDishPrice(dish, Date.now()).price;
                return (
                  <button
                    key={dish.id}
                    type="button"
                    onClick={() => handleVote(dish.id)}
                    className={`group text-left rounded-3xl bg-white border-2 transition-all overflow-hidden flex flex-col cursor-pointer hover:-translate-y-0.5 hover:shadow-xl ${
                      idx === 0
                        ? "border-orange-200 hover:border-[#F05A28]"
                        : "border-amber-200 hover:border-[#E11D74]"
                    }`}
                  >
                    <div className="relative aspect-[4/3] w-full bg-[#FFF6EC] overflow-hidden">
                      <SafeImage
                        src={dish.image}
                        alt={t(dish.name)}
                        fallbackTitle={t(dish.name)}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      />
                      <span
                        className={`absolute top-3 left-3 px-2.5 py-1 rounded-full text-[10px] font-extrabold shadow-sm ${venueTheme.tagBg}`}
                      >
                        {dish.venue}
                      </span>
                    </div>
                    <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                      <div>
                        <h3 className="font-display text-base font-extrabold text-[#231815] leading-snug">
                          {t(dish.name)}
                        </h3>
                        <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-stone-500">
                          <span className="font-mono font-extrabold text-[#F05A28]">
                            {dp.toLocaleString("ru-RU")} ₸
                          </span>
                          <span className="font-mono">{dish.nutrition.calories} kcal</span>
                          <span className="inline-flex items-center gap-1">
                            <Clock className="w-3 h-3" />
                            {dish.prepMinutes} {t("мин")}
                          </span>
                        </div>
                      </div>
                      <span className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-2xl bg-[#FFF6EC] group-hover:bg-[#F05A28] group-hover:text-white text-[#231815] text-xs font-extrabold transition-colors">
                        <Zap className="w-3.5 h-3.5" />
                        <span>{t("Таңдаймын")}</span>
                      </span>
                    </div>
                  </button>
                );
              })}

              {/* Center VS Badge */}
              <div
                aria-hidden="true"
                className="pointer-events-none hidden sm:flex absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-12 h-12 rounded-full bg-gradient-to-br from-[#F05A28] to-[#DC2626] text-white font-display font-black text-sm items-center justify-center shadow-xl ring-4 ring-[#FFFBF5]"
              >
                VS
              </div>
            </div>
          ) : state.champion ? (
            <div className="rounded-3xl bg-gradient-to-br from-amber-50 via-orange-50 to-white border-2 border-amber-300 p-6 text-center space-y-4">
              <div className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-amber-400 text-[#231815] text-xs font-black">
                <Trophy className="w-4 h-4" />
                {t("Үзіліс чемпионы")}
              </div>
              <div className="w-48 h-48 mx-auto rounded-3xl overflow-hidden shadow-xl border-4 border-white bg-[#FFF6EC]">
                <SafeImage
                  src={state.champion.image}
                  alt={t(state.champion.name)}
                  fallbackTitle={t(state.champion.name)}
                  className="w-full h-full object-cover"
                />
              </div>
              <div>
                <p className="text-xs font-extrabold text-[#F05A28] uppercase">
                  {state.champion.venue}
                </p>
                <h3 className="font-display text-2xl font-extrabold text-[#231815] mt-0.5">
                  {t(state.champion.name)}
                </h3>
                <p className="text-sm font-mono font-bold text-stone-600 mt-1">
                  {getEffectiveDishPrice(state.champion, Date.now()).price.toLocaleString("ru-RU")} ₸ ·{" "}
                  {state.champion.nutrition.calories} kcal
                </p>
                {state.runnerUp && (
                  <p className="text-xs text-stone-500 mt-1">
                    🥈 {t("Финалист")}: {t(state.runnerUp.name)}
                  </p>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-center gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    onSelectChampion(state.champion!);
                    onClose();
                  }}
                  className="inline-flex items-center gap-2 px-6 py-3 rounded-full btn-juicy text-white text-sm font-extrabold cursor-pointer"
                >
                  <ShoppingBag className="w-4 h-4" />
                  <span>{t("Чемпионды себетке қосу")}</span>
                </button>
                <button
                  type="button"
                  onClick={startFreshBattle}
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-full bg-white border border-orange-200 hover:border-[#F05A28] text-sm font-bold text-[#231815] cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>{t("Жаңа шайқас")}</span>
                </button>
              </div>
            </div>
          ) : null}

          {state.history.length > 0 && state.round !== "done" && (
            <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-orange-100">
              <span className="text-[10px] font-bold text-stone-500 mr-1">
                {t("Өткен раундтар")}:
              </span>
              {state.history.map((rec, i) => (
                <span
                  key={`${rec.round}-${i}`}
                  className="px-2 py-0.5 rounded-full bg-white border border-orange-200 text-[10px] font-semibold text-stone-700"
                >
                  ✓ {t(rec.winner.name)}
                </span>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
