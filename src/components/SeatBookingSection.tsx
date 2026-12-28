import { t } from "../i18n";
import {
  Component,
  type ReactNode,
  useEffect,
  useMemo,
  useState,
} from "react";
import {
  Armchair,
  Box,
  Check,
  LayoutGrid,
  CheckCircle2,
  Clock,
  Loader2,
  LogOut,
  QrCode,
  Radio,
  RotateCcw,
  Users,
  Utensils,
} from "lucide-react";
import {
  SEAT_ZONES,
  VENUE_ATRIUM_IMAGE,
  VENUE_MICROWAVE_IMAGE,
  VENUE_URBO_IMAGE,
  VENUE_YOGOOD_IMAGE,
} from "../data/menu";
import type { DiningSeat, Order, SeatZone } from "../data/menu";
import { getVenueQueueRadar } from "../lib/queueRadar";
import { SafeImage } from "./SafeImage";
import { SeatMap3D } from "./SeatMap3D";

interface SeatMapErrorBoundaryProps {
  onError: () => void;
  children: ReactNode;
}

interface SeatMapErrorBoundaryState {
  hasError: boolean;
}

class SeatMapErrorBoundary extends Component<
  SeatMapErrorBoundaryProps,
  SeatMapErrorBoundaryState
> {
  state: SeatMapErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): SeatMapErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(): void {
    this.props.onError();
  }

  render() {
    if (this.state.hasError) return null;
    return this.props.children;
  }
}

interface SeatBookingSectionProps {
  seats: DiningSeat[];
  orders?: Order[];
  selectedSeatId: string;
  qrSeatId?: string | null;
  defaultBookedBy?: string;
  defaultGroupOrPhone?: string;
  onSaveProfileHint?: (name: string, groupOrPhone: string) => void;
  onSelectSeat: (id: string) => void;
  onBookSeat: (
    seatId: string,
    payload: {
      bookedBy: string;
      groupOrPhone: string;
      guests: number;
      durationMinutes: number;
    }
  ) => Promise<void>;
  onLeaveSeat: (seatId: string, immediate: boolean) => Promise<void>;
  onStaySeat: (seatId: string) => Promise<void>;
  onOrderToSeat: (seat: DiningSeat) => void;
}

const ZONE_PREVIEWS: Array<{
  zone: SeatZone;
  image: string;
  subtitle: string;
}> = [
  {
    zone: "URBO диван аймағы",
    image: VENUE_URBO_IMAGE,
    subtitle: "Жұмсақ дивандар · розетка бар",
  },
  {
    zone: "Атриум балюстрадасы",
    image: VENUE_ATRIUM_IMAGE,
    subtitle: "Орталық жарық балкон үстелдері",
  },
  {
    zone: "Терезе & микротолқын",
    image: VENUE_MICROWAVE_IMAGE,
    subtitle: "2 микротолқын + ыстық су бойлері",
  },
  {
    zone: "YoGood аймағы",
    image: VENUE_YOGOOD_IMAGE,
    subtitle: "Балмұздақ пен йогурт дүңгіршегі жаны",
  },
];

