export type CampusBuildingId = "main" | "technopark" | "lab" | "maritime" | "dorm";

export type ClassroomDropoffMode =
  | "silent_door"
  | "hallway_break"
  | "call_outside"
  | "desk_reception";

export interface ClassroomDeliveryInput {
  buildingId: CampusBuildingId;
  floor: number;
  room: string;
  dropoffMode?: ClassroomDropoffMode;
}

export interface ClassroomDeliveryInfo {
  buildingId: CampusBuildingId;
  buildingName: string;
  floor: number;
  room: string;
  dropoffMode: ClassroomDropoffMode;
  handoffCode: string;
  walkMinutes: number;
  runnerId?: string;
  runnerName?: string;
  deliveredMode?: "pin" | "silent_door";
}

export interface CampusBuilding {
  id: CampusBuildingId;
  name: string;
  shortName: string;
  floors: number[];
  deliveryFee: number;
  walkBaseMinutes: number;
  quickRoomsByFloor: Record<number, string[]>;
}

export interface CampusRunner {
  id: string;
  name: string;
  phone: string;
  rating: number;
}

export interface ClassroomRouteStep {
  id: string;
  label: string;
  detail: string;
  labelKey?: string;
  labelVars?: Record<string, string | number>;
  detailKey?: string;
  detailVars?: Record<string, string | number>;
}

export const CAMPUS_BUILDINGS: ReadonlyArray<CampusBuilding> = [
  {
    id: "main",
    name: "Бас корпус",
    shortName: "Бас корпус",
    floors: [1, 2, 3, 4, 5],
    deliveryFee: 150,
    walkBaseMinutes: 3,
    quickRoomsByFloor: {
      1: ["101", "105", "108 (Кітапхана)", "114"],
      2: ["204 (IT-зертхана)", "210", "215", "222"],
      3: ["305", "310", "314 (Дәріс залы)", "318"],
      4: ["402", "405 (Акт залы)", "412", "420"],
      5: ["501", "508", "512 (Комп. класс)", "518"],
    },
  },
  {
    id: "technopark",
    name: "Технопарк корпусы",
    shortName: "Технопарк",
    floors: [1, 2, 3],
    deliveryFee: 250,
    walkBaseMinutes: 6,
    quickRoomsByFloor: {
      1: ["Т-101 (Коворкинг)", "Т-104", "Т-108"],
      2: ["Т-201 (IT-Hub)", "Т-205", "Т-210"],
      3: ["Т-302", "Т-306 (Стартап залы)"],
    },
  },
  {
    id: "lab",
    name: "Зертханалық корпус",
    shortName: "Зертханалық",
    floors: [1, 2, 3, 4],
    deliveryFee: 250,
    walkBaseMinutes: 6,
    quickRoomsByFloor: {
      1: ["З-102 (Мұнай-газ)", "З-106", "З-110"],
      2: ["З-201", "З-208 (Физика)", "З-214"],
      3: ["З-303", "З-309 (Химия)"],
      4: ["З-401", "З-405"],
    },
  },
  {
    id: "maritime",
    name: "Теңіз академиясы",
    shortName: "Теңіз акад.",
    floors: [1, 2, 3],
    deliveryFee: 300,
    walkBaseMinutes: 8,
    quickRoomsByFloor: {
      1: ["МА-102", "МА-105 (Тренажёр)"],
      2: ["МА-201", "МА-206", "МА-212"],
      3: ["МА-301", "МА-304"],
    },
  },
  {
    id: "dorm",
    name: "Студенттер үйі",
    shortName: "Студ. үйі",
    floors: [1, 2, 3, 4, 5],
    deliveryFee: 300,
    walkBaseMinutes: 9,
    quickRoomsByFloor: {
      1: ["Холл / Ресепшн", "Оқу бөлмесі"],
      2: ["204", "212", "218"],
      3: ["305", "308", "315"],
      4: ["404", "412", "419"],
      5: ["506", "512", "516"],
    },
  },
];

export const CLASSROOM_DROPOFF_OPTIONS: ReadonlyArray<{
  id: ClassroomDropoffMode;
  label: string;
  hint: string;
}> = [
  {
    id: "silent_door",
    label: "Есік алдына үнсіз қою",
    hint: "Сабаққа кедергісіз",
  },
  {
    id: "hallway_break",
    label: "Үзілісте дәлізде тапсыру",
    hint: "Үзілісте шығып аламын",
  },
  {
    id: "call_outside",
    label: "Есік алдына келгенде хабарласу",
    hint: "Қоңырау / Telegram арқылы",
  },
  {
    id: "desk_reception",
    label: "Қабат кезекшісіне қалдыру",
    hint: "Кезекші / деканат үстеліне",
  },
];

