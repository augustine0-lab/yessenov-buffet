import { useEffect, useState } from "react";
import {
  Check,
  Cookie,
  Heart,
  KeyRound,
  Lock,
  Sparkles,
  User,
  X,
  Zap,
} from "lucide-react";
import { t } from "../i18n";
import {
  YUSIK_ACCESSORIES,
  isAccessoryUnlocked,
} from "../lib/yusikPet";
import type {
  YusikAccessoryId,
  YusikMood,
  YusikState,
} from "../lib/yusikPet";

interface YusikSvgProps {
  accessory: YusikAccessoryId;
  mood: YusikMood;
  className?: string;
}

export function YusikSvg({
  accessory,
  mood,
  className = "w-28 h-28",
}: YusikSvgProps) {
  return (
    <svg
      viewBox="0 0 160 150"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <radialGradient id="yusikBodyGrad" cx="45%" cy="35%" r="65%">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="60%" stopColor="#EEF4F8" />
          <stop offset="100%" stopColor="#D3E0EA" />
        </radialGradient>
        <linearGradient id="yusikBellyGrad" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#FFFDF9" />
          <stop offset="100%" stopColor="#FFEFE2" />
        </linearGradient>
      </defs>

      {/* Soft ground shadow */}
      <ellipse cx="80" cy="136" rx="52" ry="8" fill="rgba(240,90,40,0.14)" />

      {/* Cute tail flipper */}
      <path
        d="M 118 112 Q 142 104 146 118 Q 140 130 120 124 Z"
        fill="#CBD8E3"
        stroke="#94A3B8"
        strokeWidth="1.8"
      />

      {/* Plump seal body */}
      <path
        d="M 32 108 C 28 76, 46 42, 80 42 C 114 42, 130 76, 128 108 C 127 126, 108 134, 80 134 C 52 134, 34 126, 32 108 Z"
        fill="url(#yusikBodyGrad)"
        stroke="#94A3B8"
        strokeWidth="2"
      />

      {/* Belly */}
      <ellipse cx="80" cy="103" rx="34" ry="26" fill="url(#yusikBellyGrad)" />

      {/* Seal Head */}
      <circle
        cx="80"
        cy="62"
        r="34"
        fill="url(#yusikBodyGrad)"
        stroke="#94A3B8"
        strokeWidth="2"
      />

      {/* Left & Right Flippers */}
      <path
        d="M 44 96 Q 24 102 28 116 Q 38 122 52 110 Z"
        fill="#E2EBF2"
        stroke="#94A3B8"
        strokeWidth="1.8"
      />
      <path
        d="M 116 96 Q 136 102 132 116 Q 122 122 108 110 Z"
        fill="#E2EBF2"
        stroke="#94A3B8"
        strokeWidth="1.8"
      />

      {/* Rosy Cheeks */}
      <ellipse cx="56" cy="68" rx="6.5" ry="4" fill="#FDA4AF" opacity="0.75" />
      <ellipse cx="104" cy="68" rx="6.5" ry="4" fill="#FDA4AF" opacity="0.75" />

      {/* Glossy Eyes */}
      {mood === "excited" || mood === "happy" ? (
        <>
          <circle cx="64" cy="57" r="5" fill="#231815" />
          <circle cx="62.5" cy="55" r="1.8" fill="#FFFFFF" />
          <circle cx="96" cy="57" r="5" fill="#231815" />
          <circle cx="94.5" cy="55" r="1.8" fill="#FFFFFF" />
        </>
      ) : (
        <>
          <circle cx="64" cy="57" r="4.6" fill="#231815" />
          <circle cx="62.5" cy="55.3" r="1.6" fill="#FFFFFF" />
          <circle cx="96" cy="57" r="4.6" fill="#231815" />
          <circle cx="94.5" cy="55.3" r="1.6" fill="#FFFFFF" />
        </>
      )}

      {/* Snout, Tiny Nose & 'w' Smile */}
      <ellipse cx="80" cy="67" rx="11" ry="7.5" fill="#FFFBF5" />
      <ellipse cx="80" cy="63" rx="4.2" ry="2.8" fill="#231815" />
      <path
        d="M 73 69 Q 76.5 73 80 69 Q 83.5 73 87 69"
        fill="none"
        stroke="#231815"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Whiskers */}
      <g stroke="#64748B" strokeWidth="1.2" strokeLinecap="round" opacity="0.8">
        <line x1="65" y1="65" x2="50" y2="62" />
        <line x1="65" y1="68" x2="49" y2="69" />
        <line x1="95" y1="65" x2="110" y2="62" />
        <line x1="95" y1="68" x2="111" y2="69" />
      </g>

      {/* Accessory: Yessenov Scarf */}
      {accessory === "scarf" && (
        <g>
          <path
            d="M 52 84 Q 80 96 108 84 L 106 94 Q 80 105 54 94 Z"
            fill="#F05A28"
            stroke="#C2410C"
            strokeWidth="1.5"
          />
          <path
            d="M 90 92 L 104 92 L 110 116 L 95 117 Z"
            fill="#F59E0B"
            stroke="#C2410C"
            strokeWidth="1.4"
          />
        </g>
      )}

      {/* Accessory: Session Glasses */}
      {accessory === "glasses" && (
        <g fill="rgba(255,255,255,0.22)" stroke="#231815" strokeWidth="2.4">
          <circle cx="64" cy="57" r="9.5" />
          <circle cx="96" cy="57" r="9.5" />
          <line x1="73.5" y1="57" x2="86.5" y2="57" />
        </g>
      )}

      {/* Accessory: Atrium Headphones */}
      {accessory === "headphones" && (
        <g>
          <path
            d="M 45 58 C 45 24, 115 24, 115 58"
            fill="none"
            stroke="#231815"
            strokeWidth="4.5"
            strokeLinecap="round"
          />
          <rect
            x="38"
            y="48"
            width="11"
            height="22"
            rx="5"
            fill="#F05A28"
            stroke="#231815"
            strokeWidth="1.5"
          />
          <rect
            x="111"
            y="48"
            width="11"
            height="22"
            rx="5"
            fill="#F05A28"
            stroke="#231815"
            strokeWidth="1.5"
          />
        </g>
      )}

      {/* Accessory: Graduation Cap */}
      {accessory === "grad_cap" && (
        <g>
          <polygon
            points="80,14 114,26 80,38 46,26"
            fill="#231815"
            stroke="#F59E0B"
            strokeWidth="1.5"
          />
          <path d="M 60 32 L 60 41 Q 80 46 100 41 L 100 32 Z" fill="#3B2B26" />
          <line
            x1="110"
            y1="28"
            x2="115"
            y2="46"
            stroke="#FBBF24"
            strokeWidth="2.2"
            strokeLinecap="round"
          />
          <circle cx="115" cy="48" r="3" fill="#FBBF24" />
        </g>
      )}

      {/* Accessory: WeDrink Boba Cup */}
      {accessory === "boba_cup" && (
        <g transform="translate(12, 82)">
          <rect
            x="6"
            y="10"
            width="16"
            height="23"
            rx="4"
            fill="#FCE7F3"
            stroke="#E11D74"
            strokeWidth="1.6"
          />
          <rect x="7" y="16" width="14" height="15" rx="3" fill="#F472B6" opacity="0.65" />
          <line
            x1="15"
            y1="2"
            x2="13"
            y2="14"
            stroke="#F05A28"
            strokeWidth="2.4"
            strokeLinecap="round"
          />
          <circle cx="11" cy="28" r="1.7" fill="#231815" />
          <circle cx="15" cy="29" r="1.7" fill="#231815" />
          <circle cx="18" cy="27" r="1.7" fill="#231815" />
        </g>
      )}

      {/* Mood Cues */}
      {mood === "coffee_sip" && (
        <g stroke="#F05A28" strokeWidth="2" fill="none" strokeLinecap="round">
          <path d="M 122 36 Q 118 28 124 22" className="animate-steam-rise" />
          <path d="M 130 40 Q 126 32 132 25" className="animate-steam-rise" />
        </g>
      )}
      {mood === "panic_run" && (
        <g transform="translate(124, 18)">
          <circle cx="12" cy="12" r="12" fill="#E11D74" />
          <path d="M 13 5 L 7 13 H 12 L 10 19 L 17 11 H 12 Z" fill="#FFFFFF" />
        </g>
      )}
      {mood === "secret_vip" && (
        <g fill="#F59E0B">
          <polygon points="28,22 31,29 38,29 32,33 34,40 28,36 22,40 24,33 18,29 25,29" />
          <polygon points="132,20 134,25 140,25 135,28 137,33 132,30 127,33 129,28 124,25 130,25" />
        </g>
      )}
    </svg>
  );
}

