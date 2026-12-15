import { useState } from "react";
import {
  ArrowLeft,
  ChefHat,
  Eye,
  EyeOff,
  Loader2,
  Monitor,
  Settings,
  Sparkles,
  Truck,
} from "lucide-react";
import { setLang, t, useLang } from "../i18n";
import { resolveAssetUrl } from "../lib/assets";
import { isStandaloneDemoEnv } from "../lib/staffHelpers";

interface StaffLoginCardProps {
  title: string;
  subtitle: string;
  icon: "admin" | "kitchen" | "courier";
  password: string;
  onPasswordChange: (value: string) => void;
  error: string | null;
  submitting?: boolean;
  onSubmit: (e: React.FormEvent) => void;
  onDemoLogin?: () => void;
}

export function StaffLoginCard({
  title,
  subtitle,
  icon,
  password,
  onPasswordChange,
  error,
  submitting = false,
  onSubmit,
  onDemoLogin,
}: StaffLoginCardProps) {
  const lang = useLang();
  const [showPassword, setShowPassword] = useState(false);
  const showStandaloneDemo = isStandaloneDemoEnv() && Boolean(onDemoLogin);
  const BadgeIcon =
    icon === "kitchen" ? ChefHat : icon === "courier" ? Truck : Settings;

  return (
    <div className="min-h-screen hero-foodcourt flex items-center justify-center px-4 py-8">
      <div className="w-full max-w-md food-card rounded-3xl p-6 sm:p-7 shadow-lg space-y-5">
        {/* Top Bar: Logo & Language */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <img
              src={resolveAssetUrl("/assets/aistudio/i_7ab7c0b3.webp")}
              alt="Yessenov University"
              className="h-7 w-auto object-contain shrink-0"
            />
            <span className="font-display text-sm font-extrabold text-[#231815] truncate">
              Yessenov Buffet
            </span>
          </div>

          <div
            role="group"
            aria-label="Language"
            className="inline-flex rounded-full bg-[#FFF1E3] border border-orange-200/80 p-0.5 text-xs font-bold shrink-0"
          >
            {(["kk", "ru"] as const).map((l) => (
              <button
                key={l}
                type="button"
                onClick={() => setLang(l)}
                aria-pressed={lang === l}
                className={`px-2.5 py-1 rounded-full cursor-pointer transition-colors ${
                  lang === l
                    ? "bg-[#F05A28] text-white"
                    : "text-stone-600 hover:text-[#231815]"
                }`}
              >
                {l === "kk" ? "ҚАЗ" : "РУС"}
              </button>
            ))}
          </div>
        </div>

        {/* Branded Heading */}
        <div className="flex items-start gap-3">
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-[#F05A28] to-[#E11D74] text-white flex items-center justify-center shadow-sm shrink-0">
            <BadgeIcon className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h1 className="font-display text-xl font-extrabold text-[#231815] leading-snug">
              {title}
            </h1>
            <p className="mt-1 text-xs sm:text-sm text-stone-500 leading-relaxed">
              {subtitle}
            </p>
          </div>
        </div>

        {/* Auth Form */}
        <form onSubmit={onSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="staff-password-input"
              className="block text-xs font-semibold text-stone-600 mb-1.5"
            >
              {t("Құпия сөз")}
            </label>
            <div className="relative">
              <input
                id="staff-password-input"
                type={showPassword ? "text" : "password"}
                value={password}
                onChange={(e) => onPasswordChange(e.target.value)}
                autoFocus
                placeholder="••••••••"
                className="w-full pl-3.5 pr-10 py-2.5 text-sm bg-[#FFF6EC] border border-orange-200/80 rounded-2xl focus:outline-none focus:bg-white focus:border-[#F05A28] transition-colors"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={
                  showPassword ? t("Құпия сөзді жасыру") : t("Құпия сөзді көрсету")
                }
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-stone-400 hover:text-[#231815] cursor-pointer"
              >
                {showPassword ? (
                  <EyeOff className="w-4 h-4" />
                ) : (
                  <Eye className="w-4 h-4" />
                )}
              </button>
            </div>
          </div>

          {error && (
            <p className="text-xs sm:text-sm text-red-700 bg-red-50 border border-red-200 rounded-2xl px-3.5 py-2.5">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-extrabold text-white btn-juicy disabled:opacity-60 rounded-full cursor-pointer"
          >
            {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>{t("Кіру")}</span>
          </button>
        </form>

        {/* Standalone Demo Helper (GitHub Pages mode only) */}
        {showStandaloneDemo && onDemoLogin && (
          <div className="bg-[#FFF1E3] border border-orange-200/80 rounded-2xl p-3.5 space-y-2.5">
            <div className="flex items-start gap-2 text-xs text-[#231815]">
              <Sparkles className="w-4 h-4 text-[#F05A28] shrink-0 mt-0.5" />
              <p className="leading-relaxed">
                {t("Демо-нұсқа белсенді. Қызметкер экранын бір батырмамен сынап көре аласыз.")}
              </p>
            </div>
            <button
              type="button"
              disabled={submitting}
              onClick={onDemoLogin}
              className="w-full py-2 px-3 rounded-full bg-white border border-[#F05A28]/40 hover:bg-[#F05A28] hover:text-white text-xs font-bold text-[#F05A28] transition-colors cursor-pointer"
            >
              {t("Демо-режимде кіру")}
            </button>
          </div>
        )}

        {/* Quick Links */}
        <div className="pt-3 border-t border-orange-100 flex flex-wrap items-center justify-between gap-3 text-xs">
          <a
            href="#top"
            onClick={() => {
              window.location.hash = "";
            }}
            className="inline-flex items-center gap-1.5 text-stone-600 hover:text-[#F05A28] font-medium"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>{t("Сайтқа оралу")}</span>
          </a>

          <a
            href="#/board"
            className="inline-flex items-center gap-1.5 text-[#F05A28] hover:underline font-bold"
          >
            <Monitor className="w-3.5 h-3.5" />
            <span>{t("Беру таблосы")}</span>
          </a>
        </div>
      </div>
    </div>
  );
}
