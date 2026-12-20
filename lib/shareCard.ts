import type { AuditResult } from "./audit";
import { formatNumber, formatRate, formatRs } from "./format";
import { fill, type Dictionary, type Lang } from "./i18n";
import { ruleDetailText } from "./ruleText";
import type { BillDocument } from "./schema";

/**
 * 1080 × 1350 share card drawn on a plain canvas. No external library.
 * The big amount stays clear; the stamp sits in its own space.
 */

const W = 1080;
const H = 1350;
const M = 80;

const COLOR = {
  paper: "#FAF6EF",
  ink: "#12233A",
  red: "#C4342B",
  green: "#1F7A5C",
  grey: "#67707C",
  rule: "#E4DCCB",
};

function cssFont(varName: string, fallback: string): string {
  try {
    const value = getComputedStyle(document.documentElement).getPropertyValue(varName).trim();
    return value ? `${value}, ${fallback}` : fallback;
  } catch {
    return fallback;
  }
}

async function loadGrain(): Promise<HTMLImageElement | null> {
  try {
    const image = new Image();
    image.src = "/grain.png";
    await image.decode();
    return image;
  } catch {
    return null;
  }
}

function fitFontSize(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  start: number,
  min: number,
  weight: number,
  family: string,
): number {
  let size = start;
  while (size > min) {
    ctx.font = `${weight} ${size}px ${family}`;
    if (ctx.measureText(text).width <= maxWidth) return size;
    size -= 2;
  }
  ctx.font = `${weight} ${min}px ${family}`;
  return min;
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number,
): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = "";
  for (const word of words) {
    const next = line ? `${line} ${word}` : word;
    if (ctx.measureText(next).width <= maxWidth || !line) {
      line = next;
    } else {
      lines.push(line);
      line = word;
    }
  }
  if (line) lines.push(line);
  if (lines.length <= maxLines) return lines;

  const kept = lines.slice(0, maxLines);
  let last = kept[maxLines - 1];
  while (last.length > 1 && ctx.measureText(`${last}…`).width > maxWidth) {
    last = last.slice(0, -1);
  }
  kept[maxLines - 1] = `${last.trimEnd()}…`;
  return kept;
}

type StampOptions = {
  radius: number;
  color: string;
  topText: string;
  amountLabel: string;
  bottomText: string;
  inter: string;
  urdu: string;
  isUrdu: boolean;
};

