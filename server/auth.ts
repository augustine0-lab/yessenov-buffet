import crypto from "crypto";
import express from "express";
import type { BuffetStore } from "./store.ts";

const ADMIN_TOKEN_TTL_MS = 8 * 60 * 60 * 1000;

function safeEqual(a: string, b: string): boolean {
  const ha = crypto.createHash("sha256").update(a).digest();
  const hb = crypto.createHash("sha256").update(b).digest();
  return crypto.timingSafeEqual(ha, hb);
}

export function createAuth(store: BuffetStore): {
  router: express.Router;
  requireAdmin: express.RequestHandler;
} {
  const loginAttempts = new Map<string, { count: number; resetAt: number }>();

  const requireAdmin: express.RequestHandler = (req, res, next) => {
    const header = req.headers.authorization || "";
    const token = header.startsWith("Bearer ") ? header.slice(7) : "";
    if (!store.isValidAdminToken(token)) {
      res.status(401).json({ error: "Әкімші құқығы қажет. Қайта кіріңіз." });
      return;
    }
    next();
  };

  const router = express.Router();

  router.post("/api/admin/login", (req, res) => {
    const ip = req.ip || "unknown";
    const now = Date.now();
    const rec = loginAttempts.get(ip);
    if (rec && rec.resetAt > now && rec.count >= 5) {
      res
        .status(429)
        .json({ error: "Тым көп әрекет. 5 минуттан кейін қайталаңыз." });
      return;
    }

    const adminPassword = process.env.ADMIN_PASSWORD || "admin123";
    const password =
      typeof req.body?.password === "string" ? req.body.password : "";
    if (!safeEqual(password, adminPassword)) {
      const fresh =
        rec && rec.resetAt > now
          ? rec
          : { count: 0, resetAt: now + 5 * 60 * 1000 };
      fresh.count += 1;
      loginAttempts.set(ip, fresh);
      res.status(401).json({ error: "Құпия сөз қате." });
      return;
    }

    loginAttempts.delete(ip);
    const token = store.createAdminSession(ADMIN_TOKEN_TTL_MS);
    res.json({ token });
  });

  router.post("/api/admin/logout", requireAdmin, (req, res) => {
    const header = req.headers.authorization || "";
    store.deleteAdminSession(header.slice(7));
    res.json({ ok: true });
  });

  router.get("/api/admin/check", requireAdmin, (_req, res) => {
    res.json({ ok: true });
  });

  return { router, requireAdmin };
}
