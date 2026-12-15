import { useEffect, useMemo, useRef, useState } from "react";
import {
  Dices,
  RotateCcw,
  Sparkles,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { t } from "../i18n";
import { getEffectiveDishPrice } from "../data/menu";
import type { AllergenKey, MenuItem } from "../data/menu";
import {
  ROULETTE_BUDGETS,
  ROULETTE_MOODS,
  ROULETTE_PROMO_CODE,
  buildRouletteWheelSlices,
} from "../lib/roulette";
import type { RouletteMoodId, RouletteSlice } from "../lib/roulette";

interface BreakRouletteModalProps {
  isOpen: boolean;
  menuItems: MenuItem[];
  excludedAllergens?: AllergenKey[];
  onClose: () => void;
  onApplyRouletteWin: (items: MenuItem[]) => void;
}

const CX = 150;
const CY = 150;
const RADIUS = 136;

function polarToCartesian(degFromTop: number, r: number): { x: number; y: number } {
  const rad = ((degFromTop - 90) * Math.PI) / 180;
  return {
    x: CX + r * Math.cos(rad),
    y: CY + r * Math.sin(rad),
  };
}

function describeSlicePath(startDeg: number, endDeg: number): string {
  const start = polarToCartesian(startDeg, RADIUS);
  const end = polarToCartesian(endDeg, RADIUS);
  return `M ${CX} ${CY} L ${start.x.toFixed(2)} ${start.y.toFixed(2)} A ${RADIUS} ${RADIUS} 0 0 1 ${end.x.toFixed(2)} ${end.y.toFixed(2)} Z`;
}

function formatSliceTitle(slice: RouletteSlice): string {
  return slice.items.map((item) => t(item.name)).join(" + ");
}

function truncateSliceLabel(title: string): string {
  const clean = title.trim();
  if (clean.length <= 15) return clean;
  return `${clean.slice(0, 14).trimEnd()}…`;
}

function playRouletteTick(ctx: AudioContext, freq: number): void {
  try {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(freq, ctx.currentTime);
    gain.gain.setValueAtTime(0.035, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.045);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.05);
  } catch {
    // ignore Web Audio autoplay blocks
  }
}

const CONFETTI_PIECES = [
  {
    left: "14%",
    delay: "0ms",
    color: "#F05A28",
    tx: "-26px",
    ty: "-36px",
    rot: "-140deg",
  },
  {
    left: "28%",
    delay: "60ms",
    color: "#F59E0B",
    tx: "-14px",
    ty: "-44px",
    rot: "160deg",
  },
  {
    left: "44%",
    delay: "30ms",
    color: "#10B981",
    tx: "0px",
    ty: "-48px",
    rot: "210deg",
  },
  {
    left: "60%",
    delay: "90ms",
    color: "#E11D74",
    tx: "12px",
    ty: "-42px",
    rot: "-170deg",
  },
  {
    left: "76%",
    delay: "20ms",
    color: "#F59E0B",
    tx: "24px",
    ty: "-36px",
    rot: "150deg",
  },
  {
    left: "88%",
    delay: "75ms",
    color: "#10B981",
    tx: "30px",
    ty: "-28px",
    rot: "220deg",
  },
];

