import {
  Armchair,
  Compass,
  Download,
  ReceiptText,
  ShoppingBag,
  User,
  UtensilsCrossed,
  Volume2,
  VolumeX,
} from "lucide-react";
import { t, setLang, useLang } from "../i18n";
import { resolveAssetUrl } from "../lib/assets";
import { usePwaInstall } from "../lib/pwa";

export type AppTab = "menu" | "seats" | "orders" | "campus" | "profile";

interface HeaderProps {
  activeTab: AppTab;
  onSelectTab: (tab: AppTab) => void;
  freeSeatsCount: number;
  activeOrdersCount: number;
  loyaltyPoints?: number;
  cartCount: number;
  cartTotal: number;
  onOpenCart: () => void;
  soundEnabled?: boolean;
  onToggleSound?: () => void;
  onLogoTap?: () => void;
}

export function Header({
  activeTab,
  onSelectTab,
  freeSeatsCount,
  activeOrdersCount,
  loyaltyPoints = 0,
  cartCount,
  cartTotal,
  onOpenCart,
  soundEnabled = true,
  onToggleSound,
  onLogoTap,
}: HeaderProps) {
  const lang = useLang();
  const { canInstall, promptInstall } = usePwaInstall();

  function selectAndScrollTop(tab: AppTab) {
    onSelectTab(tab);
    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  }

  const navItems: ReadonlyArray<{
    id: AppTab;
    label: string;
    icon: typeof UtensilsCrossed;
    badge?: string | number;
    badgeTone?: "green" | "burgundy";
  }> = [
    { id: "menu", label: t("Мәзір"), icon: UtensilsCrossed },
    {
      id: "seats",
      label: t("Үстелдер"),
      icon: Armchair,
      badge: freeSeatsCount,
      badgeTone: "green",
    },
    {
      id: "orders",
      label: t("Тапсырыс"),
      icon: ReceiptText,
      badge: activeOrdersCount > 0 ? activeOrdersCount : undefined,
      badgeTone: "burgundy",
    },
    { id: "campus", label: t("Кампус"), icon: Compass },
    {
      id: "profile",
      label: t("Профиль"),
      icon: User,
      badge: loyaltyPoints > 0 ? loyaltyPoints : undefined,
      badgeTone: "burgundy",
    },
  ];

  return (
    <header className="sticky top-0 z-40 h-16 bg-[#FFFBF5]/92 backdrop-blur-md border-b border-orange-200/60">
      <div className="max-w-7xl mx-auto px-2.5 sm:px-6 lg:px-8 h-full flex items-center justify-between gap-1.5 sm:gap-4">
        {/* Brand Logo -> opens Menu tab (5 rapid taps unlock secret menu) */}
        <button
          type="button"
          onClick={() => {
            selectAndScrollTop("menu");
            onLogoTap?.();
          }}
          aria-label={t("Yessenov Buffet — Мәзірге өту")}
          className="flex items-center gap-2 sm:gap-2.5 min-w-0 cursor-pointer rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F05A28]"
        >
          <img
            src={resolveAssetUrl("/assets/aistudio/i_7ab7c0b3.webp")}
            alt="Yessenov University"
            className="h-7 sm:h-8 w-auto object-contain shrink-0"
          />
          <div className="min-w-0 text-left leading-tight">
            <span className="font-display text-sm sm:text-base font-extrabold text-[#231815] tracking-tight block truncate max-w-[105px] sm:max-w-none">
              Yessenov Buffet
            </span>
            <span className="hidden lg:block text-[11px] font-semibold text-orange-700/80">
              CANTEEN · URBO · YoGood · WeDrink
            </span>
          </div>
        </button>

        {/* Desktop Segmented Pill Navigation */}
        <nav
          aria-label={t("Негізгі мәзір")}
          className="hidden md:flex items-center gap-1 p-1 bg-[#FFF1E3] rounded-full border border-orange-200/70"
        >
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-current={isActive ? "page" : undefined}
                onClick={() => selectAndScrollTop(item.id)}
                className={`inline-flex items-center gap-1.5 lg:gap-2 px-3 lg:px-3.5 py-1.5 rounded-full text-xs lg:text-sm font-bold transition-all whitespace-nowrap cursor-pointer ${
                  isActive
                    ? "bg-white text-[#231815] shadow-sm shadow-orange-900/5"
                    : "text-stone-600 hover:text-[#231815] hover:bg-white/50"
                }`}
              >
                <Icon
                  className={`w-4 h-4 ${isActive ? "text-[#F05A28]" : "text-stone-500"}`}
                  strokeWidth={2}
                />
                <span>{item.label}</span>
                {item.badge !== undefined && (
                  <span
                    className={`px-1.5 py-0.5 rounded-full text-[11px] font-mono tabular-nums font-bold ${
                      item.badgeTone === "green"
                        ? "bg-emerald-100 text-emerald-800"
                        : "bg-orange-100 text-[#D94618]"
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Right Controls: PWA Install + Sound + Language + Cart */}
        <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
          {canInstall && (
            <button
              type="button"
              onClick={() => void promptInstall()}
              aria-label={t("Орнату")}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-bold text-[#D94618] bg-orange-100 hover:bg-orange-200/80 rounded-full transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{t("Орнату")}</span>
            </button>
          )}

          {onToggleSound && (
            <button
              type="button"
              onClick={onToggleSound}
              aria-pressed={soundEnabled}
              aria-label={
                soundEnabled ? t("Дыбысты өшіру") : t("Дыбысты қосу")
              }
              title={soundEnabled ? t("Дыбысты өшіру") : t("Дыбысты қосу")}
              className="p-2 rounded-full border border-orange-200/80 bg-white text-[#231815] hover:border-[#F05A28] hover:text-[#F05A28] transition-colors shrink-0 cursor-pointer"
            >
              {soundEnabled ? (
                <Volume2 className="w-3.5 h-3.5 text-[#F05A28]" />
              ) : (
                <VolumeX className="w-3.5 h-3.5 text-stone-400" />
              )}
            </button>
          )}

          <div
            role="group"
            aria-label="Language"
            className="inline-flex rounded-full border border-orange-200/80 bg-white p-0.5 text-[11px] sm:text-xs font-bold shrink-0"
          >
            {(["kk", "ru"] as const).map((l) => (
              <button
                key={l}
                type="button"
                onClick={() => setLang(l)}
                aria-pressed={lang === l}
                className={`px-2 sm:px-2.5 py-1 rounded-full uppercase cursor-pointer transition-colors ${
                  lang === l
                    ? "bg-[#F05A28] text-white shadow-xs"
                    : "text-stone-600 hover:text-[#231815]"
                }`}
              >
                {l === "kk" ? "ҚАЗ" : "РУС"}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={onOpenCart}
            aria-label={t("Себет")}
            className="btn-juicy inline-flex items-center gap-1.5 sm:gap-2 px-3 sm:px-4 py-2 text-xs sm:text-sm font-bold text-white rounded-full whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#F05A28]"
          >
            <ShoppingBag className="w-4 h-4 shrink-0" strokeWidth={2.1} />
            <span className="hidden sm:inline">
              {cartCount > 0
                ? `${cartTotal.toLocaleString("ru-RU")} ₸`
                : t("Себет")}
            </span>
            <span className="font-mono tabular-nums text-[11px] bg-white/25 px-1.5 py-0.5 rounded-full">
              {cartCount}
            </span>
          </button>
        </div>
      </div>
    </header>
  );
}
