import express from "express";
import type { BoardOrderEntry, FreshBatchAlert, Order } from "../src/data/menu.ts";
import type { BuffetStore } from "./store.ts";

export interface EventHub {
  router: express.Router;
  broadcastSeats: (reason: string) => void;
  broadcastMenu: (reason: string, alert?: FreshBatchAlert) => void;
  broadcastOrder: (order: Order) => void;
  closeAll: () => void;
}

export function createEventHub(store: BuffetStore): EventHub {
  const sseClients = new Set<express.Response>();

  function broadcastEvent(event: string, data: unknown) {
    if (sseClients.size === 0) return;
    const payload = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
    for (const client of Array.from(sseClients)) {
      try {
        client.write(payload);
      } catch {
        sseClients.delete(client);
      }
    }
  }

  const heartbeatTimer = setInterval(() => {
    if (sseClients.size === 0) return;
    for (const client of Array.from(sseClients)) {
      try {
        client.write(": ping\n\n");
      } catch {
        sseClients.delete(client);
      }
    }
  }, 25000);
  heartbeatTimer.unref();

  function toBoardOrder(order: Order): BoardOrderEntry {
    return {
      id: order.id,
      status: order.status as BoardOrderEntry["status"],
      serviceMode: order.serviceMode,
      ...(order.pickupSlot ? { pickupSlot: order.pickupSlot } : {}),
      venues: store.getOrderVenues(order),
      updatedAt: order.updatedAt || order.createdAt,
    };
  }

  function broadcastSeats(reason: string) {
    if (store.isClosed()) return;
    broadcastEvent("seats", { reason, seats: store.listSeats() });
  }

  function broadcastMenu(reason: string, alert?: FreshBatchAlert) {
    if (store.isClosed()) return;
    broadcastEvent("menu", { reason, ...(alert ? { alert } : {}) });
  }

  function broadcastOrder(order: Order) {
    if (store.isClosed()) return;
    broadcastEvent("order", {
      id: order.id,
      status: order.status,
      serviceMode: order.serviceMode,
      ...(order.pickupSlot ? { pickupSlot: order.pickupSlot } : {}),
      venues: store.getOrderVenues(order),
      updatedAt: order.updatedAt || order.createdAt,
    });
  }

  function closeAll() {
    clearInterval(heartbeatTimer);
    for (const client of sseClients) {
      try {
        client.end();
      } catch {
        // ignore
      }
    }
    sseClients.clear();
  }

  const router = express.Router();

  // Real-time Server-Sent Events stream (strictly without customer PII)
  router.get("/api/events", (req, res) => {
    res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
    res.setHeader("Cache-Control", "no-cache, no-transform");
    res.setHeader("Connection", "keep-alive");
    res.setHeader("X-Accel-Buffering", "no");
    res.flushHeaders?.();

    sseClients.add(res);
    try {
      res.write(`event: connected\ndata: ${JSON.stringify({ ok: true })}\n\n`);
    } catch {
      sseClients.delete(res);
    }

    const cleanup = () => {
      sseClients.delete(res);
    };
    req.on("close", cleanup);
    res.on("close", cleanup);
  });

  // Public pickup display board (zero PII)
  router.get("/api/board", (_req, res) => {
    store.sweepExpiredSeats();
    const orders = store.listActiveBoardOrders().map(toBoardOrder);
    const allSeats = store.listSeats();
    const freeSeats = allSeats.filter((s) => s.status === "free").length;
    res.json({
      orders,
      freshAlerts: store.listFreshAlerts(3),
      freeSeats,
      totalSeats: allSeats.length,
    });
  });

  return {
    router,
    broadcastSeats,
    broadcastMenu,
    broadcastOrder,
    closeAll,
  };
}
