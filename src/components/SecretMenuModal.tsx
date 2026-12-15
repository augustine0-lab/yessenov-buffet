import { useEffect, useMemo } from "react";
import { KeyRound, ShoppingBag, Sparkles, X, Zap } from "lucide-react";
import { t } from "../i18n";
import type { MenuItem } from "../data/menu";
import {
  SECRET_MENU_RECIPES,
  resolveSecretRecipeItems,
} from "../lib/secretMenu";
import type { ResolvedSecretRecipe } from "../lib/secretMenu";
import type { SoundFxName } from "../lib/soundFx";

interface SecretMenuModalProps {
  isOpen: boolean;
  menuItems: MenuItem[];
  onClose: () => void;
  onOrderSecretRecipe: (resolved: ResolvedSecretRecipe) => void;
  onPlaySound?: (name: SoundFxName) => void;
}

export function SecretMenuModal({
  isOpen,
  menuItems,
  onClose,
  onOrderSecretRecipe,
  onPlaySound,
}: SecretMenuModalProps) {
  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [isOpen, onClose]);

  const resolvedRecipes = useMemo(
    () =>
      SECRET_MENU_RECIPES.map((r) => resolveSecretRecipeItems(r, menuItems)).filter(
        (x): x is ResolvedSecretRecipe => x !== null
      ),
    [menuItems]
  );

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-xs p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label={t("Құпия сессия мәзірі")}
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg bg-[#231815] text-white border border-amber-400/40 rounded-3xl shadow-2xl overflow-hidden animate-fade-in max-h-[90vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 bg-gradient-to-r from-[#2D1E19] via-[#3A2218] to-[#231815] border-b border-amber-400/25 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-[#F59E0B] to-[#F05A28] text-white flex items-center justify-center shadow-lg shrink-0">
              <KeyRound className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-amber-300">
                <Sparkles className="w-3.5 h-3.5" />
                <span>{t("Құпия ашылды")}</span>
              </div>
              <h2 className="font-display text-lg font-extrabold text-white truncate">
                {t("Құпия сессия мәзірі")}
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t("Жабу")}
            className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-3.5">
          <p className="text-xs text-stone-300 leading-relaxed">
            {t("Сіз Yessenov Buffet логотипін 5 рет басып, тек таңдаулы студенттерге арналған VIP рецепттерді аштыңыз!")}
          </p>

          {resolvedRecipes.map((entry) => (
            <div
              key={entry.recipe.id}
              className="rounded-2xl bg-white/8 border border-amber-400/25 p-4 space-y-2.5"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-400/20 text-amber-300 text-[10px] font-mono font-bold">
                    <Zap className="w-3 h-3" />
                    {entry.recipe.badge}
                  </span>
                  <h3 className="font-display text-base font-extrabold text-white mt-1">
                    {t(entry.recipe.title)}
                  </h3>
                  <p className="text-xs font-semibold text-[#FBBF24]">
                    {t(entry.recipe.tagline)}
                  </p>
                </div>
                <span className="font-mono text-base font-extrabold text-[#FBBF24] shrink-0">
                  {entry.totalPrice.toLocaleString("ru-RU")} ₸
                </span>
              </div>

              <p className="text-xs text-stone-300 leading-relaxed">
                {t(entry.recipe.description)}
              </p>

              <button
                type="button"
                onClick={() => {
                  onPlaySound?.("fanfare");
                  onOrderSecretRecipe(entry);
                  onClose();
                }}
                className="btn-juicy w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-full text-xs sm:text-sm font-extrabold text-white cursor-pointer"
              >
                <ShoppingBag className="w-4 h-4" />
                <span>{t("Себетке қосу ⚡")}</span>
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
