import { getBuildingById } from "../data/classrooms.ts";
import type {
  CampusBuildingId,
  ClassroomDropoffMode,
} from "../data/classrooms.ts";
import { getDefaultMenuOption, getEffectiveDishPrice } from "../data/menu.ts";
import type { MenuItem, MenuOption } from "../data/menu.ts";

export interface VoiceDemoPhrase {
  id: string;
  label: string;
  lang: "kk-KZ" | "ru-RU";
  transcript: string;
}

export interface VoiceMatchedItem {
  dish: MenuItem;
  quantity: number;
  option?: MenuOption;
  matchedText: string;
  unitPrice: number;
}

export interface VoiceClassroomMatch {
  buildingId: CampusBuildingId;
  floor: number;
  room: string;
  dropoffMode: ClassroomDropoffMode;
}

export interface VoiceParseResult {
  transcript: string;
  items: VoiceMatchedItem[];
  classroom: VoiceClassroomMatch | null;
  totalPrice: number;
}

export const VOICE_DEMO_PHRASES: ReadonlyArray<VoiceDemoPhrase> = [
  {
    id: "kk_samsa_latte",
    label: "2 самса + айс латте (314 ауд.)",
    lang: "kk-KZ",
    transcript: "Екі самса мен бір айс латте 314 аудиторияға үнсіз",
  },
  {
    id: "kk_boba_tech",
    label: "Боба шай (Технопарк Т-201)",
    lang: "kk-KZ",
    transcript: "Бір боба сүтті шай технопарк Т-201",
  },
  {
    id: "kk_yogood_mango",
    label: "Манго йогурт + круассан",
    lang: "kk-KZ",
    transcript: "Бір манго йогурт және бір круассан 108 аудиторияға",
  },
  {
    id: "ru_croissant_cap",
    label: "2 круассана + большой капучино",
    lang: "ru-RU",
    transcript: "Два круассана и капучино большой в 204 аудиторию",
  },
];

const B_START = "(?:^|[\\s,.;:!?()«»\"+])";
const B_END = "(?=$|[\\s,.;:!?()«»\"+\\-])";

const QTY_WORDS: ReadonlyArray<[RegExp, number]> = [
  [new RegExp(`${B_START}(бір|біреу|один|одна|одну|one|1)${B_END}`, "i"), 1],
  [new RegExp(`${B_START}(екі|екеу|два|две|two|2)${B_END}`, "i"), 2],
  [new RegExp(`${B_START}(үш|үшеу|три|three|3)${B_END}`, "i"), 3],
  [new RegExp(`${B_START}(төрт|төртеу|четыре|four|4)${B_END}`, "i"), 4],
  [new RegExp(`${B_START}(бес|бесеу|пять|five|5)${B_END}`, "i"), 5],
];

interface AliasRule {
  pattern: RegExp;
  dishTest: RegExp;
  venueHint?: MenuItem["venue"];
}

const DISH_ALIASES: ReadonlyArray<AliasRule> = [
  {
    pattern: /айс[\s-]?латте|мұзды\s*латте|ice\s*latte|айслатте/i,
    dishTest: /айс\s*латте|ice\s*latte/i,
    venueHint: "URBO coffee",
  },
  {
    pattern: /самса|самс[ыу]|samsa/i,
    dishTest: /самса/i,
    venueHint: "CANTEEN",
  },
  {
    pattern: /круассан|croissant/i,
    dishTest: /круассан/i,
    venueHint: "CANTEEN",
  },
  {
    pattern: /сэндвич|сендвич|sandwich/i,
    dishTest: /сэндвич/i,
    venueHint: "CANTEEN",
  },
  {
    pattern: /бургер|burger/i,
    dishTest: /бургер/i,
    venueHint: "CANTEEN",
  },
  {
    pattern: /пицц|pizza/i,
    dishTest: /пицц/i,
    venueHint: "CANTEEN",
  },
  {
    pattern: /хот[\s-]?дог|сосиска/i,
    dishTest: /хот-дог|сосиска/i,
    venueHint: "CANTEEN",
  },
  {
    pattern: /пирожок|пирожки|бәліш/i,
    dishTest: /пирожк|бәліш/i,
    venueHint: "CANTEEN",
  },
  {
    pattern: /капучино|капуччино|cappuccino/i,
    dishTest: /капучино/i,
    venueHint: "URBO coffee",
  },
  {
    pattern: /американо|americano/i,
    dishTest: /американо/i,
    venueHint: "URBO coffee",
  },
  {
    pattern: /эспрессо|espresso/i,
    dishTest: /эспрессо/i,
    venueHint: "URBO coffee",
  },
  {
    pattern: /латте|latte/i,
    dishTest: /латте/i,
    venueHint: "URBO coffee",
  },
  {
    pattern: /раф|raf/i,
    dishTest: /раф/i,
  },
  {
    pattern: /матча|matcha/i,
    dishTest: /матча/i,
  },
  {
    pattern: /боба|тапиок|boba|bubble/i,
    dishTest: /боба|тапиок|қара қант|ірімшік көбікті/i,
    venueHint: "WeDrink",
  },
  {
    pattern: /сүтті\s*шай|молочн\w*\s*чай|milk\s*tea/i,
    dishTest: /сүтті шай|milk tea/i,
    venueHint: "WeDrink",
  },
  {
    pattern: /манго\s*йогурт|йогурт\s*манго/i,
    dishTest: /манго/i,
    venueHint: "YoGood",
  },
  {
    pattern: /құлпынай|клубнич|клубник|strawberr/i,
    dishTest: /құлпынай|клубник|strawberr/i,
  },
  {
    pattern: /манго|mango/i,
    dishTest: /манго/i,
  },
  {
    pattern: /йогурт|yogurt|yogood/i,
    dishTest: /йогурт/i,
    venueHint: "YoGood",
  },
  {
    pattern: /балмұздақ|морожен|сандей|сандэ|sundae|ice\s*cream/i,
    dishTest: /балмұздақ|сандей|сандэ/i,
  },
  {
    pattern: /смузи|smoothie/i,
    dishTest: /смузи/i,
  },
  {
    pattern: /фреш|fresh/i,
    dishTest: /фреш/i,
  },
  {
    pattern: /милкшейк|шейк|milkshake/i,
    dishTest: /милкшейк|шейк/i,
  },
  {
    pattern: /шай|чай|tea/i,
    dishTest: /шай|чай/i,
  },
  {
    pattern: /кофе|coffee/i,
    dishTest: /кофе|американо|капучино|латте/i,
    venueHint: "URBO coffee",
  },
];

