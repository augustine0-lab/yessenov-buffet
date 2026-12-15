import { t } from "../i18n";
import { useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  Camera,
  CheckCircle2,
  Clock,
  Flame,
  Loader2,
  Plus,
  RotateCcw,
  ScanLine,
  Upload,
} from "lucide-react";
import { getEffectiveDishPrice } from "../data/menu";
import type { DishAnalysisResult, MenuItem } from "../data/menu";
import { resolveAssetUrl } from "../lib/assets";
import { SafeImage } from "./SafeImage";
import { getVenueTheme } from "../lib/venueTheme";

interface DishScannerProps {
  menuItems: MenuItem[];
  onAddToCart: (item: MenuItem) => void;
  onSelectDish: (item: MenuItem) => void;
}

async function compressBlobToJpegDataUrl(blob: Blob): Promise<string> {
  const objectUrl = URL.createObjectURL(blob);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error(t("Суретті жүктеу мүмкін болмады.")));
      el.src = objectUrl;
    });

    const maxSide = 1024;
    const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
    const width = Math.max(1, Math.round(img.width * scale));
    const height = Math.max(1, Math.round(img.height * scale));

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      throw new Error(t("Canvas контексті қолжетімсіз."));
    }
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);
    return canvas.toDataURL("image/jpeg", 0.85);
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

