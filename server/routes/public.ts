import crypto from "crypto";
import express from "express";
import { getCampusLocationsWithStatus } from "../../src/data/campus.ts";
import {
  FREE_DELIVERY_THRESHOLD,
  LOYALTY_MAX_SHARE,
  STANDARD_DELIVERY_FEE,
  calculateComboSavings,
  getEffectiveDishPrice,
} from "../../src/data/menu.ts";
import { isValidBreakSlot } from "../../src/data/hours.ts";
import {
  estimateClassroomDeliveryMinutes,
  formatClassroomAddress,
  generateHandoffCode,
  getClassroomDeliveryFee,
  getDropoffOption,
  validateClassroomDeliveryInput,
} from "../../src/data/classrooms.ts";
import type { ClassroomDeliveryInfo } from "../../src/data/classrooms.ts";
import { calculateCustomDrinkSpec } from "../../src/data/drinkBuilder.ts";
import type { CustomDrinkOrderData } from "../../src/data/drinkBuilder.ts";
import type {
  KaspiQrInfo,
  Order,
  OrderItem,
  Review,
  ServiceMode,
} from "../../src/data/menu.ts";
import { formatTime } from "../db.ts";
import type { EventHub } from "../events.ts";
import type { TelegramNotifier } from "../telegram.ts";
import {
  BuffetStore,
  calcPromoDiscount,
  phoneKey,
  publicOrder,
} from "../store.ts";