/** Rubber stamp with a jittered ring, arc text and paper-coloured ink gaps. */
function drawStamp(ctx: CanvasRenderingContext2D, cx: number, cy: number, options: StampOptions) {
  const { radius, color, topText, amountLabel, bottomText, inter, urdu, isUrdu } = options;

  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate((8 * Math.PI) / 180);
  ctx.globalAlpha = 0.92;
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  // Two rings, slightly out of round.
  for (const [factor, widthFactor] of [
    [0.965, 0.055],
    [0.675, 0.022],
  ] as const) {
    const steps = 72;
    ctx.lineWidth = radius * widthFactor;
    ctx.beginPath();
    for (let step = 0; step <= steps; step += 1) {
      const angle = (step / steps) * Math.PI * 2;
      const wobble = 1 + Math.sin(step * 2.3 + factor * 41) * 0.007;
      const x = Math.cos(angle) * radius * factor * wobble;
      const y = Math.sin(angle) * radius * factor * wobble;
      if (step === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  // Top arc text.
  const arcRadius = radius * 0.79;
  const topSize = Math.round(radius * 0.235);
  ctx.font = `800 ${topSize}px ${inter}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const characters = [...topText];
  const tracking = radius * 0.022;
  const charWidths = characters.map((character) => ctx.measureText(character).width);
  const totalWidth =
    charWidths.reduce((sum, width) => sum + width, 0) + tracking * Math.max(0, characters.length - 1);
  let cursor = -Math.PI / 2 - totalWidth / 2 / arcRadius;
  characters.forEach((character, index) => {
    const width = charWidths[index];
    const middle = cursor + width / 2 / arcRadius;
    ctx.save();
    ctx.translate(Math.cos(middle) * arcRadius, Math.sin(middle) * arcRadius);
    ctx.rotate(middle + Math.PI / 2);
    ctx.fillText(character, 0, 0);
    ctx.restore();
    cursor += (width + tracking) / arcRadius;
  });

  // Amount in the middle.
  const amountSize =
    amountLabel.length <= 4
      ? Math.round(radius * 0.31)
      : amountLabel.length <= 7
        ? Math.round(radius * 0.27)
        : Math.round(radius * 0.22);
  ctx.font = `800 ${amountSize}px ${inter}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(amountLabel, 0, radius * 0.02);

  // Bottom line. Urdu shaping is handled by the browser's canvas.
  ctx.font = `700 ${Math.round(radius * 0.24)}px ${urdu}`;
  if (isUrdu) ctx.direction = "rtl";
  ctx.fillText(bottomText, 0, radius * 0.55);
  ctx.direction = "ltr";

  // Ink gaps, drawn in paper colour.
  ctx.globalAlpha = 1;
  ctx.fillStyle = COLOR.paper;
  const gaps: Array<[number, number, number]> = [
    [-0.93, -0.22, 0.022],
    [0.66, -0.7, 0.019],
    [0.93, 0.28, 0.02],
    [-0.6, 0.72, 0.018],
    [0.12, -0.95, 0.016],
    [-0.82, 0.5, 0.02],
    [0.32, 0.91, 0.02],
    [-0.16, -0.42, 0.012],
    [0.26, 0.2, 0.012],
    [-0.28, 0.27, 0.01],
  ];
  for (const [gx, gy, gr] of gaps) {
    ctx.beginPath();
    ctx.arc(gx * radius, gy * radius, gr * radius, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = COLOR.paper;
  ctx.lineWidth = Math.max(2, radius * 0.022);
  for (const [from, to, factor] of [
    [-0.2, 0, 0.965],
    [0.55, 0.72, 0.965],
    [2.3, 2.45, 0.965],
    [4.3, 4.42, 0.675],
  ] as const) {
    ctx.beginPath();
    ctx.arc(0, 0, radius * factor, from, to);
    ctx.stroke();
  }
  ctx.restore();
}

function horizontalRule(ctx: CanvasRenderingContext2D, y: number, color: string) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(M, y);
  ctx.lineTo(W - M, y);
  ctx.stroke();
  ctx.restore();
}

export async function buildShareCardBlob({
  bill,
  audit,
  lang,
  t,
}: {
  bill: BillDocument;
  audit: AuditResult;
  lang: Lang;
  t: Dictionary;
}): Promise<Blob> {
  if (document.fonts?.ready) {
    try {
      await document.fonts.ready;
    } catch {
      // Canvas still draws with fallback fonts.
    }
  }

  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("CANVAS_UNAVAILABLE");

  const inter = cssFont("--font-inter", "Inter, Arial, sans-serif");
  const urdu = cssFont("--font-urdu", "'Noto Nastaliq Urdu', serif");
  const isUr = lang === "ur";
  const correct = audit.allPassed;
  const color = correct ? COLOR.green : COLOR.red;
  const amountNumber = correct ? "0" : formatNumber(audit.overcharge);

  // Paper, ruled lines, grain, border.
  ctx.fillStyle = COLOR.paper;
  ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = "rgba(18, 35, 58, 0.045)";
  ctx.lineWidth = 1.5;
  for (let y = 176; y < H - 60; y += 48) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(W, y);
    ctx.stroke();
  }

  const grain = await loadGrain();
  if (grain) {
    const pattern = ctx.createPattern(grain, "repeat");
    if (pattern) {
      ctx.save();
      ctx.globalAlpha = 0.06;
      ctx.fillStyle = pattern;
      ctx.fillRect(0, 0, W, H);
      ctx.restore();
    }
  }

  // One fold across the sheet.
  const fold = ctx.createLinearGradient(0, 0, W, 0);
  fold.addColorStop(0, "rgba(18,35,58,0)");
  fold.addColorStop(0.12, "rgba(18,35,58,0.1)");
  fold.addColorStop(0.5, "rgba(18,35,58,0.14)");
  fold.addColorStop(0.88, "rgba(18,35,58,0.1)");
  fold.addColorStop(1, "rgba(18,35,58,0)");
  ctx.fillStyle = fold;
  ctx.fillRect(0, 894, W, 2);
  ctx.fillStyle = "rgba(255,255,255,0.65)";
  ctx.fillRect(0, 896, W, 1.5);

  ctx.strokeStyle = COLOR.rule;
  ctx.lineWidth = 2;
  ctx.strokeRect(38, 38, W - 76, H - 76);

  // Header.
  ctx.fillStyle = COLOR.ink;
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  ctx.direction = "ltr";
  ctx.font = `800 46px ${inter}`;
  ctx.fillText("Meter Ka Sach", M, 112);
  const wordmarkWidth = ctx.measureText("Meter Ka Sach").width;
  ctx.fillStyle = COLOR.red;
  ctx.fillRect(M + wordmarkWidth + 14, 93, 9, 9);
  ctx.fillStyle = COLOR.grey;
  ctx.textAlign = "right";
  if (isUr) {
    ctx.font = `700 26px ${urdu}`;
    ctx.direction = "rtl";
    ctx.fillText(t.verdict.kicker, W - M, 108);
    ctx.direction = "ltr";
  } else {
    ctx.font = `700 19px ${inter}`;
    ctx.fillText(t.verdict.kicker.toUpperCase(), W - M, 104);
  }
  horizontalRule(ctx, 148, "rgba(18,35,58,0.3)");

  // Kicker.
  ctx.fillStyle = color;
  ctx.textAlign = "left";
  if (isUr) {
    ctx.direction = "rtl";
    ctx.textAlign = "right";
    ctx.font = `700 34px ${urdu}`;
    ctx.fillText(correct ? t.verdict.zeroLabel : t.verdict.overchargedLabel, W - M, 224);
    ctx.direction = "ltr";
    ctx.textAlign = "left";
  } else {
    ctx.font = `800 22px ${inter}`;
    ctx.fillText(
      (correct ? t.verdict.zeroLabel : t.verdict.overchargedLabel).toUpperCase(),
      M,
      216,
    );
  }

  // Big amount, always left, always Latin digits.
  ctx.fillStyle = color;
  const prefixSize = 66;
  ctx.font = `800 ${prefixSize}px ${inter}`;
  const prefixWidth = ctx.measureText("Rs").width;
  const available = W - 2 * M - prefixWidth - 18;
  const numberSize = fitFontSize(ctx, amountNumber, available, 166, 100, 800, inter);
  ctx.font = `800 ${prefixSize}px ${inter}`;
  ctx.fillText("Rs", M, 392);
  ctx.font = `800 ${numberSize}px ${inter}`;
  ctx.fillText(amountNumber, M + prefixWidth + 18, 392);

  // One-line verdict sentence.
  const sentence = correct
    ? t.verdict.sentenceCorrect
    : fill(t.verdict.sentenceOver, { amount: formatRs(audit.overcharge) });
  ctx.fillStyle = "rgba(18,35,58,0.78)";
  if (isUr) {
    ctx.direction = "rtl";
    ctx.textAlign = "right";
    ctx.font = `400 36px ${urdu}`;
    const lines = wrapText(ctx, sentence, W - 2 * M, 2);
    let y = 464;
    for (const line of lines) {
      ctx.fillText(line, W - M, y);
      y += 66;
    }
    ctx.direction = "ltr";
    ctx.textAlign = "left";
  } else {
    ctx.textAlign = "left";
    ctx.font = `500 34px ${inter}`;
    const lines = wrapText(ctx, sentence, W - 2 * M, 2);
    let y = 466;
    for (const line of lines) {
      ctx.fillText(line, M, y);
      y += 50;
    }
  }

  horizontalRule(ctx, 596, "rgba(18,35,58,0.24)");

  // Bill strip: units, slab rate, month.
  const stripY = 648;
  const valueY = 706;
  const monthUrdu = /[\u0600-\u06FF]/.test(bill.bill_month);
  ctx.fillStyle = COLOR.grey;
  if (isUr) {
    ctx.font = `700 23px ${urdu}`;
    ctx.direction = "rtl";
    ctx.textAlign = "right";
    ctx.fillText(t.verdict.units, M + 140, stripY);
    ctx.fillText(t.verdict.slabRate, M + 326, stripY);
    ctx.fillText(t.verdict.billMonth, M + 568, stripY);
    ctx.direction = "ltr";
  } else {
    ctx.font = `700 18px ${inter}`;
    ctx.textAlign = "left";
    ctx.fillText(t.verdict.units.toUpperCase(), M, stripY);
    ctx.fillText(t.verdict.slabRate.toUpperCase(), M + 186, stripY);
    ctx.fillText(t.verdict.billMonth.toUpperCase(), M + 404, stripY);
  }

  ctx.fillStyle = COLOR.ink;
  ctx.textAlign = "left";
  ctx.font = `700 36px ${inter}`;
  ctx.fillText(formatNumber(bill.units), M, valueY);

  ctx.font = `700 34px ${inter}`;
  ctx.fillText(`Rs ${formatRate(bill.slab_rate)}`, M + 186, valueY);

  if (monthUrdu) {
    ctx.font = `700 30px ${urdu}`;
    ctx.direction = "rtl";
    ctx.textAlign = "right";
    ctx.fillText(bill.bill_month, M + 606, valueY);
    ctx.direction = "ltr";
    ctx.textAlign = "left";
  } else {
    const monthSize = fitFontSize(ctx, bill.bill_month, 208, 34, 18, 700, inter);
    ctx.font = `700 ${monthSize}px ${inter}`;
    ctx.fillText(bill.bill_month, M + 404, valueY);
  }

  ctx.strokeStyle = "rgba(18,35,58,0.12)";
  ctx.lineWidth = 1.5;
  for (const x of [M + 164, M + 382]) {
    ctx.beginPath();
    ctx.moveTo(x, 622);
    ctx.lineTo(x, 724);
    ctx.stroke();
  }

  // Stamp, in its own right-hand area.
  drawStamp(ctx, 872, 728, {
    radius: 132,
    color,
    topText: correct ? t.verdict.stampCorrect : t.verdict.stampOver,
    amountLabel: `₨ ${amountNumber}`,
    bottomText: correct ? t.verdict.stampCorrectBottom : t.verdict.stampOverBottom,
    inter,
    urdu,
    isUrdu: true,
  });

  horizontalRule(ctx, 904, "rgba(18,35,58,0.24)");

  // Rules evidence.
  if (isUr) {
    ctx.fillStyle = COLOR.ink;
    ctx.font = `700 30px ${urdu}`;
    ctx.direction = "rtl";
    ctx.textAlign = "right";
    ctx.fillText(t.verdict.rulesTitle, W - M, 956);
    ctx.direction = "ltr";
    ctx.textAlign = "left";
  } else {
    ctx.fillStyle = COLOR.ink;
    ctx.font = `800 20px ${inter}`;
    ctx.textAlign = "left";
    ctx.fillText(t.verdict.rulesTitle.toUpperCase(), M, 950);
  }

  const failed = audit.rules
    .map((rule, index) => ({ rule, index }))
    .filter((entry) => !entry.rule.passed);

  if (failed.length === 0) {
    ctx.fillStyle = COLOR.green;
    if (isUr) {
      ctx.font = `600 34px ${urdu}`;
      ctx.direction = "rtl";
      ctx.textAlign = "right";
      const lines = wrapText(ctx, t.verdict.sentenceCorrect, W - 2 * M, 2);
      let y = 1024;
      for (const line of lines) {
        ctx.fillText(line, W - M, y);
        y += 66;
      }
      ctx.direction = "ltr";
      ctx.textAlign = "left";
    } else {
      ctx.font = `700 34px ${inter}`;
      ctx.textAlign = "left";
      const lines = wrapText(ctx, t.verdict.sentenceCorrect, W - 2 * M, 2);
      let y = 1030;
      for (const line of lines) {
        ctx.fillText(line, M, y);
        y += 50;
      }
    }
  } else {
    let top = 974;
    for (const { rule, index } of failed.slice(0, 2)) {
      const title = t.verdict.rules[index];
      if (isUr) {
        ctx.font = `600 30px ${urdu}`;
        ctx.direction = "rtl";
        ctx.textAlign = "right";
        ctx.fillStyle = COLOR.ink;
        const titleLines = wrapText(ctx, title, W - 2 * M - 46, 1);
        ctx.fillText(titleLines[0], W - M, top + 34);
        ctx.direction = "ltr";
        ctx.textAlign = "left";
      } else {
        ctx.font = `700 29px ${inter}`;
        ctx.fillStyle = COLOR.ink;
        const titleLines = wrapText(ctx, title, W - 2 * M - 46, 1);
        ctx.fillText(titleLines[0], M + 44, top + 28);
      }

      ctx.fillStyle = COLOR.red;
      ctx.font = `800 20px ${inter}`;
      ctx.textAlign = "left";
      ctx.fillText(String(index + 1).padStart(2, "0"), M, top + 24);

      if (isUr) {
        const detail = ruleDetailText(rule.detail, lang);
        // Isolate the Latin values so the maths keeps its left-to-right order
        // inside the right-to-left line.
        const evidence = `${t.verdict.bill} ${detail.billSays}   ·   ${t.verdict.correct} \u2066${detail.correctSays}\u2069   ·   ${t.verdict.difference} \u2066${formatRs(rule.difference)}\u2069`;
        const evidenceSize = fitFontSize(ctx, evidence, W - 2 * M, 24, 15, 500, urdu);
        ctx.fillStyle = "rgba(18,35,58,0.72)";
        ctx.font = `500 ${evidenceSize}px ${urdu}`;
        ctx.direction = "rtl";
        ctx.textAlign = "right";
        ctx.fillText(evidence, W - M, top + 78);
        ctx.direction = "ltr";
        ctx.textAlign = "left";
        top += 106;
      } else {
        const evidence = `Bill: ${rule.billSays}   ·   Correct: ${rule.correctSays}   ·   Difference: ${formatRs(rule.difference)}`;
        const evidenceSize = fitFontSize(ctx, evidence, W - 2 * M, 24, 16, 500, inter);
        ctx.fillStyle = "rgba(18,35,58,0.72)";
        ctx.font = `500 ${evidenceSize}px ${inter}`;
        ctx.textAlign = "left";
        ctx.fillText(evidence, M, top + 74);
        top += 96;
      }
    }
    if (failed.length > 2) {
      ctx.fillStyle = COLOR.grey;
      ctx.font = `700 20px ${inter}`;
      ctx.textAlign = "left";
      ctx.fillText(`+${failed.length - 2}`, M, top + 20);
    }
  }

  horizontalRule(ctx, 1244, "rgba(18,35,58,0.18)");
  ctx.fillStyle = COLOR.grey;
  if (isUr) {
    ctx.font = `400 24px ${urdu}`;
    ctx.direction = "rtl";
    ctx.textAlign = "right";
    ctx.fillText(t.verdict.footer, W - M, 1294);
    ctx.direction = "ltr";
  } else {
    ctx.font = `400 21px ${inter}`;
    ctx.textAlign = "left";
    ctx.fillText(t.verdict.footer, M, 1290);
  }

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error("PNG_FAILED"));
    }, "image/png");
  });
}
