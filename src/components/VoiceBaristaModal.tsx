import { useEffect, useMemo, useRef, useState } from "react";
import {
  MapPin,
  Mic,
  MicOff,
  Minus,
  Plus,
  ShoppingBag,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { t } from "../i18n";
import { formatClassroomAddress } from "../data/classrooms";
import type { MenuItem } from "../data/menu";
import type { SoundFxName } from "../lib/soundFx";
import { VOICE_DEMO_PHRASES, parseVoiceOrder } from "../lib/voiceBarista";
import type { VoiceParseResult } from "../lib/voiceBarista";
import { SafeImage } from "./SafeImage";

interface VoiceBaristaModalProps {
  isOpen: boolean;
  menuItems: MenuItem[];
  onClose: () => void;
  onApplyVoiceOrder: (result: VoiceParseResult) => void;
  onPlaySound?: (name: SoundFxName) => void;
}

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  0: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

export function VoiceBaristaModal({
  isOpen,
  menuItems,
  onClose,
  onApplyVoiceOrder,
  onPlaySound,
}: VoiceBaristaModalProps) {
  const [lang, setLang] = useState<"kk-KZ" | "ru-RU">("kk-KZ");
  const [transcript, setTranscript] = useState("");
  const [listening, setListening] = useState(false);
  const [demoTyping, setDemoTyping] = useState(false);
  const [micError, setMicError] = useState<string | null>(null);
  const [qtyOverrides, setQtyOverrides] = useState<Record<string, number>>({});
  const [removedKeys, setRemovedKeys] = useState<Record<string, boolean>>({});

  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const demoTimerRef = useRef<number | null>(null);

  const stopDemoTimer = () => {
    if (demoTimerRef.current !== null) {
      window.clearInterval(demoTimerRef.current);
      demoTimerRef.current = null;
    }
    setDemoTyping(false);
  };

  useEffect(() => {
    if (!isOpen) return;
    setMicError(null);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      stopDemoTimer();
      try {
        recognitionRef.current?.stop();
      } catch {
        // ignore
      }
      setListening(false);
    };
  }, [isOpen, onClose]);

  const rawParsed = useMemo(
    () => parseVoiceOrder(transcript, menuItems),
    [transcript, menuItems]
  );

  const adjustedResult = useMemo<VoiceParseResult>(() => {
    const items = rawParsed.items
      .filter((it) => {
        const key = it.option ? `${it.dish.id}::${it.option.label}` : it.dish.id;
        return !removedKeys[key];
      })
      .map((it) => {
        const key = it.option ? `${it.dish.id}::${it.option.label}` : it.dish.id;
        const override = qtyOverrides[key];
        return override ? { ...it, quantity: override } : it;
      });
    const totalPrice = items.reduce(
      (sum, it) => sum + it.unitPrice * it.quantity,
      0
    );
    return { ...rawParsed, items, totalPrice };
  }, [rawParsed, qtyOverrides, removedKeys]);

  if (!isOpen) return null;

  const getSpeechCtor = (): SpeechRecognitionCtor | null => {
    const win = window as Window & {
      SpeechRecognition?: SpeechRecognitionCtor;
      webkitSpeechRecognition?: SpeechRecognitionCtor;
    };
    return win.SpeechRecognition || win.webkitSpeechRecognition || null;
  };

  const toggleMic = () => {
    setMicError(null);
    stopDemoTimer();
    if (listening) {
      try {
        recognitionRef.current?.stop();
      } catch {
        // ignore
      }
      setListening(false);
      return;
    }

    const Ctor = getSpeechCtor();
    if (!Ctor) {
      setMicError(
        t("Браузерде микрофон қолдауы табылмады — төмендегі демо-фразаны таңдаңыз.")
      );
      return;
    }

    try {
      const rec = new Ctor();
      rec.lang = lang;
      rec.interimResults = true;
      rec.continuous = false;
      rec.onresult = (ev) => {
        const parts: string[] = [];
        for (let i = 0; i < ev.results.length; i++) {
          const text = ev.results[i]?.[0]?.transcript;
          if (text) parts.push(text);
        }
        setQtyOverrides({});
        setRemovedKeys({});
        setTranscript(parts.join(" "));
      };
      rec.onerror = () => {
        setListening(false);
        setMicError(
          t("Микрофонға рұқсат жоқ немесе дыбыс танылмады — демо-фразаны басып көріңіз.")
        );
      };
      rec.onend = () => {
        setListening(false);
      };
      recognitionRef.current = rec;
      rec.start();
      setListening(true);
      onPlaySound?.("pop");
    } catch {
      setListening(false);
      setMicError(
        t("Микрофонды іске қосу мүмкін болмады — демо-фразаны басып көріңіз.")
      );
    }
  };

  const playDemoPhrase = (demoText: string, demoLang: "kk-KZ" | "ru-RU") => {
    stopDemoTimer();
    try {
      recognitionRef.current?.stop();
    } catch {
      // ignore
    }
    setListening(false);
    setMicError(null);
    setLang(demoLang);
    setQtyOverrides({});
    setRemovedKeys({});
    setTranscript("");
    setDemoTyping(true);
    onPlaySound?.("whoosh");

    let cursor = 0;
    demoTimerRef.current = window.setInterval(() => {
      cursor += 2;
      setTranscript(demoText.slice(0, cursor));
      if (cursor >= demoText.length) {
        stopDemoTimer();
        onPlaySound?.("coin");
      }
    }, 28);
  };

  const isWaveActive = listening || demoTyping;

  const handleConfirm = () => {
    if (adjustedResult.items.length === 0) return;
    onApplyVoiceOrder(adjustedResult);
    onClose();
  };

  const classroomText = adjustedResult.classroom
    ? formatClassroomAddress(
        adjustedResult.classroom.buildingId,
        adjustedResult.classroom.floor,
        adjustedResult.classroom.room
      )
    : null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t("Дауыстық бариста")}
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-[#231815]/60 backdrop-blur-sm animate-fade-in"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="relative w-full max-w-2xl bg-[#FFFBF5] rounded-3xl border border-orange-200 shadow-2xl overflow-hidden max-h-[92vh] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-5 py-4 bg-gradient-to-r from-[#F05A28] via-[#E84545] to-[#E11D74] text-white">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-white/20 flex items-center justify-center shrink-0">
              <Mic className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-base sm:text-lg font-extrabold truncate">
                {t("Дауыстық бариста")}
              </h2>
              <p className="text-[11px] text-white/85 truncate">
                {t("Қазақша немесе орысша айтыңыз — себет пен аудитория өзі толтырылады")}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t("Жабу")}
            className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 sm:p-5 overflow-y-auto space-y-4">
          {/* Language switcher + Mic button + Waveform */}
          <div className="flex flex-col items-center text-center gap-3 rounded-3xl bg-white border border-orange-200/80 p-5">
            <div className="inline-flex rounded-full bg-[#FFF6EC] p-1 border border-orange-200/70">
              <button
                type="button"
                onClick={() => setLang("kk-KZ")}
                className={`px-3 py-1 rounded-full text-xs font-bold cursor-pointer ${
                  lang === "kk-KZ"
                    ? "bg-[#F05A28] text-white"
                    : "text-stone-600 hover:text-[#231815]"
                }`}
              >
                Қазақша (kk-KZ)
              </button>
              <button
                type="button"
                onClick={() => setLang("ru-RU")}
                className={`px-3 py-1 rounded-full text-xs font-bold cursor-pointer ${
                  lang === "ru-RU"
                    ? "bg-[#F05A28] text-white"
                    : "text-stone-600 hover:text-[#231815]"
                }`}
              >
                Русский (ru-RU)
              </button>
            </div>

            <div className="flex items-center justify-center gap-5">
              {/* Left 4 bars */}
              <div className="flex items-center gap-1 h-10" aria-hidden="true">
                {[14, 24, 34, 20].map((h, i) => (
                  <span
                    key={i}
                    className={`w-1.5 rounded-full transition-all duration-150 ${
                      isWaveActive ? "bg-[#F05A28] animate-pulse" : "bg-orange-200"
                    }`}
                    style={{
                      height: isWaveActive ? `${h}px` : "10px",
                      animationDelay: `${i * 80}ms`,
                    }}
                  />
                ))}
              </div>

              <button
                type="button"
                onClick={toggleMic}
                aria-label={listening ? t("Тоқтату") : t("Дауыспен айту")}
                className={`w-20 h-20 rounded-full flex items-center justify-center text-white shadow-xl transition-transform cursor-pointer ${
                  listening
                    ? "bg-rose-600 scale-105 ring-8 ring-rose-200"
                    : "bg-gradient-to-br from-[#F05A28] to-[#E11D74] hover:scale-105"
                }`}
              >
                {listening ? (
                  <MicOff className="w-8 h-8" />
                ) : (
                  <Mic className="w-8 h-8" />
                )}
              </button>

              {/* Right 5 bars */}
              <div className="flex items-center gap-1 h-10" aria-hidden="true">
                {[22, 36, 26, 18, 12].map((h, i) => (
                  <span
                    key={i}
                    className={`w-1.5 rounded-full transition-all duration-150 ${
                      isWaveActive ? "bg-[#E11D74] animate-pulse" : "bg-orange-200"
                    }`}
                    style={{
                      height: isWaveActive ? `${h}px` : "10px",
                      animationDelay: `${i * 95}ms`,
                    }}
                  />
                ))}
              </div>
            </div>

            <p className="text-xs font-bold text-stone-600">
              {listening
                ? t("Тыңдап тұрмын... тапсырысыңызды айтыңыз")
                : demoTyping
                  ? t("Дауыстық фраза танылуда...")
                  : t("Микрофонды басыңыз немесе төмендегі демо-фразаны таңдаңыз")}
            </p>

            {micError && (
              <p className="text-[11px] font-semibold text-rose-600 bg-rose-50 border border-rose-200 rounded-xl px-3 py-1.5">
                {micError}
              </p>
            )}
          </div>

          {/* Demo Voice Phrase Chips */}
          <div>
            <p className="text-[11px] font-bold text-stone-600 mb-1.5 inline-flex items-center gap-1">
              <Sparkles className="w-3.5 h-3.5 text-[#F05A28]" />
              {t("Жылдам демо-фразалар (микрофонсыз тексеру)")}
            </p>
            <div className="flex flex-wrap gap-1.5">
              {VOICE_DEMO_PHRASES.map((demo) => (
                <button
                  key={demo.id}
                  type="button"
                  onClick={() => playDemoPhrase(demo.transcript, demo.lang)}
                  className="px-3 py-1.5 rounded-full bg-white hover:bg-orange-50 border border-orange-200 hover:border-[#F05A28] text-xs font-bold text-[#231815] cursor-pointer"
                >
                  🎙️ {t(demo.label)}
                </button>
              ))}
            </div>
          </div>

          {/* Editable Transcript */}
          <div>
            <label className="block text-[11px] font-bold text-stone-600 mb-1">
              {t("Танылған мәтін (түзетуге болады)")}
            </label>
            <textarea
              rows={2}
              value={transcript}
              onChange={(e) => {
                stopDemoTimer();
                setQtyOverrides({});
                setRemovedKeys({});
                setTranscript(e.target.value);
              }}
              placeholder={t("Мысалы: Екі самса мен бір айс латте 314 аудиторияға үнсіз")}
              className="w-full px-3.5 py-2.5 text-sm bg-white border border-orange-200 rounded-2xl focus:outline-none focus:border-[#F05A28] resize-none"
            />
          </div>

          {/* Parsed Result Preview */}
          {(adjustedResult.items.length > 0 || classroomText) && (
            <div className="rounded-2xl bg-[#FFF6EC] border border-orange-200/90 p-3.5 space-y-2.5">
              {classroomText && (
                <div className="flex items-center gap-2 text-xs font-extrabold text-[#D94618] bg-white border border-orange-200 rounded-xl px-3 py-2">
                  <MapPin className="w-4 h-4 shrink-0" />
                  <span className="truncate">
                    {classroomText} ·{" "}
                    {adjustedResult.classroom?.dropoffMode === "silent_door"
                      ? t("Үнсіз жеткізу")
                      : t("Үзілісте дәлізде")}
                  </span>
                </div>
              )}

              {adjustedResult.items.map((it) => {
                const key = it.option
                  ? `${it.dish.id}::${it.option.label}`
                  : it.dish.id;
                return (
                  <div
                    key={key}
                    className="flex items-center justify-between gap-2.5 bg-white rounded-xl p-2 border border-orange-200/70"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <SafeImage
                        src={it.dish.image}
                        alt={t(it.dish.name)}
                        fallbackTitle={t(it.dish.name)}
                        className="w-11 h-11 rounded-lg object-cover shrink-0 bg-orange-50"
                      />
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-[#231815] truncate">
                          {t(it.dish.name)}
                          {it.option ? ` (${t(it.option.label)})` : ""}
                        </p>
                        <p className="text-[11px] font-mono text-[#F05A28] font-bold">
                          {(it.unitPrice * it.quantity).toLocaleString("ru-RU")} ₸
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          setQtyOverrides((prev) => ({
                            ...prev,
                            [key]: Math.max(1, it.quantity - 1),
                          }))
                        }
                        aria-label={t("Азайту")}
                        className="w-7 h-7 rounded-full bg-orange-50 border border-orange-200 flex items-center justify-center cursor-pointer"
                      >
                        <Minus className="w-3 h-3" />
                      </button>
                      <span className="font-mono text-xs font-extrabold w-5 text-center">
                        {it.quantity}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setQtyOverrides((prev) => ({
                            ...prev,
                            [key]: Math.min(10, it.quantity + 1),
                          }))
                        }
                        aria-label={t("Көбейту")}
                        className="w-7 h-7 rounded-full bg-orange-50 border border-orange-200 flex items-center justify-center cursor-pointer"
                      >
                        <Plus className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setRemovedKeys((prev) => ({ ...prev, [key]: true }))
                        }
                        aria-label={t("Өшіру")}
                        className="w-7 h-7 rounded-full text-stone-400 hover:text-rose-500 flex items-center justify-center cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Confirm CTA */}
          <button
            type="button"
            disabled={adjustedResult.items.length === 0}
            onClick={handleConfirm}
            className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-2xl btn-juicy text-white text-xs sm:text-sm font-extrabold cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
          >
            <ShoppingBag className="w-4 h-4" />
            <span>
              {adjustedResult.classroom
                ? t("Себетке қосып, аудиторияға рәсімдеу")
                : t("Себетке қосу")}{" "}
              {adjustedResult.totalPrice > 0
                ? `· ${adjustedResult.totalPrice.toLocaleString("ru-RU")} ₸`
                : ""}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
