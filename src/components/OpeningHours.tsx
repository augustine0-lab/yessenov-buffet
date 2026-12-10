import { useEffect, useState } from "react";
import { t } from "../i18n";
import {
  DAY_NAMES_KK,
  OPENING_HOURS,
  getLocalClock,
  getOpenStatus,
} from "../data/hours";

function useMinuteTick(): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 30000);
    return () => clearInterval(id);
  }, []);
  return now;
}

/** Small "Open / Closed" pill with the next opening or closing time. */
export function OpenBadge({ onDark = false }: { onDark?: boolean }) {
  const status = getOpenStatus(useMinuteTick());
  const dot = status.isOpen ? "bg-emerald-400" : "bg-red-400";
  const text = status.isOpen
    ? t("Ашық · {time} дейін", { time: status.closesAt })
    : status.isToday
      ? t("Жабық · бүгін {time}-де ашылады", { time: status.opensAt })
      : t("Жабық · {day} {time}-де ашылады", {
          day: t(DAY_NAMES_KK[status.opensDay] ?? "").toLowerCase(),
          time: status.opensAt,
        });
  return (
    <span
      role="status"
      className={`inline-flex items-center gap-2 text-xs font-semibold tabular-nums ${
        onDark ? "text-white" : "text-[#181416]"
      }`}
    >
      <span className={`w-2 h-2 rounded-full ${dot}`} aria-hidden="true" />
      {text}
    </span>
  );
}

/** Weekly schedule table; today's row is highlighted. */
export function HoursTable() {
  const now = useMinuteTick();
  const today = getLocalClock(now).day;
  return (
    <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-1 text-xs">
      {OPENING_HOURS.map((h) => (
        <div key={h.day} className="contents">
          <dt
            className={
              h.day === today ? "font-semibold text-[#6B1D2F]" : "text-stone-500"
            }
          >
            {t(DAY_NAMES_KK[h.day] ?? "")}
          </dt>
          <dd
            className={`tabular-nums ${
              h.day === today ? "font-semibold text-[#181416]" : "text-stone-600"
            }`}
          >
            {h.open && h.close ? `${h.open} – ${h.close}` : t("Демалыс")}
          </dd>
        </div>
      ))}
    </dl>
  );
}