export function createPublicRouter(
  store: BuffetStore,
  events: EventHub,
  telegram: TelegramNotifier,
  requireAdmin: express.RequestHandler
): express.Router {
  const router = express.Router();

  router.get("/api/health", (_req, res) => {
    res.json({
      ok: true,
      db: "sqlite",
      uptimeSec: Math.round(process.uptime()),
    });
  });

  router.get("/api/campus", (_req, res) => {
    store.sweepExpiredSeats();
    const seats = store.listSeats();
    const freeSeats = seats.filter((s) => s.status === "free").length;
    const menuItems = store.listMenu();
    const floor2Count = menuItems.filter((m) => m.venue !== "WeDrink").length;
    const wedrinkCount = menuItems.filter((m) => m.venue === "WeDrink").length;
    const locations = getCampusLocationsWithStatus().map((loc) => {
      if (loc.id === "floor2-buffet") {
        return {
          ...loc,
          freeSeats,
          totalSeats: seats.length,
          menuItemsCount: floor2Count,
        };
      }
      if (loc.id === "wedrink") {
        return {
          ...loc,
          menuItemsCount: wedrinkCount,
        };
      }
      return loc;
    });
    res.json({ locations });
  });

  // Menu & Freshness Endpoints
  router.get("/api/menu", (_req, res) => {
    res.json({
      items: store.listMenuWithRatings(),
      freshAlerts: store.listFreshAlerts(6),
    });
  });

  router.post("/api/menu/:id/fresh-batch", requireAdmin, (req, res) => {
    const result = store.announceFreshBatch(
      req.params.id ?? "",
      Number(req.body?.quantity)
    );
    if (!result) {
      res.status(404).json({ error: "Өнім табылмады." });
      return;
    }
    events.broadcastMenu("fresh-batch", result.alert);
    void telegram.notifyFreshBatch(result.alert);
    res.status(201).json(result);
  });

  // -------- Seat Booking & Auto-Release Endpoints --------
  router.get("/api/seats", (_req, res) => {
    store.sweepExpiredSeats();
    res.json({ seats: store.listSeats() });
  });

  router.post("/api/seats/:id/book", (req, res) => {
    const { bookedBy, groupOrPhone, guests, durationMinutes } = req.body ?? {};

    if (typeof bookedBy !== "string" || bookedBy.trim().length < 2) {
      res.status(400).json({ error: "Аты-жөніңізді енгізіңіз." });
      return;
    }

    const outcome = store.runInTransaction(() => {
      store.sweepExpiredSeats();
      const seat = store.getSeat(req.params.id);
      if (!seat) {
        return { status: 404 as const, body: { error: "Орын табылмады." } };
      }

      if (seat.status !== "free") {
        return {
          status: 409 as const,
          body: {
            error: "Бұл орын қазір бос емес. Басқа бос үстелді таңдаңыз.",
          },
        };
      }

      const parsedGuests = Number(guests);
      if (
        !Number.isInteger(parsedGuests) ||
        parsedGuests < 1 ||
        parsedGuests > seat.capacity
      ) {
        return {
          status: 400 as const,
          body: {
            error: `Қонақ саны 1-ден ${seat.capacity}-ге дейін болуы керек.`,
          },
        };
      }

      const parsedDuration = Number(durationMinutes);
      if (
        !Number.isFinite(parsedDuration) ||
        parsedDuration < 1 ||
        parsedDuration > seat.maxMinutes
      ) {
        return {
          status: 400 as const,
          body: {
            error: `Бұл орынның максималды отыру уақыты — ${seat.maxMinutes} минут.`,
          },
        };
      }

      const now = Date.now();
      const expiresAt = new Date(now + parsedDuration * 60 * 1000).toISOString();

      seat.status = "occupied";
      seat.bookedBy = bookedBy.trim().slice(0, 80);
      seat.groupOrPhone =
        typeof groupOrPhone === "string" && groupOrPhone.trim()
          ? groupOrPhone.trim().slice(0, 40)
          : "Студент";
      seat.guests = parsedGuests;
      seat.durationMinutes = parsedDuration;
      seat.bookedAt = new Date(now).toISOString();
      seat.expiresAt = expiresAt;
      seat.leavingReleaseAt = null;
      seat.sensorState = "seated";

      store.saveSeat(seat);
      return { status: 201 as const, body: { seat } };
    });

    if (outcome.status === 201) {
      events.broadcastSeats("book");
    }
    res.status(outcome.status).json(outcome.body);
  });

  router.post("/api/seats/:id/leave", (req, res) => {
    const immediate = Boolean(req.body?.immediate);
    const outcome = store.runInTransaction(() => {
      store.sweepExpiredSeats();
      const seat = store.getSeat(req.params.id);
      if (!seat) {
        return { status: 404 as const, body: { error: "Орын табылмады." } };
      }
      if (seat.status === "free") {
        return { status: 200 as const, body: { seat }, changed: false };
      }

      if (immediate) {
        store.resetSeatToFree(seat);
        store.saveSeat(seat);
        return {
          status: 200 as const,
          body: { seat },
          changed: true,
          reason: "leave",
        };
      }

      seat.status = "leaving";
      seat.sensorState = "departed";
      seat.leavingReleaseAt = new Date(Date.now() + 10 * 1000).toISOString();
      store.saveSeat(seat);
      return {
        status: 200 as const,
        body: { seat },
        changed: true,
        reason: "leaving",
      };
    });

    if (outcome.status === 200 && outcome.changed && outcome.reason) {
      events.broadcastSeats(outcome.reason);
    }
    res.status(outcome.status).json(outcome.body);
  });

  router.post("/api/seats/:id/stay", (req, res) => {
    const outcome = store.runInTransaction(() => {
      store.sweepExpiredSeats();
      const seat = store.getSeat(req.params.id);
      if (!seat) {
        return { status: 404 as const, body: { error: "Орын табылмады." } };
      }
      let changed = false;
      if (seat.status === "leaving") {
        seat.status = "occupied";
        seat.sensorState = "seated";
        seat.leavingReleaseAt = null;
        store.saveSeat(seat);
        changed = true;
      }
      return { status: 200 as const, body: { seat }, changed };
    });

    if (outcome.status === 200 && outcome.changed) {
      events.broadcastSeats("stay");
    }
    res.status(outcome.status).json(outcome.body);
  });

  // -------- Orders (private lookup + checkout) --------
  router.post("/api/orders/lookup", (req, res) => {
    const ids: unknown = req.body?.ids;
    if (!Array.isArray(ids)) {
      res.status(400).json({ error: "Тапсырыс нөмірлері қате." });
      return;
    }
    const orders = store.getOrdersByIds(ids).map(publicOrder);
    res.json({ orders });
  });

  router.get("/api/orders/:id", (req, res) => {
    const order = store.getOrder(req.params.id);
    if (!order) {
      res.status(404).json({ error: "Мұндай нөмірлі тапсырыс табылмады." });
      return;
    }
    res.json({ order: publicOrder(order) });
  });

  router.post("/api/orders", (req, res) => {
    const {
      customerName,
      phone,
      address,
      serviceMode,
      classroomDelivery,
      paymentMethod,
      telegramHandle,
      comment,
      pickupSlot,
      items,
      promoCode,
      usePoints,
    } = req.body ?? {};

    const validServiceMode: ServiceMode =
      serviceMode === "dine_in" ||
      serviceMode === "pickup" ||
      serviceMode === "delivery"
        ? serviceMode
        : "dine_in";

    let resolvedClassroom: ClassroomDeliveryInfo | undefined;
    if (
      validServiceMode === "delivery" &&
      classroomDelivery !== undefined &&
      classroomDelivery !== null
    ) {
      const validated = validateClassroomDeliveryInput(classroomDelivery);
      if (!validated.ok) {
        res.status(400).json({ error: validated.error });
        return;
      }
      resolvedClassroom = {
        ...validated.value,
        handoffCode: generateHandoffCode(),
      };
    }

    const resolvedAddress = resolvedClassroom
      ? formatClassroomAddress(
          resolvedClassroom.buildingId,
          resolvedClassroom.floor,
          resolvedClassroom.room
        )
      : typeof address === "string"
        ? address.trim().slice(0, 240)
        : "";

    if (
      typeof customerName !== "string" ||
      customerName.trim().length < 2 ||
      typeof phone !== "string" ||
      phone.trim().length < 6 ||
      resolvedAddress.length < 3
    ) {
      res.status(400).json({
        error:
          "Аты-жөніңізді, телефон нөміріңізді және орын/жеткізу орнын толық енгізіңіз.",
      });
      return;
    }

    if (
      pickupSlot !== undefined &&
      pickupSlot !== null &&
      typeof pickupSlot !== "string"
    ) {
      res.status(400).json({ error: "Үзіліс уақыты қате таңдалды." });
      return;
    }
    const rawPickupSlot =
      typeof pickupSlot === "string" ? pickupSlot.trim() : "";
    let resolvedPickupSlot: string | undefined;
    if (rawPickupSlot && rawPickupSlot.toLowerCase() !== "asap") {
      if (!isValidBreakSlot(rawPickupSlot)) {
        res.status(400).json({ error: "Үзіліс уақыты қате таңдалды." });
        return;
      }
      resolvedPickupSlot = rawPickupSlot;
    }

    if (!Array.isArray(items) || items.length === 0) {
      res.status(400).json({ error: "Себет бос. Кемінде бір өнім таңдаңыз." });
      return;
    }

    const outcome = store.runInTransaction(() => {
      const validatedItems: OrderItem[] = [];
      const requestedByDish = new Map<string, number>();
      let subtotal = 0;

      for (const rawItem of items) {
        const dish =
          typeof rawItem?.dishId === "string"
            ? store.getMenuItem(rawItem.dishId)
            : null;
        const qty = Number(rawItem?.quantity);
        if (!dish || !Number.isInteger(qty) || qty < 1 || qty > 50) {
          return {
            status: 400 as const,
            body: { error: "Тапсырыс құрамында қате деректер бар." },
          };
        }
        if (dish.available === false) {
          return {
            status: 409 as const,
            body: {
              error: `«${dish.name}» қазір қолжетімсіз. Себеттен алып тастаңыз.`,
            },
          };
        }

        const rawOptionLabel = rawItem?.optionLabel;
        if (
          rawOptionLabel !== undefined &&
          rawOptionLabel !== null &&
          typeof rawOptionLabel !== "string"
        ) {
          return {
            status: 400 as const,
            body: { error: "Таңдалған нұсқа табылмады." },
          };
        }
        const trimmedOptionLabel =
          typeof rawOptionLabel === "string" ? rawOptionLabel.trim() : "";

        let price: number;
        let resolvedOptionLabel: string | undefined;
        if (trimmedOptionLabel) {
          const matchedOption = dish.options?.find(
            (o) => o.label === trimmedOptionLabel
          );
          if (!matchedOption) {
            return {
              status: 400 as const,
              body: { error: "Таңдалған нұсқа табылмады." },
            };
          }
          price = getEffectiveDishPrice(
            dish,
            Date.now(),
            matchedOption.price
          ).price;
          resolvedOptionLabel = matchedOption.label;
        } else {
          price = getEffectiveDishPrice(dish).price;
        }

        let resolvedCustomDrink: CustomDrinkOrderData | undefined;
        if (rawItem?.customDrink !== undefined && rawItem?.customDrink !== null) {
          const drinkCheck = calculateCustomDrinkSpec(rawItem.customDrink, price);
          if (!drinkCheck.ok) {
            return {
              status: 400 as const,
              body: { error: drinkCheck.error },
            };
          }
          price = drinkCheck.totalPrice;
          resolvedCustomDrink = drinkCheck.data;
        }

        subtotal += price * qty;
        requestedByDish.set(dish.id, (requestedByDish.get(dish.id) ?? 0) + qty);
        validatedItems.push({
          dishId: dish.id,
          name: dish.name,
          ...(resolvedOptionLabel ? { optionLabel: resolvedOptionLabel } : {}),
          ...(resolvedCustomDrink ? { customDrink: resolvedCustomDrink } : {}),
          price,
          quantity: qty,
          image: dish.image,
        });
      }

      for (const [dishId, totalQty] of requestedByDish) {
        const dish = store.getMenuItem(dishId)!;
        if (!dish.isMadeToOrder && typeof dish.stockCount === "number") {
          if (dish.stockCount <= 0) {
            return {
              status: 409 as const,
              body: {
                error: `«${dish.name}» қазір қолжетімсіз. Себеттен алып тастаңыз.`,
                dishId: dish.id,
                availableStock: 0,
              },
            };
          }
          if (totalQty > dish.stockCount) {
            return {
              status: 409 as const,
              body: {
                error: "Тауар қалдығы жеткіліксіз.",
                dishId: dish.id,
                availableStock: dish.stockCount,
              },
            };
          }
        }
      }

      const isDineInOrPickup =
        validServiceMode === "dine_in" || validServiceMode === "pickup";
      const deliveryFee =
        isDineInOrPickup || subtotal >= FREE_DELIVERY_THRESHOLD
          ? 0
          : getClassroomDeliveryFee(
              resolvedClassroom?.buildingId,
              subtotal,
              FREE_DELIVERY_THRESHOLD,
              STANDARD_DELIVERY_FEE
            );

      const { discount: comboDiscount, appliedCombos } =
        calculateComboSavings(validatedItems);
      const afterCombo = Math.max(0, subtotal - comboDiscount);

      let discount = 0;
      let appliedPromo: string | undefined;
      if (typeof promoCode === "string" && promoCode.trim()) {
        const promo = store.getPromo(promoCode.trim().toUpperCase());
        if (!promo || !promo.active) {
          return {
            status: 400 as const,
            body: { error: "Промокод табылмады немесе жарамсыз." },
          };
        }
        if (subtotal < promo.minTotal) {
          return {
            status: 400 as const,
            body: {
              error: `Бұл промокод ${promo.minTotal} ₸-ден жоғары тапсырысқа жарайды.`,
            },
          };
        }
        discount = Math.min(afterCombo, calcPromoDiscount(promo, subtotal));
        appliedPromo = promo.code;
      }

      let pointsUsed = 0;
      const lKey = phoneKey(phone);
      if (usePoints && lKey.length >= 7) {
        const balance = store.getLoyaltyPointsByKey(lKey);
        pointsUsed = Math.max(
          0,
          Math.min(
            balance,
            Math.floor((afterCombo - discount) * LOYALTY_MAX_SHARE)
          )
        );
        if (pointsUsed > 0) {
          store.setLoyaltyPoints(lKey, balance - pointsUsed);
        }
      }

      const total =
        Math.max(0, afterCombo - discount - pointsUsed) + deliveryFee;
      const id = store.nextOrderId();
      const now = new Date();

      const validPayment =
        paymentMethod === "online" ||
        paymentMethod === "cash" ||
        paymentMethod === "card_courier"
          ? paymentMethod
          : "online";

      const resolvedTelegram =
        typeof telegramHandle === "string" && telegramHandle.trim()
          ? telegramHandle.trim().slice(0, 64)
          : undefined;
      const kaspiRef =
        validPayment === "online"
          ? `KP-${id.replace("-", "")}-${crypto.randomBytes(2).toString("hex").toUpperCase()}`
          : undefined;
      const maxPrepMinutes = Math.max(
        4,
        ...validatedItems.map((it) => store.getMenuItem(it.dishId)?.prepMinutes ?? 4)
      );
      const estimatedMinutes = resolvedClassroom
        ? estimateClassroomDeliveryMinutes(
            resolvedClassroom.buildingId,
            resolvedClassroom.floor,
            maxPrepMinutes
          )
        : isDineInOrPickup
          ? 6
          : 15;

      const initialNote = resolvedPickupSlot
        ? `Тапсырыс қабылданды (${resolvedPickupSlot} үзілісіне дайындалады)`
        : resolvedClassroom
          ? `${resolvedClassroom.buildingName}, ${resolvedClassroom.floor}-қабат, ${resolvedClassroom.room} · ${getDropoffOption(resolvedClassroom.dropoffMode).label}`
          : "Тапсырыс қабылданды, 2-қабат сөресіне берілді";

      const newOrder: Order = {
        id,
        customerName: customerName.trim().slice(0, 120),
        phone: phone.trim().slice(0, 40),
        address: resolvedAddress,
        serviceMode: validServiceMode,
        ...(resolvedClassroom ? { classroomDelivery: resolvedClassroom } : {}),
        paymentMethod: validPayment,
        paymentStatus: "pending",
        ...(kaspiRef ? { kaspiRef } : {}),
        ...(resolvedTelegram ? { telegramHandle: resolvedTelegram } : {}),
        comment: typeof comment === "string" ? comment.trim().slice(0, 300) : "",
        ...(resolvedPickupSlot ? { pickupSlot: resolvedPickupSlot } : {}),
        items: validatedItems,
        subtotal,
        deliveryFee,
        total,
        ...(comboDiscount > 0 ? { comboDiscount, appliedCombos } : {}),
        discount,
        promoCode: appliedPromo,
        pointsUsed,
        status: "received",
        courierName: isDineInOrPickup
          ? validatedItems.length > 0 &&
            validatedItems.every(
              (it) => store.getMenuItem(it.dishId)?.venue === "WeDrink"
            )
            ? "3-қабат WeDrink сөресі"
            : "CANTEEN · URBO · YoGood · WeDrink"
          : "Кампус курьері",
        courierPhone: "+7 (7292) 78-87-88",
        estimatedMinutes,
        createdAt: now.toISOString(),
        updatedAt: now.toISOString(),
        timeline: [
          {
            status: "received",
            timestamp: formatTime(now),
            note: initialNote,
          },
        ],
      };

      for (const [dishId, totalQty] of requestedByDish) {
        const dish = store.getMenuItem(dishId)!;
        if (!dish.isMadeToOrder && typeof dish.stockCount === "number") {
          dish.stockCount = Math.max(0, dish.stockCount - totalQty);
          if (dish.stockCount === 0) {
            dish.available = false;
          }
          store.upsertMenuItem(dish);
        }
      }

      store.saveOrder(newOrder);
      return {
        status: 201 as const,
        body: { order: publicOrder(newOrder) },
        rawOrder: newOrder,
      };
    });

    if (outcome.status !== 201 || !("rawOrder" in outcome)) {
      res.status(outcome.status).json(outcome.body);
      return;
    }

    const rawOrder = outcome.rawOrder;
    events.broadcastOrder(rawOrder);
    events.broadcastMenu("stock");
    void telegram.notifyNewOrder(rawOrder);

    const autoTimer = setTimeout(() => {
      const adv = store.advanceOrderIfReceived(rawOrder.id);
      if (adv?.changed) {
        events.broadcastOrder(adv.order);
      }
    }, 6000);
    autoTimer.unref();

    res.status(201).json(outcome.body);
  });

  router.post("/api/orders/:id/advance", (req, res) => {
    const result = store.advanceOrder(req.params.id);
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
    res.json({ order: publicOrder(result.order) });
  });

  router.get("/api/orders/:id/kaspi-qr", (req, res) => {
    const order = store.getOrder(req.params.id);
    if (!order) {
      res.status(404).json({ error: "Тапсырыс табылмады." });
      return;
    }
    const kaspiRef = order.kaspiRef || `KP-${order.id.replace("-", "")}`;
    const merchantName =
      process.env.KASPI_MERCHANT_NAME || "Yessenov Buffet · 2-қабат";
    const basePayUrl = process.env.KASPI_PAY_URL;
    const payUrl = basePayUrl
      ? `${basePayUrl}${basePayUrl.includes("?") ? "&" : "?"}order=${encodeURIComponent(order.id)}&ref=${encodeURIComponent(kaspiRef)}&amount=${order.total}`
      : `https://kaspi.kz/pay/YessenovBuffet?order=${encodeURIComponent(order.id)}&ref=${encodeURIComponent(kaspiRef)}&amount=${order.total}`;

    const info: KaspiQrInfo = {
      orderId: order.id,
      kaspiRef,
      amount: order.total,
      merchantName,
      payUrl,
      paymentStatus: order.paymentStatus ?? "pending",
      ...(order.paidAt ? { paidAt: order.paidAt } : {}),
    };
    res.json(info);
  });

  router.post("/api/orders/:id/confirm-payment", (req, res) => {
    const kaspiRef =
      typeof req.body?.kaspiRef === "string" ? req.body.kaspiRef : "";
    const result = store.confirmOrderPayment(req.params.id, kaspiRef);
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    if (!result.alreadyPaid) {
      events.broadcastOrder(result.order);
      void telegram.notifyPaymentConfirmed(result.order);
    }
    res.json({ order: publicOrder(result.order) });
  });

  // -------- Reviews --------
  const reviewHits = new Map<string, number[]>();

  router.get("/api/menu/:id/reviews", (req, res) => {
    res.json({
      reviews: store.listReviews(req.params.id),
      rating: store.getRating(req.params.id) ?? null,
    });
  });

  router.post("/api/menu/:id/reviews", (req, res) => {
    if (!store.getMenuItem(req.params.id)) {
      res.status(404).json({ error: "Өнім табылмады." });
      return;
    }
    const ip = req.ip || "unknown";
    const now = Date.now();
    const hits = (reviewHits.get(ip) ?? []).filter((t0) => now - t0 < 60_000);
    if (hits.length >= 3) {
      res.status(429).json({
        error: "Пікірлер тым жиі жіберілуде. Бір минуттан кейін қайталаңыз.",
      });
      return;
    }
    const { author, rating, text } = req.body ?? {};
    const stars = Number(rating);
    if (typeof author !== "string" || author.trim().length < 2) {
      res.status(400).json({ error: "Атыңызды енгізіңіз." });
      return;
    }
    if (!Number.isInteger(stars) || stars < 1 || stars > 5) {
      res.status(400).json({ error: "Бағаны 1-ден 5-ке дейін таңдаңыз." });
      return;
    }
    hits.push(now);
    reviewHits.set(ip, hits);

    const review: Review = {
      id: `rv-${now.toString(36)}${Math.floor(Math.random() * 1000)}`,
      dishId: req.params.id,
      author: author.trim().slice(0, 40),
      rating: stars,
      text: typeof text === "string" ? text.trim().slice(0, 300) : "",
      createdAt: new Date(now).toISOString(),
    };
    const saved = store.addReview(review);
    events.broadcastMenu("review");
    res.status(201).json(saved);
  });

  // -------- Promo codes & loyalty --------
  router.post("/api/promo/validate", (req, res) => {
    const code = String(req.body?.code ?? "")
      .trim()
      .toUpperCase();
    const subtotal = Number(req.body?.subtotal) || 0;
    const promo = store.getPromo(code);
    if (!promo || !promo.active) {
      res.status(404).json({ error: "Промокод табылмады немесе жарамсыз." });
      return;
    }
    if (subtotal < promo.minTotal) {
      res.status(400).json({
        error: `Бұл промокод ${promo.minTotal} ₸-ден жоғары тапсырысқа жарайды.`,
      });
      return;
    }
    res.json({ code: promo.code, discount: calcPromoDiscount(promo, subtotal) });
  });

  router.get("/api/loyalty", (req, res) => {
    res.json({ points: store.getLoyaltyPoints(String(req.query.phone ?? "")) });
  });

  // -------- Push & Public Bot Info --------
  router.get("/api/push/status", (_req, res) => {
    res.json({
      supported: true,
      subscriptionsCount: store.countPushSubscriptions(),
    });
  });

  router.post("/api/push/subscribe", (req, res) => {
    const subObj = req.body?.subscription ?? req.body;
    const endpoint =
      typeof subObj?.endpoint === "string" ? subObj.endpoint.trim() : "";
    if (
      !endpoint ||
      !/^https:\/\/|^http:\/\/(localhost|127\.0\.0\.1)\b/i.test(endpoint)
    ) {
      res.status(400).json({ error: "Push-жазылым мекенжайы қате." });
      return;
    }
    const topics = Array.isArray(req.body?.topics)
      ? req.body.topics
          .filter((x: unknown): x is string => typeof x === "string")
          .slice(0, 10)
      : ["orders", "fresh-batch"];
    const subscriptionsCount = store.savePushSubscription({
      endpoint: endpoint.slice(0, 500),
      p256dh:
        typeof subObj?.keys?.p256dh === "string"
          ? subObj.keys.p256dh.slice(0, 300)
          : null,
      auth:
        typeof subObj?.keys?.auth === "string"
          ? subObj.keys.auth.slice(0, 300)
          : null,
      topics,
    });
    res.status(201).json({ ok: true, subscriptionsCount });
  });

  router.post("/api/push/unsubscribe", (req, res) => {
    const endpoint = String(
      req.body?.endpoint ?? req.body?.subscription?.endpoint ?? ""
    ).trim();
    if (!endpoint) {
      res.status(400).json({ error: "Push-жазылым мекенжайы қате." });
      return;
    }
    const subscriptionsCount = store.deletePushSubscription(endpoint);
    res.json({ ok: true, subscriptionsCount });
  });

  router.get("/api/telegram/bot-info", (_req, res) => {
    res.json(telegram.getPublicBotInfo());
  });

  return router;
}
