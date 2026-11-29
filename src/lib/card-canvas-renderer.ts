import type { CardTierKey, CardVariant } from "@/lib/card-collection";
import { resolveStemVisual } from "@/lib/elementVisuals";
import { buildNatureStory, buildTodayCardStory } from "@/lib/nature-story";
import type { ElementKey, SajuReport, TodayFortuneReport } from "@/lib/saju-types";

export interface RenderDaltoCardParams {
  kind: "today" | "saju";
  ratio: "9:16" | "4:5";
  variant: CardVariant;
  report: SajuReport;
  liveToday: TodayFortuneReport;
  fileName: string;
  imageSrc?: string;
  isStemScene?: boolean;
}

export interface RenderedCardResult {
  blob: Blob;
  dataUrl: string;
  file: File;
  fileName: string;
  width: number;
  height: number;
}

interface TierCanvasPalette {
  bgTop: string;
  bgBottom: string;
  panelTop: string;
  panelBottom: string;
  pillGradStart: string;
  pillGradEnd: string;
  accentText: string;
}

const TIER_PALETTE: Record<CardTierKey, TierCanvasPalette> = {
  SSR: {
    bgTop: "#fef3c7",
    bgBottom: "#f3e8ff",
    panelTop: "#fffaf0",
    panelBottom: "#faf5ff",
    pillGradStart: "#d97706",
    pillGradEnd: "#7c3aed",
    accentText: "#8a4b08",
  },
  SR: {
    bgTop: "#ede9fe",
    bgBottom: "#fff7ed",
    panelTop: "#faf7ff",
    panelBottom: "#fff9f3",
    pillGradStart: "#7c3aed",
    pillGradEnd: "#ec4899",
    accentText: "#5b21b6",
  },
  S: {
    bgTop: "#fce7f3",
    bgBottom: "#f4ecff",
    panelTop: "#fff8fc",
    panelBottom: "#fdf6ff",
    pillGradStart: "#ec4899",
    pillGradEnd: "#f97316",
    accentText: "#9d174d",
  },
  A: {
    bgTop: "#e0e7ff",
    bgBottom: "#fff7ed",
    panelTop: "#f8f9ff",
    panelBottom: "#fffaf4",
    pillGradStart: "#4f46e5",
    pillGradEnd: "#8b5cf6",
    accentText: "#3730a3",
  },
};

const EL_CANVAS_COLORS: Record<
  ElementKey,
  { bg: string; border: string; text: string }
> = {
  wood: { bg: "#eaf9f0", border: "#a7e6c0", text: "#11643b" },
  fire: { bg: "#fff0ee", border: "#ffc1b8", text: "#9b271c" },
  earth: { bg: "#fff7e5", border: "#f4d794", text: "#7c5009" },
  metal: { bg: "#eff5ff", border: "#bed6fb", text: "#1f4287" },
  water: { bg: "#f3efff", border: "#cfc1fb", text: "#4c2889" },
};

const SANS_FONT =
  '"Noto Sans KR", "Apple SD Gothic Neo", "Malgun Gothic", -apple-system, sans-serif';
const SERIF_FONT =
  '"Noto Serif KR", "AppleMyungjo", Georgia, "Malgun Gothic", serif';

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = async () => {
      try {
        if (typeof img.decode === "function") {
          await img.decode();
        }
      } catch {
        // ignore decode rejection after onload
      }
      resolve(img);
    };
    img.onerror = () => reject(new Error(`Failed to load image: ${src}`));
    img.src = src;
  });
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
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function fillRoundedBox(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  fill: string | CanvasGradient,
  stroke?: string,
  lineWidth = 2
) {
  ctx.save();
  drawRoundedRectPath(ctx, x, y, w, h, r);
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lineWidth;
    ctx.stroke();
  }
  ctx.restore();
}

