import express from "express";
import { CATEGORIES, VENUES } from "../../src/data/menu.ts";
import type { MenuItem, PromoCode } from "../../src/data/menu.ts";
import type { EventHub } from "../events.ts";
import type { TelegramNotifier } from "../telegram.ts";
import { BuffetStore, STATUS_SEQUENCE } from "../store.ts";

const HERO_IMAGE_FALLBACK =
  "/assets/aistudio/WhatsApp_Image_2026-11-25_at_09.46.06__3__e9ef166d.jpeg";
const VENUE_VALUES: ReadonlyArray<string> = VENUES.filter(
  (v) => v !== "Барлығы"
);
const CATEGORY_VALUES = CATEGORIES.filter((c) => c !== "Барлығы");

function applyMenuFields(
  item: MenuItem,
  body: Record<string, unknown>
): string | null {
  if (body.name !== undefined) {
    if (typeof body.name !== "string" || body.name.trim().length < 2)
      return "Атауы кемінде 2 таңба болуы керек.";
    item.name = body.name.trim().slice(0, 120);
  }
  if (body.description !== undefined) {
    if (typeof body.description !== "string") return "Сипаттама қате.";
    item.description = body.description.trim().slice(0, 600);
  }
  if (body.price !== undefined) {
    const price = Number(body.price);
    if (!Number.isFinite(price) || price < 0 || price > 100000)
      return "Баға 0-ден 100 000 ₸-ге дейін болуы керек.";
    item.price = Math.round(price);
  }
  if (body.weight !== undefined && typeof body.weight === "string") {
    item.weight = body.weight.trim().slice(0, 40);
  }
  if (body.venue !== undefined) {
    if (!VENUE_VALUES.includes(String(body.venue))) return "Бөлім қате.";
    item.venue = body.venue as MenuItem["venue"];
  }
  if (body.category !== undefined) {
    if (!CATEGORY_VALUES.includes(body.category as never)) return "Санат қате.";
    item.category = body.category as MenuItem["category"];
  }
  if (body.dailyDiscountPercent !== undefined) {
    const n = Number(body.dailyDiscountPercent);
    if (!Number.isFinite(n) || n < 0 || n > 50)
      return "Күн жеңілдігі 0–50% аралығында болуы керек.";
    item.dailyDiscountPercent = Math.round(n);
  }
  if (body.available !== undefined) item.available = Boolean(body.available);
  if (body.canMicrowave !== undefined)
    item.canMicrowave = Boolean(body.canMicrowave);
  if (body.isMadeToOrder !== undefined)
    item.isMadeToOrder = Boolean(body.isMadeToOrder);
  if (body.stockCount !== undefined) {
    const n = Number(body.stockCount);
    if (!Number.isFinite(n) || n < 0 || n > 999) return "Қалдық саны қате.";
    item.stockCount = Math.round(n);
  }
  if (body.shelfLifeMinutes !== undefined) {
    const n = Number(body.shelfLifeMinutes);
    if (!Number.isFinite(n) || n < 5 || n > 24 * 60)
      return "Жарамдылық мерзімі қате.";
    item.shelfLifeMinutes = Math.round(n);
  }
  if (body.calories !== undefined) {
    const n = Number(body.calories);
    if (!Number.isFinite(n) || n < 0 || n > 5000) return "Калория қате.";
    item.nutrition = { ...item.nutrition, calories: Math.round(n) };
  }
  if (
    body.image !== undefined &&
    typeof body.image === "string" &&
    body.image.trim()
  ) {
    const img = body.image.trim();
    if (!/^(\/|https?:\/\/)/.test(img)) return "Сурет сілтемесі қате.";
    item.image = img.slice(0, 500);
  }
  return null;
}

