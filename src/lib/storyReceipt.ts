import { getCustomDrinkRecipeText } from "../data/drinkBuilder.ts";
import type { Order } from "../data/menu.ts";

export type StoryThemeId = "mango" | "espresso" | "berry";

export interface StoryThemeDef {
  id: StoryThemeId;
  label: string;
  bgTop: string;
  bgBottom: string;
  accent: string;
  badgeText: string;
}

export interface StoryReceiptPayload {
  order: Order;
  studentName?: string;
  facultyName?: string;
  rankLabel?: string;
  fortuneText?: string;
  yusikMoodLabel?: string;
  lang: "kk" | "ru";
  themeId?: StoryThemeId;
}

export const STORY_THEMES: ReadonlyArray<StoryThemeDef> = [
  {
    id: "mango",
    label: "Күн шуағы",
    bgTop: "#F05A28",
    bgBottom: "#F59E0B",
    accent: "#F05A28",
    badgeText: "#FFFBF5",
  },
  {
    id: "espresso",
    label: "Түнгі Каспий",
    bgTop: "#231815",
    bgBottom: "#6B341E",
    accent: "#F59E0B",
    badgeText: "#FFFBF5",
  },
  {
    id: "berry",
    label: "Жидек миксі",
    bgTop: "#E11D74",
    bgBottom: "#F05A28",
    accent: "#E11D74",
    badgeText: "#FFFBF5",
  },
];

