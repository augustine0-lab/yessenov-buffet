import express from "express";
import dotenv from "dotenv";
import path from "path";
import { fileURLToPath } from "url";
import { createApp } from "./server/app.ts";
import { createEventHub } from "./server/events.ts";
import { createStore } from "./server/store.ts";

dotenv.config({ path: [".env.local", ".env"] });

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const DATA_DIR = process.env.DATA_DIR || path.resolve(__dirname, "data");

async function startServer() {
  const store = createStore(DATA_DIR);
  const events = createEventHub(store);
  const app = createApp(store, events);

  const seatSweepTimer = setInterval(() => {
    if (!store.isClosed() && store.sweepExpiredSeats()) {
      events.broadcastSeats("expire");
    }
  }, 1000);
  seatSweepTimer.unref();

  const shutdown = () => {
    clearInterval(seatSweepTimer);
    events.closeAll();
    store.close();
    process.exit(0);
  };
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);

  if (process.env.NODE_ENV !== "production") {
    const { build: esbuildBuild } = await import("esbuild");
    const swEntry = path.resolve(__dirname, "src/sw.ts");
    app.get("/sw.js", async (_req, res) => {
      try {
        const result = await esbuildBuild({
          entryPoints: [swEntry],
          bundle: true,
          write: false,
          format: "iife",
          target: "es2022",
        });
        const code = result.outputFiles?.[0]?.text ?? "";
        res
          .type("application/javascript; charset=utf-8")
          .setHeader("Cache-Control", "no-cache")
          .send(code);
      } catch (err) {
        console.error("Failed to compile service worker:", err);
        res.status(500).type("text/plain").send("Service worker build error");
      }
    });

    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, "dist");
    app.use(express.static(distPath));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(
      `Yessenov University 2nd-floor URBO / CANTEEN / YoGood server listening on http://localhost:${PORT}`
    );
  });
}

startServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
