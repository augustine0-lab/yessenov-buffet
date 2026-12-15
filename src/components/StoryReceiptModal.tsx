import { useEffect, useRef, useState } from "react";
import { Camera, Check, Copy, Download, X } from "lucide-react";
import { t, useLang } from "../i18n";
import type { Order } from "../data/menu";
import {
  STORY_THEMES,
  formatStoryShareText,
  renderStoryReceiptCanvas,
} from "../lib/storyReceipt";
import type { StoryThemeId } from "../lib/storyReceipt";
import type { SoundFxName } from "../lib/soundFx";

interface StoryReceiptModalProps {
  isOpen: boolean;
  order: Order | null;
  studentName?: string;
  facultyName?: string;
  rankLabel?: string;
  fortuneText?: string;
  yusikMoodLabel?: string;
  onClose: () => void;
  onPlaySound?: (name: SoundFxName) => void;
}

export function StoryReceiptModal({
  isOpen,
  order,
  studentName,
  facultyName,
  rankLabel,
  fortuneText,
  yusikMoodLabel,
  onClose,
  onPlaySound,
}: StoryReceiptModalProps) {
  const lang = useLang();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [themeId, setThemeId] = useState<StoryThemeId>("mango");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [isOpen, onClose]);

  useEffect(() => {
    if (!isOpen || !order || !canvasRef.current) return;
    renderStoryReceiptCanvas(
      canvasRef.current,
      {
        order,
        studentName,
        facultyName,
        rankLabel,
        fortuneText,
        yusikMoodLabel,
        lang,
        themeId,
      },
      t
    );
  }, [
    isOpen,
    order,
    studentName,
    facultyName,
    rankLabel,
    fortuneText,
    yusikMoodLabel,
    lang,
    themeId,
  ]);

  if (!isOpen || !order) return null;

  function handleDownloadPng() {
    const canvas = canvasRef.current;
    if (!canvas || !order) return;
    onPlaySound?.("pop");
    try {
      const url = canvas.toDataURL("image/png");
      const a = document.createElement("a");
      a.href = url;
      a.download = `yessenov-buffet-${order.id}.png`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    } catch {
      // ignore canvas export errors
    }
  }

  async function handleCopyText() {
    if (!order) return;
    const text = formatStoryShareText(
      {
        order,
        studentName,
        facultyName,
        rankLabel,
        fortuneText,
        yusikMoodLabel,
        lang,
        themeId,
      },
      t
    );
    try {
      await navigator.clipboard?.writeText(text);
      onPlaySound?.("pop");
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } catch {
      // ignore clipboard errors in restricted frames
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label={t("Stories чек-открыткасы")}
      onClick={onClose}
    >
      <div
        className="w-full max-w-md bg-[#FFFBF5] border border-orange-200/90 rounded-3xl shadow-2xl overflow-hidden animate-fade-in max-h-[92vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-3.5 bg-[#FFF6EC] border-b border-orange-200/70 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-[#F05A28] text-white flex items-center justify-center shrink-0">
              <Camera className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-sm sm:text-base font-extrabold text-[#231815] truncate">
                {t("Stories чек-открыткасы (9:16)")}
              </h2>
              <p className="text-[11px] text-stone-500 font-mono">
                #{order.id}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t("Жабу")}
            className="w-8 h-8 rounded-full bg-white border border-orange-200 text-stone-600 hover:text-[#231815] flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 sm:p-5 overflow-y-auto space-y-4">
          {/* Theme Pills */}
          <div className="flex items-center justify-center gap-2 flex-wrap">
            {STORY_THEMES.map((theme) => {
              const active = themeId === theme.id;
              return (
                <button
                  key={theme.id}
                  type="button"
                  onClick={() => {
                    onPlaySound?.("pop");
                    setThemeId(theme.id);
                  }}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold border transition-colors cursor-pointer ${
                    active
                      ? "bg-[#231815] text-white border-[#231815]"
                      : "bg-white text-stone-600 border-orange-200/80 hover:border-[#F05A28]"
                  }`}
                >
                  <span
                    className="w-3 h-3 rounded-full"
                    style={{
                      background: `linear-gradient(135deg, ${theme.bgTop}, ${theme.bgBottom})`,
                    }}
                  />
                  <span>{t(theme.label)}</span>
                </button>
              );
            })}
          </div>

          {/* 9:16 Canvas Preview */}
          <div className="flex justify-center">
            <canvas
              ref={canvasRef}
              className="h-[46vh] max-h-[420px] w-auto aspect-[9/16] rounded-2xl shadow-xl border border-orange-200/80"
            />
          </div>

          {/* Actions */}
          <div className="flex flex-col sm:flex-row gap-2.5">
            <button
              type="button"
              onClick={handleDownloadPng}
              className="flex-1 btn-juicy inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-full text-xs sm:text-sm font-extrabold text-white cursor-pointer"
            >
              <Download className="w-4 h-4" />
              <span>{t("PNG жүктеу")}</span>
            </button>
            <button
              type="button"
              onClick={() => void handleCopyText()}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-full text-xs font-bold bg-white border border-orange-200 text-[#231815] hover:border-[#F05A28] cursor-pointer"
            >
              {copied ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                  <span>{t("Көшірілді")}</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  <span>{t("Мәтінді көшіру")}</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
