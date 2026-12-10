#!/usr/bin/env node
/**
 * DaltoSaju v3 — Unified A-2 Watercolor Dalto Brand Assets Generator & Compositor
 * Generates:
 *   - public/mascot/dalto-rabbit-v3.webp (1024x1024)
 *   - public/mascot/mystic-moon-v3.webp  (1024x1024)
 *   - public/mascot/dalto-mortar-v3.webp (1280x720)
 *   - public/og/dalto-og-v4.webp         (1200x630, composited with crisp Korean vector typography)
 *   - public/groble/pack-*.jpg           (5x 1200x896, composited with frosted glass Korean price cards)
 *
 * Usage:
 *   node scripts/generate-brand-v3-dalto.mjs --mode generate --concurrency 4
 *   node scripts/generate-brand-v3-dalto.mjs --mode composite
 *   node scripts/generate-brand-v3-dalto.mjs --mode generate --only og-art-v4 --force
 */

import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";
import sharp from "sharp";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "..");
const HEAD_REF_PATH = path.join(REPO_ROOT, "scripts", "dalto-v3-refs", "master-rabbit-head.jpg");
const CATALOG_PATH = path.join(REPO_ROOT, "scripts", "brand-prompts-v3-dalto.json");
const ENV_LOCAL_PATH = path.join(REPO_ROOT, ".env.local");
const ARTIFACT_DIR = "C:\\Users\\user\\.gemini\\antigravity\\brain\\5f464ea7-1e3e-44fc-b4c9-851609185961";
const SCRATCH_DIR = path.join(ARTIFACT_DIR, "scratch", "nb3_brand_raw");
const QA_DIR = path.join(ARTIFACT_DIR, "qa_sheets");
const CHROME_PATH = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";

const GROBLE_SPECS = [
  {
    rawId: "groble-raw-1",
    destRel: "public/groble/pack-1-matbogi.jpg",
    badge: "달토사주",
    badgeBg: "linear-gradient(90deg, #6b5aa6, #8f7dc7)",
    title: "맛보기 달토",
    highlight: "당근 1개",
    sub: "990원",
  },
  {
    rawId: "groble-raw-3",
    destRel: "public/groble/pack-3-chobo.jpg",
    badge: "입문 인기",
    badgeBg: "linear-gradient(90deg, #4e3a8f, #6d42c7, #b54872)",
    title: "초보 달토",
    highlight: "당근 3개",
    sub: "2,970원",
  },
  {
    rawId: "groble-raw-5",
    destRel: "public/groble/pack-5-dangol.jpg",
    badge: "달토사주",
    badgeBg: "linear-gradient(90deg, #6b5aa6, #8f7dc7)",
    title: "단골 달토",
    highlight: "당근 5개",
    sub: "4,950원",
  },
  {
    rawId: "groble-raw-10",
    destRel: "public/groble/pack-10-aechak.jpg",
    badge: "추천 혜택",
    badgeBg: "linear-gradient(90deg, #d97706, #ea580c)",
    title: "애착 달토",
    highlight: "10+1 당근",
    sub: "총 11개 · 9,900원",
  },
  {
    rawId: "groble-raw-30",
    destRel: "public/groble/pack-30-master.jpg",
    badge: "최대 12% 절약",
    badgeBg: "linear-gradient(90deg, #1b1334, #4e3a8f, #b48636)",
    title: "마스터 달토",
    highlight: "30+4 당근",
    sub: "총 34개 · 29,700원",
  },
];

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