function formatCountdown(targetIso: string | null, nowMs: number): string {
  if (!targetIso) return "00:00";
  const diffSec = Math.max(
    0,
    Math.ceil((new Date(targetIso).getTime() - nowMs) / 1000)
  );
  const mins = Math.floor(diffSec / 60);
  const secs = diffSec % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

function formatSecondsLeft(targetIso: string | null, nowMs: number): number {
  if (!targetIso) return 0;
  return Math.max(
    0,
    Math.ceil((new Date(targetIso).getTime() - nowMs) / 1000)
  );
}

function formatClock(iso: string | null): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleTimeString("kk-KZ", {
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function SeatBookingSection({
  seats,
  orders = [],
  selectedSeatId,
  qrSeatId,
  defaultBookedBy,
  defaultGroupOrPhone,
  onSaveProfileHint,
  onSelectSeat,
  onBookSeat,
  onLeaveSeat,
  onStaySeat,
  onOrderToSeat,
}: SeatBookingSectionProps) {
  const [zoneFilter, setZoneFilter] = useState<"Барлық аймақ" | SeatZone>(
    "Барлық аймақ"
  );
  const [statusFilter, setStatusFilter] = useState<"all" | "free" | "occupied">(
    "all"
  );
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [viewMode, setViewMode] = useState<"3d" | "list">("3d");
  const [copiedQr, setCopiedQr] = useState(false);

  const [bookedBy, setBookedBy] = useState(() => defaultBookedBy ?? "");
  const [groupOrPhone, setGroupOrPhone] = useState(
    () => defaultGroupOrPhone ?? ""
  );
  const [guests, setGuests] = useState(1);
  const [durationMinutes, setDurationMinutes] = useState(30);
  const [submitting, setSubmitting] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionNotice, setActionNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!bookedBy.trim() && defaultBookedBy?.trim()) {
      setBookedBy(defaultBookedBy.trim());
    }
  }, [defaultBookedBy, bookedBy]);

  useEffect(() => {
    if (!groupOrPhone.trim() && defaultGroupOrPhone?.trim()) {
      setGroupOrPhone(defaultGroupOrPhone.trim());
    }
  }, [defaultGroupOrPhone, groupOrPhone]);

  useEffect(() => {
    const timer = setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const selectedSeat =
    seats.find((s) => s.id === selectedSeatId) ?? seats[0] ?? null;
  const qrSeat = qrSeatId
    ? seats.find((s) => s.id === qrSeatId) ?? null
    : null;

  async function handleCopyQrLink(seatId: string) {
    try {
      const url = `${window.location.origin}${window.location.pathname}?seat=${encodeURIComponent(seatId)}`;
      await navigator.clipboard?.writeText(url);
      setCopiedQr(true);
      setTimeout(() => setCopiedQr(false), 2000);
    } catch {
      // Clipboard unavailable in restricted context
    }
  }

  useEffect(() => {
    if (!selectedSeat) return;
    setGuests((prev) => Math.min(Math.max(1, prev), selectedSeat.capacity));
    setDurationMinutes((prev) =>
      prev > selectedSeat.maxMinutes ? selectedSeat.maxMinutes : prev
    );
    setActionError(null);
  }, [selectedSeat?.id, selectedSeat?.capacity, selectedSeat?.maxMinutes]);

  const filteredSeats = seats.filter((seat) => {
    const matchesZone =
      zoneFilter === "Барлық аймақ" || seat.zone === zoneFilter;
    const matchesStatus =
      statusFilter === "all" ||
      (statusFilter === "free" && seat.status === "free") ||
      (statusFilter === "occupied" && seat.status !== "free");
    return matchesZone && matchesStatus;
  });

  const visibleSeatIds = useMemo(
    () => new Set(filteredSeats.map((s) => s.id)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [seats, zoneFilter, statusFilter]
  );

  const freeCount = seats.filter((s) => s.status === "free").length;
  const occupiedCount = seats.filter((s) => s.status === "occupied").length;
  const leavingCount = seats.filter((s) => s.status === "leaving").length;

  const durationPresets = selectedSeat
    ? [15, 25, 30, 45].filter((m) => m <= selectedSeat.maxMinutes)
    : [15, 30, 45];

  async function handleBookSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedSeat) return;
    setActionError(null);
    setActionNotice(null);
    setSubmitting(true);
    try {
      await onBookSeat(selectedSeat.id, {
        bookedBy,
        groupOrPhone,
        guests: Math.min(guests, selectedSeat.capacity),
        durationMinutes: Math.min(durationMinutes, selectedSeat.maxMinutes),
      });
      onSaveProfileHint?.(bookedBy.trim(), groupOrPhone.trim());
      if (!defaultBookedBy?.trim()) setBookedBy("");
      if (!defaultGroupOrPhone?.trim()) setGroupOrPhone("");
      setActionNotice(
        t("{label} {min} минутқа сәтті брондалды.", { label: t(selectedSeat.label), min: Math.min(durationMinutes, selectedSeat.maxMinutes) })
      );
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : t("Брондау кезінде қате орын алды.")
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function handleLeave(immediate: boolean) {
    if (!selectedSeat) return;
    setActionError(null);
    setActionNotice(null);
    setSubmitting(true);
    try {
      await onLeaveSeat(selectedSeat.id, immediate);
      setActionNotice(
        immediate
          ? t("{label} «Бос» күйіне ауыстырылды.", { label: t(selectedSeat.label) })
          : t("Датчик адамның тұрып кеткенін тіркеді: 10 секундтан кейін орын автоматты түрде босайды.")
      );
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : t("Күйді жаңарту сәтсіз аяқталды.")
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function handleStay() {
    if (!selectedSeat) return;
    setActionError(null);
    setActionNotice(null);
    setSubmitting(true);
    try {
      await onStaySeat(selectedSeat.id);
      setActionNotice(t("{label} орнында отыру расталды.", { label: t(selectedSeat.label) }));
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : t("Растау сәтсіз аяқталды.")
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section
      id="booking"
      className="py-8 sm:py-10 bg-[#FFFBF5] animate-fade-in"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {qrSeat && (
          <div
            role="status"
            className="mb-6 flex items-center gap-2.5 text-xs font-bold text-[#D94618] bg-[#FFF1E3] border border-[#F05A28]/30 rounded-2xl px-4 py-3"
          >
            <QrCode className="w-4 h-4 shrink-0" />
            <span>
              {t("QR арқылы таңдалды: {label} ({zone})", {
                label: t(qrSeat.label),
                zone: t(qrSeat.zone),
              })}
            </span>
          </div>
        )}
        {/* Section Heading + Unboxed Tabular Stats */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-8 pb-8 border-b border-orange-200/70">
          <div className="max-w-2xl">
            <p className="text-xs font-bold tracking-wide text-[#F05A28] mb-2">
              {t("Yessenov University · 2-қабат залы")}
            </p>
            <h2 className="font-display text-2xl sm:text-3xl lg:text-4xl font-extrabold text-[#231815] tracking-tight text-balance">
              {t("Орынды онлайн брондау және автоматты босату")}
            </h2>
            <p className="mt-3 text-sm sm:text-base text-stone-600 leading-relaxed">
              {t("URBO дивандары, атриум үстелдері, терезе жанындағы микротолқын аймағы және YoGood үстелдері — әр орында максималды отыру уақыты бар (25–45 мин). Студент тұрып кеткенде үстел автоматты түрде «Бос» болады.")}
            </p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-6 sm:gap-8 shrink-0">
            <div>
              <p className="text-xs text-stone-500">{t("Бос орындар")}</p>
              <p className="mt-1 font-mono tabular-nums text-2xl font-extrabold text-[#F05A28]">
                {freeCount}{" "}
                <span className="text-sm font-normal text-stone-400">
                  / {seats.length}
                </span>
              </p>
            </div>
            <div>
              <p className="text-xs text-stone-500">{t("Қазір бос емес")}</p>
              <p className="mt-1 font-mono tabular-nums text-2xl font-extrabold text-[#231815]">
                {occupiedCount}
              </p>
            </div>
            <div>
              <p className="text-xs text-stone-500">{t("Босатылуда")}</p>
              <p className="mt-1 font-mono tabular-nums text-2xl font-extrabold text-amber-600">
                {leavingCount}
              </p>
            </div>
            <div>
              <p className="text-xs text-stone-500">{t("Макс. уақыт")}</p>
              <p className="mt-1 font-mono tabular-nums text-2xl font-extrabold text-[#231815]">
                {t("25–45 м")}
              </p>
            </div>
          </div>
        </div>

        {/* Real 2nd-Floor Zone Visual Selector Strip */}
        <div className="mt-6 grid grid-cols-2 lg:grid-cols-4 gap-3.5">
          {ZONE_PREVIEWS.map((item) => {
            const isZoneActive = zoneFilter === item.zone;
            const zoneFree = seats.filter(
              (s) => s.zone === item.zone && s.status === "free"
            ).length;
            return (
              <button
                key={item.zone}
                type="button"
                onClick={() =>
                  setZoneFilter(isZoneActive ? "Барлық аймақ" : item.zone)
                }
                className={`group text-left food-card food-card-hover rounded-2xl overflow-hidden cursor-pointer ${
                  isZoneActive
                    ? "!border-[#F05A28] ring-2 ring-[#F05A28]/30"
                    : ""
                }`}
              >
                <div className="aspect-[16/9] w-full overflow-hidden bg-[#FFF1E3] relative">
                  <SafeImage
                    src={item.image}
                    alt={t(item.zone)}
                    fallbackTitle={t(item.zone)}
                    className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                  />
                  <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#231815]/80 via-[#231815]/30 to-transparent px-3 py-2 flex items-center justify-between text-white">
                    <span className="text-[11px] font-bold truncate">
                      {t(item.zone)}
                    </span>
                    <span className="font-mono tabular-nums text-[11px] text-amber-200 shrink-0 ml-2">
                      {zoneFree} {t("бос")}
                    </span>
                  </div>
                </div>
                <p className="px-3 py-2 text-[11px] text-stone-600 truncate">
                  {t(item.subtitle)}
                </p>
              </button>
            );
          })}
        </div>

        {/* Live Queue Radar · 4 Venues */}
        <div
          id="hall-3d-anchor"
          className="mt-5 rounded-3xl bg-white border border-orange-200/80 p-4 shadow-xs scroll-mt-20"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <div className="flex items-center gap-2">
              <span className="inline-flex w-7 h-7 rounded-full bg-orange-100 text-[#F05A28] items-center justify-center">
                <Radio className="w-3.5 h-3.5" />
              </span>
              <h3 className="font-display text-sm font-extrabold text-[#231815]">
                {t("Кезек радары · 4 нүкте")}
              </h3>
            </div>
            <span className="text-[11px] font-semibold text-stone-500">
              {t("Үзіліс ағыны мен белсенді тапсырыстар бойынша болжам")}
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {getVenueQueueRadar(new Date(nowMs), orders, seats).map((row) => {
              const barColor =
                row.loadLevel === "busy"
                  ? "bg-rose-500"
                  : row.loadLevel === "moderate"
                    ? "bg-amber-500"
                    : "bg-emerald-500";
              const pillClass =
                row.loadLevel === "busy"
                  ? "bg-rose-50 text-rose-700 border-rose-200"
                  : row.loadLevel === "moderate"
                    ? "bg-amber-50 text-amber-800 border-amber-200"
                    : "bg-emerald-50 text-emerald-700 border-emerald-200";
              const statusText =
                row.loadLevel === "busy"
                  ? t("Қарбалас")
                  : row.loadLevel === "moderate"
                    ? t("Қалыпты")
                    : t("Бос");
              return (
                <div
                  key={row.venue}
                  className="rounded-2xl bg-[#FFFBF5] border border-orange-200/70 p-3 flex flex-col justify-between gap-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs font-extrabold text-[#231815] truncate">
                        {row.venue}
                      </p>
                      <p className="text-[10px] text-stone-500">
                        {t(row.floorLabel)}
                        {row.activeOrders > 0
                          ? ` · ${row.activeOrders} ${t("белсенді")}`
                          : ""}
                      </p>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold border shrink-0 ${pillClass}`}
                    >
                      {statusText}
                    </span>
                  </div>
                  <div>
                    <div className="flex items-center justify-between text-[11px] font-mono mb-1">
                      <span className="font-bold text-[#231815]">
                        ~{row.waitMinutes} {t("мин")}
                      </span>
                      <span className="text-stone-500">{row.loadPercent}%</span>
                    </div>
                    <div className="h-1.5 rounded-full bg-orange-100 overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-500 ${barColor}`}
                        style={{ width: `${row.loadPercent}%` }}
                      />
                    </div>
                  </div>
                  <p className="text-[10px] text-stone-500 leading-snug">
                    {t(row.tip)}
                  </p>
                </div>
              );
            })}
          </div>
        </div>

        {/* Filter Controls */}
        <div className="mt-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-2">
            {SEAT_ZONES.map((zone) => {
              const active = zoneFilter === zone;
              return (
                <button
                  key={zone}
                  type="button"
                  onClick={() => setZoneFilter(zone)}
                  className={`px-4 py-2 text-xs font-bold rounded-full border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? "bg-[#F05A28] text-white border-[#F05A28] shadow-sm"
                      : "bg-white text-[#231815] border-orange-200/80 hover:border-orange-300"
                  }`}
                >
                  {t(zone)}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-1 bg-[#FFF1E3] border border-orange-200/70 rounded-full p-1 self-start sm:self-auto">
            {[
              { id: "all", label: t("Барлығы") },
              { id: "free", label: t("Тек бос") },
              { id: "occupied", label: t("Бос емес") },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() =>
                  setStatusFilter(tab.id as "all" | "free" | "occupied")
                }
                className={`px-3.5 py-1.5 text-xs font-bold rounded-full transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  statusFilter === tab.id
                    ? "bg-white text-[#F05A28] shadow-sm"
                    : "text-stone-600 hover:text-[#231815]"
                }`}
              >
                {t(tab.label)}
              </button>
            ))}
          </div>
        </div>

        {/* Main 2-Column Interactive Floor Plan + Booking Control Panel */}
        <div className="mt-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left: 2nd-floor Seats Grid */}
          <div className="lg:col-span-7 food-card rounded-3xl p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 mb-5 border-b border-orange-100">
              <div>
                <h3 className="text-sm font-bold text-[#231815]">
                  {t("2-қабат залының орналасу сұлбасы")}
                </h3>
                <p className="text-xs text-stone-500 mt-0.5">
                  {t("Брондау немесе күйін басқару үшін үстелді таңдаңыз")}
                </p>
              </div>
              <div className="flex items-center gap-1 bg-[#FFF1E3] border border-orange-200/70 rounded-full p-1">
                {[
                  { id: "3d", label: "3D", icon: Box },
                  { id: "list", label: t("Тізім"), icon: LayoutGrid },
                ].map((tab) => {
                  const Icon = tab.icon;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setViewMode(tab.id as "3d" | "list")}
                      aria-pressed={viewMode === tab.id}
                      className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold rounded-full transition-colors cursor-pointer ${
                        viewMode === tab.id
                          ? "bg-white text-[#F05A28] shadow-sm"
                          : "text-stone-600 hover:text-[#231815]"
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      {tab.label}
                    </button>
                  );
                })}
              </div>
              <div className="flex items-center gap-4 text-xs text-stone-600">
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                  <span>{t("Бос")}</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-[#F05A28]" />
                  <span>{t("Бос емес")}</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <LogOut className="w-3.5 h-3.5 text-amber-600" />
                  <span>{t("Тұрып кетті")}</span>
                </span>
              </div>
            </div>

            {viewMode === "3d" ? (
              <SeatMapErrorBoundary onError={() => setViewMode("list")}>
                <SeatMap3D
                  seats={seats}
                  selectedSeatId={selectedSeat?.id ?? ""}
                  onSelectSeat={onSelectSeat}
                  visibleSeatIds={visibleSeatIds}
                  onUnsupported={() => setViewMode("list")}
                />
              </SeatMapErrorBoundary>
            ) : filteredSeats.length === 0 ? (
              <div className="py-12 text-center text-sm text-stone-500">
                {t("Таңдалған сүзгі бойынша үстелдер табылмады.")}
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3.5">
                {filteredSeats.map((seat) => {
                  const isSelected = selectedSeat?.id === seat.id;
                  const countdown = formatCountdown(seat.expiresAt, nowMs);
                  const leavingSeconds = formatSecondsLeft(
                    seat.leavingReleaseAt,
                    nowMs
                  );

                  return (
                    <button
                      key={seat.id}
                      type="button"
                      onClick={() => onSelectSeat(seat.id)}
                      className={`text-left rounded-2xl p-4 border transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F05A28] ${
                        isSelected
                          ? "border-[#F05A28] bg-[#FFF1E3] ring-2 ring-[#F05A28]/25"
                          : seat.status === "free"
                            ? "border-orange-200/70 bg-[#FFF9F2] hover:border-orange-300"
                            : seat.status === "leaving"
                              ? "border-amber-300 bg-amber-50/70 hover:border-amber-400"
                              : "border-stone-200 bg-stone-100/80 hover:border-stone-300"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="text-sm font-bold text-[#231815]">
                            {t(seat.label)}
                          </p>
                          <p className="text-[11px] text-stone-500 mt-0.5">
                            {t(seat.zone)}
                          </p>
                        </div>
                        <span className="inline-flex items-center gap-1 text-[11px] font-mono tabular-nums text-stone-600">
                          <Users className="w-3 h-3" />
                          {seat.capacity}
                        </span>
                      </div>

                      <div className="mt-4 pt-3 border-t border-orange-200/60 space-y-1.5">
                        {seat.status === "free" && (
                          <div className="flex items-center justify-between text-xs">
                            <span className="inline-flex items-center gap-1.5 font-bold text-emerald-700">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>{t("Бос")}</span>
                            </span>
                            <span className="font-mono tabular-nums text-[11px] text-stone-500">
                              {t("Макс:")} {seat.maxMinutes} {t("м")}
                            </span>
                          </div>
                        )}

                        {seat.status === "occupied" && (
                          <>
                            <div className="flex items-center justify-between text-xs">
                              <span className="inline-flex items-center gap-1.5 font-bold text-[#231815]">
                                <Clock className="w-3.5 h-3.5 text-[#F05A28]" />
                                <span>{t("Бос емес")}</span>
                              </span>
                              <span className="font-mono tabular-nums text-xs font-bold text-[#231815]">
                                {countdown}
                              </span>
                            </div>
                            <p className="text-[11px] text-stone-500 truncate">
                              {seat.bookedBy} · {seat.groupOrPhone}
                            </p>
                          </>
                        )}

                        {seat.status === "leaving" && (
                          <>
                            <div className="flex items-center justify-between text-xs">
                              <span className="inline-flex items-center gap-1.5 font-bold text-amber-800">
                                <LogOut className="w-3.5 h-3.5 text-amber-700" />
                                <span>{t("Тұрып кетті")}</span>
                              </span>
                              <span className="font-mono tabular-nums text-xs font-bold text-amber-800">
                                {leavingSeconds} {t("сек")}
                              </span>
                            </div>
                            <p className="text-[11px] text-amber-800">
                              {t("Автоматты түрде «Бос» болады")}
                            </p>
                          </>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Right: Selected Seat Booking & Sensor Auto-Release Panel */}
          <div className="lg:col-span-5 food-card rounded-3xl p-6 space-y-5">
            {selectedSeat ? (
              <>
                <div className="flex items-start justify-between gap-4 pb-4 border-b border-orange-100">
                  <div>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-stone-500">
                      <span>{t(selectedSeat.zone)}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">
                        {selectedSeat.capacity} {t("орын")}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">
                        {t("Макс")} {selectedSeat.maxMinutes} {t("мин")}
                      </span>
                    </div>
                    <h3 className="mt-1.5 font-display text-xl sm:text-2xl font-extrabold text-[#231815]">
                      {t(selectedSeat.label)}
                    </h3>
                  </div>

                  <div className="flex flex-col items-end gap-2 shrink-0">
                    <div className="text-right">
                      <p className="text-[11px] text-stone-500">{t("Орын сенсоры")}</p>
                      <p className="mt-0.5 inline-flex items-center gap-1.5 text-xs font-bold text-[#231815]">
                        <Radio className="w-3.5 h-3.5 text-[#F05A28]" />
                        <span>
                          {selectedSeat.sensorState === "empty"
                            ? t("Бос")
                            : selectedSeat.sensorState === "seated"
                              ? t("Отыр")
                              : t("Тұрып кетті")}
                        </span>
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleCopyQrLink(selectedSeat.id)}
                      className="inline-flex items-center gap-1.5 px-3 py-1 text-[11px] font-bold text-[#231815] bg-[#FFF6EC] border border-orange-200/80 hover:border-[#F05A28] hover:text-[#F05A28] rounded-full transition-colors cursor-pointer whitespace-nowrap"
                    >
                      {copiedQr ? (
                        <>
                          <Check className="w-3 h-3 text-emerald-600" />
                          <span>{t("Сілтеме көшірілді")}</span>
                        </>
                      ) : (
                        <>
                          <QrCode className="w-3 h-3" />
                          <span>{t("QR-сілтеме")}</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>

                {actionNotice && (
                  <div className="text-xs text-[#D94618] bg-[#FFF1E3] border border-[#F05A28]/30 rounded-2xl px-3.5 py-2.5 font-medium">
                    {actionNotice}
                  </div>
                )}

                {actionError && (
                  <div className="text-xs text-red-800 bg-red-50 border border-red-200 rounded-2xl px-3.5 py-2.5">
                    {actionError}
                  </div>
                )}

                {/* Case 1: Seat is FREE -> Booking Form */}
                {selectedSeat.status === "free" && (
                  <form onSubmit={handleBookSubmit} className="space-y-4">
                    <div>
                      <label
                        htmlFor="seat-book-name"
                        className="block text-xs font-semibold text-stone-600 mb-1"
                      >
                        {t("Аты-жөніңіз")}
                      </label>
                      <input
                        id="seat-book-name"
                        type="text"
                        required
                        value={bookedBy}
                        onChange={(e) => setBookedBy(e.target.value)}
                        placeholder={t("Мысалы: Дана Қайратқызы")}
                        className="w-full px-3.5 py-2.5 text-sm bg-[#FFF6EC] border border-orange-200/80 rounded-2xl focus:outline-none focus:bg-white focus:border-[#F05A28]"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="seat-book-group"
                        className="block text-xs font-semibold text-stone-600 mb-1"
                      >
                        {t("Оқу тобы немесе телефон нөмірі")}
                      </label>
                      <input
                        id="seat-book-group"
                        type="text"
                        value={groupOrPhone}
                        onChange={(e) => setGroupOrPhone(e.target.value)}
                        placeholder={t("Мысалы: ИС-23-1 немесе +7 707 123 45 67")}
                        className="w-full px-3.5 py-2.5 text-sm bg-[#FFF6EC] border border-orange-200/80 rounded-2xl focus:outline-none focus:bg-white focus:border-[#F05A28]"
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <span className="block text-xs font-semibold text-stone-600 mb-1.5">
                          {t("Қонақ саны (ең көбі")} {selectedSeat.capacity})
                        </span>
                        <div className="flex flex-wrap gap-1.5">
                          {Array.from(
                            { length: selectedSeat.capacity },
                            (_, idx) => idx + 1
                          ).map((count) => (
                            <button
                              key={count}
                              type="button"
                              onClick={() => setGuests(count)}
                              className={`w-9 h-9 text-xs font-mono font-bold rounded-full border transition-colors cursor-pointer ${
                                guests === count
                                  ? "bg-[#F05A28] text-white border-[#F05A28]"
                                  : "bg-[#FFF6EC] text-[#231815] border-orange-200/80 hover:border-orange-300"
                              }`}
                            >
                              {count}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div>
                        <span className="block text-xs font-semibold text-stone-600 mb-1.5">
                          {t("Отыру уақыты (макс.")} {selectedSeat.maxMinutes} {t("мин)")}
                        </span>
                        <div className="flex flex-wrap gap-1.5">
                          {durationPresets.map((mins) => (
                            <button
                              key={mins}
                              type="button"
                              onClick={() => setDurationMinutes(mins)}
                              className={`px-3 h-9 text-xs font-mono font-bold rounded-full border transition-colors cursor-pointer whitespace-nowrap ${
                                durationMinutes === mins
                                  ? "bg-[#F05A28] text-white border-[#F05A28]"
                                  : "bg-[#FFF6EC] text-[#231815] border-orange-200/80 hover:border-orange-300"
                              }`}
                            >
                              {t("{mins} мин", { mins })}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>

                    <div className="bg-[#FFF6EC] border border-orange-200/70 rounded-2xl p-3.5 text-xs text-stone-700 leading-relaxed">
                      {t("Белгіленген уақыт аяқталғанда немесе адам үстелден тұрып кеткенде орын автоматты түрде «Бос» мәртебесіне оралады.")}
                    </div>

                    <button
                      type="submit"
                      disabled={submitting}
                      className="w-full inline-flex items-center justify-center gap-2 py-3 px-5 text-sm font-extrabold text-white btn-juicy disabled:opacity-60 rounded-full cursor-pointer"
                    >
                      {submitting ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" />
                          <span>{t("Брондалуда...")}</span>
                        </>
                      ) : (
                        <>
                          <Armchair className="w-4 h-4" />
                          <span>
                            {t("Орынды брондау ·")}{" "}
                            {Math.min(durationMinutes, selectedSeat.maxMinutes)}{" "}
                            {t("мин")}
                          </span>
                        </>
                      )}
                    </button>
                  </form>
                )}

                {/* Case 2: Seat is OCCUPIED -> Live Timer + Sensor Departure Simulation */}
                {selectedSeat.status === "occupied" && (
                  <div className="space-y-4">
                    <div className="bg-[#231815] text-white rounded-2xl p-4 flex items-center justify-between gap-4">
                      <div>
                        <p className="text-xs text-orange-200/80">
                          {t("Автоматты босатуға қалған уақыт")}
                        </p>
                        <p className="mt-1 font-mono tabular-nums text-3xl font-extrabold text-white">
                          {formatCountdown(selectedSeat.expiresAt, nowMs)}
                        </p>
                      </div>
                      <div className="text-right text-xs text-orange-200/80 space-y-1">
                        <p>
                          {t("Басталды:")}{" "}
                          <span className="font-mono tabular-nums font-bold text-white">
                            {formatClock(selectedSeat.bookedAt)}
                          </span>
                        </p>
                        <p>
                          {t("Аяқталуы:")}{" "}
                          <span className="font-mono tabular-nums font-bold text-white">
                            {formatClock(selectedSeat.expiresAt)}
                          </span>
                        </p>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3 text-xs">
                      <div className="bg-[#FFF6EC] border border-orange-200/70 rounded-2xl p-3">
                        <p className="text-stone-500">{t("Брондаған")}</p>
                        <p className="mt-1 font-bold text-[#231815] truncate">
                          {selectedSeat.bookedBy}
                        </p>
                      </div>
                      <div className="bg-[#FFF6EC] border border-orange-200/70 rounded-2xl p-3">
                        <p className="text-stone-500">{t("Тобы / Қонақ саны")}</p>
                        <p className="mt-1 font-bold text-[#231815] truncate">
                          {selectedSeat.groupOrPhone} · {selectedSeat.guests}{" "}
                          {t("адам")}
                        </p>
                      </div>
                    </div>

                    <div className="space-y-2.5 pt-1">
                      <button
                        type="button"
                        onClick={() => onOrderToSeat(selectedSeat)}
                        className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 text-sm font-extrabold text-white btn-juicy rounded-full cursor-pointer"
                      >
                        <Utensils className="w-4 h-4" />
                        <span>{t("Осы үстелге тапсырыс беру")}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => void handleLeave(false)}
                        disabled={submitting}
                        className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 text-xs font-bold text-[#231815] bg-amber-50 hover:bg-amber-100 border border-amber-300 rounded-full transition-colors cursor-pointer disabled:opacity-60"
                      >
                        <LogOut className="w-4 h-4 text-amber-700" />
                        <span>
                          {t("Адам тұрып кетті (Датчик · 10 сек авто-босату)")}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => void handleLeave(true)}
                        disabled={submitting}
                        className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 text-xs font-semibold text-stone-700 bg-white hover:bg-[#FFF6EC] border border-orange-200/80 rounded-full transition-colors cursor-pointer disabled:opacity-60"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>{t("Орынды қазір «Бос» күйіне ауыстыру")}</span>
                      </button>
                    </div>
                  </div>
                )}

                {/* Case 3: Seat is LEAVING -> 10-second Auto-Release Countdown */}
                {selectedSeat.status === "leaving" && (
                  <div className="space-y-4">
                    <div className="bg-amber-50 border border-amber-300 rounded-2xl p-4 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-900">
                          <LogOut className="w-4 h-4 text-amber-700" />
                          <span>{t("Адам орнынан тұрып кетті")}</span>
                        </span>
                        <span className="font-mono tabular-nums text-lg font-extrabold text-amber-900">
                          {formatSecondsLeft(
                            selectedSeat.leavingReleaseAt,
                            nowMs
                          )}{" "}
                          {t("сек")}
                        </span>
                      </div>
                      <p className="text-xs text-amber-800 leading-relaxed">
                        {t("Үстел сенсоры орынның босағанын анықтады. Кері санақ біткен соң үстел автоматты түрде «Бос» күйіне өтеді.")}
                      </p>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        onClick={() => void handleStay()}
                        disabled={submitting}
                        className="inline-flex items-center justify-center gap-2 py-2.5 px-4 text-xs font-extrabold text-white btn-juicy rounded-full cursor-pointer disabled:opacity-60"
                      >
                        <span>{t("Мен осындамын")}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleLeave(true)}
                        disabled={submitting}
                        className="inline-flex items-center justify-center gap-2 py-2.5 px-4 text-xs font-bold text-[#231815] bg-[#FFF6EC] hover:bg-[#FFF1E3] border border-orange-200/80 rounded-full transition-colors cursor-pointer disabled:opacity-60"
                      >
                        <span>{t("Қазір босату")}</span>
                      </button>
                    </div>
                  </div>
                )}
              </>
            ) : (
              <p className="text-sm text-stone-500">{t("Орындар жүктелуде...")}</p>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
