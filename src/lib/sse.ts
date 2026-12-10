import type {
  DeliveryStatus,
  DiningSeat,
  FreshBatchAlert,
  ServiceMode,
  VenueName,
} from "../data/menu";
import {
  isStandaloneMode,
  subscribeStandaloneEvents,
} from "./standaloneApi";

export interface LiveOrderEventPayload {
  id: string;
  status: DeliveryStatus;
  serviceMode: ServiceMode;
  pickupSlot?: string;
  venues: VenueName[];
  updatedAt: string;
}

export interface LiveMenuEventPayload {
  reason: string;
  alert?: FreshBatchAlert;
}

export interface LiveEventsHandlers {
  onOpen?: () => void;
  onError?: () => void;
  onSeats?: (seats: DiningSeat[]) => void;
  onMenu?: (payload: LiveMenuEventPayload) => void;
  onOrder?: (payload: LiveOrderEventPayload) => void;
}

function parsePayload<T>(raw: string): T | null {
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

export function subscribeLiveEvents(handlers: LiveEventsHandlers): () => void {
  if (typeof window === "undefined") {
    return () => {};
  }
  if (isStandaloneMode()) {
    return subscribeStandaloneEvents(handlers);
  }
  if (typeof EventSource === "undefined") {
    return () => {};
  }

  const es = new EventSource("/api/events");

  es.onopen = () => {
    handlers.onOpen?.();
  };

  es.onerror = () => {
    handlers.onError?.();
  };

  es.addEventListener("seats", (evt) => {
    const payload = parsePayload<{ seats?: DiningSeat[] }>((evt as MessageEvent).data);
    if (payload?.seats && Array.isArray(payload.seats)) {
      handlers.onSeats?.(payload.seats);
    }
  });

  es.addEventListener("menu", (evt) => {
    const payload = parsePayload<LiveMenuEventPayload>((evt as MessageEvent).data);
    if (payload) {
      handlers.onMenu?.(payload);
    }
  });

  es.addEventListener("order", (evt) => {
    const payload = parsePayload<LiveOrderEventPayload>((evt as MessageEvent).data);
    if (payload?.id) {
      handlers.onOrder?.(payload);
    }
  });

  return () => {
    es.close();
  };
}