export function createAdminRouter(
  store: BuffetStore,
  events: EventHub,
  telegram: TelegramNotifier,
  requireAdmin: express.RequestHandler
): express.Router {
  const router = express.Router();

  router.get("/api/admin/orders", requireAdmin, (_req, res) => {
    res.json({ orders: store.listOrders() });
  });

  router.post("/api/admin/orders/:id/status", requireAdmin, (req, res) => {
    const requestedStatus = req.body?.status;
    if (!STATUS_SEQUENCE.includes(requestedStatus)) {
      res.status(400).json({ error: "Мәртебе қате." });
      return;
    }
    const result = store.setOrderStatusTo(req.params.id ?? "", requestedStatus);
    if (!result) {
      res.status(404).json({ error: "Тапсырыс табылмады." });
      return;
    }
    if (result.changed) {
      events.broadcastOrder(result.order);
      if (result.order.status === "packing") {
        void telegram.notifyOrderReady(result.order);
      }
    }
    res.json({ order: result.order });
  });

  router.post("/api/admin/orders/:id/assign-courier", requireAdmin, (req, res) => {
    const body = req.body ?? {};
    const result = store.assignOrderCourier(req.params.id ?? "", {
      runnerName: typeof body.runnerName === "string" ? body.runnerName : "",
      runnerPhone:
        typeof body.runnerPhone === "string" ? body.runnerPhone : undefined,
      runnerId: typeof body.runnerId === "string" ? body.runnerId : undefined,
      startDelivering: body.startDelivering !== false,
    });
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    events.broadcastOrder(result.order);
    res.json({ order: result.order });
  });

  router.post("/api/admin/orders/:id/deliver", requireAdmin, (req, res) => {
    const body = req.body ?? {};
    const result = store.completeClassroomDelivery(req.params.id ?? "", {
      handoffCode:
        typeof body.handoffCode === "string" ? body.handoffCode : undefined,
      bypassPin: Boolean(body.bypassPin),
      runnerName:
        typeof body.runnerName === "string" ? body.runnerName : undefined,
    });
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    events.broadcastOrder(result.order);
    res.json({ order: result.order });
  });

  router.get("/api/admin/stats", requireAdmin, (_req, res) => {
    res.json(store.getAdminStats());
  });

  router.post("/api/admin/menu", requireAdmin, (req, res) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const now = Date.now();
    const item: MenuItem = {
      id: `custom-${now.toString(36)}`,
      venue: "CANTEEN",
      name: "",
      category: "Пісірмелер & Сэндвичтер",
      price: 0,
      weight: "",
      description: "",
      ingredients: [],
      allergens: [],
      nutrition: { calories: 0, protein: 0, fat: 0, carbs: 0 },
      prepMinutes: 5,
      image: HERO_IMAGE_FALLBACK,
      visualKeywords: [],
      shelfLifeMinutes: 240,
      preparedMinutesAgo: 0,
      preparedAt: new Date(now).toISOString(),
      expiresAt: new Date(now + 240 * 60000).toISOString(),
      batchCode: store.nextBatchCode(),
      stockCount: 10,
      available: true,
    };
    if (typeof body.name !== "string" || typeof body.price === "undefined") {
      res.status(400).json({ error: "Атауы мен бағасын енгізіңіз." });
      return;
    }
    const err = applyMenuFields(item, body);
    if (err) {
      res.status(400).json({ error: err });
      return;
    }
    const life = item.shelfLifeMinutes * 60000;
    item.expiresAt = new Date(now + life).toISOString();
    store.upsertMenuItem(item);
    events.broadcastMenu("menu-edit");
    res.status(201).json({ item });
  });

  router.put("/api/admin/menu/:id", requireAdmin, (req, res) => {
    const item = store.getMenuItem(req.params.id ?? "");
    if (!item) {
      res.status(404).json({ error: "Өнім табылмады." });
      return;
    }
    const err = applyMenuFields(item, (req.body ?? {}) as Record<string, unknown>);
    if (err) {
      res.status(400).json({ error: err });
      return;
    }
    if (item.preparedAt && !item.isMadeToOrder) {
      item.expiresAt = new Date(
        new Date(item.preparedAt).getTime() + item.shelfLifeMinutes * 60000
      ).toISOString();
    }
    store.upsertMenuItem(item);
    events.broadcastMenu("menu-edit");
    res.json({ item });
  });

  router.delete("/api/admin/menu/:id", requireAdmin, (req, res) => {
    if (!store.deleteMenuItem(req.params.id ?? "")) {
      res.status(404).json({ error: "Өнім табылмады." });
      return;
    }
    events.broadcastMenu("menu-edit");
    res.json({ ok: true });
  });

  router.get("/api/admin/promos", requireAdmin, (_req, res) => {
    res.json({ promos: store.listPromos() });
  });

  router.post("/api/admin/promos", requireAdmin, (req, res) => {
    const code = String(req.body?.code ?? "")
      .trim()
      .toUpperCase();
    const percent =
      req.body?.percent === null || req.body?.percent === ""
        ? null
        : Number(req.body?.percent);
    const amount =
      req.body?.amount === null || req.body?.amount === ""
        ? null
        : Number(req.body?.amount);
    const minTotal = Number(req.body?.minTotal) || 0;
    if (!/^[A-Z0-9_-]{3,20}$/.test(code)) {
      res
        .status(400)
        .json({ error: "Код 3–20 таңба: латын әріптері мен сандар." });
      return;
    }
    const validPercent =
      percent !== null && Number.isFinite(percent) && percent > 0 && percent <= 90;
    const validAmount =
      amount !== null &&
      Number.isFinite(amount) &&
      amount > 0 &&
      amount <= 100000;
    if (validPercent === validAmount) {
      res
        .status(400)
        .json({ error: "Пайызды немесе соманы көрсетіңіз (біреуін ғана)." });
      return;
    }
    const promo: PromoCode = {
      code,
      percent: validPercent ? Math.round(percent as number) : null,
      amount: validAmount ? Math.round(amount as number) : null,
      minTotal: Math.max(0, Math.round(minTotal)),
      active: true,
    };
    store.savePromo(promo);
    res.status(201).json({ promo });
  });

  router.put("/api/admin/promos/:code", requireAdmin, (req, res) => {
    const promo = store.getPromo((req.params.code ?? "").toUpperCase());
    if (!promo) {
      res.status(404).json({ error: "Промокод табылмады." });
      return;
    }
    promo.active = Boolean(req.body?.active);
    store.savePromo(promo);
    res.json({ promo });
  });

  router.delete("/api/admin/promos/:code", requireAdmin, (req, res) => {
    if (!store.deletePromo((req.params.code ?? "").toUpperCase())) {
      res.status(404).json({ error: "Промокод табылмады." });
      return;
    }
    res.json({ ok: true });
  });

  router.get("/api/admin/reviews", requireAdmin, (_req, res) => {
    res.json({ reviews: store.listAllReviews(200) });
  });

  router.delete("/api/admin/reviews/:id", requireAdmin, (req, res) => {
    if (!store.deleteReview(req.params.id ?? "")) {
      res.status(404).json({ error: "Пікір табылмады." });
      return;
    }
    events.broadcastMenu("review");
    res.json({ ok: true });
  });

  router.get("/api/admin/telegram/status", requireAdmin, (_req, res) => {
    res.json(telegram.getStatus());
  });

  router.post("/api/admin/telegram/test", requireAdmin, async (_req, res) => {
    const entry = await telegram.sendTestNotification();
    res.json({ ok: true, entry });
  });

  return router;
}
