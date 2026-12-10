import { useCallback, useEffect, useRef, useState } from "react";
import {
  Armchair,
  ArrowLeft,
  BellRing,
  CheckCircle2,
  ChefHat,
  Clock,
  Sparkles,
  Volume2,
  VolumeX,
} from "lucide-react";
import { setLang, t, useLang } from "../i18n";
import { TIME_ZONE } from "../data/hours";
import type { BoardOrderEntry, FreshBatchAlert } from "../data/menu";
import { subscribeLiveEvents } from "../lib/sse";
import { resolveAssetUrl } from "../lib/assets";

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
  const [clock, setClock] = useState(() => formatAqtauClock(new Date()));
  const [sseLive, setSseLive] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(false);
  const [highlightedIds, setHighlightedIds] = useState<string[]>([]);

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
          setHighlightedIds((prev) => Array.from(new Set([...prev, ...newlyReady])));
          setTimeout(() => {
            setHighlightedIds((prev) =>
              prev.filter((id) => !newlyReady.includes(id))
            );
          }, 5000);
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

  const preparingOrders = board.orders.filter(
    (o) => o.status === "received" || o.status === "preparing"
  );
  const readyOrders = board.orders.filter(
    (o) => o.status === "packing" || o.status === "delivering"
  );

  function getReadyBadge(order: BoardOrderEntry): string {
    if (order.status === "packing") return t("Сөреде дайын");
    if (order.serviceMode === "dine_in") return t("Үстелге апарылуда");
    if (order.serviceMode === "delivery") return t("Аудиторияға");
    return t("Беру аймағында");
  }

  return (
    <div className="min-h-screen bg-[#120F11] text-white flex flex-col">
      {/* Top Bar */}
      <header className="border-b border-white/10 bg-[#181416]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3.5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="bg-white rounded-lg px-2 py-1">
              <img
                src={resolveAssetUrl("/assets/aistudio/i_7ab7c0b3.webp")}
                alt="Yessenov University"
                className="h-7 w-auto object-contain"
              />
            </div>
            <div>
              <h1 className="font-display text-base sm:text-xl font-bold tracking-tight">
                {t("2-қабат · Беру таблосы")}
              </h1>
              <p className="text-xs text-stone-400">
                CANTEEN · URBO coffee · YoGood · WeDrink
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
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
              {sseLive ? t("Тікелей эфир") : t("Қосылуда...")}
            </span>

            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-white/5 border border-white/10 font-mono tabular-nums text-sm sm:text-base font-semibold text-white">
              <Clock className="w-4 h-4 text-[#F4B8C4]" />
              {clock}
            </span>

            <button
              type="button"
              onClick={() => {
                const next = !soundEnabled;
                setSoundEnabled(next);
                if (next) playReadyChime();
              }}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                soundEnabled
                  ? "bg-[#6B1D2F] border-[#8f2940] text-white"
                  : "bg-white/5 border-white/10 text-stone-300 hover:text-white"
              }`}
            >
              {soundEnabled ? (
                <Volume2 className="w-3.5 h-3.5" />
              ) : (
                <VolumeX className="w-3.5 h-3.5" />
              )}
              <span>{soundEnabled ? t("Дыбыс қосулы") : t("Дыбысты қосу")}</span>
            </button>

            <div className="inline-flex rounded-lg border border-white/15 overflow-hidden text-xs font-semibold">
              {(["kk", "ru"] as const).map((l) => (
                <button
                  key={l}
                  type="button"
                  onClick={() => setLang(l)}
                  className={`px-2.5 py-1.5 cursor-pointer ${
                    lang === l
                      ? "bg-[#6B1D2F] text-white"
                      : "bg-transparent text-stone-300 hover:bg-white/10"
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
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/5 border border-white/10 text-xs font-semibold text-stone-200 hover:text-white hover:bg-white/10"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>{t("Сайтқа оралу")}</span>
            </a>
          </div>
        </div>
      </header>

      {/* Main Split Board */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Left: Preparing */}
        <section className="bg-[#181416] border border-white/10 rounded-2xl p-5 sm:p-6 flex flex-col">
          <div className="flex items-center justify-between gap-3 pb-4 border-b border-white/10">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-300">
                <ChefHat className="w-5 h-5" />
              </div>
              <div>
                <h2 className="font-display text-xl sm:text-2xl font-bold text-white">
                  {t("Дайындалуда")}
                </h2>
                <p className="text-xs text-stone-400">
                  {t("Тапсырыс жинақталуда")}
                </p>
              </div>
            </div>
            <span className="font-mono tabular-nums text-lg font-bold px-3 py-1 rounded-lg bg-white/5 text-amber-300">
              {preparingOrders.length}
            </span>
          </div>

          {preparingOrders.length === 0 ? (
            <div className="flex-1 flex items-center justify-center py-16 text-center text-stone-400 text-sm">
              {t("Қазір дайындалып жатқан тапсырыстар жоқ")}
            </div>
          ) : (
            <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {preparingOrders.map((order) => (
                <div
                  key={order.id}
                  className="bg-white/[0.04] border border-white/10 rounded-xl p-4 flex flex-col justify-between gap-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="font-mono tabular-nums text-2xl sm:text-3xl font-bold text-white tracking-tight">
                      #{order.id}
                    </span>
                    <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-500/15 text-amber-300 border border-amber-500/25">
                      {order.status === "received"
                        ? t("Қабылданды")
                        : t("Әзірленуде")}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {order.venues.map((v) => (
                      <span
                        key={v}
                        className="px-2 py-0.5 rounded bg-white/10 text-[11px] font-medium text-stone-200"
                      >
                        {v}
                      </span>
                    ))}
                    {order.pickupSlot && (
                      <span className="px-2 py-0.5 rounded bg-[#6B1D2F] text-[11px] font-semibold text-white">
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
        <section className="bg-emerald-950/30 border border-emerald-500/35 rounded-2xl p-5 sm:p-6 flex flex-col">
          <div className="flex items-center justify-between gap-3 pb-4 border-b border-emerald-500/25">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-emerald-500/20 border border-emerald-400/40 flex items-center justify-center text-emerald-300">
                <CheckCircle2 className="w-5 h-5" />
              </div>
              <div>
                <h2 className="font-display text-xl sm:text-2xl font-bold text-emerald-200">
                  {t("Алуға дайын!")}
                </h2>
                <p className="text-xs text-emerald-300/75">
                  {t("Тапсырыс нөміріңізді сөреде көрсетіңіз")}
                </p>
              </div>
            </div>
            <span className="font-mono tabular-nums text-lg font-bold px-3 py-1 rounded-lg bg-emerald-500/20 text-emerald-200">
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
                    className={`rounded-xl p-5 border transition-all duration-300 flex flex-col justify-between gap-3 ${
                      isHighlighted
                        ? "bg-emerald-500/25 border-emerald-300 ring-2 ring-emerald-400 shadow-lg shadow-emerald-900/40"
                        : "bg-emerald-500/10 border-emerald-500/35"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="font-mono tabular-nums text-4xl sm:text-5xl font-extrabold text-white tracking-tight">
                        #{order.id}
                      </span>
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-400 text-[#120F11]">
                        <BellRing className="w-3 h-3" />
                        {getReadyBadge(order)}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {order.venues.map((v) => (
                        <span
                          key={v}
                          className="px-2 py-0.5 rounded bg-black/30 text-xs font-medium text-emerald-100"
                        >
                          {v}
                        </span>
                      ))}
                      {order.pickupSlot && (
                        <span className="px-2 py-0.5 rounded bg-white/15 text-xs font-semibold text-white">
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

      {/* Bottom Live Ticker */}
      <footer className="border-t border-white/10 bg-[#181416]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs sm:text-sm">
          <div className="inline-flex items-center gap-2 text-stone-200 font-semibold">
            <Armchair className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>
              {t("2-қабаттағы бос үстелдер: {free} / {total}", {
                free: board.freeSeats,
                total: board.totalSeats,
              })}
            </span>
          </div>

          {board.freshAlerts[0] && (
            <div className="inline-flex items-center gap-2 text-[#F4B8C4] font-medium">
              <Sparkles className="w-4 h-4 shrink-0" />
              <span>
                {t(
                  "Жаңа піскен өнім: {name} ({qty} дана) — {venue} сөресінде!",
                  {
                    name: t(board.freshAlerts[0].dishName),
                    qty: board.freshAlerts[0].quantity,
                    venue: board.freshAlerts[0].venue,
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