function extractClassroom(text: string): {
  classroom: VoiceClassroomMatch | null;
  cleaned: string;
} {
  let cleaned = text;
  const lower = text.toLowerCase();

  let buildingId: CampusBuildingId | null = null;
  if (/технопарк|technopark/i.test(lower)) buildingId = "technopark";
  else if (/зертхана|лаборатор|lab/i.test(lower)) buildingId = "lab";
  else if (/теңіз|морск|maritime/i.test(lower)) buildingId = "maritime";
  else if (/студенттер\s*үйі|общежит|жатақхана|dorm/i.test(lower))
    buildingId = "dorm";
  else if (/бас\s*корпус|главн\w*\s*корпус/i.test(lower)) buildingId = "main";

  const isSilent = /үнсіз|тихо|бесшум|дәріс|лекци/i.test(lower);
  const isHallway = /үзіліс|коридор|дәліз/i.test(lower);

  let room = "";
  const prefixed = text.match(/(?:^|[\s,.;:!?()])([ТтЗз]|МА|ма|Ма)[\s-]?(\d{3})(?=$|[\s,.;:!?()\-])/);
  if (prefixed) {
    const rawPrefix = prefixed[1]!.toUpperCase();
    const num = prefixed[2]!;
    if (rawPrefix === "Т") {
      buildingId = buildingId ?? "technopark";
      room = `Т-${num}`;
    } else if (rawPrefix === "З") {
      buildingId = buildingId ?? "lab";
      room = `З-${num}`;
    } else {
      buildingId = buildingId ?? "maritime";
      room = `МА-${num}`;
    }
    cleaned = cleaned.replace(prefixed[0], " ");
  } else {
    const roomMatch = text.match(/\b(\d{3})\b/);
    if (
      roomMatch &&
      (/(?:аудитор|кабинет|бөлме|комнат|(?:^|\s)в\s+\d{3}|\d{3}[\s-]?ға|\d{3}[\s-]?ге)/i.test(lower) ||
        buildingId !== null)
    ) {
      room = roomMatch[1]!;
      cleaned = cleaned.replace(roomMatch[0], " ");
    }
  }

  if (!room && !buildingId) {
    return { classroom: null, cleaned };
  }

  const finalBuilding: CampusBuildingId = buildingId ?? "main";
  const building = getBuildingById(finalBuilding);
  const validFloors = building?.floors ?? [1, 2, 3, 4, 5];
  const digitsMatch = room.match(/(\d)/);
  const inferredFloor = digitsMatch ? Number(digitsMatch[1]) : 1;
  const floor = Math.max(
    validFloors[0] ?? 1,
    Math.min(validFloors[validFloors.length - 1] ?? 5, inferredFloor || 1)
  );

  // Strip delivery filler words so they don't confuse dish matching
  cleaned = cleaned
    .replace(
      /(технопарк[a-zа-яәғқңөұүһіё]*|зертхана[a-zа-яәғқңөұүһіё]*|лаборатор[a-zа-яәғқңөұүһіё]*|теңіз\s*академи[a-zа-яәғқңөұүһіё]*|общежит[a-zа-яәғқңөұүһіё]*|жатақхана[a-zа-яәғқңөұүһіё]*|бас\s*корпус[a-zа-яәғқңөұүһіё]*|аудитор[a-zа-яәғқңөұүһіё]*|кабинет[a-zа-яәғқңөұүһіё]*|үнсіз|тихо|бесшумн[a-zа-яәғқңөұүһіё]*|жеткізу[a-zа-яәғқңөұүһіё]*|достав[a-zа-яәғқңөұүһіё]*|арналған|(?:^|\s)в(?=$|\s))/gi,
      " "
    )
    .replace(/\s+/g, " ")
    .trim();

  return {
    classroom: {
      buildingId: finalBuilding,
      floor,
      room: room || "101",
      dropoffMode: isSilent ? "silent_door" : isHallway ? "hallway_break" : "silent_door",
    },
    cleaned,
  };
}