export function BreakRouletteModal({
  isOpen,
  menuItems,
  excludedAllergens = [],
  onClose,
  onApplyRouletteWin,
}: BreakRouletteModalProps) {
  const [mood, setMood] = useState<RouletteMoodId>("campus_hit");
  const [budget, setBudget] = useState<number>(1500);
  const [rotationDeg, setRotationDeg] = useState(0);
  const [isSpinning, setIsSpinning] = useState(false);
  const [winnerIndex, setWinnerIndex] = useState<number | null>(null);
  const [soundEnabled, setSoundEnabled] = useState(true);

  const spinTimerRef = useRef<number | null>(null);
  const tickTimersRef = useRef<number[]>([]);
  const audioCtxRef = useRef<AudioContext | null>(null);

  const slices = useMemo<RouletteSlice[]>(
    () => buildRouletteWheelSlices(menuItems, budget, mood, excludedAllergens),
    [menuItems, budget, mood, excludedAllergens]
  );

  function clearSpinTimers() {
    if (spinTimerRef.current !== null) {
      window.clearTimeout(spinTimerRef.current);
      spinTimerRef.current = null;
    }
    for (const tid of tickTimersRef.current) {
      window.clearTimeout(tid);
    }
    tickTimersRef.current = [];
  }

  useEffect(() => {
    return () => {
      clearSpinTimers();
      if (audioCtxRef.current && audioCtxRef.current.state !== "closed") {
        audioCtxRef.current.close().catch(() => {});
      }
    };
  }, []);

  useEffect(() => {
    if (!isOpen) {
      clearSpinTimers();
      setIsSpinning(false);
      return;
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !isSpinning) {
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, isSpinning, onClose]);

  if (!isOpen) return null;

  const winnerSlice =
    winnerIndex !== null && slices[winnerIndex] ? slices[winnerIndex] : null;

  function scheduleSoundTicks() {
    if (!soundEnabled || typeof window === "undefined") return;
    if (typeof window.AudioContext !== "function") return;
    try {
      if (!audioCtxRef.current || audioCtxRef.current.state === "closed") {
        audioCtxRef.current = new window.AudioContext();
      }
      const ctx = audioCtxRef.current;
      if (ctx.state === "suspended") {
        ctx.resume().catch(() => {});
      }
      const tickOffsetsMs = [
        90, 210, 350, 510, 700, 930, 1200, 1520, 1900, 2340, 2820,
      ];
      tickOffsetsMs.forEach((delay, idx) => {
        const id = window.setTimeout(() => {
          if (audioCtxRef.current) {
            playRouletteTick(audioCtxRef.current, 540 + idx * 24);
          }
        }, delay);
        tickTimersRef.current.push(id);
      });
    } catch {
      // Audio unavailable
    }
  }

  function handleSelectMood(nextMood: RouletteMoodId) {
    if (isSpinning) return;
    setMood(nextMood);
    setWinnerIndex(null);
  }

  function handleSelectBudget(nextBudget: number) {
    if (isSpinning) return;
    setBudget(nextBudget);
    setWinnerIndex(null);
  }

  function handleSpin() {
    if (isSpinning || slices.length === 0) return;
    clearSpinTimers();
    const targetIdx = Math.floor(Math.random() * slices.length);
    const sliceAngle = 360 / slices.length;
    const midDeg = targetIdx * sliceAngle + sliceAngle / 2;
    const jitter = Math.round((Math.random() - 0.5) * (sliceAngle * 0.44));
    const targetMod = (((360 - midDeg + jitter) % 360) + 360) % 360;
    const currentMod = ((rotationDeg % 360) + 360) % 360;
    const delta = (targetMod - currentMod + 360) % 360;
    const nextRotation = rotationDeg + 5 * 360 + delta;

    setWinnerIndex(null);
    setIsSpinning(true);
    setRotationDeg(nextRotation);
    scheduleSoundTicks();

    spinTimerRef.current = window.setTimeout(() => {
      setIsSpinning(false);
      setWinnerIndex(targetIdx);
      if (soundEnabled && audioCtxRef.current) {
        playRouletteTick(audioCtxRef.current, 880);
      }
    }, 3550);
  }

  function handleApplyWin() {
    if (!winnerSlice) return;
    onApplyRouletteWin(winnerSlice.items);
    onClose();
  }

  const discountedTotal = winnerSlice
    ? Math.max(0, Math.round(winnerSlice.totalPrice * 0.95))
    : 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-[#231815]/55 backdrop-blur-[2px]"
      onClick={() => {
        if (!isSpinning) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t("Үзіліс рулеткасы")}
        className="relative w-full max-w-4xl max-h-[92vh] overflow-y-auto bg-white border border-orange-200/80 rounded-3xl shadow-2xl p-4 sm:p-6 animate-fade-in"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 pb-4 border-b border-orange-100">
          <div>
            <p className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-[#F05A28]">
              <Dices className="w-3.5 h-3.5" />
              <span>
                {t("Сәттілік дөңгелегі")} · {ROULETTE_PROMO_CODE} (−5%)
              </span>
            </p>
            <h2 className="font-display text-lg sm:text-xl font-extrabold text-[#231815] mt-0.5">
              {t("Үзіліс рулеткасы: не жеуді дөңгелек таңдайды")}
            </h2>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setSoundEnabled((v) => !v)}
              aria-label={soundEnabled ? t("Дыбысты өшіру") : t("Дыбысты қосу")}
              className="p-2 rounded-full text-stone-500 hover:bg-[#FFF1E3] hover:text-[#231815] cursor-pointer transition-colors"
            >
              {soundEnabled ? (
                <Volume2 className="w-4 h-4" />
              ) : (
                <VolumeX className="w-4 h-4" />
              )}
            </button>
            <button
              type="button"
              onClick={() => {
                if (!isSpinning) onClose();
              }}
              aria-label={t("Жабу")}
              className="p-2 rounded-full text-stone-500 hover:bg-[#FFF1E3] hover:text-[#231815] cursor-pointer disabled:opacity-40 transition-colors"
              disabled={isSpinning}
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-5 pt-5 items-center">
          {/* Left: Spinning SVG Wheel */}
          <div className="md:col-span-6 bg-[#FFF6EC] border border-orange-200/80 rounded-3xl p-4 sm:p-5 flex flex-col items-center justify-center gap-4">
            <div className="relative w-64 h-64 sm:w-72 sm:h-72 flex items-center justify-center">
              {/* Fixed Pointer */}
              <div
                aria-hidden="true"
                className="absolute -top-1 left-1/2 -translate-x-1/2 z-20 drop-shadow"
              >
                <svg width="26" height="24" viewBox="0 0 26 24">
                  <polygon
                    points="13,22 2,2 24,2"
                    fill="#F59E0B"
                    stroke="#FFFFFF"
                    strokeWidth="2.5"
                  />
                </svg>
              </div>

              <svg
                viewBox="0 0 300 300"
                className="w-full h-full drop-shadow-md"
                style={{
                  transform: `rotate(${rotationDeg}deg)`,
                  transition: isSpinning
                    ? "transform 3.5s cubic-bezier(0.12, 0.85, 0.18, 1)"
                    : "none",
                }}
                role="img"
                aria-label={t("Үзіліс таңдау рулеткасы")}
              >
                <circle
                  cx={CX}
                  cy={CY}
                  r={RADIUS + 5}
                  fill="#FFFFFF"
                  stroke="#FED7AA"
                  strokeWidth="3"
                />
                {slices.map((slice, idx) => {
                  const angle = 360 / Math.max(1, slices.length);
                  const startDeg = idx * angle;
                  const endDeg = startDeg + angle;
                  const midDeg = startDeg + angle / 2;
                  const textAnchor = polarToCartesian(midDeg, RADIUS * 0.62);
                  return (
                    <g key={slice.id}>
                      <path
                        d={describeSlicePath(startDeg, endDeg)}
                        fill={slice.color}
                        stroke="#FFF9F2"
                        strokeWidth="2"
                      />
                      <g
                        transform={`translate(${textAnchor.x.toFixed(1)}, ${textAnchor.y.toFixed(1)}) rotate(${midDeg - 90})`}
                      >
                        <text
                          x="0"
                          y="-2"
                          textAnchor="middle"
                          fill="#FFFFFF"
                          fontSize="9.5"
                          fontWeight="700"
                        >
                          {truncateSliceLabel(formatSliceTitle(slice))}
                        </text>
                        <text
                          x="0"
                          y="10"
                          textAnchor="middle"
                          fill="#FEF08A"
                          fontSize="8.5"
                          fontWeight="700"
                        >
                          {slice.totalPrice} ₸
                        </text>
                      </g>
                    </g>
                  );
                })}
                <circle
                  cx={CX}
                  cy={CY}
                  r="24"
                  fill="#FFFFFF"
                  stroke="#F05A28"
                  strokeWidth="4"
                />
                <text
                  x={CX}
                  y={CY + 4}
                  textAnchor="middle"
                  fill="#F05A28"
                  fontSize="11"
                  fontWeight="800"
                >
                  YU
                </text>
              </svg>
            </div>

            <button
              type="button"
              onClick={handleSpin}
              disabled={isSpinning || slices.length === 0}
              className="w-full py-3 rounded-full btn-juicy text-white text-sm font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
            >
              <Dices className={`w-4 h-4 ${isSpinning ? "animate-spin" : ""}`} />
              <span>
                {isSpinning
                  ? t("Айналуда...")
                  : winnerSlice
                    ? t("Қайта айналдыру")
                    : t("Дөңгелекті айналдыру!")}
              </span>
            </button>
          </div>

          {/* Right: Controls + Winner Reveal */}
          <div className="md:col-span-6 space-y-4">
            {/* Mood selector */}
            <div>
              <p className="text-xs font-semibold text-stone-600 mb-2">
                {t("Қазіргі көңіл күйіңіз")}
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {ROULETTE_MOODS.map((m) => {
                  const active = mood === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      disabled={isSpinning}
                      onClick={() => handleSelectMood(m.id)}
                      className={`text-left px-3.5 py-2.5 rounded-2xl border transition-colors cursor-pointer disabled:opacity-60 ${
                        active
                          ? "bg-[#FFF1E3] border-[#F05A28] text-[#D94618] shadow-sm"
                          : "bg-[#FFF9F2] border-orange-200/70 text-[#231815] hover:border-orange-300"
                      }`}
                    >
                      <p className="text-xs font-bold">{t(m.label)}</p>
                      <p className="text-[11px] text-stone-500 mt-0.5">
                        {t(m.hint)}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Budget selector */}
            <div>
              <p className="text-xs font-semibold text-stone-600 mb-2">
                {t("Үзіліс бюджеті")}
              </p>
              <div className="grid grid-cols-4 gap-1.5">
                {ROULETTE_BUDGETS.map((amt) => {
                  const active = budget === amt;
                  return (
                    <button
                      key={amt}
                      type="button"
                      disabled={isSpinning}
                      onClick={() => handleSelectBudget(amt)}
                      className={`py-2 rounded-2xl border text-xs font-mono font-bold transition-colors cursor-pointer disabled:opacity-60 ${
                        active
                          ? "bg-[#F05A28] text-white border-[#F05A28] shadow-sm"
                          : "bg-[#FFF9F2] text-[#231815] border-orange-200/70 hover:border-orange-300"
                      }`}
                    >
                      ≤ {amt} ₸
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Winner Card or Hint */}
            {winnerSlice ? (
              <div className="relative overflow-hidden rounded-3xl border-2 border-[#F05A28]/40 bg-gradient-to-br from-[#FFF3E6] via-white to-[#FFF0F5] p-4 space-y-3 animate-fade-in shadow-sm">
                {/* Confetti celebration */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 top-0 h-20 overflow-hidden"
                >
                  {CONFETTI_PIECES.map((piece, idx) => (
                    <span
                      key={idx}
                      style={
                        {
                          left: piece.left,
                          backgroundColor: piece.color,
                          animationDelay: piece.delay,
                          "--tx": piece.tx,
                          "--ty": piece.ty,
                          "--rot": piece.rot,
                        } as React.CSSProperties
                      }
                      className="absolute top-12 w-2 h-2 rounded-sm animate-confetti-burst"
                    />
                  ))}
                </div>

                <div className="flex items-center justify-between gap-2 relative z-10">
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-gradient-to-r from-[#F05A28] to-[#E11D74] text-white text-[11px] font-bold">
                    <Sparkles className="w-3 h-3" />
                    <span>{t("Сіздің ұтысыңыз!")}</span>
                  </span>
                  <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 border border-emerald-200 text-emerald-800 text-[11px] font-mono font-bold">
                    {ROULETTE_PROMO_CODE} (−5%)
                  </span>
                </div>

                <div className="flex items-center gap-3 relative z-10">
                  <div className="flex -space-x-3 shrink-0">
                    {winnerSlice.items.map((item) => (
                      <img
                        key={item.id}
                        src={item.image}
                        alt={t(item.name)}
                        className="w-14 h-14 rounded-2xl object-cover border-2 border-white shadow-sm"
                      />
                    ))}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-bold text-[#231815] leading-snug">
                      {formatSliceTitle(winnerSlice)}
                    </p>
                    <p className="text-xs text-stone-500 mt-0.5">
                      {winnerSlice.subtitle}
                    </p>
                    <div className="mt-1 flex items-baseline gap-2">
                      <span className="text-sm font-mono font-extrabold text-[#F05A28] tabular-nums">
                        {discountedTotal.toLocaleString("ru-RU")} ₸
                      </span>
                      <span className="text-xs font-mono text-stone-400 line-through tabular-nums">
                        {winnerSlice.totalPrice.toLocaleString("ru-RU")} ₸
                      </span>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 relative z-10">
                  <button
                    type="button"
                    onClick={handleSpin}
                    className="sm:col-span-4 py-2.5 px-3 rounded-full border border-orange-200 bg-white hover:bg-[#FFF6EC] text-xs font-bold text-[#231815] inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>{t("Қайта айналдыру")}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleApplyWin}
                    className="sm:col-span-8 py-2.5 px-3 rounded-full btn-juicy text-white text-xs sm:text-sm font-extrabold cursor-pointer"
                  >
                    {t("Себетке салу + LUCKY5 (−5%)")}
                  </button>
                </div>
              </div>
            ) : (
              <div className="rounded-3xl border border-dashed border-orange-300 bg-[#FFF6EC] p-4 space-y-2">
                <p className="text-xs font-bold text-[#231815]">
                  {t("Дөңгелектегі нұсқалар ({count})", {
                    count: slices.length,
                  })}
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {slices.map((s) => (
                    <span
                      key={s.id}
                      className="px-2.5 py-1 rounded-full bg-white border border-orange-200/80 text-[11px] text-[#231815]"
                    >
                      {formatSliceTitle(s)} ·{" "}
                      <strong className="font-mono">
                        {s.items
                          .reduce(
                            (sum, item) => sum + getEffectiveDishPrice(item).price,
                            0
                          )
                          .toLocaleString("ru-RU")}{" "}
                        ₸
                      </strong>
                    </span>
                  ))}
                </div>
                <p className="text-[11px] text-stone-500">
                  {t(
                    "Ұтыс шыққанда себетке бір рет басумен қосып, LUCKY5 −5% жеңілдігін аласыз."
                  )}
                </p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