export const CAMPUS_RUNNERS: ReadonlyArray<CampusRunner> = [
  {
    id: "runner-1",
    name: "Нұрлан · ИС-23",
    phone: "+7 701 412 08 19",
    rating: 4.9,
  },
  {
    id: "runner-2",
    name: "Айдана · CS-22",
    phone: "+7 707 823 15 40",
    rating: 5.0,
  },
  {
    id: "runner-3",
    name: "Данияр · SE-24",
    phone: "+7 705 631 92 07",
    rating: 4.8,
  },
];

const VALID_DROPOFF_MODES: ReadonlySet<ClassroomDropoffMode> = new Set([
  "silent_door",
  "hallway_break",
  "call_outside",
  "desk_reception",
]);

export function getBuildingById(
  id: string | undefined | null
): CampusBuilding | undefined {
  if (!id) return undefined;
  return CAMPUS_BUILDINGS.find((b) => b.id === id);
}

export function getDropoffOption(
  mode: ClassroomDropoffMode | undefined
): { id: ClassroomDropoffMode; label: string; hint: string } {
  return (
    CLASSROOM_DROPOFF_OPTIONS.find((opt) => opt.id === mode) ??
    CLASSROOM_DROPOFF_OPTIONS[0]!
  );
}

export function getClassroomWalkMinutes(
  buildingId: CampusBuildingId,
  floor: number
): number {
  const building = getBuildingById(buildingId) ?? CAMPUS_BUILDINGS[0]!;
  const safeFloor = Number.isFinite(floor) ? floor : building.floors[0] ?? 1;
  const referenceFloor = buildingId === "main" ? 2 : 1;
  return Math.round(
    building.walkBaseMinutes + Math.abs(safeFloor - referenceFloor) * 1.5
  );
}

export function getClassroomDeliveryFee(
  buildingId: CampusBuildingId | undefined,
  subtotal: number,
  freeThreshold = 3000,
  defaultFee = 300
): number {
  if (subtotal >= freeThreshold) return 0;
  const building = getBuildingById(buildingId);
  return building ? building.deliveryFee : defaultFee;
}

export function estimateClassroomDeliveryMinutes(
  buildingId: CampusBuildingId,
  floor: number,
  maxPrepMinutes = 4
): number {
  const prep = Number.isFinite(maxPrepMinutes) ? Math.max(4, maxPrepMinutes) : 4;
  return Math.max(5, Math.round(prep + getClassroomWalkMinutes(buildingId, floor)));
}

export function formatClassroomAddress(
  buildingId: CampusBuildingId,
  floor: number,
  room: string
): string {
  const building = getBuildingById(buildingId) ?? CAMPUS_BUILDINGS[0]!;
  const cleanRoom = room.trim().replace(/\s+/g, " ");
  if (!cleanRoom) {
    return `${building.name}, ${floor}-қабат`;
  }
  const hasSuffix =
    /ауд|зал|холл|бөлме|ресепшн|каб|деканат|\(/i.test(cleanRoom);
  const formattedRoom = hasSuffix ? cleanRoom : `${cleanRoom}-аудитория`;
  return `${building.name}, ${floor}-қабат, ${formattedRoom}`;
}

export function parseAddressToClassroom(address: string): {
  buildingId: CampusBuildingId;
  floor: number;
  room: string;
} {
  const raw = address.trim();
  const lower = raw.toLowerCase();

  let buildingId: CampusBuildingId = "main";
  if (/технопарк|technopark|(?:^|[\s,·.])(?:т|t)-\d+/i.test(lower)) {
    buildingId = "technopark";
  } else if (/зертхана|лаборат|(?:^|[\s,·.])з-\d+/i.test(lower)) {
    buildingId = "lab";
  } else if (/теңіз|морск|академ|(?:^|[\s,·.])ма-\d+/i.test(lower)) {
    buildingId = "maritime";
  } else if (/студенттер үйі|общежит|жатақхана|студ\.?\s*үйі/i.test(lower)) {
    buildingId = "dorm";
  }

  const building = getBuildingById(buildingId) ?? CAMPUS_BUILDINGS[0]!;
  const maxFloor = building.floors[building.floors.length - 1] ?? 5;

  let room = "";
  const roomPrefixMatch =
    /(?:^|[\s,·.])((?:Т|З|МА)-\d{3}(?:\s*\([^)]+\))?)/i.exec(raw);
  if (roomPrefixMatch?.[1]) {
    room = roomPrefixMatch[1].trim();
  } else {
    const numMatch = /(\d{3})(?:\s*[-–]?\s*(?:ауд|каб|бөлме)[а-яәіңғүұқөһ]*)?/i.exec(
      raw
    );
    if (numMatch?.[1]) {
      room = numMatch[1];
    } else if (/холл|ресепшн/i.test(lower)) {
      room = "Холл / Ресепшн";
    } else if (/оқу бөлмесі/i.test(lower)) {
      room = "Оқу бөлмесі";
    }
  }

  let floor: number | undefined;
  const floorMatch = /(\d)\s*[-–]?\s*(?:қабат|этаж)/i.exec(raw);
  if (floorMatch?.[1]) {
    const parsed = Number(floorMatch[1]);
    if (building.floors.includes(parsed)) {
      floor = parsed;
    }
  }

  if (floor === undefined && room) {
    const firstDigitMatch = /(\d)\d{2}/.exec(room);
    if (firstDigitMatch?.[1]) {
      const parsed = Number(firstDigitMatch[1]);
      if (parsed >= 1 && parsed <= maxFloor && building.floors.includes(parsed)) {
        floor = parsed;
      }
    }
  }

  if (floor === undefined) {
    floor = building.floors.includes(3) ? 3 : building.floors[0] ?? 1;
  }

  if (!room) {
    const quick = building.quickRoomsByFloor[floor] ?? [];
    room = buildingId === "main" && floor === 3 ? "314" : (quick[0] ?? "314");
  }

  return { buildingId, floor, room };
}