async function callGeminiImage(apiKey, model, prompt, aspectRatio, refB64) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(
    apiKey
  )}`;
  const parts = [{ text: prompt }];
  if (refB64) {
    parts.push({ inlineData: { mimeType: "image/jpeg", data: refB64 } });
  }
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      contents: [{ role: "user", parts }],
      generationConfig: {
        responseModalities: ["IMAGE"],
        imageConfig: { aspectRatio, imageSize: "2K" },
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
  const cparts = json?.candidates?.[0]?.content?.parts || [];
  const imgPart = cparts.find((p) => p.inlineData?.data);
  if (!imgPart) {
    throw new Error(`No image returned (${model}): ${JSON.stringify(json).slice(0, 200)}`);
  }
  return Buffer.from(imgPart.inlineData.data, "base64");
}

function resolveDestPath(item) {
  if (item.destRel) return path.join(REPO_ROOT, item.destRel);
  return path.join(SCRATCH_DIR, `${item.id}.png`);
}

async function generateOne(apiKey, models, item, styleRabbit, refB64, maxAttempts = 5) {
  const destPath = resolveDestPath(item);
  const fullPrompt = item.useRabbitRef ? `${styleRabbit}\n\n${item.prompt}` : item.prompt;
  let lastErr = null;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const model = models[(attempt - 1) % models.length];
    const t0 = Date.now();
    try {
      const rawBuf = await callGeminiImage(
        apiKey,
        model,
        fullPrompt,
        item.aspectRatio,
        item.useRabbitRef ? refB64 : null
      );
      fs.mkdirSync(path.dirname(destPath), { recursive: true });
      const pipe = sharp(rawBuf).resize(item.width, item.height, { fit: "cover" });
      if (destPath.endsWith(".webp")) {
        await pipe.webp({ quality: 90, effort: 6 }).toFile(destPath);
      } else {
        await pipe.png({ compressionLevel: 6 }).toFile(destPath);
      }
      if (item.id === "dalto-logo") {
        await buildFaviconIco(rawBuf, path.join(REPO_ROOT, "public", "favicon.ico"));
      }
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

async function buildFaviconIco(srcBuf, outIcoPath) {
  const sizes = [16, 32, 48];
  const pngs = await Promise.all(
    sizes.map((s) => sharp(srcBuf).resize(s, s, { fit: "cover" }).png().toBuffer())
  );
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0); // reserved
  header.writeUInt16LE(1, 2); // ICO type
  header.writeUInt16LE(pngs.length, 4);

  const dirEntries = [];
  let offset = 6 + pngs.length * 16;
  for (let i = 0; i < pngs.length; i++) {
    const entry = Buffer.alloc(16);
    const sz = sizes[i];
    entry.writeUInt8(sz === 256 ? 0 : sz, 0);
    entry.writeUInt8(sz === 256 ? 0 : sz, 1);
    entry.writeUInt8(0, 2);
    entry.writeUInt8(0, 3);
    entry.writeUInt16LE(1, 4); // color planes
    entry.writeUInt16LE(32, 6); // bits per pixel
    entry.writeUInt32LE(pngs[i].length, 8);
    entry.writeUInt32LE(offset, 12);
    dirEntries.push(entry);
    offset += pngs[i].length;
  }
  const ico = Buffer.concat([header, ...dirEntries, ...pngs]);
  fs.writeFileSync(outIcoPath, ico);
  console.log(`Built multi-res favicon -> ${outIcoPath} (${Math.round(ico.length / 1024)} KB)`);
}

function renderHtmlToPng(htmlContent, width, height, outPngPath) {
  fs.mkdirSync(SCRATCH_DIR, { recursive: true });
  const tmpHtml = path.join(SCRATCH_DIR, `_render_${path.basename(outPngPath, ".png")}.html`);
  fs.writeFileSync(tmpHtml, htmlContent, "utf-8");
  const fileUrl = pathToFileURL(tmpHtml).href;
  execFileSync(
    CHROME_PATH,
    [
      "--headless=new",
      "--disable-gpu",
      "--no-sandbox",
      "--hide-scrollbars",
      "--force-device-scale-factor=1",
      "--virtual-time-budget=4000",
      `--window-size=${width},${height}`,
      `--screenshot=${outPngPath}`,
      fileUrl,
    ],
    { stdio: "pipe", timeout: 30000 }
  );
}

async function compositeAll(onlySet = null) {
  fs.mkdirSync(SCRATCH_DIR, { recursive: true });
  const shouldComposite = (id) => !onlySet || onlySet.size === 0 || onlySet.has(id);

  // 1) Composite OG Banner (1200x630 -> public/og/dalto-og-v4.webp)
  if (shouldComposite("og-art-v4")) {
  const ogRaw = path.join(SCRATCH_DIR, "og-art-v4.png");
  if (!fs.existsSync(ogRaw)) throw new Error(`Missing ${ogRaw}`);
  const ogB64 = fs.readFileSync(ogRaw).toString("base64");
  const ogHtml = `<!DOCTYPE html>
