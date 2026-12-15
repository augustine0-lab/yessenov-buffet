import { useEffect, useMemo, useRef, useState } from "react";
import {
  Flame,
  Heart,
  RotateCcw,
  ShoppingBag,
  Sparkles,
  Star,
  X,
} from "lucide-react";
import { t } from "../i18n";
import { getEffectiveDishPrice } from "../data/menu";
import type { AllergenKey, MenuItem } from "../data/menu";
import { buildSwipeDeck, buildSwipeMatchResult } from "../lib/swipeMenu";
import type { SoundFxName } from "../lib/soundFx";
import { getVenueTheme } from "../lib/venueTheme";
import { SafeImage } from "./SafeImage";

interface SwipeMenuModalProps {
  isOpen: boolean;
  menuItems: MenuItem[];
  excludedAllergens: AllergenKey[];
  onClose: () => void;
  onApplySwipeMatch: (items: MenuItem[]) => void;
  onPlaySound?: (name: SoundFxName) => void;
}

export function SwipeMenuModal({
  isOpen,
  menuItems,
  excludedAllergens,
  onClose,
  onApplySwipeMatch,
  onPlaySound,
}: SwipeMenuModalProps) {
  const [deckSeed, setDeckSeed] = useState(0);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [liked, setLiked] = useState<MenuItem[]>([]);
  const [superLiked, setSuperLiked] = useState<MenuItem[]>([]);
  const [finishedEarly, setFinishedEarly] = useState(false);

  // Drag physics state
  const [dragOffset, setDragOffset] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const pointerStartRef = useRef<{ id: number; x: number; y: number } | null>(
    null
  );

  const deck = useMemo(
    () => buildSwipeDeck(menuItems, excludedAllergens, 8),
    // deckSeed triggers clean reset when user replays
    [menuItems, excludedAllergens, deckSeed]
  );

  useEffect(() => {
    if (!isOpen) return;
    setCurrentIndex(0);
    setLiked([]);
    setSuperLiked([]);
    setFinishedEarly(false);
    setDragOffset({ x: 0, y: 0 });
    setIsDragging(false);
  }, [isOpen, deckSeed]);

  const isComplete =
    finishedEarly || deck.length === 0 || currentIndex >= deck.length;
  const activeDish = !isComplete ? deck[currentIndex] : undefined;
  const nextDish = !isComplete ? deck[currentIndex + 1] : undefined;

  const matchResult = useMemo(
    () =>
      isComplete ? buildSwipeMatchResult(liked, superLiked, deck) : null,
    [isComplete, liked, superLiked, deck]
  );

  function commitSwipe(decision: "nope" | "like" | "super") {
    if (!activeDish) return;
    if (decision === "nope") {
      onPlaySound?.("whoosh");
    } else if (decision === "like") {
      onPlaySound?.("pop");
      setLiked((prev) => [...prev, activeDish]);
    } else {
      onPlaySound?.("fanfare");
      setSuperLiked((prev) => [...prev, activeDish]);
    }
    setDragOffset({ x: 0, y: 0 });
    setIsDragging(false);
    const nextIdx = currentIndex + 1;
    setCurrentIndex(nextIdx);
    if (nextIdx >= deck.length) {
      onPlaySound?.("fanfare");
    }
  }

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (isComplete) return;
      if (e.key === "ArrowLeft") commitSwipe("nope");
      if (e.key === "ArrowRight") commitSwipe("like");
      if (e.key === "ArrowUp") commitSwipe("super");
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  });

  if (!isOpen) return null;

  function handlePointerDown(e: React.PointerEvent<HTMLDivElement>) {
    if (isComplete) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    pointerStartRef.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
    setIsDragging(true);
  }

  function handlePointerMove(e: React.PointerEvent<HTMLDivElement>) {
    if (!isDragging || !pointerStartRef.current) return;
    if (pointerStartRef.current.id !== e.pointerId) return;
    setDragOffset({
      x: e.clientX - pointerStartRef.current.x,
      y: (e.clientY - pointerStartRef.current.y) * 0.45,
    });
  }

  function handlePointerUp(e: React.PointerEvent<HTMLDivElement>) {
    if (!isDragging || !pointerStartRef.current) return;
    if (pointerStartRef.current.id !== e.pointerId) return;
    pointerStartRef.current = null;
    setIsDragging(false);

    if (dragOffset.x > 85) {
      commitSwipe("like");
    } else if (dragOffset.x < -85) {
      commitSwipe("nope");
    } else if (dragOffset.y < -65) {
      commitSwipe("super");
    } else {
      setDragOffset({ x: 0, y: 0 });
    }
  }

  const nowMs = Date.now();
  const likeOpacity = Math.min(1, Math.max(0, dragOffset.x / 95));
  const nopeOpacity = Math.min(1, Math.max(0, -dragOffset.x / 95));
  const superOpacity = Math.min(1, Math.max(0, -dragOffset.y / 65));
  const rotationDeg = dragOffset.x * 0.06;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-xs p-3 sm:p-5 overflow-hidden"
      role="dialog"
      aria-modal="true"
      aria-label={t("Свайп-меню")}
      onClick={onClose}
    >
      <div
        className="w-full max-w-md bg-[#FFFBF5] border border-orange-200/90 rounded-3xl shadow-2xl overflow-hidden animate-fade-in"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Modal Header */}
        <div className="px-5 py-4 bg-gradient-to-r from-[#FFF1E3] via-[#FFF6EC] to-[#FCE7F3] border-b border-orange-200/70 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-2xl bg-[#E11D74] text-white flex items-center justify-center shrink-0 shadow-sm">
              <Flame className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-base font-extrabold text-[#231815] truncate">
                {t("Свайп-меню")}
              </h2>
              <p className="text-[11px] font-semibold text-stone-600 truncate">
                {t("Оңға — Ням!, солға — Мимо, жоғары — Супер")}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t("Жабу")}
            className="w-8 h-8 rounded-full bg-white/90 border border-orange-200/80 text-stone-600 hover:text-[#231815] flex items-center justify-center cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        {!isComplete && activeDish ? (
          <div className="p-5 space-y-4 overflow-hidden">
            {/* Progress Bar */}
            <div className="flex items-center justify-between gap-3 text-xs font-mono">
              <span className="font-bold text-[#F05A28]">
                {currentIndex + 1} / {deck.length}
              </span>
              <div className="flex-1 h-2 bg-[#FFF1E3] rounded-full overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-[#F05A28] to-[#E11D74] transition-all duration-300"
                  style={{
                    width: `${Math.round(((currentIndex + 1) / deck.length) * 100)}%`,
                  }}
                />
              </div>
              {liked.length + superLiked.length >= 2 && (
                <button
                  type="button"
                  onClick={() => {
                    onPlaySound?.("fanfare");
                    setFinishedEarly(true);
                  }}
                  className="font-sans font-bold text-[#E11D74] hover:underline cursor-pointer shrink-0"
                >
                  {t("Мэтчті көру")} →
                </button>
              )}
            </div>

            {/* Card Stack Stage */}
            <div className="relative h-[340px] sm:h-[360px] select-none touch-none">
              {nextDish && (
                <div className="absolute inset-0 scale-[0.95] translate-y-2.5 bg-white border border-orange-200/70 rounded-3xl overflow-hidden opacity-75 pointer-events-none">
                  <SafeImage
                    src={nextDish.image}
                    alt={t(nextDish.name)}
                    fallbackTitle={t(nextDish.name)}
                    className="w-full h-52 object-cover"
                  />
                </div>
              )}

              <div
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                onPointerCancel={() => {
                  setIsDragging(false);
                  setDragOffset({ x: 0, y: 0 });
                }}
                style={{
                  transform: `translate3d(${dragOffset.x}px, ${dragOffset.y}px, 0) rotate(${rotationDeg}deg)`,
                  transition: isDragging
                    ? "none"
                    : "transform 220ms cubic-bezier(0.2, 0.8, 0.3, 1)",
                }}
                className="absolute inset-0 bg-white border-2 border-orange-200/90 rounded-3xl shadow-xl overflow-hidden flex flex-col cursor-grab active:cursor-grabbing"
              >
                <div className="relative h-52 sm:h-56 bg-[#FFF3E6] overflow-hidden shrink-0">
                  <SafeImage
                    src={activeDish.image}
                    alt={t(activeDish.name)}
                    fallbackTitle={t(activeDish.name)}
                    className="w-full h-full object-cover pointer-events-none"
                  />

                  {/* Dynamic Stamps */}
                  {likeOpacity > 0.1 && (
                    <div
                      style={{ opacity: likeOpacity }}
                      className="absolute top-4 left-4 px-3 py-1 rounded-xl border-2 border-emerald-500 bg-emerald-500/90 text-white font-display font-black text-sm -rotate-12"
                    >
                      {t("НЯМ!")} ♥
                    </div>
                  )}
                  {nopeOpacity > 0.1 && (
                    <div
                      style={{ opacity: nopeOpacity }}
                      className="absolute top-4 right-4 px-3 py-1 rounded-xl border-2 border-[#E11D74] bg-[#E11D74]/90 text-white font-display font-black text-sm rotate-12"
                    >
                      {t("МИМО")} ✕
                    </div>
                  )}
                  {superOpacity > 0.1 && (
                    <div
                      style={{ opacity: superOpacity }}
                      className="absolute bottom-4 left-1/2 -translate-x-1/2 px-3 py-1 rounded-xl border-2 border-amber-400 bg-amber-500 text-white font-display font-black text-sm"
                    >
                      {t("СУПЕР!")} ★
                    </div>
                  )}

                  <span
                    className={`absolute top-3 left-3 px-2.5 py-0.5 rounded-full text-[11px] font-bold shadow-xs ${getVenueTheme(activeDish.venue).pillClass}`}
                  >
                    {activeDish.venue}
                  </span>

                  <span className="absolute bottom-3 right-3 px-3 py-1 rounded-full bg-[#231815]/90 text-white font-mono text-sm font-extrabold">
                    {getEffectiveDishPrice(activeDish, nowMs).price.toLocaleString("ru-RU")} ₸
                  </span>
                </div>

                <div className="p-4 flex-1 flex flex-col justify-between gap-2">
                  <div>
                    <h3 className="font-display text-lg font-extrabold text-[#231815] leading-snug line-clamp-1">
                      {t(activeDish.name)}
                    </h3>
                    <p className="text-xs text-stone-600 line-clamp-2 mt-1">
                      {t(activeDish.description)}
                    </p>
                  </div>
                  <div className="flex items-center justify-between text-[11px] font-mono text-stone-500 pt-2 border-t border-orange-100">
                    <span>{activeDish.weight}</span>
                    <span>{activeDish.nutrition.calories} {t("ккал")}</span>
                    <span>~{activeDish.prepMinutes} {t("мин")}</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Tactile Action Buttons */}
            <div className="flex items-center justify-center gap-4 pt-1">
              <button
                type="button"
                onClick={() => commitSwipe("nope")}
                aria-label={t("Мимо")}
                className="w-14 h-14 rounded-full bg-white border-2 border-rose-200 text-[#E11D74] hover:bg-rose-50 hover:scale-105 active:scale-95 transition-all flex items-center justify-center shadow-sm cursor-pointer"
              >
                <X className="w-6 h-6" strokeWidth={2.5} />
              </button>
              <button
                type="button"
                onClick={() => commitSwipe("super")}
                aria-label={t("Суперлайк")}
                className="w-12 h-12 rounded-full bg-amber-100 border-2 border-amber-300 text-amber-700 hover:bg-amber-200 hover:scale-105 active:scale-95 transition-all flex items-center justify-center shadow-sm cursor-pointer"
              >
                <Star className="w-5 h-5 fill-amber-500 text-amber-600" />
              </button>
              <button
                type="button"
                onClick={() => commitSwipe("like")}
                aria-label={t("Ням!")}
                className="w-14 h-14 rounded-full bg-emerald-500 border-2 border-emerald-600 text-white hover:bg-emerald-600 hover:scale-105 active:scale-95 transition-all flex items-center justify-center shadow-md cursor-pointer"
              >
                <Heart className="w-6 h-6 fill-white" />
              </button>
            </div>
          </div>
        ) : matchResult ? (
          <div className="p-5 sm:p-6 space-y-4">
            <div className="text-center space-y-1.5">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-200 text-xs font-extrabold">
                <Sparkles className="w-3.5 h-3.5" />
                {matchResult.compatibility}% {t("сәйкестік!")}
              </span>
              <h3 className="font-display text-2xl font-extrabold text-[#231815]">
                {t(matchResult.title)}
              </h3>
              <p className="text-xs text-stone-600">
                {t(matchResult.subtitle)}
              </p>
            </div>

            <div className="space-y-2.5">
              {matchResult.items.map((item) => {
                const { price } = getEffectiveDishPrice(item, nowMs);
                return (
                  <div
                    key={item.id}
                    className="flex items-center gap-3 bg-[#FFF9F2] border border-orange-200/80 rounded-2xl p-2.5"
                  >
                    <SafeImage
                      src={item.image}
                      alt={t(item.name)}
                      fallbackTitle={t(item.name)}
                      className="w-12 h-12 rounded-xl object-cover shrink-0"
                    />
                    <div className="flex-1 min-w-0">
                      <span
                        className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold ${getVenueTheme(item.venue).pillClass}`}
                      >
                        {item.venue}
                      </span>
                      <p className="text-sm font-bold text-[#231815] truncate mt-0.5">
                        {t(item.name)}
                      </p>
                    </div>
                    <span className="font-mono font-bold text-sm text-[#231815] shrink-0">
                      {price.toLocaleString("ru-RU")} ₸
                    </span>
                  </div>
                );
              })}
            </div>

            <div className="bg-[#FFF1E3] border border-orange-200 rounded-2xl px-4 py-3 flex items-center justify-between text-xs">
              <div className="font-semibold text-stone-700">
                <span>{matchResult.totalCalories} {t("ккал")}</span>
                {matchResult.comboDiscount > 0 && (
                  <span className="ml-2 text-emerald-700 font-bold">
                    · {t("Комбо")} −{matchResult.comboDiscount} ₸
                  </span>
                )}
              </div>
              <span className="font-mono text-base font-extrabold text-[#F05A28]">
                {matchResult.totalPrice.toLocaleString("ru-RU")} ₸
              </span>
            </div>

            <div className="flex flex-col sm:flex-row gap-2.5">
              <button
                type="button"
                onClick={() => {
                  onApplySwipeMatch(matchResult.items);
                  onClose();
                }}
                className="flex-1 btn-juicy inline-flex items-center justify-center gap-2 px-5 py-3 rounded-full text-sm font-extrabold text-white cursor-pointer"
              >
                <ShoppingBag className="w-4 h-4" />
                <span>{t("Барлығын себетке қосу!")}</span>
              </button>
              <button
                type="button"
                onClick={() => setDeckSeed((s) => s + 1)}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-3 rounded-full text-xs font-bold bg-white border border-orange-200 text-[#231815] hover:border-[#F05A28] cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>{t("Қайта свайптау")}</span>
              </button>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