export function validateClassroomDeliveryInput(
  raw: unknown
):
  | { ok: true; value: Omit<ClassroomDeliveryInfo, "handoffCode"> }
  | { ok: false; error: string } {
  if (!raw || typeof raw !== "object") {
    return { ok: false, error: "Корпус пен аудитория деректері қате." };
  }
  const obj = raw as Record<string, unknown>;
  const buildingId =
    typeof obj.buildingId === "string"
      ? (obj.buildingId.trim() as CampusBuildingId)
      : undefined;
  const building = getBuildingById(buildingId);
  if (!building) {
    return { ok: false, error: "Таңдалған корпус табылмады." };
  }

  const floorNum = Number(obj.floor);
  if (!Number.isInteger(floorNum) || !building.floors.includes(floorNum)) {
    return {
      ok: false,
      error: `${building.name} корпусында ${building.floors[0]}–${building.floors[building.floors.length - 1]} қабатты таңдаңыз.`,
    };
  }

  const roomRaw = typeof obj.room === "string" ? obj.room.trim() : "";
  if (roomRaw.length < 1 || roomRaw.length > 60) {
    return {
      ok: false,
      error: "Аудитория немесе кабинет нөмірін енгізіңіз.",
    };
  }

  const rawDropoff =
    typeof obj.dropoffMode === "string"
      ? (obj.dropoffMode.trim() as ClassroomDropoffMode)
      : "silent_door";
  const dropoffMode: ClassroomDropoffMode = VALID_DROPOFF_MODES.has(rawDropoff)
    ? rawDropoff
    : "silent_door";

  return {
    ok: true,
    value: {
      buildingId: building.id,
      buildingName: building.name,
      floor: floorNum,
      room: roomRaw.replace(/\s+/g, " "),
      dropoffMode,
      walkMinutes: getClassroomWalkMinutes(building.id, floorNum),
    },
  };
}

export function generateHandoffCode(): string {
  return String(1000 + Math.floor(Math.random() * 9000));
}

export function getClassroomRouteSteps(
  info: ClassroomDeliveryInfo
): ClassroomRouteStep[] {
  const building = getBuildingById(info.buildingId);
  const bName = info.buildingName || building?.name || "Бас корпус";
  const dropoff = getDropoffOption(info.dropoffMode);
  return [
    {
      id: "kitchen",
      label: "2-қабат буфет",
      detail: "CANTEEN · URBO · YoGood · WeDrink",
    },
    {
      id: "corridor",
      label:
        info.buildingId === "main"
          ? "Лифт / Баспалдақ"
          : "Кампус жаяу жолы",
      detail:
        info.buildingId === "main"
          ? "Бас корпус ішімен"
          : `Бас корпустан ${bName}`,
      ...(info.buildingId !== "main"
        ? {
            detailKey: "Бас корпустан {building}",
            detailVars: { building: bName },
          }
        : {}),
    },
    {
      id: "floor",
      label: `${bName} · ${info.floor}-қабат`,
      labelKey: "{building} · {n}-қабат",
      labelVars: { building: bName, n: info.floor },
      detail: `~${info.walkMinutes} мин жаяу`,
      detailKey: "~{min} мин жаяу",
      detailVars: { min: info.walkMinutes },
    },
    {
      id: "room",
      label: info.room,
      detail: dropoff.label,
    },
  ];
}
