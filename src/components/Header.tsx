import {
  Armchair,
  Compass,
  Download,
  ReceiptText,
  ShoppingBag,
  User,
  UtensilsCrossed,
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
    <header className="sticky top-0 z-40 h-16 bg-white/95 backdrop-blur-md border-b border-stone-200/80">
      <div className="max-w-7xl mx-auto px-2.5 sm:px-6 lg:px-8 h-full flex items-center justify-between gap-1.5 sm:gap-4">
        {/* Brand Logo -> opens Menu tab */}
        <button
          type="button"
          onClick={() => selectAndScrollTop("menu")}
          aria-label={t("Yessenov Buffet — Мәзірге өту")}
          className="flex items-center gap-2 sm:gap-2.5 min-w-0 cursor-pointer rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6B1D2F]"
        >
          <img
            src={resolveAssetUrl("/assets/aistudio/i_7ab7c0b3.webp")}
            alt="Yessenov University"
            className="h-7 sm:h-8 w-auto object-contain shrink-0"
          />
          <div className="min-w-0 text-left leading-tight">
            <span className="font-display text-sm sm:text-base font-bold text-[#181416] tracking-tight block truncate">
              Yessenov Buffet
            </span>
            <span className="hidden lg:block text-[11px] font-medium text-stone-500">
              CANTEEN · URBO · YoGood · WeDrink
            </span>
          </div>
        </button>

        {/* Desktop Segmented Navigation */}
        <nav
          aria-label={t("Негізгі мәзір")}
          className="hidden md:flex items-center gap-1 p-1 bg-stone-100 rounded-xl border border-stone-200/70"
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
                className={`inline-flex items-center gap-1.5 lg:gap-2 px-2.5 lg:px-3.5 py-1.5 rounded-lg text-xs lg:text-sm font-semibold transition-all whitespace-nowrap cursor-pointer ${
                  isActive
                    ? "bg-white text-[#181416] shadow-xs"
                    : "text-stone-600 hover:text-[#181416]"
                }`}
              >
                <Icon
                  className={`w-4 h-4 ${isActive ? "text-[#6B1D2F]" : "text-stone-500"}`}
                  strokeWidth={1.9}
                />
                <span>{item.label}</span>
                {item.badge !== undefined && (
                  <span
                    className={`px-1.5 py-0.5 rounded-full text-[11px] font-mono tabular-nums font-bold ${
                      item.badgeTone === "green"
                        ? "bg-emerald-100 text-emerald-800"
                        : "bg-[#6B1D2F]/12 text-[#6B1D2F]"
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Right Controls: PWA Install + Language + Cart */}
        <div className="flex items-center gap-1 sm:gap-2.5 shrink-0">
          {canInstall && (
            <button
              type="button"
              onClick={() => void promptInstall()}
              aria-label={t("Орнату")}
              className="inline-flex items-center gap-1.5 px-2 sm:px-2.5 py-1.5 text-xs font-semibold text-[#6B1D2F] bg-[#6B1D2F]/10 hover:bg-[#6B1D2F]/15 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{t("Орнату")}</span>
            </button>
          )}

          <div
            role="group"
            aria-label="Language"
            className="inline-flex rounded-lg border border-stone-200 overflow-hidden text-[11px] sm:text-xs font-semibold shrink-0"
          >
            {(["kk", "ru"] as const).map((l) => (
              <button
                key={l}
                type="button"
                onClick={() => setLang(l)}
                aria-pressed={lang === l}
                className={`px-1.5 sm:px-2.5 py-1.5 uppercase cursor-pointer transition-colors ${
                  lang === l
                    ? "bg-[#6B1D2F] text-white"
                    : "bg-white text-stone-600 hover:bg-stone-100"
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
            className="inline-flex items-center gap-1 sm:gap-2 px-2 sm:px-3.5 py-1.5 sm:py-2 text-xs sm:text-sm font-semibold text-white bg-[#6B1D2F] hover:bg-[#521422] rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#6B1D2F]"
          >
            <ShoppingBag className="w-4 h-4 shrink-0" strokeWidth={1.9} />
            <span className="hidden sm:inline">
              {cartCount > 0
                ? `${cartTotal.toLocaleString("ru-RU")} ₸`
                : t("Себет")}
            </span>
            <span className="font-mono tabular-nums text-[11px] bg-white/20 px-1.5 py-0.5 rounded-md">
              {cartCount}
            </span>
          </button>
        </div>
      </div>
    </header>
  );
}