function formatClock(iso?: string): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleTimeString("kk-KZ", {
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function DishScanner({
  menuItems,
  onAddToCart,
  onSelectDish,
}: DishScannerProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [aiConfigured, setAiConfigured] = useState(true);

  useEffect(() => {
    fetch("/api/ai-status")
      .then((r) => r.json())
      .then((d) => setAiConfigured(Boolean(d.configured)))
      .catch(() => undefined);
  }, []);
  const [analyzing, setAnalyzing] = useState(false);
  const [analysisError, setAnalysisError] = useState<string | null>(null);
  const [result, setResult] = useState<DishAnalysisResult | null>(null);
  const [addedFeedback, setAddedFeedback] = useState(false);

  const streamRef = useRef<MediaStream | null>(null);

  function stopCamera() {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  }

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, []);

  async function startCamera() {
    setCameraError(null);
    setAnalysisError(null);
    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setCameraError(
          t("Бұл браузерде камера қолжетімсіз. Фотосуретті файл ретінде жүктеңіз.")
        );
        return;
      }
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "environment", width: { ideal: 1280 } },
        audio: false,
      });
      streamRef.current = stream;
      setCameraActive(true);
      requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
      });
    } catch {
      setCameraError(
        t("Камераға рұқсат берілмеді немесе құрылғы табылмады. Төмендегі фото жүктеу батырмасын пайдаланыңыз.")
      );
      setCameraActive(false);
    }
  }

  async function analyzeImagePayload(
    base64DataUrl: string,
    mimeType: string,
    sampleDishId?: string
  ) {
    setAnalyzing(true);
    setAnalysisError(null);
    setResult(null);

    try {
      const res = await fetch("/api/analyze-dish", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          imageBase64: base64DataUrl,
          mimeType,
          sampleDishId,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(t(data.error || "") || t("Тағамды тану сәтсіз аяқталды."));
      }
      setResult(data as DishAnalysisResult);
    } catch (err) {
      setAnalysisError(
        err instanceof Error
          ? err.message
          : t("Сервермен байланыс кезінде қате орын алды.")
      );
    } finally {
      setAnalyzing(false);
    }
  }

  async function processImageFile(file: File) {
    if (!file.type.startsWith("image/") && !/\.(jpe?g|png|webp|heic)$/i.test(file.name)) {
      setAnalysisError(t("Тек сурет файлдарын (JPG, PNG, WEBP) жүктеңіз."));
      return;
    }
    stopCamera();
    setAnalyzing(true);
    setAnalysisError(null);
    setResult(null);

    try {
      const compressedJpeg = await compressBlobToJpegDataUrl(file);
      setPreviewUrl(compressedJpeg);
      await analyzeImagePayload(compressedJpeg, "image/jpeg");
    } catch {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === "string") {
          setPreviewUrl(reader.result);
          void analyzeImagePayload(reader.result, file.type || "image/jpeg");
        }
      };
      reader.onerror = () => {
        setAnalyzing(false);
        setAnalysisError(t("Сурет файлын оқу мүмкін болмады."));
      };
      reader.readAsDataURL(file);
    }
  }

  function captureFromCamera() {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas) return;

    const rawW = video.videoWidth || 960;
    const rawH = video.videoHeight || 720;
    const scale = Math.min(1, 1024 / Math.max(rawW, rawH));
    const width = Math.max(1, Math.round(rawW * scale));
    const height = Math.max(1, Math.round(rawH * scale));

    canvas.width = width;
    canvas.height = height;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.drawImage(video, 0, 0, width, height);
    const dataUrl = canvas.toDataURL("image/jpeg", 0.85);
    setPreviewUrl(dataUrl);
    stopCamera();
    void analyzeImagePayload(dataUrl, "image/jpeg");
  }

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    void processImageFile(file);
    e.target.value = "";
  }

  function handleDrop(e: React.DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      void processImageFile(file);
    }
  }

  async function handleSampleDishTest(item: MenuItem) {
    stopCamera();
    const imageUrl = resolveAssetUrl(item.image);
    setPreviewUrl(imageUrl);
    setAnalysisError(null);
    setAnalyzing(true);
    setResult(null);

    try {
      const response = await fetch(imageUrl);
      if (!response.ok) {
        throw new Error(t("Үлгі фото жүктелмеді."));
      }
      const blob = await response.blob();
      const compressedJpeg = await compressBlobToJpegDataUrl(blob);
      await analyzeImagePayload(compressedJpeg, "image/jpeg", item.id);
    } catch {
      setAnalyzing(false);
      setAnalysisError(t("Үлгі фотоны оқу мүмкін болмады."));
    }
  }

  function handleReset() {
    stopCamera();
    setPreviewUrl(null);
    setResult(null);
    setAnalysisError(null);
    setCameraError(null);
  }

  function handleAddMatchedDish(dish: MenuItem) {
    onAddToCart(dish);
    setAddedFeedback(true);
    setTimeout(() => setAddedFeedback(false), 1800);
  }

  const dailyCaloriePct = result
    ? Math.min(100, Math.round((result.estimatedNutrition.calories / 2000) * 100))
    : 0;

  const matchedPricing = result?.matchedDish
    ? getEffectiveDishPrice(result.matchedDish)
    : null;

  const sampleItems = (() => {
    const seenImages = new Set<string>();
    const byVenue = new Map<string, MenuItem[]>();
    for (const item of menuItems) {
      if (!item.image || item.image.startsWith("/assets/aistudio/")) continue;
      if (seenImages.has(item.image)) continue;
      seenImages.add(item.image);
      const list = byVenue.get(item.venue) ?? [];
      list.push(item);
      byVenue.set(item.venue, list);
    }
    const picked: MenuItem[] = [];
    const queues = Array.from(byVenue.values());
    while (picked.length < 8 && queues.some((q) => q.length > 0)) {
      for (const q of queues) {
        const next = q.shift();
        if (next) {
          picked.push(next);
          if (picked.length >= 8) break;
        }
      }
    }
    return picked.length > 0 ? picked : menuItems.slice(0, 8);
  })();

  return (
    <section
      id="scanner"
      className="py-6 sm:py-8 bg-[#FFFBF5] animate-fade-in"
    >
      <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8">
        <div className="max-w-2xl mb-6">
          <div className="flex flex-wrap items-center gap-2 mb-2">
            <p className="text-xs font-bold tracking-wide text-[#F05A28]">
              {t("Жасанды интеллект (ЖИ) арқылы фото-талдау")}
            </p>
            {!aiConfigured && (
              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#FFF1E3] text-[#D94618] border border-orange-200/80">
                {t("Дайын үлгі өнімдер арқылы жылдам талдау қолжетімді")}
              </span>
            )}
          </div>
          <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-[#231815] tracking-tight text-balance">
            {t("Пісірме, кофе немесе балмұздақ фотосын ЖИ арқылы талдаңыз")}
          </h2>
          <p className="mt-2 text-sm sm:text-base text-stone-600 leading-relaxed">
            {t("Кез келген өнімді суретке түсіріңіз немесе телефоннан жүктеңіз (сурет автоматты түрде жеңілдетіледі). ЖИ құрамын, калориясын, БЖУ мөлшерін, аллергендерін және 2-қабаттағы бағасы мен мерзімін көрсетеді.")}
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
          {/* Left: Camera / Drag-and-Drop Upload Zone */}
          <div className="lg:col-span-6 food-card rounded-3xl p-5 sm:p-6 flex flex-col justify-between">
            <div>
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={handleDrop}
                onClick={() => {
                  if (!cameraActive && !analyzing) {
                    fileInputRef.current?.click();
                  }
                }}
                className={`relative aspect-[4/3] w-full rounded-2xl overflow-hidden transition-colors flex items-center justify-center ${
                  cameraActive || previewUrl
                    ? "bg-[#231815] border border-orange-200"
                    : "bg-[#FFF9F2] border-2 border-dashed border-orange-300 hover:border-[#F05A28]"
                } ${
                  isDragging
                    ? "border-[#F05A28] ring-2 ring-[#F05A28]/35"
                    : ""
                } ${!cameraActive && !analyzing ? "cursor-pointer" : ""}`}
              >
                {cameraActive ? (
                  <video
                    ref={videoRef}
                    autoPlay
                    playsInline
                    muted
                    className="w-full h-full object-cover"
                  />
                ) : previewUrl ? (
                  <img
                    src={previewUrl}
                    alt={t("ЖИ талдауына жіберілген өнім фотосы")}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="flex flex-col items-center justify-center text-center px-6 py-8">
                    <div className="w-12 h-12 rounded-2xl bg-[#FFF1E3] border border-orange-200 flex items-center justify-center text-[#F05A28] mb-4">
                      <ScanLine className="w-6 h-6" strokeWidth={1.75} />
                    </div>
                    <p className="text-sm font-bold text-[#231815]">
                      {t("Суретті осында тастаңыз немесе таңдау үшін басыңыз")}
                    </p>
                    <p className="mt-1.5 text-xs text-stone-500 max-w-xs">
                      {t("Смартфон фотосы автоматты түрде 1024px JPEG форматына қысылып, қатесіз талданады")}
                    </p>
                  </div>
                )}

                {analyzing && (
                  <div className="absolute inset-0 bg-[#231815]/75 backdrop-blur-[2px] flex flex-col items-center justify-center text-white px-4 text-center">
                    <Loader2 className="w-8 h-8 animate-spin mb-3" />
                    <p className="text-sm font-semibold">
                      {t("ЖИ суретті талдап жатыр...")}
                    </p>
                    <p className="mt-1 text-xs text-white/75">
                      {t("CANTEEN · URBO · YoGood мәзірімен салыстырылуда")}
                    </p>
                  </div>
                )}
              </div>

              <canvas ref={canvasRef} className="hidden" />
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handleFileChange}
                className="hidden"
              />

              {cameraError && (
                <div className="mt-3 flex items-start gap-2.5 text-xs text-amber-900 bg-amber-50 border border-amber-200 rounded-2xl p-3">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" />
                  <span>{cameraError}</span>
                </div>
              )}

              {/* Primary Controls */}
              <div className="mt-5 flex flex-wrap items-center gap-3">
                {!cameraActive ? (
                  <button
                    type="button"
                    onClick={startCamera}
                    disabled={analyzing}
                    className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-extrabold text-white btn-juicy disabled:opacity-50 rounded-full whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Camera className="w-4 h-4" strokeWidth={1.75} />
                    <span>{t("Камераны қосу")}</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={captureFromCamera}
                    className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-extrabold text-white btn-juicy rounded-full whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Camera className="w-4 h-4" strokeWidth={1.75} />
                    <span>{t("Суретке түсіріп талдау")}</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={analyzing}
                  className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-bold text-[#231815] bg-white border border-orange-200/80 hover:border-[#F05A28] disabled:opacity-50 rounded-full transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Upload className="w-4 h-4" strokeWidth={1.75} />
                  <span>{t("Фото жүктеу")}</span>
                </button>

                {(previewUrl || cameraActive) && (
                  <button
                    type="button"
                    onClick={handleReset}
                    disabled={analyzing}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 text-sm font-semibold text-stone-600 hover:text-[#231815] rounded-full transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <RotateCcw className="w-4 h-4" strokeWidth={1.75} />
                    <span>{t("Тазалау")}</span>
                  </button>
                )}
              </div>
            </div>

            {/* Quick Sample Photos for Instant AI Verification */}
            <div className="mt-6 pt-5 border-t border-orange-100">
              <p className="text-xs font-semibold text-stone-500 mb-3">
                {t("Бір басумен тексеру (CANTEEN · URBO · YoGood үлгілері):")}
              </p>
              <div className="grid grid-cols-3 sm:grid-cols-4 gap-2.5">
                {sampleItems.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => void handleSampleDishTest(item)}
                    disabled={analyzing}
                    className="group text-left bg-[#FFF9F2] rounded-2xl border border-orange-200/70 p-1.5 hover:border-[#F05A28] transition-colors cursor-pointer disabled:opacity-50"
                  >
                    <div className="aspect-[4/3] rounded-xl overflow-hidden bg-[#FFF1E3]">
                      <SafeImage
                        src={item.image}
                        alt={t(item.name)}
                        fallbackTitle={t(item.name)}
                        className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-200"
                      />
                    </div>
                    <p className="mt-1 text-[11px] font-semibold text-[#231815] truncate px-0.5">
                      {t(item.name)}
                    </p>
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Right: AI Recognition Result Display */}
          <div className="lg:col-span-6 food-card rounded-3xl p-6 flex flex-col justify-between">
            {analysisError ? (
              <div className="my-auto py-10 px-4 text-center">
                <div className="w-11 h-11 rounded-2xl bg-red-50 text-red-700 flex items-center justify-center mx-auto mb-3">
                  <AlertCircle className="w-5 h-5" />
                </div>
                <h3 className="text-base font-bold text-[#231815]">
                  {t("ЖИ талдауы кезінде қате шықты")}
                </h3>
                <p className="mt-2 text-sm text-stone-600 max-w-md mx-auto">
                  {analysisError}
                </p>
              </div>
            ) : !result ? (
              <div className="my-auto py-12 px-4 text-center">
                <p className="text-xs font-bold text-[#F05A28] mb-2">
                  {t("ЖИ талдау нәтижесі")}
                </p>
                <h3 className="font-display text-xl sm:text-2xl font-extrabold text-[#231815]">
                  {t("Өнім ақпараты осы жерде көрсетіледі")}
                </h3>
                <p className="mt-3 text-sm text-stone-600 max-w-md mx-auto leading-relaxed">
                  {t("Сурет жіберілгеннен кейін ЖИ өнімнің құрамын, калориясын, аллергендерін және CANTEEN, URBO немесе YoGood мәзіріндегі сәйкес бағасы мен дайындалған уақытын көрсетеді.")}
                </p>
                <div className="mt-8 grid grid-cols-3 gap-4 border-t border-orange-100 pt-6 text-left">
                  <div>
                    <p className="text-xs text-stone-500">{t("Құрамы")}</p>
                    <p className="mt-1 text-sm font-bold text-[#231815]">
                      {t("ЖИ анықтауы")}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-stone-500">{t("Калория")}</p>
                    <p className="mt-1 text-sm font-bold text-[#231815]">
                      {t("Ккал және БЖУ")}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-stone-500">{t("Баға & Срок")}</p>
                    <p className="mt-1 text-sm font-bold text-[#231815]">
                      {t("2-қабат сәйкестігі")}
                    </p>
                  </div>
                </div>
              </div>
            ) : (
              <div className="flex flex-col h-full justify-between">
                <div>
                  {/* Status line without pills */}
                  <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-orange-100">
                    <div className="flex items-center gap-2 text-xs font-bold text-[#F05A28]">
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                      <span>
                        {result.isFromMenu
                          ? t("ЖИ 2-қабат мәзірінен таныды")
                          : t("ЖИ сурет бойынша талдау жасады")}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums text-stone-500">
                        {result.confidence}{t("% сенімділік")}
                      </span>
                    </div>
                    <span className="text-xs text-stone-500 tabular-nums">
                      {result.estimatedWeight}
                    </span>
                  </div>

                  {/* Title & Price */}
                  <div className="mt-5 flex items-start justify-between gap-4">
                    <div>
                      <div className="flex flex-wrap items-center gap-2 text-xs text-stone-500 mb-1">
                        {result.matchedDish && (
                          <>
                            <span
                              className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${getVenueTheme(result.matchedDish.venue).pillClass}`}
                            >
                              {result.matchedDish.venue}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>{t(result.matchedDish.category)}</span>
                            <span aria-hidden="true">·</span>
                          </>
                        )}
                        <span>{t(result.cookingMethod)}</span>
                      </div>
                      <h3 className="font-display text-xl sm:text-2xl font-extrabold text-[#231815]">
                        {t(result.detectedName)}
                      </h3>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-xs text-stone-500">{t("Бағасы")}</p>
                      <p className="font-mono tabular-nums text-xl sm:text-2xl font-extrabold text-[#F05A28]">
                        {result.estimatedPriceNote}
                      </p>
                    </div>
                  </div>

                  <p className="mt-2.5 text-sm text-stone-600 leading-relaxed">
                    {t(result.culinaryNote)}
                  </p>

                  {/* Matched Dish Live Freshness & Microwave Info */}
                  {result.matchedDish && matchedPricing && (
                    <div className="mt-4 bg-[#FFF9F2] border border-orange-200/70 rounded-2xl p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs">
                      <div className="flex items-center gap-2 text-[#231815]">
                        <Clock className="w-4 h-4 text-[#F05A28] shrink-0" />
                        <span>
                          {result.matchedDish.isMadeToOrder
                            ? t("Тапсырыспен жасалады (~{prepMinutes} мин)", { prepMinutes: result.matchedDish.prepMinutes })
                            : t("Дайындалды: {formatClock} · Қалды {remainingMinutes} мин", { formatClock: formatClock(result.matchedDish.preparedAt), remainingMinutes: matchedPricing.remainingMinutes })}
                        </span>
                      </div>
                      {result.matchedDish.canMicrowave && (
                        <span className="inline-flex items-center gap-1.5 font-bold text-[#F05A28]">
                          <Flame className="w-3.5 h-3.5" />
                          <span>{t("Микротолқында жылытуға болады")}</span>
                        </span>
                      )}
                    </div>
                  )}

                  {result.dietaryTags.length > 0 && (
                    <p className="mt-3 text-xs text-stone-500">
                      {t("Ерекшелігі:")}{" "}
                      <span className="text-[#231815] font-semibold">
                        {result.dietaryTags.map((a) => t(a)).join(" · ")}
                      </span>
                    </p>
                  )}

                  {/* Nutrition & Calories Grid */}
                  <div className="mt-5 bg-[#FFF9F2] border border-orange-200/70 rounded-2xl p-4">
                    <div className="grid grid-cols-4 gap-3">
                      <div>
                        <p className="text-xs text-stone-500">{t("Калория")}</p>
                        <p className="mt-1 font-mono tabular-nums text-lg font-extrabold text-[#231815]">
                          {result.estimatedNutrition.calories}
                          <span className="text-xs font-normal text-stone-500 ml-1">
                            {t("ккал")}
                          </span>
                        </p>
                      </div>
                      <div>
                        <p className="text-xs text-stone-500">{t("Ақуыз")}</p>
                        <p className="mt-1 font-mono tabular-nums text-lg font-extrabold text-[#231815]">
                          {result.estimatedNutrition.protein}
                          <span className="text-xs font-normal text-stone-500 ml-1">
                            {t("г")}
                          </span>
                        </p>
                      </div>
                      <div>
                        <p className="text-xs text-stone-500">{t("Май")}</p>
                        <p className="mt-1 font-mono tabular-nums text-lg font-extrabold text-[#231815]">
                          {result.estimatedNutrition.fat}
                          <span className="text-xs font-normal text-stone-500 ml-1">
                            {t("г")}
                          </span>
                        </p>
                      </div>
                      <div>
                        <p className="text-xs text-stone-500">{t("Көмірсу")}</p>
                        <p className="mt-1 font-mono tabular-nums text-lg font-extrabold text-[#231815]">
                          {result.estimatedNutrition.carbs}
                          <span className="text-xs font-normal text-stone-500 ml-1">
                            {t("г")}
                          </span>
                        </p>
                      </div>
                    </div>
                    {result.estimatedNutrition.calories > 0 && (
                      <div className="mt-3 pt-3 border-t border-orange-200/60 flex items-center justify-between text-xs text-stone-500">
                        <span>{t("Тәуліктік калория нормасынан (2000 ккал)")}</span>
                        <span className="font-mono tabular-nums font-bold text-[#231815]">
                          ~{dailyCaloriePct}%
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Ingredients List */}
                  <div className="mt-5">
                    <h4 className="text-xs font-bold text-[#231815] mb-2">
                      {t("Өнім құрамы (Составы)")}
                    </h4>
                    <ul className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1.5 text-sm text-stone-700">
                      {result.estimatedIngredients.map((ing, idx) => (
                        <li key={idx} className="flex items-start gap-2">
                          <span className="text-[#F05A28] font-mono text-xs mt-1">
                            —
                          </span>
                          <span>{t(ing)}</span>
                        </li>
                      ))}
                    </ul>
                    {result.estimatedAllergens.length > 0 && (
                      <p className="mt-3 text-xs text-stone-500">
                        {t("Аллергендер:")}{" "}
                        <span className="text-[#231815] font-semibold">
                          {result.estimatedAllergens.map((a) => t(a)).join(", ")}
                        </span>
                      </p>
                    )}
                  </div>
                </div>

                {/* Action Footer */}
                {result.matchedDish && matchedPricing ? (
                  <div className="mt-6 pt-5 border-t border-orange-100 flex flex-wrap items-center justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => onSelectDish(result.matchedDish!)}
                      className="text-sm font-bold text-[#231815] hover:text-[#F05A28] underline underline-offset-4 cursor-pointer"
                    >
                      {t("Өнім картасын ашу")}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleAddMatchedDish(result.matchedDish!)}
                      className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-extrabold text-white btn-juicy rounded-full cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <Plus className="w-4 h-4" />
                      <span>
                        {addedFeedback
                          ? t("Себетке қосылды")
                          : t("Себетке қосу · {price} ₸", { price: matchedPricing.price.toLocaleString("ru-RU") })}
                      </span>
                    </button>
                  </div>
                ) : result.suggestedAlternative ? (
                  <div className="mt-6 pt-5 border-t border-orange-100 flex flex-wrap items-center justify-between gap-3">
                    <div className="text-xs text-stone-600">
                      <span>{t("2-қабаттан ұқсас өнім:")} </span>
                      <button
                        type="button"
                        onClick={() =>
                          onSelectDish(result.suggestedAlternative!)
                        }
                        className="font-bold text-[#231815] hover:text-[#F05A28] underline underline-offset-4 cursor-pointer"
                      >
                        {t(result.suggestedAlternative.name)}
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        handleAddMatchedDish(result.suggestedAlternative!)
                      }
                      className="inline-flex items-center gap-2 px-4 py-2 text-xs font-extrabold text-white btn-juicy rounded-full cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>
                        {t("Баламаны себетке қосу ·")}{" "}
                        {getEffectiveDishPrice(
                          result.suggestedAlternative
                        ).price.toLocaleString("ru-RU")}{" "}
                        ₸
                      </span>
                    </button>
                  </div>
                ) : null}
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
