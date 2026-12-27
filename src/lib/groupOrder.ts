import {
  CAMPUS_BUILDINGS,
  formatClassroomAddress,
  getClassroomDeliveryFee,
  parseAddressToClassroom,
} from "../data/classrooms.ts";
import type { CampusBuildingId } from "../data/classrooms.ts";
import {
  FREE_DELIVERY_THRESHOLD,
  getDefaultMenuOption,
  getEffectiveDishPrice,
} from "../data/menu.ts";
import type { MenuItem, MenuOption } from "../data/menu.ts";
import type { StorageLike } from "./studentProfile.ts";

export const GROUP_ORDER_STORAGE_KEY = "yu-group-order-v1";

export interface GroupOrderItem {
  id: string;
  memberName: string;
  dishId: string;
  dishName: string;
  venue: MenuItem["venue"];
  optionLabel?: string;
  unitPrice: number;
  quantity: number;
}

export interface GroupOrderRoom {
  roomCode: string;
  title: string;
  buildingId: CampusBuildingId;
  floor: number;
  room: string;
  items: GroupOrderItem[];
  updatedAt: string;
}

export interface GroupMemberSplit {
  memberName: string;
  itemsCount: number;
  itemsSubtotal: number;
  deliveryShare: number;
  totalToPay: number;
  items: GroupOrderItem[];
}

export interface GroupOrderSummary {
  itemsSubtotal: number;
  deliveryFee: number;
  grandTotal: number;
  remainingForFreeDelivery: number;
  freeDeliveryProgressPercent: number;
  freeDeliveryUnlocked: boolean;
  totalItemCount: number;
  memberCount: number;
  splits: GroupMemberSplit[];
}

export function generateRoomCode(rng: () => number = Math.random): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let suffix = "";
  for (let i = 0; i < 4; i++) {
    suffix += chars[Math.floor(rng() * chars.length)] ?? "X";
  }
  return `YU-${suffix}`;
}

export function createInitialGroupRoom(
  hostName = "",
  defaultAddress = ""
): GroupOrderRoom {
  const parsed = parseAddressToClassroom(defaultAddress);
  const title = hostName.trim()
    ? `${hostName.trim()} тобы`
    : "Үзіліс тобы (ИС-23)";
  return {
    roomCode: "YU-IS23",
    title,
    buildingId: parsed.buildingId,
    floor: parsed.floor,
    room: parsed.room || "314",
    items: [],
    updatedAt: new Date().toISOString(),
  };
}

const DEMO_CLASSMATES: ReadonlyArray<{
  name: string;
  matchers: RegExp[];
}> = [
  {
    name: "Диас (ИС-23)",
    matchers: [/самса/i, /айс.*латте|латте/i],
  },
  {
    name: "Аружан (ИС-23)",
    matchers: [/боба|тапиока|сүтті шай|манго/i, /круассан/i],
  },
  {
    name: "Нұрсұлтан (ИС-23)",
    matchers: [/йогурт|балмұздақ|сандей|сандэ/i, /сэндвич|хот-дог|бургер/i],
  },
];

export function createDemoClassmatePreset(
  menuItems: ReadonlyArray<MenuItem>,
  presetIndex: number
): GroupOrderItem[] {
  const preset = DEMO_CLASSMATES[presetIndex % DEMO_CLASSMATES.length]!;
  const available = menuItems.filter((item) => item.available !== false);
  const pool = available.length > 0 ? available : [...menuItems];
  const picked: GroupOrderItem[] = [];
  const used = new Set<string>();

  for (const matcher of preset.matchers) {
    const found =
      pool.find(
        (d) =>
          !used.has(d.id) &&
          matcher.test(`${d.name} ${d.category}`)
      ) ?? pool.find((d) => !used.has(d.id));
    if (!found) continue;
    used.add(found.id);
    const opt = getDefaultMenuOption(found);
    const { price } = getEffectiveDishPrice(found, Date.now(), opt?.price);
    picked.push({
      id: `grp-demo-${presetIndex}-${found.id}-${Math.floor(Math.random() * 9999)}`,
      memberName: preset.name,
      dishId: found.id,
      dishName: found.name,
      venue: found.venue,
      ...(opt ? { optionLabel: opt.label } : {}),
      unitPrice: price,
      quantity: 1,
    });
  }
  return picked;
}

