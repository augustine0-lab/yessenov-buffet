import type { MenuItem } from "../data/menu.ts";

export const PANIC_DURATION_SECONDS = 300;
export const PANIC_EXPRESS_COMMENT =
  "⚡ Сабаққа 5 мин қалды — мүмкіндігінше тез дайындауды сұраймын!";
export const PANIC_EXPRESS_COMBO_IDS = [
  "canteen-samsa",
  "canteen-cold-drinks",
] as const;

export function isPanicQuickItem(item: MenuItem): boolean {
  if (item.available === false) return false;
  if (!item.isMadeToOrder) {
    return typeof item.stockCount !== "number" || item.stockCount > 0;
  }
  return item.prepMinutes <= 2;
}

export function filterPanicMenuItems(
  items: ReadonlyArray<MenuItem>
): MenuItem[] {
  return items.filter(isPanicQuickItem).sort((a, b) => {
    const aShelf = a.isMadeToOrder ? 1 : 0;
    const bShelf = b.isMadeToOrder ? 1 : 0;
    if (aShelf !== bShelf) return aShelf - bShelf;
    if (a.prepMinutes !== b.prepMinutes) return a.prepMinutes - b.prepMinutes;
    return a.price - b.price;
  });
}

export function formatPanicTimer(secondsLeft: number): string {
  const clamped = Math.max(0, Math.floor(secondsLeft));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}
