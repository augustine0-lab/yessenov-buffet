import {
  formatClassroomAddress,
  getBuildingById,
} from "../data/classrooms.ts";
import type { CampusBuildingId } from "../data/classrooms.ts";
import { getEffectiveDishPrice } from "../data/menu.ts";
import type { MenuItem, VenueName } from "../data/menu.ts";

export type GiftThemeId = "peach_love" | "espresso_gold" | "berry_spark";

export interface GiftThemeDef {
  id: GiftThemeId;
  label: string;
  bgTop: string;
  bgBottom: string;
  accent: string;
  chipBg: string;
}

export interface GiftCardPayload {
  recipientName: string;
  senderName: string;
  anonymous: boolean;
  buildingId: CampusBuildingId;
  floor: number;
  room: string;
  dish: MenuItem;
  message: string;
  themeId: GiftThemeId;
}

export const GIFT_THEMES: ReadonlyArray<GiftThemeDef> = [
  {
    id: "peach_love",
    label: "Шабдалы жылуы",
    bgTop: "#F05A28",
    bgBottom: "#F472B6",
    accent: "#F05A28",
    chipBg: "#FFF1E3",
  },
  {
    id: "espresso_gold",
    label: "Алтын эспрессо",
    bgTop: "#231815",
    bgBottom: "#9A4D1F",
    accent: "#D97706",
    chipBg: "#FEF3C7",
  },
  {
    id: "berry_spark",
    label: "Жидек ұшқыны",
    bgTop: "#E11D74",
    bgBottom: "#7C3AED",
    accent: "#E11D74",
    chipBg: "#FCE7F3",
  },
];

export const GIFT_MESSAGE_TEMPLATES: ReadonlyArray<string> = [
  "Сәтті сабақ! Бұл кофе сенікі ☕",
  "Қорғауда тек А+ бағасы тілеймін! 🚀",
  "Үзілісте сәл демалып ал 😊",
  "Көңіл-күйің бүгін керемет болсын ✨",
  "Жақсы адамға — дәмді сыйлық ❤️",
  "Ұйқыңды ашатын құпия қуат ⚡",
];

const PREFERRED_VENUES: ReadonlyArray<VenueName> = [
  "URBO coffee",
  "WeDrink",
  "YoGood",
  "CANTEEN",
];

export function pickGiftCatalogItems(
  menuItems: ReadonlyArray<MenuItem>,
  limit = 12
): MenuItem[] {
  const available = menuItems.filter((item) => item.available !== false);
  const pool = available.length > 0 ? available : [...menuItems];
  const picks: MenuItem[] = [];
  const used = new Set<string>();

  const perVenueLimit = Math.max(2, Math.ceil(limit / PREFERRED_VENUES.length));
  for (const venue of PREFERRED_VENUES) {
    const venueItems = pool.filter((item) => item.venue === venue);
    const ranked = [
      ...venueItems.filter((item) =>
        /латте|капучино|раф|боба|манго|құлпынай|клубник|йогурт|круассан|самса|балмұздақ|сандей|сандэ|чай|шай|смузи/i.test(
          `${item.name} ${item.category}`
        )
      ),
      ...venueItems,
    ];
    let added = 0;
    for (const dish of ranked) {
      if (used.has(dish.id)) continue;
      used.add(dish.id);
      picks.push(dish);
      added += 1;
      if (added >= perVenueLimit || picks.length >= limit) break;
    }
    if (picks.length >= limit) break;
  }

  for (const dish of pool) {
    if (picks.length >= limit) break;
    if (used.has(dish.id)) continue;
    used.add(dish.id);
    picks.push(dish);
  }
  return picks;
}

export function resolveGiftSenderLabel(
  senderName: string,
  anonymous: boolean,
  translate: (s: string) => string = (s) => s
): string {
  if (anonymous) return translate("Құпия жанкүйер ❤️");
  const clean = senderName.trim();
  return clean || translate("Досың");
}