export function formatStoryShareText(
  payload: StoryReceiptPayload,
  translate: (text: string) => string
): string {
  const lines: string[] = [];
  lines.push(`Yessenov Buffet · #${payload.order.id}`);
  if (payload.studentName?.trim()) {
    lines.push(
      `${payload.studentName.trim()}${payload.facultyName ? ` · ${translate(payload.facultyName)}` : ""}`
    );
  }
  for (const item of payload.order.items.slice(0, 6)) {
    const customLabel = item.customDrink?.customName
      ? ` («${item.customDrink.customName}»)`
      : "";
    lines.push(
      `• ${translate(item.name)}${customLabel} ×${item.quantity} — ${(
        item.price * item.quantity
      ).toLocaleString("ru-RU")} ₸`
    );
  }
  lines.push(
    `${translate("Барлығы")}: ${payload.order.total.toLocaleString("ru-RU")} ₸`
  );
  if (payload.fortuneText) {
    lines.push(`🥠 «${translate(payload.fortuneText)}»`);
  }
  return lines.join("\n");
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

function truncateLine(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let out = text;
  while (out.length > 3 && ctx.measureText(`${out}…`).width > maxWidth) {
    out = out.slice(0, -1);
  }
  return `${out}…`;
}

export function renderStoryReceiptCanvas(
  canvas: HTMLCanvasElement,
  payload: StoryReceiptPayload,
  translate: (text: string) => string
): void {
  const width = 1080;
  const height = 1920;
  canvas.width = width;
  canvas.height = height;

  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  const theme =
    STORY_THEMES.find((t) => t.id === payload.themeId) ?? STORY_THEMES[0]!;

  // Background gradient
  const grad = ctx.createLinearGradient(0, 0, width, height);
  grad.addColorStop(0, theme.bgTop);
  grad.addColorStop(1, theme.bgBottom);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  // Decorative glowing foodcourt circles
  ctx.fillStyle = "rgba(255, 255, 255, 0.12)";
  ctx.beginPath();
  ctx.arc(160, 220, 210, 0, Math.PI * 2);
  ctx.fill();

  ctx.beginPath();
  ctx.arc(940, 1680, 240, 0, Math.PI * 2);
  ctx.fill();

  // Top Header Text
  ctx.textAlign = "center";
  ctx.fillStyle = "rgba(255, 255, 255, 0.9)";
  ctx.font = '700 32px "Manrope", system-ui, sans-serif';
  ctx.fillText("YESSENOV UNIVERSITY · AKTAU", width / 2, 128);

  ctx.fillStyle = "#FFFFFF";
  ctx.font = '900 64px "Nunito", system-ui, sans-serif';
  ctx.fillText(translate("Менің үзіліс чегім"), width / 2, 208);

  // Main Receipt Card
  const cardX = 88;
  const cardY = 272;
  const cardW = width - 176;
  const cardH = 1410;

  ctx.save();
  ctx.shadowColor = "rgba(35, 24, 21, 0.25)";
  ctx.shadowBlur = 44;
  ctx.shadowOffsetY = 20;
  drawRoundedRectPath(ctx, cardX, cardY, cardW, cardH, 52);
  ctx.fillStyle = "#FFFBF5";
  ctx.fill();
  ctx.restore();

  // Receipt top accent bar
  drawRoundedRectPath(ctx, cardX + 48, cardY + 52, cardW - 96, 118, 28);
  ctx.fillStyle = "#FFF1E3";
  ctx.fill();

  ctx.textAlign = "left";
  ctx.fillStyle = theme.accent;
  ctx.font = '800 30px "JetBrains Mono", monospace';
  ctx.fillText(`#${payload.order.id}`, cardX + 82, cardY + 105);

  ctx.fillStyle = "#6F5B53";
  ctx.font = '600 26px "Manrope", system-ui, sans-serif';
  const dateLabel = new Date(payload.order.createdAt).toLocaleString(
    payload.lang === "ru" ? "ru-RU" : "kk-KZ",
    { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }
  );
  ctx.fillText(dateLabel, cardX + 82, cardY + 146);

  ctx.textAlign = "right";
  ctx.fillStyle = "#231815";
  ctx.font = '800 28px "Nunito", system-ui, sans-serif';
  const badgeRight =
    payload.rankLabel || translate("2-қабат Фудкорт");
  ctx.fillText(truncateLine(ctx, badgeRight, 420), cardX + cardW - 82, cardY + 124);

  // Student + Faculty line
  let cursorY = cardY + 236;
  ctx.textAlign = "left";
  ctx.fillStyle = "#231815";
  ctx.font = '800 38px "Nunito", system-ui, sans-serif';
  const studentDisplay =
    payload.studentName?.trim() ||
    payload.order.customerName ||
    translate("Yessenov студенті");
  ctx.fillText(truncateLine(ctx, studentDisplay, cardW - 160), cardX + 64, cursorY);

  cursorY += 44;
  ctx.fillStyle = "#6F5B53";
  ctx.font = '600 28px "Manrope", system-ui, sans-serif';
  const subParts: string[] = [];
  if (payload.facultyName) subParts.push(translate(payload.facultyName));
  if (payload.order.address) subParts.push(payload.order.address);
  ctx.fillText(
    truncateLine(ctx, subParts.join(" · ") || "CANTEEN · URBO · YoGood · WeDrink", cardW - 140),
    cardX + 64,
    cursorY
  );

  // Dashed divider
  cursorY += 44;
  ctx.save();
  ctx.strokeStyle = "#FDBA74";
  ctx.lineWidth = 3;
  ctx.setLineDash([12, 10]);
  ctx.beginPath();
  ctx.moveTo(cardX + 56, cursorY);
  ctx.lineTo(cardX + cardW - 56, cursorY);
  ctx.stroke();
  ctx.restore();

  // Order Items
  cursorY += 62;
  const shownItems = payload.order.items.slice(0, 6);
  for (const item of shownItems) {
    ctx.textAlign = "left";
    ctx.fillStyle = "#231815";
    ctx.font = '700 32px "Manrope", system-ui, sans-serif';
    const itemLabel = `${translate(item.name)}${item.optionLabel ? ` (${translate(item.optionLabel)})` : ""} ×${item.quantity}`;
    ctx.fillText(truncateLine(ctx, itemLabel, cardW - 300), cardX + 64, cursorY);

    ctx.textAlign = "right";
    ctx.font = '700 32px "JetBrains Mono", monospace';
    ctx.fillText(
      `${(item.price * item.quantity).toLocaleString("ru-RU")} ₸`,
      cardX + cardW - 64,
      cursorY
    );

    if (item.customDrink) {
      cursorY += 36;
      ctx.textAlign = "left";
      ctx.fillStyle = "#E11D74";
      ctx.font = '700 24px "Manrope", system-ui, sans-serif';
      const customText = `${item.customDrink.customName ? `«${item.customDrink.customName}» · ` : ""}${getCustomDrinkRecipeText(item.customDrink, translate)}`;
      ctx.fillText(truncateLine(ctx, customText, cardW - 140), cardX + 64, cursorY);
    }

    cursorY += 66;
  }

  if (payload.order.items.length > 6) {
    ctx.textAlign = "left";
    ctx.fillStyle = "#6F5B53";
    ctx.font = '600 26px "Manrope", system-ui, sans-serif';
    ctx.fillText(
      `+ ${payload.order.items.length - 6}`,
      cardX + 64,
      cursorY - 12
    );
  }

  // Bottom Totals + Fortune + Barcode anchored neatly
  const totalBoxY = cardY + cardH - 490;
  ctx.save();
  ctx.strokeStyle = "#FDBA74";
  ctx.lineWidth = 3;
  ctx.setLineDash([12, 10]);
  ctx.beginPath();
  ctx.moveTo(cardX + 56, totalBoxY);
  ctx.lineTo(cardX + cardW - 56, totalBoxY);
  ctx.stroke();
  ctx.restore();

  ctx.textAlign = "left";
  ctx.fillStyle = "#6F5B53";
  ctx.font = '700 30px "Manrope", system-ui, sans-serif';
  ctx.fillText(translate("Барлығы"), cardX + 64, totalBoxY + 74);

  ctx.textAlign = "right";
  ctx.fillStyle = theme.accent;
  ctx.font = '900 58px "JetBrains Mono", monospace';
  ctx.fillText(
    `${payload.order.total.toLocaleString("ru-RU")} ₸`,
    cardX + cardW - 64,
    totalBoxY + 84
  );

  // Fortune / Mascot Quote Card
  const quoteBoxY = totalBoxY + 132;
  drawRoundedRectPath(ctx, cardX + 48, quoteBoxY, cardW - 96, 178, 32);
  ctx.fillStyle = "#FFF6EC";
  ctx.fill();
  ctx.strokeStyle = "#FED7AA";
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.textAlign = "left";
  ctx.fillStyle = "#D94618";
  ctx.font = '800 24px "Manrope", system-ui, sans-serif';
  ctx.fillText(
    `🦭 ${translate("Юсик және сәттілік болжамы")}`,
    cardX + 82,
    quoteBoxY + 52
  );

  ctx.fillStyle = "#231815";
  ctx.font = '700 28px "Nunito", system-ui, sans-serif';
  const fortuneQuote = payload.fortuneText
    ? translate(payload.fortuneText)
    : payload.yusikMoodLabel
      ? translate(payload.yusikMoodLabel)
      : translate("Бүгін үзіліс ең дәмді өтеді!");
  ctx.fillText(
    `«${truncateLine(ctx, fortuneQuote, cardW - 170)}»`,
    cardX + 82,
    quoteBoxY + 114
  );

  // Decorative Receipt Barcode
  const barcodeY = cardY + cardH - 130;
  const barCount = 46;
  const startBarX = cardX + 120;
  const barStep = (cardW - 240) / barCount;
  ctx.fillStyle = "#231815";
  for (let i = 0; i < barCount; i++) {
    const barW = i % 3 === 0 ? 7 : i % 2 === 0 ? 4 : 9;
    ctx.fillRect(startBarX + i * barStep, barcodeY, barW, 56);
  }

  ctx.textAlign = "center";
  ctx.fillStyle = "#8C756A";
  ctx.font = '700 22px "JetBrains Mono", monospace';
  ctx.fillText(
    `YESSENOV-BUFFET · #${payload.order.id}`,
    width / 2,
    barcodeY + 92
  );

  // Bottom footer tagline on canvas background
  ctx.fillStyle = "#FFFFFF";
  ctx.font = '800 30px "Nunito", system-ui, sans-serif';
  ctx.fillText(
    "CANTEEN · URBO · YoGood · WeDrink",
    width / 2,
    height - 124
  );
  ctx.fillStyle = "rgba(255, 255, 255, 0.85)";
  ctx.font = '600 26px "Manrope", system-ui, sans-serif';
  ctx.fillText(
    "augustine0-lab.github.io/yessenov-buffet",
    width / 2,
    height - 76
  );
}
