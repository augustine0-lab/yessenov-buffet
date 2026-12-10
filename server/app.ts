import express from "express";
import { createAiRouter } from "./ai.ts";
import { createAuth } from "./auth.ts";
import type { EventHub } from "./events.ts";
import { createAdminRouter } from "./routes/admin.ts";
import { createPublicRouter } from "./routes/public.ts";
import type { BuffetStore } from "./store.ts";
import { createTelegramNotifier } from "./telegram.ts";

export function createApp(store: BuffetStore, events: EventHub): express.Express {
  const app = express();
  app.set("trust proxy", true);
  app.use("/api", (req, res, next) => {
    if (req.path !== "/events") {
      res.setHeader("Cache-Control", "private, no-store");
    }
    next();
  });
  app.use(express.json({ limit: "12mb" }));

  const auth = createAuth(store);
  const telegram = createTelegramNotifier(store);

  app.use(events.router);
  app.use(auth.router);
  app.use(createAiRouter(store));
  app.use(createPublicRouter(store, events, telegram, auth.requireAdmin));
  app.use(createAdminRouter(store, events, telegram, auth.requireAdmin));

  return app;
}