function drawImageCoverAnchored(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  dx: number,
  dy: number,
  dw: number,
  dh: number,
  anchorY = 0.2
) {
  const iw = img.naturalWidth || img.width || dw;
  const ih = img.naturalHeight || img.height || dh;
  const srcRatio = iw / ih;
  const dstRatio = dw / dh;

  let sx = 0;
  let sy = 0;
  let sw = iw;
  let sh = ih;

  if (srcRatio > dstRatio) {
    // Source wider than target: crop horizontally centered
    sw = ih * dstRatio;
    sx = (iw - sw) * 0.5;
  } else {
    // Source taller than target: crop vertically using anchorY (0.2 keeps ears/head)
    sh = iw / dstRatio;
    sy = (ih - sh) * anchorY;
  }

  ctx.drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh);
}

function truncateSingleLine(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let out = text;
  while (out.length > 1 && ctx.measureText(`${out}…`).width > maxWidth) {
    out = out.slice(0, -1);
  }
  return `${out}…`;
}

function wrapLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const clean = text.replace(/\s+/g, " ").trim();
  if (!clean) return [];
  const lines: string[] = [];
  let current = "";
  const chars = Array.from(clean);

  for (let i = 0; i < chars.length; i += 1) {
    const ch = chars[i];
    const test = current + ch;
    if (ctx.measureText(test).width <= maxWidth) {
      current = test;
    } else {
      // Try breaking cleanly on the last space within current line if available
      const lastSpace = current.lastIndexOf(" ");
      if (lastSpace > current.length * 0.45) {
        lines.push(current.slice(0, lastSpace).trim());
        current = `${current.slice(lastSpace + 1)}${ch}`.trimStart();
      } else {
        lines.push(current.trim());
        current = ch === " " ? "" : ch;
      }
      if (lines.length === maxLines - 1) {
        const rest = `${current}${chars.slice(i + 1).join("")}`.trim();
        if (rest) {
          lines.push(truncateSingleLine(ctx, rest, maxWidth));
        }
        return lines;
      }
    }
  }
  if (current.trim()) {
    lines.push(current.trim());
  }
  return lines.slice(0, maxLines);
}

function drawWrappedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number,
  maxLines: number,
  align: CanvasTextAlign = "left"
): number {
  const lines = wrapLines(ctx, text, maxWidth, maxLines);
  ctx.save();
  ctx.textAlign = align;
  ctx.textBaseline = "top";
  lines.forEach((line, idx) => {
    ctx.fillText(line, x, y + idx * lineHeight);
  });
  ctx.restore();
  return lines.length * lineHeight;
}

function drawPill(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  h: number,
  text: string,
  fill: string | CanvasGradient,
  textColor: string,
  font: string,
  padX = 24,
  border?: string,
  alignRightAtX?: number
): number {
  ctx.save();
  ctx.font = font;
  const tw = Math.ceil(ctx.measureText(text).width);
  const w = tw + padX * 2;
  const drawX = alignRightAtX !== undefined ? alignRightAtX - w : x;
  fillRoundedBox(ctx, drawX, y, w, h, h / 2, fill, border, 2);
  ctx.fillStyle = textColor;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, drawX + w / 2, y + h / 2 + 1);
  ctx.restore();
  return w;
}

