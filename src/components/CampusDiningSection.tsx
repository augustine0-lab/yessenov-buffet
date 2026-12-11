import { useEffect, useState } from "react";
import {
  Armchair,
  CheckCircle2,
  Clock,
  ExternalLink,
  Footprints,
  MapPin,
  ShieldCheck,
  UtensilsCrossed,
} from "lucide-react";
import { t } from "../i18n";
import { getCampusLocationsWithStatus } from "../data/campus";
import type { CampusLocationWithStatus } from "../data/campus";
import { DAY_NAMES_KK } from "../data/hours";
import type { VenueName } from "../data/menu";

interface CampusApiLocation extends CampusLocationWithStatus {
  freeSeats?: number;
  totalSeats?: number;
  menuItemsCount?: number;
}

interface CampusDiningSectionProps {
  freeSeats: number;
  totalSeats: number;
  onOpenVenueMenu?: (venue: "Барлығы" | VenueName) => void;
  onOpenSeatBooking?: () => void;
}

type CampusFilter = "all" | "open" | "halal" | "online";

export function CampusDiningSection({
  freeSeats,
  totalSeats,
  onOpenVenueMenu,
  onOpenSeatBooking,
}: CampusDiningSectionProps) {
  const [locations, setLocations] = useState<CampusApiLocation[]>(() =>
    getCampusLocationsWithStatus()
  );
  const [filter, setFilter] = useState<CampusFilter>("all");

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const res = await fetch("/api/campus");
        if (!res.ok) return;
        const data = (await res.json()) as {
          locations?: CampusApiLocation[];
        };
        if (active && Array.isArray(data.locations)) {
          setLocations(data.locations);
        }
      } catch {
        if (active) {
          setLocations(getCampusLocationsWithStatus());
        }
      }
    }
    void load();
    const timer = setInterval(() => void load(), 60000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, []);

  const filtered = locations.filter((loc) => {
    if (filter === "open") return loc.openStatus.isOpen;
    if (filter === "halal") return loc.halal;
    if (filter === "online") return loc.onlineOrder;
    return true;
  });

  function formatOpenStatus(loc: CampusLocationWithStatus): string {
    const s = loc.openStatus;
    if (s.isOpen) {
      return t("Ашық · {time} дейін", { time: s.closesAt });
    }
    if (s.isToday) {
      return t("Жабық · бүгін {time}-де ашылады", { time: s.opensAt });
    }
    return t("Жабық · {day} {time}-де ашылады", {
      day: t(DAY_NAMES_KK[s.opensDay] ?? "").toLowerCase(),
      time: s.opensAt,
    });
  }

  return (
    <section
      id="campus"
      className="py-6 sm:py-8 bg-[#F7F5F4] animate-fade-in"
    >
      <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 mb-6">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold tracking-wide text-[#6B1D2F] mb-1.5">
              {t("Yessenov University · Кампус картасы")}
            </p>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#181416] tracking-tight text-balance">
              {t("Кампустың барлық 5 тамақтану нүктесі")}
            </h2>
            <p className="mt-2 text-sm sm:text-base text-stone-600 leading-relaxed">
              {t("Университеттің ресми деректері бойынша (yu.edu.kz) барлық асхана мен кофеханалардың нақты жұмыс уақыты мен бағыты.")}
            </p>
          </div>

          <a
            href="https://yu.edu.kz/ru/stolovaya/"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#6B1D2F] bg-white border border-stone-200 hover:border-[#6B1D2F] rounded-xl transition-colors whitespace-nowrap shrink-0 self-start lg:self-auto"
          >
            <span>{t("Университет сайтындағы кесте")}</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>

        {/* Filter chips */}
        <div className="flex flex-wrap items-center gap-2 mb-6">
          {(
            [
              { id: "all", label: t("Барлығы ({n})", { n: locations.length }) },
              { id: "open", label: t("Қазір ашық") },
              { id: "halal", label: t("Халал") },
              { id: "online", label: t("Онлайн тапсырыс") },
            ] as const
          ).map((tab) => {
            const active = filter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                aria-pressed={active}
                className={`px-3.5 py-1.5 text-xs font-semibold rounded-full border transition-colors cursor-pointer ${
                  active
                    ? "bg-[#6B1D2F] text-white border-[#6B1D2F]"
                    : "bg-white text-stone-700 border-stone-200 hover:border-stone-300"
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Balanced Campus Cards Grid (no orphan slot on desktop) */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-6 gap-5">
          {filtered.map((loc, idx) => {
            const liveFreeSeats =
              loc.id === "floor2-buffet" && totalSeats > 0
                ? freeSeats
                : loc.freeSeats;
            const liveTotalSeats =
              loc.id === "floor2-buffet" && totalSeats > 0
                ? totalSeats
                : loc.totalSeats;

            const spanClass =
              filtered.length === 5
                ? idx < 2
                  ? "lg:col-span-3"
                  : "lg:col-span-2"
                : filtered.length === 2 || filtered.length === 4
                  ? "lg:col-span-3"
                  : filtered.length === 1
                    ? "lg:col-span-6"
                    : "lg:col-span-2";

            return (
              <article
                key={loc.id}
                className={`${spanClass} bg-white rounded-2xl border p-5 sm:p-6 flex flex-col justify-between gap-4 transition-shadow hover:shadow-md ${
                  loc.onlineOrder
                    ? "border-[#6B1D2F]/35 ring-1 ring-[#6B1D2F]/10"
                    : "border-stone-200"
                }`}
              >
                <div className="space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <span
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold ${
                        loc.openStatus.isOpen
                          ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                          : "bg-stone-100 text-stone-600 border border-stone-200"
                      }`}
                    >
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${
                          loc.openStatus.isOpen
                            ? "bg-emerald-500"
                            : "bg-stone-400"
                        }`}
                      />
                      <span>{formatOpenStatus(loc)}</span>
                    </span>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {loc.halal && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold bg-emerald-50 text-emerald-700">
                          <ShieldCheck className="w-3 h-3" />
                          <span>{t("Халал")}</span>
                        </span>
                      )}
                      {loc.onlineOrder && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold bg-[#6B1D2F] text-white">
                          <CheckCircle2 className="w-3 h-3" />
                          <span>{t("Онлайн тапсырыс")}</span>
                        </span>
                      )}
                    </div>
                  </div>

                  <div>
                    <h3 className="font-display text-lg font-bold text-[#181416] leading-snug">
                      {t(loc.name)}
                    </h3>
                    <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-stone-500">
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="w-3.5 h-3.5 text-[#6B1D2F]" />
                        <span>
                          {t(loc.floor)} · {t(loc.building)}
                        </span>
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Footprints className="w-3.5 h-3.5 text-stone-400" />
                        <span>
                          {loc.walkMinutes === 0
                            ? t("Осы қабатта")
                            : t("~{m} мин жаяу", { m: loc.walkMinutes })}
                        </span>
                      </span>
                    </div>
                  </div>

                  <p className="text-xs sm:text-sm text-stone-600 leading-relaxed">
                    {t(loc.description)}
                  </p>

                  <div className="flex flex-wrap gap-1.5">
                    {loc.tags.map((tag) => (
                      <span
                        key={tag}
                        className="px-2 py-0.5 rounded-md bg-[#F7F5F4] border border-stone-200 text-[11px] font-medium text-stone-700"
                      >
                        {t(tag)}
                      </span>
                    ))}
                  </div>

                  <div className="pt-2 border-t border-stone-100 space-y-1 text-xs text-stone-600">
                    <p className="inline-flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5 text-[#6B1D2F] shrink-0" />
                      <span>{t(loc.scheduleSummary)}</span>
                    </p>
                    <p className="inline-flex items-center gap-1.5">
                      <UtensilsCrossed className="w-3.5 h-3.5 text-[#6B1D2F] shrink-0" />
                      <span className="truncate">
                        {loc.highlights.map((h) => t(h)).join(" · ")}
                      </span>
                    </p>
                  </div>
                </div>

                <div className="pt-3 border-t border-stone-100 flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono tabular-nums text-xs font-semibold text-[#181416]">
                    {t("Орташа чек:")} {loc.priceRange}
                  </span>

                  {loc.onlineOrder ? (
                    <div className="flex items-center gap-2">
                      {typeof liveFreeSeats === "number" && (
                        <button
                          type="button"
                          onClick={() => onOpenSeatBooking?.()}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:underline cursor-pointer"
                        >
                          <Armchair className="w-3.5 h-3.5" />
                          <span>
                            {liveFreeSeats}/{liveTotalSeats ?? 12} {t("бос")}
                          </span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          onOpenVenueMenu?.(
                            loc.id === "wedrink" ? "WeDrink" : "Барлығы"
                          );
                        }}
                        className="px-3.5 py-1.5 rounded-xl bg-[#6B1D2F] hover:bg-[#521422] text-white text-xs font-semibold transition-colors cursor-pointer"
                      >
                        {t("Мәзірге өту")}
                      </button>
                    </div>
                  ) : (
                    <span className="text-[11px] font-medium text-stone-400">
                      {t("Тек орында қызмет")}
                    </span>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}