export function buildGiftOrderComment(
  payload: GiftCardPayload,
  translate: (s: string) => string = (s) => s
): string {
  const recipient = payload.recipientName.trim() || translate("Досым");
  const sender = resolveGiftSenderLabel(
    payload.senderName,
    payload.anonymous,
    translate
  );
  const message =
    payload.message.trim() || translate(GIFT_MESSAGE_TEMPLATES[0]!);
  const header = `🎁 ${translate("СЫЙЛЫҚ")} · ${translate("Кімге")}: ${recipient} · ${translate("Кімнен")}: ${sender}`;
  return `${header} · ${translate(payload.dish.name)} · «${message}»`;
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.arcTo(x + w, y, x + w, y + radius, radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.arcTo(x + w, y + h, x + w - radius, y + h, radius);
  ctx.lineTo(x + radius, y + h);
  ctx.arcTo(x, y + h, x, y + h - radius, radius);
  ctx.lineTo(x, y + radius);
  ctx.arcTo(x, y, x + radius, y, radius);
  ctx.closePath();
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const lines: string[] = [];
  let line = "";
  for (const word of words) {
    const candidate = line ? `${line} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      line = candidate;
    } else {
      if (line) lines.push(line);
      line = word;
      if (lines.length === maxLines - 1) break;
    }
  }
  if (line && lines.length < maxLines) lines.push(line);
  return lines.slice(0, maxLines);
}

export function renderGiftCardCanvas(
  canvas: HTMLCanvasElement,
  payload: GiftCardPayload,
  translate: (s: string) => string = (s) => s
): void {
  const W = 1080;
  const H = 1350;
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  const theme =
    GIFT_THEMES.find((t) => t.id === payload.themeId) ?? GIFT_THEMES[0]!;

  // Background gradient
  const grad = ctx.createLinearGradient(0, 0, W, H);
  grad.addColorStop(0, theme.bgTop);
  grad.addColorStop(1, theme.bgBottom);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  // Decorative bokeh circles
  ctx.save();
  ctx.fillStyle = "rgba(255,255,255,0.12)";
  ctx.beginPath();
  ctx.arc(160, 180, 180, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(960, 1180, 230, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "rgba(255,246,236,0.09)";
  ctx.beginPath();
  ctx.arc(920, 260, 120, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Top badge
  ctx.save();
  drawRoundedRectPath(ctx, 290, 74, 500, 66, 33);
  ctx.fillStyle = "rgba(255,255,255,0.22)";
  ctx.fill();
  ctx.fillStyle = "#FFFFFF";
  ctx.font = "800 30px system-ui, -apple-system, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(`🎁 YESSENOV · ${translate("СЫЙЛЫҚ")}`, W / 2, 108);
  ctx.restore();

  // Main postcard panel
  ctx.save();
  ctx.shadowColor = "rgba(35,24,21,0.22)";
  ctx.shadowBlur = 42;
  ctx.shadowOffsetY = 18;
  drawRoundedRectPath(ctx, 84, 192, W - 168, 966, 52);
  ctx.fillStyle = "#FFFBF5";
  ctx.fill();
  ctx.restore();

  // Recipient header
  const recipient = payload.recipientName.trim() || translate("Досым");
  const sender = resolveGiftSenderLabel(
    payload.senderName,
    payload.anonymous,
    translate
  );
  const address = formatClassroomAddress(
    payload.buildingId,
    payload.floor,
    payload.room
  );
  const buildingShort =
    getBuildingById(payload.buildingId)?.shortName ?? translate("Бас корпус");
  const { price } = getEffectiveDishPrice(payload.dish, Date.now());

  ctx.textAlign = "center";
  ctx.fillStyle = "#A8A29E";
  ctx.font = "700 26px system-ui, -apple-system, sans-serif";
  ctx.fillText(translate("Кімге арналған"), W / 2, 276);

  ctx.fillStyle = "#231815";
  ctx.font = "900 62px system-ui, -apple-system, sans-serif";
  ctx.fillText(recipient.slice(0, 22), W / 2, 344);

  // Location pill
  ctx.save();
  const locText = `📍 ${address || buildingShort}`;
  ctx.font = "700 28px system-ui, -apple-system, sans-serif";
  const pillW = Math.min(820, Math.max(360, ctx.measureText(locText).width + 76));
  drawRoundedRectPath(ctx, (W - pillW) / 2, 398, pillW, 64, 32);
  ctx.fillStyle = theme.chipBg;
  ctx.fill();
  ctx.fillStyle = theme.accent;
  ctx.textBaseline = "middle";
  ctx.fillText(locText, W / 2, 431);
  ctx.restore();

  // Gift dish showcase box
  ctx.save();
  drawRoundedRectPath(ctx, 148, 514, W - 296, 220, 36);
  ctx.fillStyle = "#FFFFFF";
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = "#FED7AA";
  ctx.stroke();

  ctx.fillStyle = "#F05A28";
  ctx.font = "800 26px system-ui, -apple-system, sans-serif";
  ctx.fillText(payload.dish.venue.toUpperCase(), W / 2, 574);

  ctx.fillStyle = "#231815";
  ctx.font = "900 42px system-ui, -apple-system, sans-serif";
  const dishLines = wrapTextLines(ctx, translate(payload.dish.name), W - 360, 2);
  dishLines.forEach((ln, idx) => {
    ctx.fillText(ln, W / 2, 636 + idx * 48);
  });

  if (dishLines.length === 1) {
    ctx.fillStyle = "#78716C";
    ctx.font = "700 28px system-ui, -apple-system, sans-serif";
    ctx.fillText(`${price.toLocaleString("ru-RU")} ₸ · ${payload.dish.weight}`, W / 2, 692);
  }
  ctx.restore();

  // Message block
  const messageText =
    payload.message.trim() || translate(GIFT_MESSAGE_TEMPLATES[0]!);
  ctx.fillStyle = "#231815";
  ctx.font = "italic 700 38px Georgia, serif";
  const msgLines = wrapTextLines(ctx, `«${messageText}»`, W - 280, 4);
  const startMsgY = 826;
  msgLines.forEach((ln, idx) => {
    ctx.fillText(ln, W / 2, startMsgY + idx * 54);
  });

  // Divider + Sender
  ctx.strokeStyle = "#FED7AA";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(220, 1020);
  ctx.lineTo(W - 220, 1020);
  ctx.stroke();

  ctx.fillStyle = "#78716C";
  ctx.font = "700 26px system-ui, -apple-system, sans-serif";
  ctx.fillText(translate("Кімнен"), W / 2, 1066);

  ctx.fillStyle = theme.accent;
  ctx.font = "900 38px system-ui, -apple-system, sans-serif";
  ctx.fillText(sender.slice(0, 28), W / 2, 1114);

  // Footer caption
  ctx.fillStyle = "rgba(255,255,255,0.92)";
  ctx.font = "700 28px system-ui, -apple-system, sans-serif";
  ctx.fillText("Yessenov Buffet · 2-қабат & 59 аудитория", W / 2, 1236);
  ctx.font = "600 22px system-ui, -apple-system, sans-serif";
  ctx.fillStyle = "rgba(255,255,255,0.78)";
  ctx.fillText("yessenov-buffet · #ЮсикСыйлығы", W / 2, 1278);
}

export function downloadGiftCardPng(
  payload: GiftCardPayload,
  translate: (s: string) => string = (s) => s
): boolean {
  if (typeof document === "undefined") return false;
  try {
    const canvas = document.createElement("canvas");
    renderGiftCardCanvas(canvas, payload, translate);
    const dataUrl = canvas.toDataURL("image/png");
    const link = document.createElement("a");
    link.href = dataUrl;
    const safeName = (payload.recipientName.trim() || "friend")
      .replace(/[^\p{L}\p{N}_-]+/gu, "_")
      .slice(0, 24);
    link.download = `yessenov-gift-${safeName}.png`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    return true;
  } catch {
    return false;
  }
}