export function computeGroupOrderSummary(
  room: GroupOrderRoom
): GroupOrderSummary {
  const grouped = new Map<string, GroupOrderItem[]>();
  let itemsSubtotal = 0;
  let totalItemCount = 0;

  for (const item of room.items) {
    const qty = Math.max(1, Math.floor(item.quantity));
    const unit = Math.max(0, Math.round(item.unitPrice));
    itemsSubtotal += unit * qty;
    totalItemCount += qty;
    const member = item.memberName.trim() || "Қатысушы";
    const list = grouped.get(member) ?? [];
    list.push({ ...item, memberName: member, quantity: qty, unitPrice: unit });
    grouped.set(member, list);
  }

  const deliveryFee =
    itemsSubtotal === 0
      ? 0
      : getClassroomDeliveryFee(room.buildingId, itemsSubtotal);
  const grandTotal = itemsSubtotal + deliveryFee;
  const remainingForFreeDelivery = Math.max(
    0,
    FREE_DELIVERY_THRESHOLD - itemsSubtotal
  );
  const freeDeliveryProgressPercent = Math.min(
    100,
    Math.round((itemsSubtotal / FREE_DELIVERY_THRESHOLD) * 100)
  );
  const freeDeliveryUnlocked = itemsSubtotal >= FREE_DELIVERY_THRESHOLD;

  const memberEntries = Array.from(grouped.entries());
  const memberCount = memberEntries.length;
  const baseShare = memberCount > 0 ? Math.floor(deliveryFee / memberCount) : 0;
  const remainder = memberCount > 0 ? deliveryFee - baseShare * memberCount : 0;

  const splits: GroupMemberSplit[] = memberEntries.map(
    ([memberName, items], idx) => {
      const sub = items.reduce(
        (sum, item) => sum + item.unitPrice * item.quantity,
        0
      );
      const count = items.reduce((sum, item) => sum + item.quantity, 0);
      const deliveryShare = baseShare + (idx === 0 ? remainder : 0);
      return {
        memberName,
        itemsCount: count,
        itemsSubtotal: sub,
        deliveryShare,
        totalToPay: sub + deliveryShare,
        items,
      };
    }
  );

  return {
    itemsSubtotal,
    deliveryFee,
    grandTotal,
    remainingForFreeDelivery,
    freeDeliveryProgressPercent,
    freeDeliveryUnlocked,
    totalItemCount,
    memberCount,
    splits,
  };
}

export function formatKaspiSplitMessage(
  room: GroupOrderRoom,
  summary: GroupOrderSummary,
  translate: (s: string) => string = (s) => s
): string {
  const addr = formatClassroomAddress(room.buildingId, room.floor, room.room);
  const lines: string[] = [
    `👥 ${translate("Топтық тапсырыс")} #${room.roomCode} (${addr})`,
    `${translate("Барлығы")}: ${summary.grandTotal.toLocaleString("ru-RU")} ₸` +
      (summary.freeDeliveryUnlocked
        ? ` · ${translate("Жеткізу 0 ₸")}`
        : ` · ${translate("Жеткізу")} ${summary.deliveryFee} ₸`),
    "---",
  ];
  for (const s of summary.splits) {
    lines.push(
      `• ${s.memberName}: ${s.totalToPay.toLocaleString("ru-RU")} ₸ (${s.itemsCount} ${translate("дана")})`
    );
  }
  lines.push(`Kaspi ${translate("арқылы аударуға ыңғайлы сома")}`);
  return lines.join("\n");
}

