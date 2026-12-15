import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Armchair,
  ArrowLeft,
  BellRing,
  CheckCircle2,
  ChefHat,
  Clock,
  Maximize2,
  Minimize2,
  Sparkles,
  Volume2,
  VolumeX,
} from "lucide-react";
import { setLang, t, useLang } from "../i18n";
import { TIME_ZONE } from "../data/hours";
import { VENUES } from "../data/menu";
import type { BoardOrderEntry, FreshBatchAlert, VenueName } from "../data/menu";
import { subscribeLiveEvents } from "../lib/sse";
import { resolveAssetUrl } from "../lib/assets";
import { filterBoardOrders } from "../lib/staffHelpers";
import { OpenBadge } from "./OpeningHours";

interface BoardResponse {
  orders: BoardOrderEntry[];
  freshAlerts: FreshBatchAlert[];
  freeSeats: number;
  totalSeats: number;
}

function formatAqtauClock(date: Date): string {
  return new Intl.DateTimeFormat("ru-RU", {
    timeZone: TIME_ZONE,
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).format(date);
}

function playReadyChime() {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    const notes = [659.25, 880];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, now + idx * 0.14);
      gain.gain.setValueAtTime(0.001, now + idx * 0.14);
      gain.gain.exponentialRampToValueAtTime(0.14, now + idx * 0.14 + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.14 + 0.35);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.14);
      osc.stop(now + idx * 0.14 + 0.38);
    });
    setTimeout(() => {
      void ctx.close().catch(() => {});
    }, 1000);
  } catch {
    // Ignore Web Audio failures in headless/restricted browsers
  }
}

