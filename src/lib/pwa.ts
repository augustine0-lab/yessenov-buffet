import { useEffect, useState } from "react";
import { resolveAssetUrl } from "./assets";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
}

let deferredPrompt: BeforeInstallPromptEvent | null = null;
const installListeners = new Set<() => void>();

function notifyInstallListeners() {
  installListeners.forEach((cb) => cb());
}

if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferredPrompt = e as BeforeInstallPromptEvent;
    notifyInstallListeners();
  });
  window.addEventListener("appinstalled", () => {
    deferredPrompt = null;
    notifyInstallListeners();
  });
}

export async function registerServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (typeof window === "undefined" || !("serviceWorker" in navigator)) {
    return null;
  }
  try {
    return await navigator.serviceWorker.register(resolveAssetUrl("/sw.js"));
  } catch {
    return null;
  }
}

export function usePwaInstall() {
  const [canInstall, setCanInstall] = useState(() => Boolean(deferredPrompt));
  const [isInstalled, setIsInstalled] = useState(() => {
    if (typeof window === "undefined") return false;
    return window.matchMedia?.("(display-mode: standalone)").matches ?? false;
  });

  useEffect(() => {
    const sync = () => {
      setCanInstall(Boolean(deferredPrompt));
      setIsInstalled(
        window.matchMedia?.("(display-mode: standalone)").matches ?? false
      );
    };
    installListeners.add(sync);
    return () => {
      installListeners.delete(sync);
    };
  }, []);

  async function promptInstall(): Promise<boolean> {
    if (!deferredPrompt) return false;
    try {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      deferredPrompt = null;
      notifyInstallListeners();
      return choice.outcome === "accepted";
    } catch {
      return false;
    }
  }

  return { canInstall, isInstalled, promptInstall };
}

export async function showLocalNotification(
  title: string,
  body: string
): Promise<void> {
  if (
    typeof window === "undefined" ||
    !("Notification" in window) ||
    Notification.permission !== "granted"
  ) {
    return;
  }

  const iconUrl = resolveAssetUrl("/icons/icon-192.png");

  try {
    if ("serviceWorker" in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg) {
        await reg.showNotification(title, {
          body,
          icon: iconUrl,
          badge: iconUrl,
        });
        return;
      }
    }
  } catch {
    // Fallback to Notification constructor below
  }

  try {
    new Notification(title, {
      body,
      icon: iconUrl,
    });
  } catch {
    // Ignore browser Notification API errors in restricted iframes
  }
}

function getOrCreateClientEndpoint(): string {
  const storageKey = "silo-push-client-id";
  let clientId = "";
  try {
    clientId = localStorage.getItem(storageKey) || "";
    if (!clientId) {
      clientId =
        typeof crypto !== "undefined" && "randomUUID" in crypto
          ? crypto.randomUUID()
          : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
      localStorage.setItem(storageKey, clientId);
    }
  } catch {
    clientId = `${Date.now().toString(36)}`;
  }
  const origin =
    typeof window !== "undefined"
      ? window.location.origin
      : "https://yessenov-buffet.local";
  return `${origin}/push-client/${encodeURIComponent(clientId)}`;
}

export async function registerClientPushPreference(
  topics: string[] = ["orders", "fresh-batch"]
): Promise<void> {
  try {
    let subscriptionPayload: Record<string, unknown> | null = null;
    if (typeof window !== "undefined" && "serviceWorker" in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg && "pushManager" in reg) {
        const existing = await reg.pushManager.getSubscription();
        if (existing) {
          subscriptionPayload = existing.toJSON() as Record<string, unknown>;
        }
      }
    }

    const body = subscriptionPayload
      ? { subscription: subscriptionPayload, topics }
      : { endpoint: getOrCreateClientEndpoint(), topics };

    await fetch("/api/push/subscribe", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  } catch {
    // Non-blocking preference sync
  }
}
