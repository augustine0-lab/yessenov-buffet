import { useEffect, useMemo, useState } from "react";
import {
  Camera,
  Cookie,
  RotateCcw,
  Sparkles,
  Tag,
  X,
} from "lucide-react";
import { t } from "../i18n";
import type { MenuItem, Order } from "../data/menu";
import { pickFortuneForSeed } from "../lib/fortuneCookie";
import type { SoundFxName } from "../lib/soundFx";

interface FortuneCookieModalProps {
  isOpen: boolean;
  seed: string;
  order?: Order | null;
  menuItems: MenuItem[];
  onClose: () => void;
  onApplyPromo: (code: string) => void;
  onCracked?: (fortuneText: string) => void;
  onOpenStoryReceipt?: (order: Order, fortuneText: string) => void;
  onPlaySound?: (name: SoundFxName) => void;
}

export function FortuneCookieModal({
  isOpen,
  seed,
  order,
  menuItems,
  onClose,
  onApplyPromo,
  onCracked,
  onOpenStoryReceipt,
  onPlaySound,
}: FortuneCookieModalProps) {
  const [taps, setTaps] = useState(0);
  const [attempt, setAttempt] = useState(0);
  const [shaking, setShaking] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setTaps(0);
    setShaking(false);
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [isOpen, onClose]);

  const fortune = useMemo(
    () => pickFortuneForSeed(`${seed}:${attempt}`, menuItems),
    [seed, attempt, menuItems]
  );

  if (!isOpen) return null;

  const cracked = taps >= 3;
  const luckyDish = menuItems.find((m) => m.id === fortune.luckyDishId);

  function handleCookieTap() {
    if (cracked) return;
    const next = taps + 1;
    setTaps(next);
    if (next < 3) {
      onPlaySound?.("crack");
      setShaking(true);
      setTimeout(() => setShaking(false), 380);
    } else {
      onPlaySound?.("fanfare");
      onCracked?.(fortune.message);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      aria-label={t("Сәттілік печеньесі")}
      onClick={onClose}
    >
      <div
        className="w-full max-w-md bg-[#FFFBF5] border border-amber-300/80 rounded-3xl shadow-2xl overflow-hidden animate-fade-in"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 bg-gradient-to-r from-amber-100/90 via-orange-50 to-[#FFF6EC] border-b border-orange-200/70 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-2xl bg-[#F59E0B] text-white flex items-center justify-center shadow-sm">
              <Cookie className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-display text-base font-extrabold text-[#231815]">
                {t("Сәттілік печеньесі")}
              </h2>
              <p className="text-[11px] font-semibold text-stone-600">
                {order
                  ? `#${order.id} · ${t("Тапсырыс сыйлығы")}`
                  : t("Студенттік болжам")}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t("Жабу")}
            className="w-8 h-8 rounded-full bg-white/90 border border-orange-200 text-stone-600 hover:text-[#231815] flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 text-center space-y-5">
          {!cracked ? (
            <>
              <button
                type="button"
                onClick={handleCookieTap}
                aria-label={t("Печеньені жару")}
                className={`mx-auto block cursor-pointer p-3 rounded-full hover:bg-amber-50/80 transition-transform active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F59E0B] ${
                  shaking ? "animate-cookie-shake" : ""
                }`}
              >
                <svg
                  viewBox="0 0 180 140"
                  className="w-44 h-36 mx-auto"
                  aria-hidden="true"
                >
                  <ellipse
                    cx="90"
                    cy="122"
                    rx="54"
                    ry="9"
                    fill="rgba(245,158,11,0.18)"
                  />
                  {/* Golden Fortune Cookie */}
                  <path
                    d="M 28 96 C 24 44, 68 20, 90 22 C 114 20, 156 44, 152 96 C 148 112, 118 110, 90 88 C 62 110, 32 112, 28 96 Z"
                    fill="#FBBF24"
                    stroke="#D97706"
                    strokeWidth="3"
                  />
                  <path
                    d="M 48 84 Q 90 54 132 84"
                    fill="none"
                    stroke="#B45309"
                    strokeWidth="3"
                    strokeLinecap="round"
                  />
                  {/* Progressive Cracks */}
                  {taps >= 1 && (
                    <path
                      d="M 90 24 L 84 44 L 94 56 L 86 72"
                      fill="none"
                      stroke="#78350F"
                      strokeWidth="3"
                      strokeLinecap="round"
                    />
                  )}
                  {taps >= 2 && (
                    <>
                      <path
                        d="M 64 46 L 76 62 L 68 78"
                        fill="none"
                        stroke="#78350F"
                        strokeWidth="2.5"
                        strokeLinecap="round"
                      />
                      <circle cx="54" cy="98" r="3" fill="#D97706" />
                      <circle cx="126" cy="96" r="2.5" fill="#D97706" />
                    </>
                  )}
                </svg>
              </button>

              <div className="space-y-1.5">
                <p className="font-display text-lg font-extrabold text-[#231815]">
                  {t("Печеньені 3 рет түртіп жарыңыз!")}{" "}
                  <span className="font-mono text-[#F05A28]">({taps}/3)</span>
                </p>
                <p className="text-xs text-stone-500">
                  {t("Ішінде бүгінгі оқу күніңізге арналған болжам мен LUCKY5 жасырылған")}
                </p>
              </div>
            </>
          ) : (
            <div className="space-y-4 animate-fade-in">
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-100 text-amber-900 border border-amber-200 text-xs font-extrabold">
                <Sparkles className="w-3.5 h-3.5 text-[#F59E0B]" />
                {t("Сәтті сан")}: #{fortune.luckyNumber}
              </div>

              {/* Fortune Slip Card */}
              <div className="bg-white border-2 border-dashed border-orange-300 rounded-2xl p-5 shadow-md space-y-2">
                <p className="font-display text-lg font-extrabold text-[#231815] leading-snug">
                  «{t(fortune.message)}»
                </p>
                {luckyDish && (
                  <p className="text-xs text-stone-600 pt-1">
                    {t("Күннің сәтті тағамы:")}{" "}
                    <strong className="text-[#F05A28]">{t(luckyDish.name)}</strong>
                  </p>
                )}
              </div>

              <div className="flex flex-col gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    onApplyPromo(fortune.luckyPromoCode);
                    onClose();
                  }}
                  className="btn-juicy w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-full text-sm font-extrabold text-white cursor-pointer"
                >
                  <Tag className="w-4 h-4" />
                  <span>{t("LUCKY5 (−5%) себетке сақтау")}</span>
                </button>

                {order && onOpenStoryReceipt && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenStoryReceipt(order, fortune.message);
                    }}
                    className="w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full text-xs font-bold bg-[#FFF6EC] border border-orange-200 text-[#D94618] hover:border-[#F05A28] cursor-pointer"
                  >
                    <Camera className="w-4 h-4" />
                    <span>{t("Stories-ке чек жасау (9:16)")}</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setTaps(0);
                    setAttempt((a) => a + 1);
                  }}
                  className="inline-flex items-center justify-center gap-1.5 text-xs font-bold text-stone-500 hover:text-[#F05A28] py-1 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>{t("Тағы бір печенье ашу")}</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