function detectQuantity(segment: string): number {
  for (const [regex, value] of QTY_WORDS) {
    if (regex.test(segment)) return value;
  }
  const digit = segment.match(/\b(\d{1,2})\b/);
  if (digit) {
    const num = Number(digit[1]);
    if (Number.isFinite(num) && num >= 1 && num <= 10) return num;
  }
  return 1;
}

function detectOption(segment: string, dish: MenuItem): MenuOption | undefined {
  if (!dish.options || dish.options.length === 0) return undefined;
  if (/үлкен|больш|large|\bl\b|500/i.test(segment)) {
    return (
      dish.options.find((o) => /l|500|450|400|үлкен|больш/i.test(o.label)) ??
      dish.options[dish.options.length - 1]
    );
  }
  if (/кіші|маленьк|small|\bs\b|250|200/i.test(segment)) {
    return (
      dish.options.find((o) => /s|250|200|кіші|мал/i.test(o.label)) ??
      dish.options[0]
    );
  }
  if (/орташа|средн|medium|\bm\b|350|300/i.test(segment)) {
    return (
      dish.options.find((o) => /m|350|300|орташа|средн/i.test(o.label)) ??
      getDefaultMenuOption(dish)
    );
  }
  return getDefaultMenuOption(dish);
}

function matchDishInSegment(
  segment: string,
  pool: ReadonlyArray<MenuItem>
): MenuItem | null {
  const clean = segment.trim();
  if (clean.length < 2) return null;

  for (const rule of DISH_ALIASES) {
    if (!rule.pattern.test(clean)) continue;
    const candidates = pool.filter((item) =>
      rule.dishTest.test(`${item.name} ${item.category}`)
    );
    if (candidates.length === 0) continue;
    if (rule.venueHint) {
      const preferred = candidates.find((item) => item.venue === rule.venueHint);
      if (preferred) return preferred;
    }
    return candidates[0]!;
  }

  // Fallback token overlap against dish names & visual keywords
  const tokens = clean
    .toLowerCase()
    .split(/[^a-zа-яәғқңөұүһіё0-9]+/i)
    .filter((tok) => tok.length >= 3);
  if (tokens.length === 0) return null;

  let best: MenuItem | null = null;
  let bestScore = 0;
  for (const dish of pool) {
    const haystack = `${dish.name} ${dish.category} ${dish.venue} ${dish.visualKeywords.join(" ")}`.toLowerCase();
    let score = 0;
    for (const tok of tokens) {
      if (haystack.includes(tok)) score += tok.length;
    }
    if (score > bestScore && score >= 4) {
      bestScore = score;
      best = dish;
    }
  }
  return best;
}

export function parseVoiceOrder(
  transcript: string,
  menuItems: ReadonlyArray<MenuItem>
): VoiceParseResult {
  const trimmed = transcript.trim();
  if (!trimmed) {
    return { transcript: "", items: [], classroom: null, totalPrice: 0 };
  }

  const available = menuItems.filter((d) => d.available !== false);
  const pool = available.length > 0 ? available : menuItems;

  const { classroom, cleaned } = extractClassroom(trimmed);
  const segments = cleaned
    .split(/(?:,|\+|\s+(?:және|мен|бен|пен|и|плюс)\s+)/i)
    .map((s) => s.trim())
    .filter((s) => s.length >= 2);

  const merged = new Map<string, VoiceMatchedItem>();
  for (const seg of segments) {
    const dish = matchDishInSegment(seg, pool);
    if (!dish) continue;
    const qty = detectQuantity(seg);
    const option = detectOption(seg, dish);
    const key = option ? `${dish.id}::${option.label}` : dish.id;
    const { price } = getEffectiveDishPrice(dish, Date.now(), option?.price);
    const existing = merged.get(key);
    if (existing) {
      existing.quantity = Math.min(10, existing.quantity + qty);
    } else {
      merged.set(key, {
        dish,
        quantity: qty,
        ...(option ? { option } : {}),
        matchedText: seg,
        unitPrice: price,
      });
    }
  }

  const items = Array.from(merged.values());
  const totalPrice = items.reduce(
    (sum, item) => sum + item.unitPrice * item.quantity,
    0
  );

  return { transcript: trimmed, items, classroom, totalPrice };
}
