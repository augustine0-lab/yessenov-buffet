// Расписание работы буфета 2 этажа. Время — по Актау (Asia/Aqtau, UTC+5),
// независимо от часового пояса устройства студента.
// Расписание примерное (Пн–Пт 08:30–19:00, Сб 09:00–15:00, Вс выходной):
// замените на реальное.

export const TIME_ZONE = "Asia/Aqtau";

/** Названия дней по индексу Date.getDay(): 0 = воскресенье. Ключи переводов в src/i18n/ru.ts. */
export const DAY_NAMES_KK = [
  "Жексенбі",
  "Дүйсенбі",
  "Сейсенбі",
  "Сәрсенбі",
  "Бейсенбі",
  "Жұма",
  "Сенбі",
] as const;

export interface DayHours {
  /** 0 = воскресенье … 6 = суббота. */
  day: number;
  /** "HH:MM" или null, если выходной. */
  open: string | null;
  close: string | null;
}

/** Порядок — как в таблице на сайте: с понедельника по воскресенье. */
export const OPENING_HOURS: DayHours[] = [
  { day: 1, open: "08:30", close: "19:00" },
  { day: 2, open: "08:30", close: "19:00" },
  { day: 3, open: "08:30", close: "19:00" },
  { day: 4, open: "08:30", close: "19:00" },
  { day: 5, open: "08:30", close: "19:00" },
  { day: 6, open: "09:00", close: "15:00" },
  { day: 0, open: null, close: null },
];

export interface LocalClock {
  day: number;
  /** Минуты от полуночи по Актау. */
  minutes: number;
}

const WEEKDAY_INDEX: Record<string, number> = {
  Sun: 0,
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
};

const clockFormat = new Intl.DateTimeFormat("en-US", {
  timeZone: TIME_ZONE,
  weekday: "short",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

/** День недели и время по Актау для заданного момента. */
export function getLocalClock(now: Date = new Date()): LocalClock {
  const parts = clockFormat.formatToParts(now);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  const hour = Number(get("hour")) % 24;
  return {
    day: WEEKDAY_INDEX[get("weekday")] ?? now.getDay(),
    minutes: hour * 60 + Number(get("minute")),
  };
}

function toMinutes(hhmm: string): number {
  const [h = 0, m = 0] = hhmm.split(":").map(Number);
  return h * 60 + m;
}

function hoursFor(
  day: number,
  schedule: ReadonlyArray<DayHours> = OPENING_HOURS
): DayHours | undefined {
  return schedule.find((h) => h.day === day);
}

export interface OpenStatus {
  isOpen: boolean;
  /** Время закрытия сегодня (когда открыто). */
  closesAt: string;
  /** Ближайшее время открытия (когда закрыто). */
  opensAt: string;
  /** День ближайшего открытия (индекс для DAY_NAMES_KK). */
  opensDay: number;
  /** Ближайшее открытие — сегодня. */
  isToday: boolean;
}

/** Открыт ли буфет сейчас и когда ближайшее открытие/закрытие. */
export function getOpenStatus(
  now: Date = new Date(),
  schedule: ReadonlyArray<DayHours> = OPENING_HOURS
): OpenStatus {
  const { day, minutes } = getLocalClock(now);
  const today = hoursFor(day, schedule);

  if (today?.open && today.close) {
    const open = toMinutes(today.open);
    const close = toMinutes(today.close);
    if (minutes >= open && minutes < close) {
      return {
        isOpen: true,
        closesAt: today.close,
        opensAt: today.open,
        opensDay: day,
        isToday: true,
      };
    }
    if (minutes < open) {
      return {
        isOpen: false,
        closesAt: today.close,
        opensAt: today.open,
        opensDay: day,
        isToday: true,
      };
    }
  }

  for (let offset = 1; offset <= 7; offset++) {
    const nextDay = (day + offset) % 7;
    const next = hoursFor(nextDay, schedule);
    if (next?.open && next.close) {
      return {
        isOpen: false,
        closesAt: next.close,
        opensAt: next.open,
        opensDay: nextDay,
        isToday: false,
      };
    }
  }

  return {
    isOpen: false,
    closesAt: "",
    opensAt: "",
    opensDay: day,
    isToday: false,
  };
}

export interface BreakSlot {
  id: string;
  time: string;
  label: string;
}

export const BREAK_SLOTS: ReadonlyArray<BreakSlot> = [
  { id: "09:50", time: "09:50", label: "09:50 — 1-үзіліс" },
  { id: "10:50", time: "10:50", label: "10:50 — 2-үзіліс" },
  { id: "11:50", time: "11:50", label: "11:50 — 3-үзіліс" },
  { id: "13:00", time: "13:00", label: "13:00 — Түскі үзіліс" },
  { id: "14:50", time: "14:50", label: "14:50 — 4-үзіліс" },
  { id: "15:50", time: "15:50", label: "15:50 — 5-үзіліс" },
  { id: "16:50", time: "16:50", label: "16:50 — 6-үзіліс" },
  { id: "17:50", time: "17:50", label: "17:50 — 7-үзіліс" },
];

export function isValidBreakSlot(slot: string): boolean {
  return BREAK_SLOTS.some((s) => s.id === slot || s.time === slot);
}

export function getBreakSlotsForNow(
  now: Date = new Date()
): Array<BreakSlot & { isToday: boolean; isNext: boolean }> {
  const { minutes } = getLocalClock(now);
  const upcomingToday = BREAK_SLOTS.filter((s) => toMinutes(s.time) >= minutes + 10);

  const nextUpcoming = upcomingToday[0];
  if (nextUpcoming) {
    const nextId = nextUpcoming.id;
    return BREAK_SLOTS.map((s) => ({
      ...s,
      isToday: toMinutes(s.time) >= minutes + 10,
      isNext: s.id === nextId,
    }));
  }

  return BREAK_SLOTS.map((s, idx) => ({
    ...s,
    isToday: false,
    isNext: idx === 0,
  }));
}

export interface NextBreakCountdown {
  slot: BreakSlot;
  minutesUntil: number;
  isNowBreak: boolean;
  isTomorrow: boolean;
}

export function getNextBreakCountdown(
  now: Date = new Date()
): NextBreakCountdown {
  const { minutes } = getLocalClock(now);
  for (const slot of BREAK_SLOTS) {
    const slotMin = toMinutes(slot.time);
    if (minutes >= slotMin && minutes < slotMin + 10) {
      return {
        slot,
        minutesUntil: 0,
        isNowBreak: true,
        isTomorrow: false,
      };
    }
  }

  const upcoming = BREAK_SLOTS.find((slot) => toMinutes(slot.time) > minutes);
  if (upcoming) {
    return {
      slot: upcoming,
      minutesUntil: toMinutes(upcoming.time) - minutes,
      isNowBreak: false,
      isTomorrow: false,
    };
  }

  const first = BREAK_SLOTS[0]!;
  return {
    slot: first,
    minutesUntil: 24 * 60 - minutes + toMinutes(first.time),
    isNowBreak: false,
    isTomorrow: true,
  };
}