interface YusikHabitatCardProps {
  yusik: YusikState;
  gamificationXp: number;
  ordersCount: number;
  onPet: () => void;
  onEquipAccessory: (id: YusikAccessoryId) => void;
  onOpenFortuneCookie: () => void;
  onOpenSecretMenu?: () => void;
}

export function YusikHabitatCard({
  yusik,
  gamificationXp,
  ordersCount,
  onPet,
  onEquipAccessory,
  onOpenFortuneCookie,
  onOpenSecretMenu,
}: YusikHabitatCardProps) {
  const [heartPop, setHeartPop] = useState(0);

  function handlePetClick() {
    onPet();
    setHeartPop((c) => c + 1);
  }

  const meters = [
    {
      label: t("Тоқтық"),
      value: yusik.satiety,
      barClass: "from-[#F05A28] to-[#F59E0B]",
    },
    {
      label: t("Кофеин"),
      value: yusik.caffeine,
      barClass: "from-[#D94618] to-[#FB923C]",
    },
    {
      label: t("Сессия сәттілігі"),
      value: yusik.examLuck,
      barClass: "from-[#10B981] to-[#059669]",
    },
  ];

  return (
    <div className="food-card rounded-3xl bg-gradient-to-br from-[#FFF9F2] via-[#FFFBF5] to-[#FFF1E3] border border-orange-200/80 p-5 sm:p-6 space-y-5">
      <div className="flex flex-col lg:flex-row lg:items-center gap-6">
        {/* Left: Interactive Yusik Character */}
        <div className="flex flex-col sm:flex-row items-center gap-4 lg:w-1/2">
          <button
            type="button"
            onClick={handlePetClick}
            aria-label={t("Юсикті сипалау")}
            className="relative group shrink-0 bg-white/90 border-2 border-orange-200/80 hover:border-[#F05A28] rounded-3xl p-3 shadow-sm cursor-pointer transition-transform hover:scale-[1.03] active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F05A28]"
          >
            <div className="animate-yusik-float">
              <YusikSvg
                accessory={yusik.equippedAccessory}
                mood={yusik.mood}
                className="w-28 h-24 sm:w-32 sm:h-28"
              />
            </div>
            {heartPop > 0 && (
              <span
                key={heartPop}
                className="pointer-events-none absolute -top-2 right-2 px-2 py-0.5 rounded-full bg-[#E11D74] text-white text-[10px] font-bold shadow-sm animate-fade-in"
              >
                +4% ❤️
              </span>
            )}
          </button>

          <div className="space-y-2.5 text-center sm:text-left min-w-0 flex-1">
            <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#FFF1E3] border border-orange-200 text-[#D94618] text-[11px] font-extrabold uppercase tracking-wide">
                <Sparkles className="w-3 h-3" />
                {t("Каспий талисманы · Юсик")}
              </span>
              <span className="text-[11px] font-mono font-bold text-stone-500">
                {t("Сипалау")}: {yusik.petsCount}
              </span>
            </div>

            <div className="bg-white border border-orange-200/80 rounded-2xl px-3.5 py-2.5 text-xs sm:text-sm font-semibold text-[#231815] shadow-xs">
              «{t(yusik.lastSpeech)}»
            </div>

            <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
              <button
                type="button"
                onClick={handlePetClick}
                className="btn-juicy inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-bold text-white cursor-pointer"
              >
                <Heart className="w-3.5 h-3.5 fill-white" />
                <span>{t("Сипалау")}</span>
              </button>
              <button
                type="button"
                onClick={onOpenFortuneCookie}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-bold bg-amber-100 text-amber-900 border border-amber-200 hover:bg-amber-200/80 cursor-pointer transition-colors"
              >
                <Cookie className="w-3.5 h-3.5" />
                <span>{t("Сәттілік печеньесі")}</span>
              </button>
              {yusik.secretMenuUnlocked && onOpenSecretMenu && (
                <button
                  type="button"
                  onClick={onOpenSecretMenu}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-bold bg-[#231815] text-amber-300 border border-amber-400/50 hover:bg-black cursor-pointer transition-colors"
                >
                  <KeyRound className="w-3.5 h-3.5" />
                  <span>{t("Құпия мәзір")}</span>
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Right: Live Mascot Meters */}
        <div className="lg:w-1/2 bg-white/85 border border-orange-200/70 rounded-2xl p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5 text-xs">
            <span className="font-display font-extrabold text-[#231815] shrink-0">
              {t("Юсиктің күйі")}
            </span>
            <span className="font-mono text-[11px] text-stone-500">
              {t("Тапсырыстар мен әрекеттерден өседі")}
            </span>
          </div>
          {meters.map((m) => (
            <div key={m.label} className="space-y-1">
              <div className="flex items-center justify-between text-xs font-semibold">
                <span className="text-stone-700">{m.label}</span>
                <span className="font-mono tabular-nums font-bold text-[#231815]">
                  {m.value}%
                </span>
              </div>
              <div className="h-2.5 bg-[#FFF1E3] rounded-full overflow-hidden">
                <div
                  className={`h-full rounded-full bg-gradient-to-r ${m.barClass} transition-all duration-500`}
                  style={{ width: `${m.value}%` }}
                />
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Accessory Wardrobe */}
      <div className="pt-3 border-t border-orange-200/70 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs font-bold text-[#231815]">
            {t("Аксессуарлар гардеробы")}
          </p>
          <span className="text-[11px] font-mono text-stone-500">
            XP: {gamificationXp}
          </span>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
          {YUSIK_ACCESSORIES.map((acc) => {
            const unlocked = isAccessoryUnlocked(
              acc,
              yusik,
              gamificationXp,
              ordersCount
            );
            const active = yusik.equippedAccessory === acc.id;
            return (
              <button
                key={acc.id}
                type="button"
                disabled={!unlocked}
                onClick={() => onEquipAccessory(acc.id)}
                className={`text-left rounded-2xl p-2.5 border transition-all text-xs ${
                  active
                    ? "bg-[#FFF1E3] border-[#F05A28] ring-2 ring-[#F05A28]/20 cursor-pointer"
                    : unlocked
                      ? "bg-white border-orange-200/80 hover:border-[#F05A28] cursor-pointer"
                      : "bg-stone-100/80 border-stone-200 text-stone-400 cursor-not-allowed"
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="font-bold truncate text-[#231815]">
                    {t(acc.title)}
                  </span>
                  {active ? (
                    <Check className="w-3.5 h-3.5 text-[#F05A28] shrink-0" />
                  ) : !unlocked ? (
                    <Lock className="w-3 h-3 text-stone-400 shrink-0" />
                  ) : null}
                </div>
                <p className="text-[10px] text-stone-500 truncate mt-0.5">
                  {t(acc.unlockHint)}
                </p>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

interface YusikFloatingCompanionProps {
  yusik: YusikState;
  panicModeActive?: boolean;
  onPet: () => void;
  onOpenProfile: () => void;
}

export function YusikFloatingCompanion({
  yusik,
  panicModeActive = false,
  onPet,
  onOpenProfile,
}: YusikFloatingCompanionProps) {
  const [dismissed, setDismissed] = useState(false);
  const [showBubble, setShowBubble] = useState(false);

  useEffect(() => {
    if (!showBubble) return;
    const timer = setTimeout(() => setShowBubble(false), 4200);
    return () => clearTimeout(timer);
  }, [showBubble, yusik.lastSpeech]);

  if (dismissed) return null;

  return (
    <div className="hidden xl:flex fixed bottom-6 left-5 z-30 flex-col items-start gap-2 pointer-events-none">
      {showBubble && (
        <div className="pointer-events-auto max-w-[260px] bg-white border border-orange-200 rounded-2xl p-3 shadow-xl text-xs text-[#231815] space-y-2 animate-fade-in">
          <div className="flex items-start justify-between gap-2">
            <p className="font-semibold leading-snug">«{t(yusik.lastSpeech)}»</p>
            <button
              type="button"
              onClick={() => setDismissed(true)}
              aria-label={t("Юсикті жасыру")}
              className="text-stone-400 hover:text-[#231815] cursor-pointer shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="flex items-center justify-between gap-2 pt-1 border-t border-orange-100">
            <span className="text-[10px] font-mono text-stone-500">
              {t("Сәттілік")}: {yusik.examLuck}%
            </span>
            <button
              type="button"
              onClick={() => {
                setShowBubble(false);
                onOpenProfile();
              }}
              className="inline-flex items-center gap-1 text-[11px] font-bold text-[#F05A28] hover:underline cursor-pointer"
            >
              <User className="w-3 h-3" />
              <span>{t("Гардероб")}</span>
            </button>
          </div>
        </div>
      )}

      <div className="pointer-events-auto flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => {
            onPet();
            setShowBubble(true);
          }}
          aria-label={t("Юсик көмекшісі")}
          className={`group relative rounded-full bg-white border-2 p-1.5 shadow-lg cursor-pointer transition-transform hover:scale-105 active:scale-95 ${
            panicModeActive
              ? "border-[#E11D74] animate-panic-pulse"
              : "border-orange-300"
          }`}
        >
          <div className="animate-yusik-float">
            <YusikSvg
              accessory={yusik.equippedAccessory}
              mood={panicModeActive ? "panic_run" : yusik.mood}
              className="w-12 h-12"
            />
          </div>
          {panicModeActive && (
            <span className="absolute -top-1 -right-1 w-5 h-5 rounded-full bg-[#E11D74] text-white flex items-center justify-center shadow-xs">
              <Zap className="w-3 h-3" />
            </span>
          )}
        </button>
      </div>
    </div>
  );
}
