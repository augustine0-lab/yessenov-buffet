import type { DiningSeat, MenuItem, Order, VenueName } from "../data/menu.ts";

export type QueueLoadLevel = "calm" | "moderate" | "busy";

export interface VenueQueueStatus {
  venue: VenueName;
  floorLabel: string;
  waitMinutes: number;
  loadPercent: number;
  loadLevel: QueueLoadLevel;
  activeOrders: number;
  tip: string;
}

const VENUE_META: ReadonlyArray<{
  venue: VenueName;
  floorLabel: string;
  baseWait: number;
  baseLoad: number;
}> = [
  { venue: "CANTEEN", floorLabel: "2-қабат", baseWait: 3, baseLoad: 34 },
  { venue: "URBO coffee", floorLabel: "2-қабат", baseWait: 4, baseLoad: 42 },
  { venue: "YoGood", floorLabel: "2-қабат", baseWait: 2, baseLoad: 24 },
  { venue: "WeDrink", floorLabel: "3-қабат", baseWait: 3, baseLoad: 32 },
];

function computeBreakPressure(now: Date): number {
  const mins = now.getHours() * 60 + now.getMinutes();
  // Peak student breaks (10:15-10:40, 12:00-12:45, 13:50-14:20, 15:30-16:00)
  const peaks: Array<[number, number, number]> = [
    [615, 640, 22],
    [720, 765, 34],
    [830, 860, 18],
    [930, 960, 14],
  ];
  for (const [start, end, boost] of peaks) {
    if (mins >= start && mins <= end) return boost;
  }
  if (mins >= 510 && mins <= 1080) return 6;
  return -10;
}

function guessVenueFromOrderItemName(name: string): VenueName {
  if (/wedrink|боба|ірімшік көбік|сандэ/i.test(name)) return "WeDrink";
  if (/yogood|йогурт|алатау|сандей/i.test(name)) return "YoGood";
  if (/urbo|латте|капучино|американо|раф|эспрессо|матча|фреш|смузи/i.test(name)) {
    return "URBO coffee";
  }
  return "CANTEEN";
}

export function getVenueQueueRadar(
  now: Date,
  orders: ReadonlyArray<Order>,
  seats: ReadonlyArray<DiningSeat>,
  menuItems?: ReadonlyArray<MenuItem>
): VenueQueueStatus[] {
  const venueByDishId = new Map<string, VenueName>();
  if (menuItems) {
    for (const item of menuItems) venueByDishId.set(item.id, item.venue);
  }

  const activeByVenue: Record<VenueName, number> = {
    CANTEEN: 0,
    "URBO coffee": 0,
    YoGood: 0,
    WeDrink: 0,
  };

  for (const order of orders) {
    if (order.status === "delivered") continue;
    const seen = new Set<VenueName>();
    for (const item of order.items) {
      const venue =
        venueByDishId.get(item.dishId) ??
        guessVenueFromOrderItemName(item.name);
      if (!seen.has(venue)) {
        seen.add(venue);
        activeByVenue[venue] += 1;
      }
    }
  }

  const occupiedRatio =
    seats.length > 0
      ? seats.filter((s) => s.status !== "free").length / seats.length
      : 0.35;
  const breakBoost = computeBreakPressure(now);

  return VENUE_META.map((meta) => {
    const activeOrders = activeByVenue[meta.venue];
    const seatBoost = Math.round(occupiedRatio * 18);
    const orderBoost = Math.min(36, activeOrders * 9);
    const loadPercent = Math.max(
      15,
      Math.min(96, meta.baseLoad + breakBoost + seatBoost + orderBoost)
    );
    const waitMinutes = Math.max(
      2,
      Math.min(14, Math.round(meta.baseWait + loadPercent / 18))
    );
    const loadLevel: QueueLoadLevel =
      loadPercent >= 72 ? "busy" : loadPercent >= 46 ? "moderate" : "calm";

    const tip =
      loadLevel === "calm"
        ? "Бос — алдын ала тапсырыс тез дайындалады"
        : loadLevel === "moderate"
          ? "Қалыпты ағын — үзіліске үлгересіз"
          : "Қарбалас! Алдын ала онлайн брондаған дұрыс";

    return {
      venue: meta.venue,
      floorLabel: meta.floorLabel,
      waitMinutes,
      loadPercent,
      loadLevel,
      activeOrders,
      tip,
    };
  });
}
