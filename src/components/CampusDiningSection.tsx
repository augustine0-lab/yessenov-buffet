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
      className="py-6 sm:py-8 bg-[#FFFBF5] animate-fade-in"
    >
      <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 mb-6">
          <div className="max-w-2xl">
            <p className="text-xs font-bold tracking-wide text-[#F05A28] mb-1.5">
              {t("Yessenov University · Кампус картасы")}
            </p>
            <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-[#231815] tracking-tight text-balance">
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
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-[#F05A28] bg-white border border-orange-200/80 hover:border-[#F05A28] hover:bg-[#FFF6EC] rounded-full transition-colors whitespace-nowrap shrink-0 self-start lg:self-auto"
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
                className={`px-4 py-2 text-xs font-bold rounded-full border transition-colors cursor-pointer ${
                  active
                    ? "bg-[#F05A28] text-white border-[#F05A28] shadow-sm"
                    : "bg-white text-[#231815] border-orange-200/80 hover:border-orange-300"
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
                className={`${spanClass} food-card food-card-hover rounded-3xl p-5 sm:p-6 flex flex-col justify-between gap-4 ${
                  loc.onlineOrder
                    ? "border-[#F05A28]/40 ring-1 ring-[#F05A28]/15"
                    : ""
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
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700">
                          <ShieldCheck className="w-3 h-3" />
                          <span>{t("Халал")}</span>
                        </span>
                      )}
                      {loc.onlineOrder && (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#F05A28] text-white">
                          <CheckCircle2 className="w-3 h-3" />
                          <span>{t("Онлайн тапсырыс")}</span>
                        </span>
                      )}
                    </div>
                  </div>

                  <div>
                    <h3 className="font-display text-lg font-extrabold text-[#231815] leading-snug">
                      {t(loc.name)}
                    </h3>
                    <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-stone-500">
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="w-3.5 h-3.5 text-[#F05A28]" />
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
                        className="px-2.5 py-0.5 rounded-full bg-[#FFF6EC] border border-orange-200/70 text-[11px] font-medium text-[#231815]"
                      >
                        {t(tag)}
                      </span>
                    ))}
                  </div>

                  <div className="pt-2 border-t border-orange-100 space-y-1.5 text-xs text-stone-600">
                    <p className="flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5 text-[#F05A28] shrink-0" />
                      <span>{t(loc.scheduleSummary)}</span>
                    </p>
                    <p className="flex items-center gap-1.5 min-w-0">
                      <UtensilsCrossed className="w-3.5 h-3.5 text-[#F05A28] shrink-0" />
                      <span className="truncate">
                        {loc.highlights.map((h) => t(h)).join(" · ")}
                      </span>
                    </p>
                  </div>
                </div>

                <div className="pt-3 border-t border-orange-100 flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono tabular-nums text-xs font-bold text-[#231815]">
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
                        className="px-4 py-1.5 rounded-full btn-juicy text-white text-xs font-extrabold cursor-pointer"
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