<html lang="ko"><head><meta charset="utf-8"/>
<link rel="preconnect" href="https://fonts.googleapis.com"/>
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin/>
<link href="https://fonts.googleapis.com/css2?family=Noto+Sans+KR:wght@700;800;900&family=Noto+Serif+KR:wght@700;900&display=swap" rel="stylesheet"/>
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body { width: 1200px; height: 630px; overflow: hidden; background: #181030; }
  .wrap {
    position: relative; width: 1200px; height: 630px; overflow: hidden;
    font-family: "Noto Sans KR", "Malgun Gothic", sans-serif;
  }
  .bg {
    position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover;
  }
  .scrim {
    position: absolute; inset: 0;
    background: linear-gradient(90deg,
      rgba(20, 12, 42, 0.90) 0%,
      rgba(24, 15, 50, 0.78) 42%,
      rgba(24, 15, 50, 0.22) 64%,
      rgba(24, 15, 50, 0.04) 100%);
  }
  .frame {
    position: absolute; inset: 18px;
    border: 1.5px solid rgba(247, 215, 140, 0.48);
    border-radius: 22px; pointer-events: none;
  }
  .left {
    position: absolute; left: 70px; top: 0; bottom: 0; width: 640px;
    display: flex; flex-direction: column; justify-content: center; gap: 18px;
  }
  .brand-pill {
    display: inline-flex; align-items: center; gap: 10px; align-self: flex-start;
    padding: 9px 24px; border-radius: 999px;
    background: linear-gradient(135deg, #fce5b2 0%, #e7c278 100%);
    color: #241744; font-weight: 900; font-size: 22px; letter-spacing: -0.02em;
    box-shadow: 0 8px 24px rgba(0,0,0,0.35), inset 0 1px 0 rgba(255,255,255,0.7);
  }
  .headline {
    font-family: "Noto Serif KR", "Noto Sans KR", serif;
    font-weight: 900; font-size: 68px; line-height: 1.15; letter-spacing: -0.03em;
    text-shadow: 0 6px 28px rgba(10, 6, 26, 0.65);
  }
  .headline .line1 { color: #ffffff; display: block; white-space: nowrap; }
  .headline .line2 {
    display: block; margin-top: 4px; white-space: nowrap;
    background: linear-gradient(180deg, #fff5d6 0%, #f5cd79 58%, #e5ad52 100%);
    -webkit-background-clip: text; -webkit-text-fill-color: transparent;
  }
  .sub-pills {
    display: flex; align-items: center; gap: 12px; margin-top: 6px;
  }
  .sub-pill {
    padding: 9px 19px; border-radius: 999px;
    background: rgba(255, 255, 255, 0.13);
    border: 1.5px solid rgba(247, 215, 140, 0.50);
    color: #fdf6e3; font-size: 20px; font-weight: 800; white-space: nowrap;
    backdrop-filter: blur(8px);
  }
  .bubble {
    position: absolute; top: 38px; right: 28px;
    background: rgba(255, 252, 245, 0.96);
    border: 2.5px solid #e7c278;
    border-radius: 30px; padding: 11px 22px; text-align: center;
    box-shadow: 0 12px 30px rgba(15, 9, 34, 0.42);
  }
  .bubble::after {
    content: ""; position: absolute; bottom: -10px; left: 26px;
    width: 18px; height: 18px; background: rgba(255, 252, 245, 0.96);
    border-right: 2.5px solid #e7c278; border-bottom: 2.5px solid #e7c278;
    transform: rotate(45deg);
  }
  .bubble .b1 { font-size: 24px; font-weight: 900; color: #b54872; line-height: 1.12; }
  .bubble .b2 { font-size: 16px; font-weight: 800; color: #291c4d; margin-top: 2px; }
</style></head>
<body><div class="wrap">
  <img class="bg" src="data:image/png;base64,${ogB64}" />
  <div class="scrim"></div>
  <div class="frame"></div>
  <div class="left">
    <div class="brand-pill">달토사주 · DALTO SAJU</div>
    <div class="headline">
      <span class="line1">이 가격 아니면</span>
      <span class="line2">신년운세</span>
      <span class="line2">보기 아깝지</span>
    </div>
    <div class="sub-pills">
      <span class="sub-pill">오늘 일진 · 카드 #1 무료</span>
      <span class="sub-pill">2027 정미년 정밀 사주</span>
    </div>
  </div>
  <div class="bubble">
    <div class="b1">990원</div>
    <div class="b2">착한 가격</div>
  </div>
</div></body></html>`;
  const ogTmpPng = path.join(SCRATCH_DIR, "og-composite-v4.png");
  renderHtmlToPng(ogHtml, 1200, 630, ogTmpPng);
  const ogDestWebp = path.join(REPO_ROOT, "public", "og", "dalto-og-v4.webp");
  const ogDestJpg = path.join(REPO_ROOT, "public", "og", "dalto-og-v4.jpg");
  await sharp(ogTmpPng).resize(1200, 630).webp({ quality: 92, effort: 6 }).toFile(ogDestWebp);
  await sharp(ogTmpPng).resize(1200, 630).jpeg({ quality: 93, mozjpeg: true }).toFile(ogDestJpg);
  console.log(
    `Composited OG -> ${ogDestWebp} (${Math.round(fs.statSync(ogDestWebp).size / 1024)} KB) + ${ogDestJpg} (${Math.round(fs.statSync(ogDestJpg).size / 1024)} KB)`
  );
  }

  // 2) Composite Groble Pack Cards (1200x896 -> public/groble/pack-*.jpg)
  for (const spec of GROBLE_SPECS) {
    if (!shouldComposite(spec.rawId)) continue;
    const rawPath = path.join(SCRATCH_DIR, `${spec.rawId}.png`);
    if (!fs.existsSync(rawPath)) throw new Error(`Missing ${rawPath}`);
    const b64 = fs.readFileSync(rawPath).toString("base64");
    const html = `<!DOCTYPE html>
<html lang="ko"><head><meta charset="utf-8"/>
<link rel="preconnect" href="https://fonts.googleapis.com"/>
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin/>
<link href="https://fonts.googleapis.com/css2?family=Noto+Sans+KR:wght@700;800;900&family=Noto+Serif+KR:wght@700;900&display=swap" rel="stylesheet"/>
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body { width: 1200px; height: 896px; overflow: hidden; }
  .wrap {
    position: relative; width: 1200px; height: 896px; overflow: hidden;
    font-family: "Noto Sans KR", "Malgun Gothic", sans-serif;
  }
  .bg { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
  .card {
    position: absolute; right: 56px; top: 50%; transform: translateY(-50%);
    width: 500px; padding: 58px 36px; border-radius: 38px;
    background: linear-gradient(155deg, rgba(255,253,250,0.88) 0%, rgba(248,242,253,0.82) 100%);
    border: 2.5px solid rgba(255,255,255,0.92);
    box-shadow: 0 24px 60px rgba(45, 29, 84, 0.22), inset 0 1px 0 rgba(255,255,255,0.9);
    backdrop-filter: blur(14px);
    display: flex; flex-direction: column; align-items: center; text-align: center; gap: 18px;
  }
  .badge {
    display: inline-block; padding: 12px 38px; border-radius: 999px;
    background: ${spec.badgeBg}; color: #ffffff;
    font-size: 32px; font-weight: 900; letter-spacing: -0.01em;
    box-shadow: 0 10px 24px rgba(42, 24, 84, 0.22);
    margin-bottom: 10px;
  }
  .title {
    font-family: "Noto Serif KR", "Noto Sans KR", serif;
    font-size: 68px; font-weight: 900; color: #261e3c;
    line-height: 1.15; letter-spacing: -0.03em; white-space: nowrap;
  }
  .highlight {
    font-size: 74px; font-weight: 900; color: #e05a10;
    line-height: 1.12; letter-spacing: -0.03em; white-space: nowrap;
  }
  .sub {
    margin-top: 12px;
    font-size: 46px; font-weight: 800; color: #55427d;
    letter-spacing: -0.02em; white-space: nowrap;
  }
</style></head>
<body><div class="wrap">
  <img class="bg" src="data:image/png;base64,${b64}" />
  <div class="card">
    <div class="badge">${spec.badge}</div>
    <div class="title">${spec.title}</div>
    <div class="highlight">${spec.highlight}</div>
    <div class="sub">${spec.sub}</div>
  </div>
</div></body></html>`;
    const tmpPng = path.join(SCRATCH_DIR, `${spec.rawId}_comp.png`);
    renderHtmlToPng(html, 1200, 896, tmpPng);
    const dest = path.join(REPO_ROOT, spec.destRel);
    await sharp(tmpPng).resize(1200, 896).jpeg({ quality: 92 }).toFile(dest);
    console.log(`Composited Groble -> ${dest} (${Math.round(fs.statSync(dest).size / 1024)} KB)`);
  }

  // 3) Build unified 5x2 QA showcase board (daltosaju-brand-all-nb3.jpg)
  fs.mkdirSync(QA_DIR, { recursive: true });
  const boardItems = [
    { label: "1. Brand Logo (dalto-logo.png)", p: path.join(REPO_ROOT, "public/logo/dalto-logo.png") },
    { label: "2. Chat Mascot (dalto-rabbit-v3)", p: path.join(REPO_ROOT, "public/mascot/dalto-rabbit-v3.webp") },
    { label: "3. Mystic Moon (mystic-moon-v3)", p: path.join(REPO_ROOT, "public/mascot/mystic-moon-v3.webp") },
    { label: "4. Loading Mortar (dalto-mortar-v3)", p: path.join(REPO_ROOT, "public/mascot/dalto-mortar-v3.webp") },
    { label: "5. OG Social Banner (dalto-og-v4)", p: path.join(REPO_ROOT, "public/og/dalto-og-v4.jpg") },
    { label: "6. Groble Pack 1 (990)", p: path.join(REPO_ROOT, "public/groble/pack-1-matbogi.jpg") },
    { label: "7. Groble Pack 3 (입문 인기)", p: path.join(REPO_ROOT, "public/groble/pack-3-chobo.jpg") },
    { label: "8. Groble Pack 5 (단골)", p: path.join(REPO_ROOT, "public/groble/pack-5-dangol.jpg") },
    { label: "9. Groble Pack 10+1 (추천 혜택)", p: path.join(REPO_ROOT, "public/groble/pack-10-aechak.jpg") },
    { label: "10. Groble Pack 30+4 (최대 12%)", p: path.join(REPO_ROOT, "public/groble/pack-30-master.jpg") },
  ];
  const tw = 440;
  const th = 310;
  const pad = 16;
  const labelH = 30;
  const cols = 5;
  const rows = 2;
  const cellW = tw + pad;
  const cellH = th + labelH + pad;
  const W = cols * cellW + pad;
  const H = rows * cellH + pad;
  const composites = [];

  for (let i = 0; i < boardItems.length; i++) {
    const it = boardItems[i];
    const r = Math.floor(i / cols);
    const c = i % cols;
    const left = pad + c * cellW;
    const top = pad + r * cellH;
    const thumb = await sharp(it.p)
      .resize(tw, th, { fit: "contain", background: { r: 24, g: 19, b: 42 } })
      .toBuffer();
    composites.push({ input: thumb, left, top });
    const svg = Buffer.from(
      `<svg width="${tw}" height="${labelH}" xmlns="http://www.w3.org/2000/svg">
        <rect width="${tw}" height="${labelH}" fill="#291c4d"/>
        <text x="10" y="20" fill="#f7d78c" font-family="Arial, sans-serif" font-size="14" font-weight="bold">${it.label}</text>
      </svg>`
    );
    composites.push({ input: svg, left, top: top + th });
  }
  const boardOut = path.join(QA_DIR, "daltosaju-brand-all-nb3.jpg");
  await sharp({
    create: { width: W, height: H, channels: 3, background: { r: 18, g: 14, b: 34 } },
  })
    .composite(composites)
    .jpeg({ quality: 90 })
    .toFile(boardOut);
  console.log(`Brand QA sheet -> ${boardOut}`);
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const catalog = JSON.parse(fs.readFileSync(CATALOG_PATH, "utf-8"));

  if (opts.mode === "composite") {
    const onlySet = opts.only
      ? new Set(opts.only.split(",").map((s) => s.trim()).filter(Boolean))
      : null;
    await compositeAll(onlySet);
    return;
  }

  const apiKey = loadApiKey();
  const refB64 = fs.readFileSync(HEAD_REF_PATH).toString("base64");
  let items = catalog.items;
  if (opts.only) {
    const set = new Set(opts.only.split(",").map((s) => s.trim()).filter(Boolean));
    items = items.filter((it) => set.has(it.id));
  }
  if (!opts.force) {
    items = items.filter((it) => !fs.existsSync(resolveDestPath(it)));
  }

  console.log(`Starting v3 Dalto Brand generation: ${items.length} items (concurrency=${opts.concurrency})`);
  let cursor = 0;
  let done = 0;
  const failures = [];
  const t0 = Date.now();

  async function worker() {
    while (true) {
      const idx = cursor++;
      if (idx >= items.length) return;
      const res = await generateOne(apiKey, opts.models, items[idx], catalog.style_rabbit, refB64);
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
