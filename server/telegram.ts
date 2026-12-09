import crypto from "crypto";
import type { FreshBatchAlert, Order, TelegramLogEntry } from "../src/data/menu.ts";
import type { BuffetStore } from "./store.ts";

export interface TelegramNotifier {
  getStatus: () => {
    configured: boolean;
    hasStaffChat: boolean;
    botUsername: string | null;
    logs: TelegramLogEntry[];
    pushSubscriptionsCount: number;
  };
  getPublicBotInfo: () => {
    configured: boolean;
    botUsername: string | null;
  };
  notifyNewOrder: (order: Order) => Promise<void>;
  notifyPaymentConfirmed: (order: Order) => Promise<void>;
  notifyOrderReady: (order: Order) => Promise<void>;
  notifyFreshBatch: (alert: FreshBatchAlert) => Promise<void>;
  sendTestNotification: () => Promise<TelegramLogEntry>;
}

export function createTelegramNotifier(store: BuffetStore): TelegramNotifier {
  async function notify(
    eventType: string,
    target: string,
    text: string
  ): Promise<TelegramLogEntry> {
    const token = process.env.TELEGRAM_BOT_TOKEN?.trim() || "";
    const staffChatId = process.env.TELEGRAM_CHAT_ID?.trim() || "";
    const resolvedChat = target === "staff" ? staffChatId : target;
    const nowIso = new Date().toISOString();
    const id = `tg-${Date.now().toString(36)}-${crypto.randomBytes(2).toString("hex")}`;

    let status: TelegramLogEntry["status"] = "demo";
    if (token && resolvedChat && (/^-?\d+$/.test(resolvedChat) || resolvedChat.startsWith("@"))) {
      try {
        const res = await fetch(
          `https://api.telegram.org/bot${encodeURIComponent(token)}/sendMessage`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              chat_id: resolvedChat,
              text,
            }),
            signal: AbortSignal.timeout(5000),
          }
        );
        status = res.ok ? "sent" : "error";
      } catch {
        status = "error";
      }
    }

    const entry: TelegramLogEntry = {
      id,
      eventType,
      target: target === "staff" ? (staffChatId ? "staff-chat" : "staff-demo") : target,
      status,
      message: text,
      createdAt: nowIso,
    };

    if (!store.isClosed()) {
      store.addTelegramLog(entry);
    }
    return entry;
  }

  return {
    getStatus() {
      const token = process.env.TELEGRAM_BOT_TOKEN?.trim() || "";
      const staffChatId = process.env.TELEGRAM_CHAT_ID?.trim() || "";
      const botUsername = process.env.TELEGRAM_BOT_USERNAME?.trim() || null;
      return {
        configured: Boolean(token),
        hasStaffChat: Boolean(staffChatId),
        botUsername,
        logs: store.listTelegramLogs(20),
        pushSubscriptionsCount: store.countPushSubscriptions(),
      };
    },

    getPublicBotInfo() {
      const token = process.env.TELEGRAM_BOT_TOKEN?.trim() || "";
      const botUsername = process.env.TELEGRAM_BOT_USERNAME?.trim() || null;
      return {
        configured: Boolean(token),
        botUsername,
      };
    },

    async notifyNewOrder(order: Order) {
      const slotText = order.pickupSlot ? ` · Үзіліске: ${order.pickupSlot}` : "";
      const payText =
        order.paymentMethod === "online" ? "Kaspi QR" : order.paymentMethod;
      const msg = `Жаңа тапсырыс #${order.id} (${order.total.toLocaleString("ru-RU")} ₸, ${payText})${slotText} — ${order.address}`;
      await notify("new_order", "staff", msg);
      if (order.telegramHandle) {
        await notify(
          "student_order_created",
          order.telegramHandle,
          `Тапсырысыңыз #${order.id} қабылданды! Сомасы: ${order.total.toLocaleString("ru-RU")} ₸.`
        );
      }
    },

    async notifyPaymentConfirmed(order: Order) {
      const msg = `Kaspi QR төлем расталды: #${order.id} · ${order.total.toLocaleString("ru-RU")} ₸ (${order.kaspiRef ?? ""})`;
      await notify("payment_confirmed", "staff", msg);
    },

    async notifyOrderReady(order: Order) {
      const msg = `Тапсырыс #${order.id} сөреде дайын! Студент ала алады.`;
      await notify("order_ready", order.telegramHandle || "staff", msg);
    },

    async notifyFreshBatch(alert: FreshBatchAlert) {
      const msg = `Жаңа піскен партия: ${alert.dishName} (${alert.quantity} дана) — ${alert.venue}`;
      await notify("fresh_batch", "staff", msg);
    },

    async sendTestNotification() {
      const nowStr = new Date().toLocaleTimeString("kk-KZ", {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
      });
      return notify(
        "test",
        "staff",
        `Yessenov 2-қабат буфеті: Telegram байланысы тексерілді (${nowStr}).`
      );
    },
  };
}