function toBase64Url(str: string): string {
  const bytes = new TextEncoder().encode(str);
  let binary = "";
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function fromBase64Url(encoded: string): string {
  const padded = encoded
    .replace(/-/g, "+")
    .replace(/_/g, "/")
    .padEnd(Math.ceil(encoded.length / 4) * 4, "=");
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

interface CompactGroupPayload {
  c: string;
  t: string;
  b: CampusBuildingId;
  f: number;
  r: string;
  i: Array<[string, string, number, string?]>;
}

const VALID_BUILDING_IDS = new Set<CampusBuildingId>(
  CAMPUS_BUILDINGS.map((b) => b.id)
);

export function encodeGroupShareParam(room: GroupOrderRoom): string {
  const payload: CompactGroupPayload = {
    c: room.roomCode.slice(0, 12),
    t: room.title.slice(0, 48),
    b: room.buildingId,
    f: room.floor,
    r: room.room.slice(0, 24),
    i: room.items.slice(0, 30).map((item) => [
      item.memberName.slice(0, 28),
      item.dishId,
      Math.max(1, Math.min(20, Math.floor(item.quantity))),
      item.optionLabel,
    ]),
  };
  return toBase64Url(JSON.stringify(payload));
}

export function decodeGroupShareParam(
  encoded: string,
  menuItems: ReadonlyArray<MenuItem>
): GroupOrderRoom | null {
  try {
    const raw = JSON.parse(fromBase64Url(encoded)) as Partial<CompactGroupPayload>;
    if (!raw || typeof raw !== "object" || !Array.isArray(raw.i)) return null;
    const buildingId: CampusBuildingId =
      typeof raw.b === "string" && VALID_BUILDING_IDS.has(raw.b as CampusBuildingId)
        ? (raw.b as CampusBuildingId)
        : "main";
    const byId = new Map(menuItems.map((m) => [m.id, m]));
    const items: GroupOrderItem[] = [];
    raw.i.forEach((tuple, idx) => {
      if (!Array.isArray(tuple) || tuple.length < 3) return;
      const [memberName, dishId, qty, optionLabel] = tuple;
      const dish = byId.get(String(dishId));
      if (!dish) return;
      const opt: MenuOption | undefined =
        typeof optionLabel === "string"
          ? dish.options?.find((o) => o.label === optionLabel)
          : getDefaultMenuOption(dish);
      const { price } = getEffectiveDishPrice(dish, Date.now(), opt?.price);
      items.push({
        id: `grp-shared-${idx}-${dish.id}`,
        memberName: String(memberName || "Курстас").slice(0, 28),
        dishId: dish.id,
        dishName: dish.name,
        venue: dish.venue,
        ...(opt ? { optionLabel: opt.label } : {}),
        unitPrice: price,
        quantity: Math.max(1, Math.min(20, Math.floor(Number(qty) || 1))),
      });
    });

    return {
      roomCode:
        typeof raw.c === "string" && raw.c.trim() ? raw.c.trim().slice(0, 12) : "YU-IS23",
      title:
        typeof raw.t === "string" && raw.t.trim()
          ? raw.t.trim().slice(0, 48)
          : "Үзіліс тобы",
      buildingId,
      floor: Number.isFinite(Number(raw.f)) ? Math.max(1, Math.floor(Number(raw.f))) : 1,
      room: typeof raw.r === "string" && raw.r.trim() ? raw.r.trim().slice(0, 24) : "314",
      items,
      updatedAt: new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

function resolveStorage(storage?: StorageLike | null): StorageLike | null {
  if (storage !== undefined) return storage;
  try {
    return typeof localStorage !== "undefined" ? localStorage : null;
  } catch {
    return null;
  }
}

export function loadGroupRoom(storage?: StorageLike | null): GroupOrderRoom | null {
  const target = resolveStorage(storage);
  if (!target) return null;
  try {
    const raw = target.getItem(GROUP_ORDER_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<GroupOrderRoom>;
    if (!parsed || typeof parsed !== "object" || !Array.isArray(parsed.items)) {
      return null;
    }
    const buildingId: CampusBuildingId =
      typeof parsed.buildingId === "string" &&
      VALID_BUILDING_IDS.has(parsed.buildingId as CampusBuildingId)
        ? (parsed.buildingId as CampusBuildingId)
        : "main";
    return {
      roomCode:
        typeof parsed.roomCode === "string" && parsed.roomCode.trim()
          ? parsed.roomCode.trim()
          : "YU-IS23",
      title:
        typeof parsed.title === "string" && parsed.title.trim()
          ? parsed.title.trim()
          : "Үзіліс тобы",
      buildingId,
      floor:
        Number.isFinite(Number(parsed.floor)) && Number(parsed.floor) >= 1
          ? Math.floor(Number(parsed.floor))
          : 3,
      room: typeof parsed.room === "string" ? parsed.room : "314",
      items: parsed.items.filter(
        (it): it is GroupOrderItem => Boolean(it && typeof it.dishId === "string")
      ),
      updatedAt:
        typeof parsed.updatedAt === "string"
          ? parsed.updatedAt
          : new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

export function saveGroupRoom(
  room: GroupOrderRoom,
  storage?: StorageLike | null
): GroupOrderRoom {
  const target = resolveStorage(storage);
  if (target) {
    try {
      target.setItem(GROUP_ORDER_STORAGE_KEY, JSON.stringify(room));
    } catch {
      // ignore storage errors
    }
  }
  return room;
}