export function PickupBoard() {
  const lang = useLang();
  const [board, setBoard] = useState<BoardResponse>({
    orders: [],
    freshAlerts: [],
    freeSeats: 0,
    totalSeats: 12,
  });
  const [venueFilter, setVenueFilter] = useState<"Барлығы" | VenueName>(
    "Барлығы"
  );
  const [clock, setClock] = useState(() => formatAqtauClock(new Date()));
  const [sseLive, setSseLive] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [highlightedIds, setHighlightedIds] = useState<string[]>([]);
  const [alertIndex, setAlertIndex] = useState(0);

  const soundEnabledRef = useRef(soundEnabled);
  soundEnabledRef.current = soundEnabled;
  const initializedRef = useRef(false);
  const prevReadyIdsRef = useRef<Set<string>>(new Set());
  const prevPackingIdsRef = useRef<Set<string>>(new Set());

  const loadBoard = useCallback(async () => {
    try {
      const res = await fetch("/api/board");
      if (!res.ok) return;
      const data = (await res.json()) as BoardResponse;
      if (!Array.isArray(data.orders)) return;

      const readyNow = new Set(
        data.orders
          .filter((o) => o.status === "packing" || o.status === "delivering")
          .map((o) => o.id)
      );
      const packingNow = new Set(
        data.orders.filter((o) => o.status === "packing").map((o) => o.id)
      );

      if (initializedRef.current) {
        const newlyReady = [...readyNow].filter(
          (id) => !prevReadyIdsRef.current.has(id)
        );
        const newlyPacking = [...packingNow].filter(
          (id) => !prevPackingIdsRef.current.has(id)
        );
        if (newlyReady.length > 0) {
          setHighlightedIds((prev) =>
            Array.from(new Set([...prev, ...newlyReady]))
          );
          setTimeout(() => {
            setHighlightedIds((prev) =>
              prev.filter((id) => !newlyReady.includes(id))
            );
          }, 6000);
        }
        if (newlyPacking.length > 0 && soundEnabledRef.current) {
          playReadyChime();
        }
      } else {
        initializedRef.current = true;
      }

      prevReadyIdsRef.current = readyNow;
      prevPackingIdsRef.current = packingNow;
      setBoard(data);
    } catch {
      // Silent retry on next SSE or interval
    }
  }, []);

  useEffect(() => {
    const tick = setInterval(() => {
      setClock(formatAqtauClock(new Date()));
    }, 1000);
    return () => clearInterval(tick);
  }, []);

  useEffect(() => {
    if (board.freshAlerts.length <= 1) {
      setAlertIndex(0);
      return;
    }
    const ticker = setInterval(() => {
      setAlertIndex((i) => (i + 1) % board.freshAlerts.length);
    }, 8000);
    return () => clearInterval(ticker);
  }, [board.freshAlerts.length]);

  useEffect(() => {
    const handleFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener("fullscreenchange", handleFsChange);
    return () =>
      document.removeEventListener("fullscreenchange", handleFsChange);
  }, []);

  useEffect(() => {
    void loadBoard();

    const unsubscribe = subscribeLiveEvents({
      onOpen: () => {
        setSseLive(true);
        void loadBoard();
      },
      onError: () => {
        setSseLive(false);
      },
      onOrder: () => {
        void loadBoard();
      },
      onSeats: (seats) => {
        setBoard((prev) => ({
          ...prev,
          freeSeats: seats.filter((s) => s.status === "free").length,
          totalSeats: seats.length,
        }));
      },
      onMenu: () => {
        void loadBoard();
      },
    });

    const fallback = setInterval(() => {
      void loadBoard();
    }, 30000);

    return () => {
      unsubscribe();
      clearInterval(fallback);
    };
  }, [loadBoard]);

  async function toggleFullscreen() {
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else {
        await document.documentElement.requestFullscreen();
      }
    } catch {
      // Fullscreen unavailable in restricted environments
    }
  }

  const scopedOrders = useMemo(
    () => filterBoardOrders(board.orders, venueFilter),
    [board.orders, venueFilter]
  );

  const preparingOrders = scopedOrders.filter(
    (o) => o.status === "received" || o.status === "preparing"
  );
  const readyOrders = scopedOrders.filter(
    (o) => o.status === "packing" || o.status === "delivering"
  );

  function serviceModeBadge(mode: BoardOrderEntry["serviceMode"]): string {
    if (mode === "dine_in") return t("2-қабат залы");
    if (mode === "delivery") return t("Аудиторияға");
    return t("Өзім аламын");
  }

  function getReadyBadge(order: BoardOrderEntry): string {
    if (order.status === "packing") return t("Сөреде дайын");
    if (order.serviceMode === "dine_in") return t("Үстелге апарылуда");
    if (order.serviceMode === "delivery") return t("Аудиторияға");
    return t("Беру аймағында");
  }

  const freeSeatsRatio =
    board.totalSeats > 0
      ? Math.round((board.freeSeats / board.totalSeats) * 100)
      : 0;
  const activeAlert =
    board.freshAlerts[alertIndex % Math.max(1, board.freshAlerts.length)] ??
    null;

  return (
    <div className="min-h-screen bg-[#1B120F] text-white flex flex-col">
      {/* Top Bar */}
      <header className="border-b border-orange-200/15 bg-[#231815] sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <div className="bg-white rounded-xl px-2 py-1 shrink-0">
              <img
                src={resolveAssetUrl("/assets/aistudio/i_7ab7c0b3.webp")}
                alt="Yessenov University"
                className="h-6 sm:h-7 w-auto object-contain"
              />
            </div>
            <div className="min-w-0">
              <h1 className="font-display text-sm sm:text-xl font-extrabold tracking-tight truncate">
                {t("2-қабат · Беру таблосы")}
              </h1>
              <p className="text-[11px] sm:text-xs text-orange-200/70 truncate">
                CANTEEN · URBO coffee · YoGood · WeDrink
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2.5">
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold border ${
                sseLive
                  ? "bg-emerald-500/15 text-emerald-300 border-emerald-500/30"
                  : "bg-amber-500/15 text-amber-300 border-amber-500/30"
              }`}
            >
              <span
                className={`w-2 h-2 rounded-full ${
                  sseLive ? "bg-emerald-400 animate-pulse" : "bg-amber-400"
                }`}
              />
              <span className="hidden sm:inline">
                {sseLive ? t("Тікелей эфир") : t("Қосылуда...")}
              </span>
            </span>

            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/5 border border-white/15 font-mono tabular-nums text-xs sm:text-base font-bold text-white">
              <Clock className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#FBBF24]" />
              {clock}
            </span>

            <button
              type="button"
              onClick={() => {
                const next = !soundEnabled;
                setSoundEnabled(next);
                if (next) playReadyChime();
              }}
              aria-label={soundEnabled ? t("Дыбыс қосулы") : t("Дыбысты қосу")}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold border transition-colors cursor-pointer ${
                soundEnabled
                  ? "bg-[#F05A28] border-[#F05A28] text-white"
                  : "bg-white/5 border-white/15 text-stone-300 hover:text-white"
              }`}
            >
              {soundEnabled ? (
                <Volume2 className="w-3.5 h-3.5" />
              ) : (
                <VolumeX className="w-3.5 h-3.5" />
              )}
              <span className="hidden sm:inline">
                {soundEnabled ? t("Дыбыс қосулы") : t("Дыбысты қосу")}
              </span>
            </button>

            <button
              type="button"
              onClick={() => void toggleFullscreen()}
              aria-label={
                isFullscreen ? t("Толық экраннан шығу") : t("Толық экран")
              }
              title={isFullscreen ? t("Толық экраннан шығу") : t("Толық экран")}
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold bg-white/5 border border-white/15 text-stone-300 hover:text-white transition-colors cursor-pointer"
            >
              {isFullscreen ? (
                <Minimize2 className="w-3.5 h-3.5" />
              ) : (
                <Maximize2 className="w-3.5 h-3.5" />
              )}
            </button>

            <div className="inline-flex rounded-full border border-white/15 bg-white/5 p-0.5 text-xs font-bold">
              {(["kk", "ru"] as const).map((l) => (
                <button
                  key={l}
                  type="button"
                  onClick={() => setLang(l)}
                  className={`px-2.5 py-1 rounded-full cursor-pointer transition-colors ${
                    lang === l
                      ? "bg-[#F05A28] text-white"
                      : "bg-transparent text-stone-300 hover:text-white"
                  }`}
                >
                  {l === "kk" ? "ҚАЗ" : "РУС"}
                </button>
              ))}
            </div>

            <a
              href="#top"
              onClick={() => {
                window.location.hash = "";
              }}
              aria-label={t("Сайтқа оралу")}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/5 border border-white/15 text-xs font-semibold text-stone-200 hover:text-white hover:bg-white/10"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{t("Сайтқа оралу")}</span>
            </a>
          </div>
        </div>

        {/* Venue Scope Bar */}
        <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 pb-3 flex items-center gap-2 overflow-x-auto no-scrollbar">
          {VENUES.map((v) => {
            const active = venueFilter === v;
            const count = filterBoardOrders(board.orders, v).length;
            return (
              <button
                key={v}
                type="button"
                onClick={() => setVenueFilter(v)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-bold border whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  active
                    ? "bg-[#F05A28] text-white border-[#F05A28]"
                    : "bg-white/5 text-stone-300 border-white/15 hover:text-white hover:bg-white/10"
                }`}
              >
                <span>{v === "Барлығы" ? t("Барлығы") : v}</span>
                <span className="px-1.5 py-0.5 rounded-full bg-black/25 text-[10px] font-mono tabular-nums">
                  {count}
                </span>
              </button>
            );
          })}
        </div>
      </header>

      {/* Main Split Board */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-3 sm:px-6 lg:px-8 py-5 sm:py-6 grid grid-cols-1 lg:grid-cols-2 gap-5 sm:gap-6">
        {/* Left: Preparing */}
        <section className="bg-[#2A1C18] border border-orange-200/15 rounded-3xl p-4 sm:p-6 flex flex-col">
          <div className="flex items-center justify-between gap-3 pb-4 border-b border-orange-200/15">
            <div className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-2xl bg-amber-500/15 border border-amber-400/35 flex items-center justify-center text-[#FBBF24] shrink-0">
                <ChefHat className="w-5 h-5" />
              </div>
              <div>
                <h2 className="font-display text-lg sm:text-2xl font-extrabold text-white">
                  {t("Дайындалуда")}
                </h2>
                <p className="text-xs text-orange-200/70">
                  {t("Тапсырыс жинақталуда")}
                </p>
              </div>
            </div>
            <span className="font-mono tabular-nums text-lg font-extrabold px-3.5 py-1 rounded-full bg-white/10 text-[#FBBF24]">
              {preparingOrders.length}
            </span>
          </div>

          {preparingOrders.length === 0 ? (
            <div className="flex-1 flex items-center justify-center py-16 text-center text-orange-200/60 text-sm">
              {t("Қазір дайындалып жатқан тапсырыстар жоқ")}
            </div>
          ) : (
            <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {preparingOrders.map((order) => (
                <div
                  key={order.id}
                  className="bg-white/[0.05] border border-orange-200/15 rounded-2xl p-4 flex flex-col justify-between gap-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="font-mono tabular-nums text-xl sm:text-2xl xl:text-3xl font-extrabold text-white tracking-tight whitespace-nowrap">
                      #{order.id}
                    </span>
                    <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-500/20 text-[#FBBF24] border border-amber-400/30 shrink-0">
                      {order.status === "received"
                        ? t("Қабылданды")
                        : t("Әзірленуде")}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="px-2.5 py-0.5 rounded-full bg-white/10 text-[11px] font-semibold text-orange-100">
                      {serviceModeBadge(order.serviceMode)}
                    </span>
                    {order.venues.map((v) => (
                      <span
                        key={v}
                        className="px-2.5 py-0.5 rounded-full bg-white/10 text-[11px] font-medium text-stone-200"
                      >
                        {v}
                      </span>
                    ))}
                    {order.pickupSlot && (
                      <span className="px-2.5 py-0.5 rounded-full bg-[#F05A28] text-[11px] font-bold text-white">
                        {t("Үзіліске: {slot}", { slot: order.pickupSlot })}
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Right: Ready for pickup */}
        <section className="bg-emerald-950/35 border border-emerald-400/40 rounded-3xl p-4 sm:p-6 flex flex-col">
          <div className="flex items-center justify-between gap-3 pb-4 border-b border-emerald-500/25">
            <div className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-2xl bg-emerald-500/20 border border-emerald-400/40 flex items-center justify-center text-emerald-300 shrink-0">
                <CheckCircle2 className="w-5 h-5" />
              </div>
              <div>
                <h2 className="font-display text-lg sm:text-2xl font-extrabold text-emerald-200">
                  {t("Алуға дайын!")}
                </h2>
                <p className="text-xs text-emerald-300/75">
                  {t("Тапсырыс нөміріңізді сөреде көрсетіңіз")}
                </p>
              </div>
            </div>
            <span className="font-mono tabular-nums text-lg font-extrabold px-3.5 py-1 rounded-full bg-emerald-500/20 text-emerald-200">
              {readyOrders.length}
            </span>
          </div>

          {readyOrders.length === 0 ? (
            <div className="flex-1 flex items-center justify-center py-16 text-center text-emerald-200/60 text-sm">
              {t("Дайын тапсырыстар осында бірден шығады")}
            </div>
          ) : (
            <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 gap-4">
              {readyOrders.map((order) => {
                const isHighlighted = highlightedIds.includes(order.id);
                return (
                  <div
                    key={order.id}
                    className={`rounded-2xl p-4 sm:p-5 border transition-all duration-300 flex flex-col justify-between gap-3 ${
                      isHighlighted
                        ? "bg-emerald-500/25 border-emerald-300 ring-2 ring-emerald-400 shadow-lg shadow-emerald-900/40"
                        : "bg-emerald-500/10 border-emerald-500/35"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="font-mono tabular-nums text-2xl sm:text-3xl xl:text-4xl font-extrabold text-white tracking-tight whitespace-nowrap">
                        #{order.id}
                      </span>
                      <div className="flex flex-col items-end gap-1">
                        {isHighlighted && (
                          <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-white text-emerald-900 animate-pulse">
                            {t("Жаңа дайын!")}
                          </span>
                        )}
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-400 text-[#1B120F]">
                          <BellRing className="w-3 h-3" />
                          {getReadyBadge(order)}
                        </span>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {order.venues.map((v) => (
                        <span
                          key={v}
                          className="px-2.5 py-0.5 rounded-full bg-black/30 text-xs font-medium text-emerald-100"
                        >
                          {v}
                        </span>
                      ))}
                      {order.pickupSlot && (
                        <span className="px-2.5 py-0.5 rounded-full bg-white/15 text-xs font-semibold text-white">
                          {t("Үзіліске: {slot}", { slot: order.pickupSlot })}
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </main>

      {/* Bottom Live Ticker & Hall Occupancy */}
      <footer className="border-t border-orange-200/15 bg-[#231815]">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 py-3.5 flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs sm:text-sm">
          <div className="flex flex-wrap items-center gap-3 sm:gap-4">
            <OpenBadge onDark />
            <div className="inline-flex items-center gap-2 text-stone-200 font-semibold">
              <Armchair className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>
                {t("2-қабаттағы бос үстелдер: {free} / {total}", {
                  free: board.freeSeats,
                  total: board.totalSeats,
                })}
              </span>
              <span className="hidden sm:inline-block w-16 h-1.5 bg-white/10 rounded-full overflow-hidden">
                <span
                  className="block h-full bg-emerald-400 rounded-full transition-all"
                  style={{ width: `${freeSeatsRatio}%` }}
                />
              </span>
            </div>
          </div>

          {activeAlert && (
            <div className="inline-flex items-center gap-2 text-[#FBBF24] font-semibold min-w-0">
              <Sparkles className="w-4 h-4 shrink-0" />
              <span className="truncate">
                {t(
                  "Жаңа піскен өнім: {name} ({qty} дана) — {venue} сөресінде!",
                  {
                    name: t(activeAlert.dishName),
                    qty: activeAlert.quantity,
                    venue: activeAlert.venue,
                  }
                )}
              </span>
            </div>
          )}
        </div>
      </footer>
    </div>
  );
}
