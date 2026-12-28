import { useCallback, useEffect, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Clock,
  GraduationCap,
  LayoutGrid,
  Lightbulb,
  Link2,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  Trash2,
  Trophy,
  X,
  Zap,
} from "lucide-react";
import { t, useLang } from "../i18n";
import {
  DEFENSE_TOUR_STEPS,
  DEMO_FEATURE_CATALOG,
  dispatchDefenseAction,
  formatPresenterTimer,
  getNextTourIndex,
  hasDefenseUrlFlag,
  normalizeStaffHash,
} from "../lib/defenseDemo";
import type {
  DemoActionPayload,
  DemoCatalogGroupId,
  DemoStaffHash,
} from "../lib/defenseDemo";

const GROUP_LABELS: ReadonlyArray<{ id: DemoCatalogGroupId; title: string }> = [
  { id: "order_ai", title: "Тапсырыс & AI" },
  { id: "social_delivery", title: "3D-зал & Жеткізу" },
  { id: "games_wow", title: "Ойындар & Вау-эффект" },
];

const STAFF_SWITCH_BUTTONS: ReadonlyArray<{
  hash: DemoStaffHash;
  emoji: string;
  label: string;
  autoStaffLogin?: boolean;
}> = [
  { hash: "", emoji: "🏠", label: "Студент" },
  { hash: "#/kitchen", emoji: "🍳", label: "KDS", autoStaffLogin: true },
  { hash: "#/courier", emoji: "🏃", label: "Курьер", autoStaffLogin: true },
  { hash: "#/board", emoji: "📺", label: "Табло" },
  { hash: "#/admin", emoji: "⚙️", label: "Админ", autoStaffLogin: true },
];

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName.toLowerCase();
  return (
    tag === "input" ||
    tag === "textarea" ||
    tag === "select" ||
    target.isContentEditable
  );
}

