import { MENU_ITEMS } from "../data/menu.ts";
import type { MenuItem } from "../data/menu.ts";

export interface FortuneResult {
  message: string;
  luckyPromoCode: "LUCKY5";
  luckyDishId: string;
  luckyNumber: number;
}

export const FORTUNE_MESSAGES: ReadonlyArray<string> = [
  "Бүгін емтиханда ең жақсы билет дәл саған түседі!",
  "Келесі үзілісте кезек болмайды — сәттілік сен жақта!",
  "Топтық жобада сенің идеяң үздік деп танылады ✨",
  "Асханадағы соңғы ыстық круассан сені күтіп тұр!",
  "Каспий теңізінің желі бүгін жақсы жаңалық әкеледі.",
  "Кофе + самса = кез келген зертханалық жұмыс 100/100!",
  "Бүгін лифт бірінші қабатта дәл сен келгенде ашылады.",
  "Оқытушы бүгін өте мейірімді көңіл-күйде болады!",
  "Дәрістен кейін достарыңмен күтпеген керемет кездесу бар.",
  "Сенің авторлық сусын рецептің кампус хитіне айналады!",
  "Келесі аптада стипендия мен энергия қоры толық болады!",
  "Технопарк пен Бас корпус арасындағы ең бақытты студент — сенсің!",
];

function hashSeed(seed: string): number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function pickFortuneForSeed(
  seed: string,
  menuItems: ReadonlyArray<MenuItem> = MENU_ITEMS
): FortuneResult {
  const hash = hashSeed(seed || "yessenov");
  const msgIdx = hash % FORTUNE_MESSAGES.length;
  const available = menuItems.filter(
    (m) =>
      m.available !== false &&
      (m.isMadeToOrder || typeof m.stockCount !== "number" || m.stockCount > 0)
  );
  const pool = available.length > 0 ? available : MENU_ITEMS;
  const dish = pool[(hash >> 4) % pool.length] ?? MENU_ITEMS[0]!;

  return {
    message: FORTUNE_MESSAGES[msgIdx] ?? FORTUNE_MESSAGES[0]!,
    luckyPromoCode: "LUCKY5",
    luckyDishId: dish.id,
    luckyNumber: (hash % 89) + 10,
  };
}
