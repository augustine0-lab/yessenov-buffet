import type {
  BoardOrderEntry,
  DeliveryStatus,
  MenuItem,
  Order,
  ServiceMode,
  VenueName,
} from "../data/menu";

export type AdminMenuStockFilter =
  | "all"
  | "unavailable"
  | "low_stock"
  | "discounted";

export type AdminOrderStatusFilter = "all" | "active" | DeliveryStatus;

export interface KdsPrepSummaryItem {
  key: string;
  dishId: string;
  name: string;
  optionLabel?: string;
  venue: VenueName;
  totalQty: number;
  orderCount: number;
}

export function isStandaloneDemoEnv(): boolean {
  return (
    (import.meta as unknown as { env?: { VITE_STANDALONE?: string } }).env
      ?.VITE_STANDALONE === "true"
  );
}

export function filterAdminMenuItems(
  items: ReadonlyArray<MenuItem>,
  opts: {
    query: string;
    venue: "Барлығы" | VenueName;
    stockFilter: AdminMenuStockFilter;
  },
  translate: (s: string) => string = (s) => s
): MenuItem[] {
  const tokens = opts.query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  return items.filter((item) => {
    if (opts.venue !== "Барлығы" && item.venue !== opts.venue) {
      return false;
    }

    if (tokens.length > 0) {
      const haystack = [
        item.name,
        translate(item.name),
        item.venue,
        item.category,
        translate(item.category),
        item.id,
      ]
        .join(" ")
        .toLowerCase();
      if (!tokens.every((tok) => haystack.includes(tok))) {
        return false;
      }
    }

    if (opts.stockFilter === "unavailable") {
      return (
        item.available === false ||
        (!item.isMadeToOrder &&
          typeof item.stockCount === "number" &&
          item.stockCount <= 0)
      );
    }
    if (opts.stockFilter === "low_stock") {
      return (
        !item.isMadeToOrder &&
        typeof item.stockCount === "number" &&
        item.stockCount > 0 &&
        item.stockCount <= 5
      );
    }
    if (opts.stockFilter === "discounted") {
      return (item.dailyDiscountPercent ?? 0) > 0;
    }

    return true;
  });
}

export function filterAdminOrders(
  orders: ReadonlyArray<Order>,
  opts: {
    query: string;
    statusFilter: AdminOrderStatusFilter;
    onlyUnpaidKaspi: boolean;
  }
): Order[] {
  const tokens = opts.query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  return orders.filter((order) => {
    if (opts.statusFilter === "active") {
      if (order.status === "delivered") return false;
    } else if (opts.statusFilter !== "all") {
      if (order.status !== opts.statusFilter) return false;
    }

    if (opts.onlyUnpaidKaspi) {
      if (order.paymentMethod !== "online" || order.paymentStatus === "paid") {
        return false;
      }
    }

    if (tokens.length > 0) {
      const haystack = [
        order.id,
        order.customerName,
        order.phone,
        order.address,
        order.telegramHandle ?? "",
        ...order.items.map((it) => it.name),
      ]
        .join(" ")
        .toLowerCase();
      if (!tokens.every((tok) => haystack.includes(tok))) {
        return false;
      }
    }

    return true;
  });
}

export function getNextOrderStatus(
  status: DeliveryStatus,
  serviceMode: ServiceMode
): DeliveryStatus | null {
  switch (status) {
    case "received":
      return "preparing";
    case "preparing":
      return "packing";
    case "packing":
      return serviceMode === "pickup" ? "delivered" : "delivering";
    case "delivering":
      return "delivered";
    case "delivered":
      return null;
  }
}

export function sortKdsOrders(orders: ReadonlyArray<Order>): Order[] {
  return [...orders].sort(
    (a, b) =>
      new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
  );
}

export function aggregateKdsPrepItems(
  orders: ReadonlyArray<Order>,
  venueByDishId: ReadonlyMap<string, VenueName>,
  venueFilter: "Барлығы" | VenueName
): KdsPrepSummaryItem[] {
  const buckets = new Map<
    string,
    {
      key: string;
      dishId: string;
      name: string;
      optionLabel?: string;
      venue: VenueName;
      totalQty: number;
      orderIds: Set<string>;
    }
  >();

  for (const order of orders) {
    if (order.status !== "received" && order.status !== "preparing") {
      continue;
    }
    for (const item of order.items) {
      const venue = venueByDishId.get(item.dishId) ?? "CANTEEN";
      if (venueFilter !== "Барлығы" && venue !== venueFilter) {
        continue;
      }
      const key = item.optionLabel
        ? `${item.dishId}::${item.optionLabel}`
        : item.dishId;
      const existing = buckets.get(key);
      if (existing) {
        existing.totalQty += item.quantity;
        existing.orderIds.add(order.id);
      } else {
        buckets.set(key, {
          key,
          dishId: item.dishId,
          name: item.name,
          ...(item.optionLabel ? { optionLabel: item.optionLabel } : {}),
          venue,
          totalQty: item.quantity,
          orderIds: new Set([order.id]),
        });
      }
    }
  }

  return Array.from(buckets.values())
    .map((entry) => ({
      key: entry.key,
      dishId: entry.dishId,
      name: entry.name,
      ...(entry.optionLabel ? { optionLabel: entry.optionLabel } : {}),
      venue: entry.venue,
      totalQty: entry.totalQty,
      orderCount: entry.orderIds.size,
    }))
    .sort((a, b) => {
      const qtyDiff = b.totalQty - a.totalQty;
      if (qtyDiff !== 0) return qtyDiff;
      return a.name.localeCompare(b.name);
    });
}

export function filterBoardOrders(
  orders: ReadonlyArray<BoardOrderEntry>,
  venueFilter: "Барлығы" | VenueName
): BoardOrderEntry[] {
  if (venueFilter === "Барлығы") return [...orders];
  return orders.filter((order) => order.venues.includes(venueFilter));
}