export function DefenseDirector() {
  useLang();
  const [tourOpen, setTourOpen] = useState<boolean>(() => {
    if (typeof window === "undefined") return false;
    return hasDefenseUrlFlag(window.location.search);
  });
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [stepIndex, setStepIndex] = useState(0);
  const [showTips, setShowTips] = useState<boolean>(() => {
    if (typeof window === "undefined") return true;
    return window.innerWidth >= 640;
  });
  const [elapsedSec, setElapsedSec] = useState(0);
  const [timerRunning, setTimerRunning] = useState<boolean>(() => {
    if (typeof window === "undefined") return false;
    return hasDefenseUrlFlag(window.location.search);
  });
  const [currentHash, setCurrentHash] = useState<DemoStaffHash>(() => {
    if (typeof window === "undefined") return "";
    return normalizeStaffHash(window.location.hash);
  });
  const [copiedDemoUrl, setCopiedDemoUrl] = useState(false);

  const currentStep = DEFENSE_TOUR_STEPS[stepIndex] ?? DEFENSE_TOUR_STEPS[0]!;

  useEffect(() => {
    const onHash = () => setCurrentHash(normalizeStaffHash(window.location.hash));
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  useEffect(() => {
    if (!tourOpen || !timerRunning) return;
    const id = window.setInterval(() => {
      setElapsedSec((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, [tourOpen, timerRunning]);

  const runAction = useCallback(async (action: DemoActionPayload) => {
    await dispatchDefenseAction(action);
  }, []);

  const startTourAt = useCallback(
    (idx: number) => {
      const clamped = getNextTourIndex(idx, 0, DEFENSE_TOUR_STEPS.length);
      setStepIndex(clamped);
      setDrawerOpen(false);
      setTourOpen(true);
      setTimerRunning(true);
      const target = DEFENSE_TOUR_STEPS[clamped];
      if (target) {
        void runAction(target.action);
      }
    },
    [runAction]
  );

  const stepBy = useCallback(
    (delta: number) => {
      const next = getNextTourIndex(stepIndex, delta, DEFENSE_TOUR_STEPS.length);
      setStepIndex(next);
      setTourOpen(true);
      setTimerRunning(true);
      const target = DEFENSE_TOUR_STEPS[next];
      if (target) {
        void runAction(target.action);
      }
    },
    [stepIndex, runAction]
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && drawerOpen) {
        setDrawerOpen(false);
        return;
      }
      if (isTypingTarget(e.target)) return;
      if (e.shiftKey && (e.key === "D" || e.key === "d" || e.key === "В" || e.key === "в")) {
        e.preventDefault();
        setDrawerOpen((v) => !v);
        return;
      }
      if (tourOpen && e.altKey && e.key === "ArrowRight") {
        e.preventDefault();
        stepBy(1);
        return;
      }
      if (tourOpen && e.altKey && e.key === "ArrowLeft") {
        e.preventDefault();
        stepBy(-1);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [drawerOpen, tourOpen, stepBy]);

  const handleCopyDemoLink = async () => {
    try {
      const url = new URL(window.location.href);
      url.hash = "";
      url.searchParams.set("demo", "1");
      await navigator.clipboard?.writeText(url.toString());
    } catch {
      // ignore clipboard errors in restricted browsers
    }
    setCopiedDemoUrl(true);
    window.setTimeout(() => setCopiedDemoUrl(false), 2200);
  };

  const staffCatalog = DEMO_FEATURE_CATALOG.filter(
    (item) => item.group === "staff_ecosystem"
  );
  const progressPercent = Math.round(
    ((stepIndex + 1) / DEFENSE_TOUR_STEPS.length) * 100
  );

  return (
    <>
      {/* 1. Collapsed Floating Pill */}
      {!tourOpen && !drawerOpen && (
        <button
          type="button"
          onClick={() => setDrawerOpen(true)}
          aria-label={t("Қорғау пультін ашу")}
          title={`${t("Қорғау пульті")} (Shift+D)`}
          className="fixed bottom-[78px] right-3 md:bottom-6 md:right-5 z-[55] inline-flex items-center gap-2 px-3.5 py-2 rounded-full bg-[#231815]/95 hover:bg-[#231815] text-white border border-amber-400/60 hover:border-amber-300 shadow-xl backdrop-blur-md text-xs font-extrabold transition-all hover:scale-105 cursor-pointer"
        >
          <GraduationCap className="w-4 h-4 text-amber-300 shrink-0" />
          <span>{t("Қорғау")}</span>
        </button>
      )}

      {/* 2. Compact Guided Tour Bar */}
      {tourOpen && !drawerOpen && (
        <aside
          aria-label={t("Қорғау туры")}
          className="fixed bottom-[74px] left-3 right-3 sm:left-auto sm:right-5 md:bottom-5 z-[60] sm:w-[380px] rounded-2xl bg-[#1F1715]/95 backdrop-blur-md text-white border border-amber-400/45 shadow-2xl p-3 space-y-2.5"
        >
          {/* Top metadata row */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 min-w-0">
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-400/20 text-amber-200 border border-amber-300/30 font-mono text-[10px] font-extrabold shrink-0">
                <GraduationCap className="w-3 h-3" />
                {currentStep.stepNumber}/{DEFENSE_TOUR_STEPS.length}
              </span>
              <span className="text-[10px] text-white/65 font-mono truncate">
                {t(currentStep.durationHint)}
              </span>
              <button
                type="button"
                onClick={() => setTimerRunning((r) => !r)}
                title={timerRunning ? t("Таймерді кідірту") : t("Таймерді жалғастыру")}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white/10 hover:bg-white/20 text-[10px] font-mono text-white/90 cursor-pointer shrink-0"
              >
                {timerRunning ? (
                  <Pause className="w-2.5 h-2.5 text-amber-300" />
                ) : (
                  <Play className="w-2.5 h-2.5 text-emerald-300" />
                )}
                <span>{formatPresenterTimer(elapsedSec)}</span>
              </button>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => setShowTips((v) => !v)}
                aria-pressed={showTips}
                aria-label={t("Шпаргалка")}
                title={t("Шпаргалка")}
                className={`p-1.5 rounded-lg cursor-pointer transition-colors ${
                  showTips
                    ? "bg-amber-400/25 text-amber-200"
                    : "bg-white/10 text-white/70 hover:text-white"
                }`}
              >
                <Lightbulb className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setDrawerOpen(true)}
                aria-label={t("Қорғау пульті")}
                title={`${t("Қорғау пульті")} (Shift+D)`}
                className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white/85 cursor-pointer"
              >
                <LayoutGrid className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setTourOpen(false);
                  setTimerRunning(false);
                }}
                aria-label={t("Жабу")}
                className="p-1.5 rounded-lg bg-white/10 hover:bg-rose-500/40 text-white/75 hover:text-white cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Progress Bar */}
          <div className="h-1 rounded-full bg-white/10 overflow-hidden">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#F05A28] via-[#F59E0B] to-[#FBBF24] transition-all duration-300"
              style={{ width: `${progressPercent}%` }}
            />
          </div>

          {/* Step Title */}
          <div className="flex items-start justify-between gap-2">
            <p className="font-display text-sm font-extrabold leading-snug">
              {t(currentStep.title)}
            </p>
            <span className="px-2 py-0.5 rounded-full bg-[#F05A28]/25 text-orange-200 text-[10px] font-bold shrink-0">
              {t(currentStep.badge)}
            </span>
          </div>

          {/* Optional Speaker Cheat Sheet */}
          {showTips && (
            <div className="rounded-xl bg-white/8 border border-white/10 p-2.5 space-y-1.5 text-[11px] leading-snug">
              <p className="text-white/90">
                <span className="text-amber-300 font-bold">
                  {t("Айтатын сөз")}:
                </span>{" "}
                {t(currentStep.speakerTip)}
              </p>
              <p className="text-emerald-200/90">
                <span className="font-bold">👆 {t("Не көрсету")}:</span>{" "}
                {t(currentStep.clickHint)}
              </p>
            </div>
          )}

          {/* Step 10: Quick Staff Role Switcher */}
          {currentStep.showStaffQuickSwitch && (
            <div className="grid grid-cols-5 gap-1">
              {STAFF_SWITCH_BUTTONS.map((btn) => {
                const active = currentHash === btn.hash;
                return (
                  <button
                    key={btn.label}
                    type="button"
                    onClick={() =>
                      void runAction({
                        type: "navigate_hash",
                        hash: btn.hash,
                        autoStaffLogin: btn.autoStaffLogin,
                      })
                    }
                    className={`px-1 py-1.5 rounded-xl text-[10px] font-bold flex flex-col items-center gap-0.5 cursor-pointer transition-colors ${
                      active
                        ? "bg-[#F05A28] text-white"
                        : "bg-white/10 hover:bg-white/20 text-white/85"
                    }`}
                  >
                    <span>{btn.emoji}</span>
                    <span className="truncate max-w-full">{t(btn.label)}</span>
                  </button>
                );
              })}
            </div>
          )}

          {/* Navigation Controls */}
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => stepBy(-1)}
              className="inline-flex items-center justify-center gap-1 px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold text-white cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>{t("Артқа")}</span>
            </button>
            <button
              type="button"
              onClick={() => void runAction(currentStep.action)}
              aria-label={t("Қайта ашу")}
              title={t("Қайта ашу")}
              className="inline-flex items-center justify-center px-2.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-amber-200 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => stepBy(1)}
              className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-gradient-to-r from-[#F05A28] to-[#F59E0B] hover:opacity-95 text-xs font-extrabold text-white cursor-pointer shadow-sm"
            >
              <span>
                {stepIndex === DEFENSE_TOUR_STEPS.length - 1
                  ? t("Басынан")
                  : t("Келесі")}
              </span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </aside>
      )}

      {/* 3. Full Defense Showcase Command Drawer */}
      {drawerOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={t("Қорғау пульті")}
          className="fixed inset-0 z-[65] flex items-center justify-center p-3 sm:p-5 bg-[#120D0B]/70 backdrop-blur-sm animate-fade-in"
          onClick={(e) => {
            if (e.target === e.currentTarget) setDrawerOpen(false);
          }}
        >
          <div className="w-full max-w-3xl max-h-[90vh] bg-[#FFFBF5] rounded-3xl border border-amber-300/70 shadow-2xl overflow-hidden flex flex-col">
            {/* Header */}
            <div className="px-5 py-4 bg-gradient-to-r from-[#1F1715] via-[#3A2218] to-[#F05A28] text-white flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-2xl bg-amber-400/20 border border-amber-300/40 flex items-center justify-center shrink-0">
                  <GraduationCap className="w-5 h-5 text-amber-300" />
                </div>
                <div className="min-w-0">
                  <h2 className="font-display text-base sm:text-lg font-extrabold truncate">
                    {t("Yessenov Buffet · Қорғау пульті")}
                  </h2>
                  <p className="text-[11px] text-amber-100/85 truncate">
                    {t("Комиссияға барлық мүмкіндікті 1 кликпен көрсету (Shift+D)")}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                aria-label={t("Жабу")}
                className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 sm:p-5 overflow-y-auto space-y-5">
              {/* Guided Tour CTA + Magic Prep Buttons */}
              <div className="rounded-3xl bg-gradient-to-br from-[#231815] to-[#3B2117] text-white p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="inline-flex items-center gap-1.5 text-[11px] font-bold text-amber-300">
                      <Sparkles className="w-3.5 h-3.5" />
                      {t("10 қадамдық дайын сценарий · ~7 минут")}
                    </p>
                    <p className="text-xs text-white/75 mt-0.5">
                      {t("Әр қадамда шпаргалка, таймер және «Келесі →» батырмасы бар")}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => startTourAt(0)}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-gradient-to-r from-[#F05A28] to-[#F59E0B] hover:opacity-95 text-white text-xs sm:text-sm font-extrabold shadow-lg cursor-pointer shrink-0"
                  >
                    <Play className="w-4 h-4 fill-white" />
                    <span>{t("Қорғау турын бастау")}</span>
                  </button>
                </div>

                {/* Magic Demo Prep */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 border-t border-white/10">
                  <button
                    type="button"
                    onClick={() => {
                      setDrawerOpen(false);
                      void runAction({ type: "seed_demo_order" });
                    }}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-[11px] font-bold cursor-pointer"
                  >
                    <Zap className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                    <span className="truncate">{t("314 демо-тапсырыс")}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setDrawerOpen(false);
                      void runAction({
                        type: "boost_vip_profile",
                        openProfile: true,
                      });
                    }}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-[11px] font-bold cursor-pointer"
                  >
                    <Trophy className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
                    <span className="truncate">{t("VIP профиль + Юсик")}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleCopyDemoLink()}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-[11px] font-bold cursor-pointer"
                  >
                    {copiedDemoUrl ? (
                      <Check className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
                    ) : (
                      <Link2 className="w-3.5 h-3.5 text-sky-300 shrink-0" />
                    )}
                    <span className="truncate">
                      {copiedDemoUrl ? t("Көшірілді") : t("?demo=1 сілтемесі")}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void runAction({ type: "reset_demo" })}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-rose-500/20 hover:bg-rose-500/35 text-rose-100 text-[11px] font-bold cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">{t("Демоны тазалау")}</span>
                  </button>
                </div>
              </div>

              {/* 5-Interface Staff Ecosystem Strip */}
              <div>
                <div className="flex items-center justify-between gap-2 mb-2">
                  <h3 className="font-display text-sm font-extrabold text-[#231815]">
                    {t("5 интерфейс — 1 кликпен (қызметкерге авто-кіру)")}
                  </h3>
                  <span className="inline-flex items-center gap-1 text-[10px] font-mono text-stone-500">
                    <Clock className="w-3 h-3" />
                    {formatPresenterTimer(elapsedSec)}
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2">
                  {staffCatalog.map((item) => {
                    const targetHash =
                      item.action.type === "navigate_hash"
                        ? item.action.hash
                        : "";
                    const active = currentHash === targetHash;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          setDrawerOpen(false);
                          void runAction(item.action);
                        }}
                        className={`text-left rounded-2xl p-2.5 border transition-all cursor-pointer ${
                          active
                            ? "bg-[#231815] text-white border-[#231815]"
                            : "bg-white hover:border-[#F05A28] border-orange-200/80 text-[#231815]"
                        }`}
                      >
                        <p className="text-base">{item.emoji}</p>
                        <p className="text-[11px] font-extrabold leading-tight mt-1">
                          {t(item.title)}
                        </p>
                        <p
                          className={`text-[10px] mt-0.5 leading-tight ${
                            active ? "text-amber-200/85" : "text-stone-500"
                          }`}
                        >
                          {t(item.subtitle)}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Categorized Feature Grid */}
              <div className="space-y-4">
                {GROUP_LABELS.map((grp) => {
                  const items = DEMO_FEATURE_CATALOG.filter(
                    (it) => it.group === grp.id
                  );
                  return (
                    <div key={grp.id}>
                      <h3 className="font-display text-xs uppercase tracking-wider font-extrabold text-[#F05A28] mb-2">
                        {t(grp.title)}
                      </h3>
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                        {items.map((item) => (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => {
                              setDrawerOpen(false);
                              void runAction(item.action);
                            }}
                            className="text-left rounded-2xl bg-white hover:bg-orange-50/70 border border-orange-200/80 hover:border-[#F05A28] p-2.5 transition-all cursor-pointer flex items-start gap-2"
                          >
                            <span className="text-lg shrink-0 leading-none mt-0.5">
                              {item.emoji}
                            </span>
                            <div className="min-w-0">
                              <p className="text-xs font-extrabold text-[#231815] leading-tight">
                                {t(item.title)}
                              </p>
                              <p className="text-[10px] text-stone-500 mt-0.5 leading-tight">
                                {t(item.subtitle)}
                              </p>
                            </div>
                          </button>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Quick Facts for Committee */}
              <div className="flex flex-wrap items-center justify-center gap-2 pt-3 border-t border-orange-200/70 text-[11px] font-bold text-[#231815]">
                {[
                  "123 өнім",
                  "4 нүкте",
                  "5 корпус · 59 ауд.",
                  "5 интерфейс",
                  "70+ авто-тест",
                ].map((fact) => (
                  <span
                    key={fact}
                    className="px-3 py-1 rounded-full bg-orange-100/80 text-[#D94618]"
                  >
                    {t(fact)}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
