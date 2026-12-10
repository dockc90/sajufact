#!/usr/bin/env node
/**
 * DaltoSaju v3 — A-2 Dalto Rabbit 8 Precision Saju Catalog Covers (3:4 portrait, 900x1200 WebP)
 * Uses tight face-only reference (`scripts/dalto-v3-refs/master-rabbit-head.jpg`).
 *
 * Usage:
 *   node scripts/generate-catalog-v3-dalto.mjs --mode generate --concurrency 4
 *   node scripts/generate-catalog-v3-dalto.mjs --mode generate --only dalto-love-v3 --force
 *   node scripts/generate-catalog-v3-dalto.mjs --mode sheet
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "..");
const MASCOT_DIR = path.join(REPO_ROOT, "public", "mascot");
const HEAD_REF_PATH = path.join(REPO_ROOT, "scripts", "dalto-v3-refs", "master-rabbit-head.jpg");
const CATALOG_PATH = path.join(REPO_ROOT, "scripts", "catalog-prompts-v3-dalto.json");
const ENV_LOCAL_PATH = path.join(REPO_ROOT, ".env.local");
const ARTIFACT_DIR = "C:\\Users\\user\\.gemini\\antigravity\\brain\\5f464ea7-1e3e-44fc-b4c9-851609185961";
const SHEET_OUT = path.join(ARTIFACT_DIR, "qa_sheets", "daltosaju-catalog-8-nb3.jpg");

function loadApiKey() {
  if (process.env.GEMINI_API_KEY?.trim()) return process.env.GEMINI_API_KEY.trim();
  if (fs.existsSync(ENV_LOCAL_PATH)) {
    const raw = fs.readFileSync(ENV_LOCAL_PATH, "utf-8");
    const m = raw.match(/^GEMINI_API_KEY=(.+)$/m);
    if (m?.[1]) return m[1].trim().replace(/^["']|["']$/g, "");
  }
  throw new Error("GEMINI_API_KEY missing in env or .env.local");
}

function parseArgs(argv) {
  const opts = {
    mode: "generate",
    concurrency: 4,
    only: "",
    force: false,
    models: ["gemini-nano-banana-3"],
    imageSize: "2K",
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--mode") opts.mode = argv[++i];
    else if (a === "--concurrency") opts.concurrency = Math.max(1, Number(argv[++i]) || 4);
    else if (a === "--only") opts.only = argv[++i] || "";
    else if (a === "--force") opts.force = true;
  }
  return opts;
}

async function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function callGeminiImage(apiKey, model, prompt, refB64) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(
    apiKey
  )}`;
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      contents: [
        {
          role: "user",
          parts: [
            { text: prompt },
            { inlineData: { mimeType: "image/jpeg", data: refB64 } },
          ],
        },
      ],
      generationConfig: {
        responseModalities: ["IMAGE"],
        imageConfig: { aspectRatio: "3:4", imageSize: "2K" },
      },
    }),
  });
  if (!res.ok) {
    const txt = (await res.text()).slice(0, 500);
    const err = new Error(`HTTP ${res.status} (${model}): ${txt}`);
    err.status = res.status;
    throw err;
  }
  const json = await res.json();
  const parts = json?.candidates?.[0]?.content?.parts || [];
  const imgPart = parts.find((p) => p.inlineData?.data);
  if (!imgPart) {
    throw new Error(`No image returned (${model}): ${JSON.stringify(json).slice(0, 200)}`);
  }
  return Buffer.from(imgPart.inlineData.data, "base64");
}

async function generateOne(apiKey, models, item, styleMaster, refB64, maxAttempts = 5) {
  const destPath = path.join(MASCOT_DIR, `${item.id}.webp`);
  const fullPrompt = `${styleMaster}\n\n${item.prompt}`;
  let lastErr = null;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const model = models[(attempt - 1) % models.length];
    const t0 = Date.now();
    try {
      const rawBuf = await callGeminiImage(apiKey, model, fullPrompt, refB64);
      fs.mkdirSync(MASCOT_DIR, { recursive: true });
      await sharp(rawBuf)
        .resize(900, 1200, { fit: "cover" })
        .webp({ quality: 90, effort: 6 })
        .toFile(destPath);
      const kb = Math.round(fs.statSync(destPath).size / 1024);
      const sec = ((Date.now() - t0) / 1000).toFixed(1);
      return { ok: true, id: item.id, model, kb, sec };
    } catch (e) {
      lastErr = e;
      const is429 = e.status === 429 || String(e.message).includes("HTTP 429");
      const waitMs = is429 ? 15000 * attempt : 2000 * attempt;
      console.warn(`[RETRY ${attempt}/${maxAttempts}] ${item.id} (${model}) -> ${e.message.slice(0, 180)}`);
      await sleep(waitMs);
    }
  }
  return { ok: false, id: item.id, error: lastErr?.message || "unknown" };
}

async function buildSheet(catalog) {
  const tw = 390;
  const th = 520;
  const cols = 4;
  const rows = 2;
  const pad = 16;
  const labelH = 34;
  const cellW = tw + pad;
  const cellH = th + labelH + pad;
  const W = cols * cellW + pad;
  const H = rows * cellH + pad;
  const composites = [];

  for (let i = 0; i < catalog.items.length; i++) {
    const item = catalog.items[i];
    const row = Math.floor(i / cols);
    const col = i % cols;
    const left = pad + col * cellW;
    const top = pad + row * cellH;
    const fpath = path.join(MASCOT_DIR, `${item.id}.webp`);
    if (fs.existsSync(fpath)) {
      const thumb = await sharp(fpath).resize(tw, th, { fit: "cover" }).toBuffer();
      composites.push({ input: thumb, left, top });
    }
    const svg = Buffer.from(
      `<svg width="${tw}" height="${labelH}" xmlns="http://www.w3.org/2000/svg">
        <rect width="${tw}" height="${labelH}" fill="#291c4d"/>
        <text x="12" y="22" fill="#f7d78c" font-family="Arial, sans-serif" font-size="15" font-weight="bold">${i + 1}. ${item.menuId} (${item.id})</text>
      </svg>`
    );
    composites.push({ input: svg, left, top: top + th });
  }

  fs.mkdirSync(path.dirname(SHEET_OUT), { recursive: true });
  await sharp({
    create: { width: W, height: H, channels: 3, background: { r: 24, g: 19, b: 42 } },
  })
    .composite(composites)
    .jpeg({ quality: 90 })
    .toFile(SHEET_OUT);
  console.log(`Catalog QA sheet -> ${SHEET_OUT}`);
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const catalog = JSON.parse(fs.readFileSync(CATALOG_PATH, "utf-8"));

  if (opts.mode === "sheet") {
    await buildSheet(catalog);
    return;
  }

  const apiKey = loadApiKey();
  const refB64 = fs.readFileSync(HEAD_REF_PATH).toString("base64");
  let items = catalog.items;
  if (opts.only) {
    const set = new Set(opts.only.split(",").map((s) => s.trim()).filter(Boolean));
    items = items.filter((it) => set.has(it.id) || set.has(it.menuId));
  }
  if (!opts.force) {
    items = items.filter((it) => !fs.existsSync(path.join(MASCOT_DIR, `${it.id}.webp`)));
  }

  console.log(`Starting v3 Dalto Catalog generation: ${items.length} items (concurrency=${opts.concurrency})`);
  let cursor = 0;
  let done = 0;
  const failures = [];
  const t0 = Date.now();

  async function worker() {
    while (true) {
      const idx = cursor++;
      if (idx >= items.length) return;
      const res = await generateOne(apiKey, opts.models, items[idx], catalog.style_master, refB64);
      done++;
      if (res.ok) {
        console.log(`[${done}/${items.length}] OK ${res.id} (${res.kb} KB, ${res.sec}s, ${res.model})`);
      } else {
        failures.push(res);
        console.error(`[${done}/${items.length}] FAIL ${res.id}: ${res.error}`);
      }
    }
  }

  await Promise.all(Array.from({ length: Math.min(opts.concurrency, items.length) }, () => worker()));
  const sec = ((Date.now() - t0) / 1000).toFixed(1);
  console.log(`Finished ${items.length - failures.length}/${items.length} OK in ${sec}s. Failures: ${failures.length}`);
  if (failures.length > 0) process.exitCode = 1;
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
