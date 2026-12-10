export {};

declare const self: ServiceWorkerGlobalScope;

interface PushPayload {
  title: string;
  body: string;
  url: string;
}

interface NotificationPayloadData {
  url?: unknown;
}

const CACHE_NAME = "yessenov-buffet-v1";
const PRECACHE_URLS: ReadonlyArray<string> = [
  "./",
  "./manifest.webmanifest",
  "./icons/icon.svg",
  "./icons/icon-192.png",
  "./assets/aistudio/i_7ab7c0b3.webp",
];

self.addEventListener("install", (event: ExtendableEvent) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE_URLS).catch(() => undefined))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event: ExtendableEvent) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== CACHE_NAME)
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event: FetchEvent) => {
  const req = event.request;
  if (req.method !== "GET") return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  const scopePath = new URL(self.registration.scope).pathname;
  const relPath = url.pathname.startsWith(scopePath)
    ? `/${url.pathname.slice(scopePath.length)}`
    : url.pathname;

  // Never intercept API calls, SSE streams or Vite HMR/dev module requests
  if (
    url.pathname.startsWith("/api/") ||
    relPath.startsWith("/api/") ||
    relPath.startsWith("/@vite") ||
    relPath.startsWith("/@fs") ||
    relPath.startsWith("/@react-refresh") ||
    (relPath.startsWith("/src/") && !relPath.startsWith("/src/assets/")) ||
    relPath.startsWith("/node_modules/")
  ) {
    return;
  }

  event.respondWith(
    fetch(req)
      .then((res) => {
        if (res && res.status === 200 && res.type === "basic") {
          const clone = res.clone();
          void caches.open(CACHE_NAME).then((cache) => cache.put(req, clone));
        }
        return res;
      })
      .catch(async (): Promise<Response> => {
        const cached =
          (await caches.match(req)) ??
          (await caches.match("./")) ??
          (await caches.match("/"));
        return cached ?? new Response("Offline", { status: 503 });
      })
  );
});

self.addEventListener("push", (event: PushEvent) => {
  let payload: PushPayload = {
    title: "Yessenov Buffet · 2-қабат",
    body: "Тапсырысыңыз немесе жаңа піскен өнім туралы жаңарту бар!",
    url: self.registration.scope || "./",
  };
  if (event.data) {
    try {
      const parsed: unknown = event.data.json();
      if (parsed && typeof parsed === "object") {
        const record = parsed as Record<string, unknown>;
        payload = {
          title:
            typeof record.title === "string" && record.title
              ? record.title
              : payload.title,
          body:
            typeof record.body === "string" && record.body
              ? record.body
              : payload.body,
          url:
            typeof record.url === "string" && record.url
              ? record.url
              : payload.url,
        };
      }
    } catch {
      payload.body = event.data.text() || payload.body;
    }
  }

  event.waitUntil(
    self.registration.showNotification(payload.title, {
      body: payload.body,
      icon: "./icons/icon-192.png",
      badge: "./icons/icon-192.png",
      data: { url: payload.url },
    })
  );
});

self.addEventListener("notificationclick", (event: NotificationEvent) => {
  event.notification.close();
  const rawData = event.notification.data as
    | NotificationPayloadData
    | null
    | undefined;
  const targetUrl =
    rawData && typeof rawData.url === "string" && rawData.url
      ? rawData.url
      : self.registration.scope || "./";
  event.waitUntil(
    self.clients
      .matchAll({ type: "window", includeUncontrolled: true })
      .then((clients) => {
        for (const client of clients) {
          if ("focus" in client) {
            return client.focus();
          }
        }
        return self.clients.openWindow(targetUrl);
      })
  );
});
