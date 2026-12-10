import { t, setLang, useLang } from "../i18n";
import { Download, ShoppingBag } from "lucide-react";
import { usePwaInstall } from "../lib/pwa";
import { resolveAssetUrl } from "../lib/assets";

interface HeaderProps {
  cartCount: number;
  onOpenCart: () => void;
}

export function Header({ cartCount, onOpenCart }: HeaderProps) {
  const lang = useLang();
  const { canInstall, promptInstall } = usePwaInstall();
  return (
    <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-sm border-b border-stone-200">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-3 sm:gap-8">
        {/* Zone 1: Official Yessenov University Brand Logo + Floor Context */}
        <a
          href="#top"
          aria-label={t("Yessenov University — 2-қабат: CANTEEN, URBO coffee, YoGood")}
          className="flex items-center gap-3 shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6B1D2F] rounded"
        >
          <img
            src={resolveAssetUrl("/assets/aistudio/i_7ab7c0b3.webp")}
            alt="Yessenov University"
            className="h-8 sm:h-9 w-auto object-contain"
          />
          <span className="hidden sm:inline-block h-5 w-px bg-stone-200" aria-hidden="true" />
          <span className="hidden sm:inline-block text-xs font-semibold text-[#6B1D2F] tracking-tight whitespace-nowrap">
            {t("2-қабат · URBO · CANTEEN · YoGood")}
          </span>
        </a>

        {/* Zone 2: 4 Clean Single-Line Nav Links */}
        <nav
          aria-label={t("Негізгі мәзір")}
          className="hidden md:flex items-center gap-7 text-sm font-medium text-stone-600"
        >
          <a
            href="#booking"
            className="hover:text-[#6B1D2F] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
          >
            {t("Орын брондау")}
          </a>
          <a
            href="#scanner"
            className="hover:text-[#6B1D2F] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
          >
            {t("Фото-талдау")}
          </a>
          <a
            href="#menu"
            className="hover:text-[#6B1D2F] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
          >
            {t("Мәзір")}
          </a>
          <a
            href="#delivery"
            className="hover:text-[#6B1D2F] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
          >
            {t("Тапсырыс")}
          </a>
        </nav>

        {/* Zone 3: 1 Primary Action */}
        <div className="flex items-center shrink-0">
          {canInstall && (
            <button
              type="button"
              onClick={() => void promptInstall()}
              className="mr-2 inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-[#6B1D2F] bg-[#6B1D2F]/10 hover:bg-[#6B1D2F]/15 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{t("Орнату")}</span>
            </button>
          )}
          <div
            role="group"
            aria-label="Language"
            className="mr-2 sm:mr-3 inline-flex rounded-lg border border-stone-200 overflow-hidden text-xs font-semibold"
          >
            {(["kk", "ru"] as const).map((l) => (
              <button
                key={l}
                type="button"
                onClick={() => setLang(l)}
                aria-pressed={lang === l}
                className={`px-2.5 py-1.5 uppercase cursor-pointer transition-colors ${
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
            className="inline-flex items-center gap-2 px-3 sm:px-4 py-2 text-sm font-semibold text-white bg-[#6B1D2F] hover:bg-[#521422] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#6B1D2F]"
          >
            <ShoppingBag className="w-4 h-4" strokeWidth={1.75} />
            <span>{t("Себет")}</span>
            <span className="font-mono tabular-nums text-xs bg-white/15 px-1.5 py-0.5 rounded">
              {cartCount}
            </span>
          </button>
        </div>
      </div>
      {/* Mobile navigation (the desktop nav is hidden below md) */}
      <nav
        aria-label={t("Негізгі мәзір")}
        className="md:hidden flex items-center gap-5 overflow-x-auto px-4 h-10 border-t border-stone-100 text-sm font-medium text-stone-600"
      >
        {[
          ["#booking", t("Орын брондау")],
          ["#scanner", t("Фото-талдау")],
          ["#menu", t("Мәзір")],
          ["#delivery", t("Тапсырыс")],
        ].map(([href, label]) => (
          <a key={href} href={href} className="whitespace-nowrap shrink-0 hover:text-[#6B1D2F]">
            {label}
          </a>
        ))}
      </nav>
    </header>
  );
}
