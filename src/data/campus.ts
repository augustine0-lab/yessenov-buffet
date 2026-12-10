import { OPENING_HOURS, getOpenStatus } from "./hours.ts";
import type { DayHours, OpenStatus } from "./hours.ts";

export interface CampusLocation {
  id: string;
  name: string;
  floor: string;
  building: string;
  description: string;
  priceRange: string;
  schedule: ReadonlyArray<DayHours>;
  scheduleSummary: string;
  tags: string[];
  highlights: string[];
  halal: boolean;
  onlineOrder: boolean;
  walkMinutes: number;
}

export interface CampusLocationWithStatus extends CampusLocation {
  openStatus: OpenStatus;
}

export const CAMPUS_LOCATIONS: ReadonlyArray<CampusLocation> = [
  {
    id: "main-canteen",
    name: "Бас асхана",
    floor: "1-қабат",
    building: "Бас корпус",
    description:
      "Студенттер мен оқытушыларға арналған кең халал асхана: күнделікті ыстық бірінші және екінші тағамдар, салаттар және кешенді түскі ас.",
    priceRange: "900–1 500 ₸",
    schedule: [
      { day: 1, open: "08:00", close: "20:00" },
      { day: 2, open: "08:00", close: "20:00" },
      { day: 3, open: "08:00", close: "20:00" },
      { day: 4, open: "08:00", close: "20:00" },
      { day: 5, open: "08:00", close: "20:00" },
      { day: 6, open: "08:00", close: "20:00" },
      { day: 0, open: null, close: null },
    ],
    scheduleSummary: "Дс–Сб 08:00–20:00 · Жс демалыс",
    tags: ["Халал", "Ыстық тағамдар", "Кешенді түскі ас"],
    highlights: ["Палау & Бешбармақ", "Кеспе көже & Борщ", "Тауық филесі"],
    halal: true,
    onlineOrder: false,
    walkMinutes: 2,
  },
  {
    id: "floor2-buffet",
    name: "Кампус кафесі №1 · CANTEEN · URBO · YoGood",
    floor: "2-қабат",
    building: "Бас корпус · Атриум",
    description:
      "Онлайн предзаказ, 3D үстел брондау және мерзім бақылауы бар 2-қабат кеңістігі: жаңа піскен самса, круассан, URBO кофе, YoGood балмұздақ пен йогурт.",
    priceRange: "250–2 490 ₸",
    schedule: OPENING_HOURS,
    scheduleSummary: "Дс–Жм 08:30–19:00 · Сб 09:00–15:00",
    tags: ["Онлайн тапсырыс", "3D орын брондау", "2 микротолқын"],
    highlights: ["Сиыр етімен самса", "URBO Капучино", "YoGood табиғи йогурты"],
    halal: true,
    onlineOrder: true,
    walkMinutes: 0,
  },
  {
    id: "wedrink",
    name: "WeDrink",
    floor: "3-қабат / холл",
    building: "Бас корпус",
    description:
      "Қолтаңбалы жеміс шайлары, тапиокамен сүтті сусындар, салқын лимонадтар және вафли рожоктағы жұмсақ балмұздақ бұрышы.",
    priceRange: "400–1 200 ₸",
    schedule: [
      { day: 1, open: "09:00", close: "18:00" },
      { day: 2, open: "09:00", close: "18:00" },
      { day: 3, open: "09:00", close: "18:00" },
      { day: 4, open: "09:00", close: "18:00" },
      { day: 5, open: "09:00", close: "18:00" },
      { day: 6, open: "09:00", close: "18:00" },
      { day: 0, open: null, close: null },
    ],
    scheduleSummary: "Дс–Сб 09:00–18:00 · Жс демалыс",
    tags: ["Bubble tea", "Жеміс шайлары", "Балмұздақ"],
    highlights: ["Тон Тон сүтті босс", "Сандэ про макс", "Супер жеміс шайы"],
    halal: true,
    onlineOrder: true,
    walkMinutes: 2,
  },
  {
    id: "airakty",
    name: "«Айрақты» кафесі",
    floor: "1-қабат / терраса",
    building: "Кампус саябағы",
    description:
      "Демалыс күндері де ашық саябақ кафесі: авторлық кофе, жаңа десерттер, жеңіл тіскебасарлар және кездесулерге ыңғайлы жазғы терраса.",
    priceRange: "1 000–1 800 ₸",
    schedule: [
      { day: 1, open: "10:00", close: "20:00" },
      { day: 2, open: "10:00", close: "20:00" },
      { day: 3, open: "10:00", close: "20:00" },
      { day: 4, open: "10:00", close: "20:00" },
      { day: 5, open: "10:00", close: "20:00" },
      { day: 6, open: "10:00", close: "20:00" },
      { day: 0, open: "10:00", close: "20:00" },
    ],
    scheduleSummary: "Күн сайын 10:00–20:00",
    tags: ["Күн сайын ашық", "Саябақ террасасы", "Десерттер"],
    highlights: ["Чизкейк & Медовик", "Айс Раф кофе", "Клаб сэндвич"],
    halal: true,
    onlineOrder: false,
    walkMinutes: 4,
  },
  {
    id: "technopark",
    name: "Технопарк кафесі",
    floor: "1-қабат",
    building: "Технопарк ғимараты",
    description:
      "IT-зертханалар мен жобалық командаларға жақын жылдам кофе-пойнт: эспрессо-бар, снэктер, Wi-Fi және ноутбукпен отыру аймағы.",
    priceRange: "800–1 400 ₸",
    schedule: [
      { day: 1, open: "09:00", close: "19:00" },
      { day: 2, open: "09:00", close: "19:00" },
      { day: 3, open: "09:00", close: "19:00" },
      { day: 4, open: "09:00", close: "19:00" },
      { day: 5, open: "09:00", close: "19:00" },
      { day: 6, open: null, close: null },
      { day: 0, open: null, close: null },
    ],
    scheduleSummary: "Дс–Жм 09:00–19:00 · Сб–Жс демалыс",
    tags: ["Wi-Fi & Коворкинг", "Фильтр кофе", "Жылдам снэк"],
    highlights: ["Double Американо", "Тауық панини", "Энергия батончигі"],
    halal: false,
    onlineOrder: false,
    walkMinutes: 5,
  },
];

export function getCampusLocationsWithStatus(
  now: Date = new Date()
): CampusLocationWithStatus[] {
  return CAMPUS_LOCATIONS.map((loc) => ({
    ...loc,
    openStatus: getOpenStatus(now, loc.schedule),
  }));
}