export async function renderDaltoCardPng(
  params: RenderDaltoCardParams
): Promise<RenderedCardResult> {
  const {
    kind,
    ratio,
    variant,
    report,
    liveToday,
    fileName,
    imageSrc,
    isStemScene = true,
  } = params;

  if (typeof document !== "undefined" && document.fonts?.ready) {
    await Promise.race([
      document.fonts.ready,
      new Promise((r) => setTimeout(r, 1200)),
    ]);
  }

  const width = 1080;
  const height = ratio === "9:16" ? 1920 : 1350;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;

  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Canvas 2D context unavailable");
  }

  const palette = TIER_PALETTE[variant.tier];
  const nature = buildNatureStory(report);
  const todayStory = buildTodayCardStory(report, liveToday);
  const dayPillar =
    report.pillars.find((p) => p.label === "일주") ?? report.pillars[1];
  const stemVisual = resolveStemVisual(report.dayMasterHanja);

  // Outer card background
  const bgGrad = ctx.createLinearGradient(0, 0, width, height);
  bgGrad.addColorStop(0, palette.bgTop);
  bgGrad.addColorStop(1, palette.bgBottom);
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, width, height);

  const imgHeight =
    kind === "today"
      ? ratio === "9:16"
        ? 980
        : 620
      : ratio === "9:16"
      ? 870
      : 540;

  // Load and draw full-bleed scenic Dalto hero illustration
  const heroSrc = imageSrc || stemVisual.bgImage;
  const heroImg = await loadImageElement(heroSrc);
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, width, imgHeight);
  ctx.clip();
  drawImageCoverAnchored(
    ctx,
    heroImg,
    0,
    0,
    width,
    imgHeight,
    isStemScene ? 0.58 : ratio === "4:5" ? 0.34 : 0.22
  );

  // Soft bottom fade blend into panel
  const fadeGrad = ctx.createLinearGradient(0, imgHeight - 135, 0, imgHeight);
  fadeGrad.addColorStop(0, "rgba(255,250,240,0)");
  fadeGrad.addColorStop(1, palette.panelTop);
  ctx.fillStyle = fadeGrad;
  ctx.fillRect(0, imgHeight - 135, width, 135);
  ctx.restore();

  // Top floating pills inside image area
  const tierPillGrad = ctx.createLinearGradient(width - 340, 36, width - 42, 36);
  tierPillGrad.addColorStop(0, palette.pillGradStart);
  tierPillGrad.addColorStop(1, palette.pillGradEnd);

  if (kind === "today") {
    drawPill(
      ctx,
      42,
      36,
      54,
      `${todayStory.todayElementEmoji} ${todayStory.todayDateShort} · ${todayStory.todayElementNameKo}의 날`,
      "rgba(255,255,255,0.92)",
      "#4b3880",
      `800 24px ${SANS_FONT}`,
      22,
      "#ffffff"
    );
    drawPill(
      ctx,
      0,
      36,
      54,
      `🍀 ${todayStory.score}점 · ${variant.tier}`,
      tierPillGrad,
      "#ffffff",
      `900 24px ${SANS_FONT}`,
      22,
      undefined,
      width - 42
    );
    if (isStemScene) {
      drawPill(
        ctx,
        42,
        imgHeight - 72,
        44,
        `${stemVisual.emoji} 나의 오행 · ${stemVisual.themeLabel}(${stemVisual.stemLabelKo})`,
        "rgba(255,255,255,0.90)",
        "#36275c",
        `800 21px ${SANS_FONT}`,
        20,
        "#ffffff"
      );
    }
  } else {
    drawPill(
      ctx,
      42,
      36,
      54,
      isStemScene
        ? `${stemVisual.emoji} ${stemVisual.themeLabel}(${stemVisual.stemLabelKo})`
        : `${nature.stemEmoji} ${nature.stemShortName} · ${variant.code}`,
      "rgba(255,255,255,0.92)",
      "#4b3880",
      `800 23px ${SANS_FONT}`,
      22,
      "#ffffff"
    );
    drawPill(
      ctx,
      0,
      36,
      54,
      `${variant.tier} · ${variant.title}`,
      tierPillGrad,
      "#ffffff",
      `800 23px ${SANS_FONT}`,
      22,
      undefined,
      width - 42
    );
  }

  // Lower panel background + crisp divider
  const panelGrad = ctx.createLinearGradient(0, imgHeight, 0, height);
  panelGrad.addColorStop(0, palette.panelTop);
  panelGrad.addColorStop(1, palette.panelBottom);
  ctx.fillStyle = panelGrad;
  ctx.fillRect(0, imgHeight, width, height - imgHeight);

  ctx.fillStyle = "rgba(255,255,255,0.95)";
  ctx.fillRect(0, imgHeight, width, 4);

  const padX = 48;
  const contentW = width - padX * 2; // 984

  if (kind === "today") {
    const is916 = ratio === "9:16";
    // 1) Meta Row
    const metaY = imgHeight + (is916 ? 26 : 22);
    ctx.save();
    ctx.font = `800 27px ${SANS_FONT}`;
    ctx.fillStyle = palette.accentText;
    ctx.textBaseline = "top";
    ctx.textAlign = "left";
    ctx.fillText(
      truncateSingleLine(
        ctx,
        `${report.input.name} · ${nature.stemEmoji} ${todayStory.myShortName}`,
        480
      ),
      padX,
      metaY
    );
    ctx.fillStyle = "#475569";
    ctx.textAlign = "right";
    ctx.fillText(
      truncateSingleLine(ctx, `${variant.code} · ${variant.title}`, 480),
      width - padX,
      metaY
    );
    ctx.restore();

    // 2) Story box
    const storyY = metaY + (is916 ? 48 : 42);
    const storyH = is916 ? 252 : 196;
    fillRoundedBox(
      ctx,
      padX,
      storyY,
      contentW,
      storyH,
      30,
      "rgba(255,255,255,0.95)",
      "rgba(255,255,255,1)",
      3
    );

    ctx.save();
    ctx.fillStyle = "#2b2242";
    ctx.font = `900 ${is916 ? 35 : 30}px ${SERIF_FONT}`;
    const titleUsedH = drawWrappedText(
      ctx,
      `“${todayStory.cardTitle}”`,
      width / 2,
      storyY + (is916 ? 24 : 18),
      contentW - 64,
      is916 ? 46 : 38,
      2,
      "center"
    );
    ctx.fillStyle = "#475569";
    ctx.font = `600 ${is916 ? 25 : 21}px ${SANS_FONT}`;
    drawWrappedText(
      ctx,
      todayStory.storyBody,
      width / 2,
      storyY + (is916 ? 34 : 24) + titleUsedH,
      contentW - 72,
      is916 ? 36 : 29,
      3,
      "center"
    );
    ctx.restore();

    // 3) Check / Caution grid
    const gridY = storyY + storyH + (is916 ? 22 : 16);
    const boxGap = 24;
    const boxW = (contentW - boxGap) / 2;
    const boxH = is916 ? 330 : 254;

    fillRoundedBox(
      ctx,
      padX,
      gridY,
      boxW,
      boxH,
      28,
      "#eefbf5",
      "#a7f3d0",
      3
    );
    fillRoundedBox(
      ctx,
      padX + boxW + boxGap,
      gridY,
      boxW,
      boxH,
      28,
      "#fff3f5",
      "#fecdd3",
      3
    );

    ctx.save();
    ctx.textBaseline = "top";
    ctx.textAlign = "left";
    ctx.font = `800 24px ${SANS_FONT}`;
    ctx.fillStyle = "#047857";
    ctx.fillText("✅ 오늘 체크", padX + 28, gridY + 26);

    ctx.fillStyle = "#be123c";
    ctx.fillText("⚠️ 오늘 주의", padX + boxW + boxGap + 28, gridY + 26);

    ctx.fillStyle = "#1e293b";
    ctx.font = `700 ${is916 ? 25 : 23}px ${SANS_FONT}`;
    drawWrappedText(
      ctx,
      todayStory.checkText,
      padX + 28,
      gridY + 72,
      boxW - 56,
      is916 ? 37 : 33,
      5,
      "left"
    );
    drawWrappedText(
      ctx,
      todayStory.cautionText,
      padX + boxW + boxGap + 28,
      gridY + 72,
      boxW - 56,
      is916 ? 37 : 33,
      5,
      "left"
    );
    ctx.restore();

    // 4) 9:16 Lucky Time & Direction bar
    if (is916) {
      const barY = gridY + boxH + 24;
      const barH = 82;
      fillRoundedBox(
        ctx,
        padX,
        barY,
        contentW,
        barH,
        24,
        "rgba(255,255,255,0.92)",
        "#ede9fe",
        2
      );
      ctx.save();
      ctx.font = `800 25px ${SANS_FONT}`;
      ctx.textBaseline = "middle";
      ctx.fillStyle = "#334155";
      ctx.textAlign = "left";
      ctx.fillText(
        truncateSingleLine(ctx, `⏰ ${liveToday.luckyTime}`, 510),
        padX + 28,
        barY + barH / 2 + 1
      );
      ctx.fillStyle = "#6d28d9";
      ctx.textAlign = "right";
      ctx.fillText(
        truncateSingleLine(ctx, `🧭 ${liveToday.luckyDirection}`, 400),
        width - padX - 28,
        barY + barH / 2 + 1
      );
      ctx.restore();
    }

    // 5) Watermark footer
    const footY = height - (is916 ? 78 : 66);
    ctx.save();
    ctx.textBaseline = "middle";
    ctx.font = `800 25px ${SANS_FONT}`;
    ctx.fillStyle = "#55447a";
    ctx.textAlign = "left";
    ctx.fillText(
      truncateSingleLine(
        ctx,
        `✨ #행운${todayStory.score}점 #${todayStory.todayElementTag}`,
        620
      ),
      padX,
      footY
    );
    ctx.font = `900 29px ${SERIF_FONT}`;
    ctx.fillStyle = "#3b2c63";
    ctx.textAlign = "right";
    ctx.fillText("🐇 daltosaju.com", width - padX, footY);
    ctx.restore();
  } else {
    // SAJU MODE
    const is916 = ratio === "9:16";
    // 1) Meta Row
    const metaY = imgHeight + (is916 ? 24 : 20);
    ctx.save();
    ctx.font = `800 ${is916 ? 27 : 25}px ${SANS_FONT}`;
    ctx.fillStyle = palette.accentText;
    ctx.textBaseline = "top";
    ctx.textAlign = "left";
    ctx.fillText(
      truncateSingleLine(
        ctx,
        `${report.input.name} · ${dayPillar.hangul}(${dayPillar.hanja})일주`,
        540
      ),
      padX,
      metaY
    );
    ctx.fillStyle = "#475569";
    ctx.textAlign = "right";
    ctx.fillText(
      truncateSingleLine(ctx, variant.title, 420),
      width - padX,
      metaY
    );
    ctx.restore();

    // 2) Summary box
    const sumY = metaY + (is916 ? 48 : 40);
    const sumH = is916 ? 220 : 168;
    fillRoundedBox(
      ctx,
      padX,
      sumY,
      contentW,
      sumH,
      30,
      "rgba(255,255,255,0.95)",
      "#ffffff",
      3
    );

    ctx.save();
    ctx.fillStyle = "#2b2242";
    ctx.font = `900 ${is916 ? 33 : 27}px ${SERIF_FONT}`;
    const headUsedH = drawWrappedText(
      ctx,
      `“${nature.cardHeadline}”`,
      width / 2,
      sumY + (is916 ? 22 : 16),
      contentW - 60,
      is916 ? 42 : 34,
      2,
      "center"
    );
    ctx.fillStyle = "#334155";
    ctx.font = `600 ${is916 ? 23 : 19}px ${SANS_FONT}`;
    drawWrappedText(
      ctx,
      nature.cardDesireSummary,
      width / 2,
      sumY + (is916 ? 30 : 22) + headUsedH,
      contentW - 70,
      is916 ? 32 : 26,
      2,
      "center"
    );
    ctx.restore();

    // 3) 2x2 Desire Grid
    const gridY = sumY + sumH + (is916 ? 20 : 14);
    const boxGap = 18;
    const boxW = (contentW - boxGap) / 2;
    const boxH = is916 ? 190 : 138;

    const desires = [
      {
        title: "💰 재물·돈",
        text: nature.desireWealth,
        bg: "#fff9eb",
        border: "#fde68a",
        titleColor: "#b45309",
      },
      {
        title: "🩺 건강·체질",
        text: nature.desireHealth,
        bg: "#eefbf5",
        border: "#a7f3d0",
        titleColor: "#047857",
      },
      {
        title: "💘 연애·귀인",
        text: nature.desireLove,
        bg: "#fff3f7",
        border: "#fbcfe8",
        titleColor: "#be123c",
      },
      {
        title: "🍀 개운 처방",
        text: nature.desireCarry,
        bg: "#f5f3ff",
        border: "#ddd6fe",
        titleColor: "#6d28d9",
      },
    ];

    desires.forEach((item, idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const bx = padX + col * (boxW + boxGap);
      const by = gridY + row * (boxH + boxGap);
      fillRoundedBox(ctx, bx, by, boxW, boxH, 24, item.bg, item.border, 2);

      ctx.save();
      ctx.textBaseline = "top";
      ctx.textAlign = "left";
      ctx.font = `800 ${is916 ? 22 : 19}px ${SANS_FONT}`;
      ctx.fillStyle = item.titleColor;
      ctx.fillText(item.title, bx + 24, by + (is916 ? 20 : 16));

      ctx.fillStyle = "#0f172a";
      ctx.font = `700 ${is916 ? 24 : 20}px ${SANS_FONT}`;
      drawWrappedText(
        ctx,
        item.text,
        bx + 24,
        by + (is916 ? 56 : 44),
        boxW - 48,
        is916 ? 33 : 27,
        3,
        "left"
      );
      ctx.restore();
    });

    // 4) 5-Elements Strip
    const elGridY = gridY + boxH * 2 + boxGap + (is916 ? 22 : 14);
    const elGap = 14;
    const elW = (contentW - elGap * 4) / 5;
    const elH = is916 ? 142 : 108;

    report.elements.forEach((el, idx) => {
      const ex = padX + idx * (elW + elGap);
      const style = EL_CANVAS_COLORS[el.key];
      fillRoundedBox(ctx, ex, elGridY, elW, elH, 20, style.bg, style.border, 2);
      ctx.save();
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = style.text;
      ctx.font = `700 ${is916 ? 21 : 18}px ${SANS_FONT}`;
      ctx.fillText(
        `${el.nameKo}(${el.hanja})`,
        ex + elW / 2,
        elGridY + elH * 0.34
      );
      ctx.font = `900 ${is916 ? 29 : 25}px ${SANS_FONT}`;
      ctx.fillText(`${el.percentage}%`, ex + elW / 2, elGridY + elH * 0.68);
      ctx.restore();
    });

    // 5) Watermark footer
    const footY = height - (is916 ? 76 : 62);
    ctx.save();
    ctx.textBaseline = "middle";
    ctx.font = `800 24px ${SANS_FONT}`;
    ctx.fillStyle = "#55447a";
    ctx.textAlign = "left";
    ctx.fillText(
      truncateSingleLine(ctx, `✨ #재물·건강·연애 #${nature.stemShortName}`, 620),
      padX,
      footY
    );
    ctx.font = `900 29px ${SERIF_FONT}`;
    ctx.fillStyle = "#3b2c63";
    ctx.textAlign = "right";
    ctx.fillText("🐇 daltosaju.com", width - padX, footY);
    ctx.restore();
  }

  const blob: Blob = await new Promise((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error("Canvas toBlob returned null"))),
      "image/png"
    );
  });
  const dataUrl = canvas.toDataURL("image/png");
  const file = new File([blob], fileName, { type: "image/png" });

  return { blob, dataUrl, file, fileName, width, height };
}
