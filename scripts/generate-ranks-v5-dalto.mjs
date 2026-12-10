#!/usr/bin/env node
/**
 * DaltoSaju v5 — A-2 Dalto Rabbit 240-Card Unisex Lucky Ranks Generator (20 ranks × #1..#12)
 * Uses tight head-only reference (`scripts/dalto-v3-refs/master-rabbit-head.jpg`) so EVERY rank
 * and EVERY variant has a 100% distinct expression, dynamic pose, time of day, and background!
 *
 * Usage:
 *   node scripts/generate-ranks-v5-dalto.mjs --mode generate --concurrency 8
 *   node scripts/generate-ranks-v5-dalto.mjs --mode generate --only rank-06-magistrate,rank-20-servant-9 --force
 *   node scripts/generate-ranks-v5-dalto.mjs --mode sheets
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "..");
const RANKS_DIR = path.join(REPO_ROOT, "public", "images", "ranks");
const HEAD_REF_PATH = path.join(REPO_ROOT, "scripts", "dalto-v3-refs", "master-rabbit-head.jpg");
const CATALOG_PATH = path.join(REPO_ROOT, "scripts", "rank-prompts-v5-dalto.json");
const ENV_LOCAL_PATH = path.join(REPO_ROOT, ".env.local");
const QA_DIR = path.join(
  "C:\\Users\\user\\.gemini\\antigravity\\brain\\5f464ea7-1e3e-44fc-b4c9-851609185961",
  "qa_sheets",
  "ranks"
);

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
    concurrency: 8,
    delayMs: 0,
    only: "",
    filter: "",
    force: false,
    afterTs: 0,
    models: ["gemini-nano-banana-3"],
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--mode") opts.mode = argv[++i];
    else if (a === "--concurrency") opts.concurrency = Math.max(1, Number(argv[++i]) || 8);
    else if (a === "--delayMs") opts.delayMs = Math.max(0, Number(argv[++i]) || 0);
    else if (a === "--only") opts.only = argv[++i] || "";
    else if (a === "--filter") opts.filter = argv[++i] || "";
    else if (a === "--after-ts") opts.afterTs = Number(argv[++i]) || 0;
    else if (a === "--force") opts.force = true;
  }
  return opts;
}

function interpolate(tpl, rankObj) {
  return tpl.replace(/\{(\w+)\}/g, (_, key) => rankObj[key] ?? "");
}

function buildJobs(catalog) {
  const jobs = [];
  for (const r of catalog.ranks) {
    // Variant 1 (#1 default) — only for ranks that define default_scene (or if missing)
    const v1Dest = path.join(RANKS_DIR, `${r.id}.webp`);
    if (r.default_scene) {
      const prompt = [
        catalog.style_master,
        "",
        `OUTFIT & HEADWEAR: Wearing ${r.outfit}.`,
        r.default_scene,
      ].join("\n");
      jobs.push({
        jobId: r.id,
        rankId: r.id,
        variant: 1,
        prompt,
        destPath: v1Dest,
      });
    }

    // Variants 2..12
    for (let v = 2; v <= 12; v++) {
      const vt = catalog.variant_templates[String(v)];
      if (!vt) continue;
      const jobId = `${r.id}-${v}`;
      const filled = interpolate(vt.prompt, r);
      const prompt = [
        catalog.style_master,
        "",
        `JOSEON RANK IDENTITY: Rank #${r.rank} ${r.titleKo} (${r.id}) — Variant #${v}/12 (${vt.title})`,
        `OUTFIT & HEADWEAR (keep consistent with this rank): Wearing ${r.outfit}.`,
        filled,
      ].join("\n");
      jobs.push({
        jobId,
        rankId: r.id,
        variant: v,
        prompt,
        destPath: path.join(RANKS_DIR, `${jobId}.webp`),
      });
    }
  }
  return jobs;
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
        imageConfig: { aspectRatio: "4:3", imageSize: "2K" },
      },
    }),
  });
  if (!res.ok) {
    const txt = (await res.text()).slice(0, 800);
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

async function generateOne(apiKey, models, job, refB64, maxAttempts = 5) {
  let lastErr = null;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const model = models[(attempt - 1) % models.length];
    const t0 = Date.now();
    try {
      const rawBuf = await callGeminiImage(apiKey, model, job.prompt, refB64);
      fs.mkdirSync(path.dirname(job.destPath), { recursive: true });
      await sharp(rawBuf)
        .resize(1200, 896, { fit: "cover" })
        .webp({ quality: 88, effort: 6 })
        .toFile(job.destPath);
      const kb = Math.round(fs.statSync(job.destPath).size / 1024);
      const sec = ((Date.now() - t0) / 1000).toFixed(1);
      return { ok: true, jobId: job.jobId, model, kb, sec };
    } catch (e) {
      lastErr = e;
      if (e.status === 402 || String(e.message).includes("HTTP 402")) {
        return { ok: false, jobId: job.jobId, error: e.message, fatal402: true };
      }
      const is429 = e.status === 429 || String(e.message).includes("HTTP 429");
      const waitMs = is429
        ? Math.min(60000, 12000 * attempt + Math.floor(Math.random() * 3000))
        : Math.min(20000, 1500 * attempt + Math.floor(Math.random() * 1200));
      console.warn(
        `[RETRY ${attempt}/${maxAttempts}] ${job.jobId} (${model}) [wait ${Math.round(waitMs / 1000)}s] -> ${e.message.slice(0, 260)}`
      );
      await sleep(waitMs);
    }
  }
  return { ok: false, jobId: job.jobId, error: lastErr?.message || "unknown" };
}

async function buildQaSheets(catalog) {
  fs.mkdirSync(QA_DIR, { recursive: true });
  const tw = 360;
  const th = 270;
  const cols = 4;
  const rows = 3;
  const pad = 12;
  const labelH = 26;
  const cellW = tw + pad;
  const cellH = th + labelH + pad;
  const W = cols * cellW + pad;
  const H = rows * cellH + pad;

  // 1) All 20 #1 default cards overview sheet (5x4)
  {
    const oCols = 5;
    const oRows = 4;
    const oW = oCols * cellW + pad;
    const oH = oRows * cellH + pad;
    const composites = [];
    for (let i = 0; i < catalog.ranks.length; i++) {
      const r = catalog.ranks[i];
      const row = Math.floor(i / oCols);
      const col = i % oCols;
      const left = pad + col * cellW;
      const top = pad + row * cellH;
      const fpath = path.join(RANKS_DIR, `${r.id}.webp`);
      if (fs.existsSync(fpath)) {
        const thumb = await sharp(fpath).resize(tw, th, { fit: "cover" }).toBuffer();
        composites.push({ input: thumb, left, top });
      }
      const svg = Buffer.from(
        `<svg width="${tw}" height="${labelH}" xmlns="http://www.w3.org/2000/svg">
          <rect width="${tw}" height="${labelH}" fill="#291c4d"/>
          <text x="10" y="18" fill="#f7d78c" font-family="Arial, sans-serif" font-size="14" font-weight="bold">#${r.rank} ${r.id} (#1 FREE)</text>
        </svg>`
      );
      composites.push({ input: svg, left, top: top + th });
    }
    const out = path.join(QA_DIR, "qa_all_20_defaults.jpg");
    await sharp({
      create: { width: oW, height: oH, channels: 3, background: { r: 24, g: 19, b: 42 } },
    })
      .composite(composites)
      .jpeg({ quality: 88 })
      .toFile(out);
    console.log(`Overview QA sheet -> ${out}`);
  }

  // 2) Per-rank 12-card sheets
  for (const r of catalog.ranks) {
    const composites = [];
    for (let v = 1; v <= 12; v++) {
      const idx = v - 1;
      const row = Math.floor(idx / cols);
      const col = idx % cols;
      const left = pad + col * cellW;
      const top = pad + row * cellH;
      const fname = v === 1 ? `${r.id}.webp` : `${r.id}-${v}.webp`;
      const fpath = path.join(RANKS_DIR, fname);
      if (fs.existsSync(fpath)) {
        const thumb = await sharp(fpath).resize(tw, th, { fit: "cover" }).toBuffer();
        composites.push({ input: thumb, left, top });
      }
      const tag = v === 1 ? `#1 FREE` : v >= 9 ? `#${v} HIDDEN` : `#${v}`;
      const bg = v === 1 ? "#15803d" : v >= 9 ? "#6d42c7" : "#291c4d";
      const svg = Buffer.from(
        `<svg width="${tw}" height="${labelH}" xmlns="http://www.w3.org/2000/svg">
          <rect width="${tw}" height="${labelH}" fill="${bg}"/>
          <text x="10" y="18" fill="#f7d78c" font-family="Arial, sans-serif" font-size="14" font-weight="bold">${r.id} ${tag}</text>
        </svg>`
      );
      composites.push({ input: svg, left, top: top + th });
    }
    const out = path.join(QA_DIR, `qa_${r.id}.jpg`);
    await sharp({
      create: { width: W, height: H, channels: 3, background: { r: 24, g: 19, b: 42 } },
    })
      .composite(composites)
      .jpeg({ quality: 86 })
      .toFile(out);
    console.log(`QA sheet -> ${out}`);
  }
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const catalog = JSON.parse(fs.readFileSync(CATALOG_PATH, "utf-8"));

  if (opts.mode === "sheets") {
    await buildQaSheets(catalog);
    return;
  }

  const apiKey = loadApiKey();
  const refB64 = fs.readFileSync(HEAD_REF_PATH).toString("base64");
  let jobs = buildJobs(catalog);

  if (opts.only) {
    const set = new Set(opts.only.split(",").map((s) => s.trim()).filter(Boolean));
    jobs = jobs.filter((j) => set.has(j.jobId));
  } else if (opts.filter) {
    jobs = jobs.filter((j) => j.jobId.startsWith(opts.filter));
  }

  if (opts.afterTs > 0) {
    jobs = jobs.filter((j) => {
      if (!fs.existsSync(j.destPath)) return true;
      return fs.statSync(j.destPath).mtimeMs < opts.afterTs;
    });
  } else if (!opts.force) {
    jobs = jobs.filter((j) => !fs.existsSync(j.destPath));
  }

  console.log(`Starting v5 Dalto Ranks generation: ${jobs.length} jobs (concurrency=${opts.concurrency})`);
  if (jobs.length === 0) {
    console.log("All target rank images already exist.");
    return;
  }

  let cursor = 0;
  let doneCount = 0;
  const failures = [];
  const tStart = Date.now();

  async function worker() {
    while (true) {
      const idx = cursor++;
      if (idx >= jobs.length) return;
      const job = jobs[idx];
      const res = await generateOne(apiKey, opts.models, job, refB64);
      doneCount++;
      if (res.ok) {
        console.log(
          `[${doneCount}/${jobs.length}] OK ${res.jobId} (${res.kb} KB, ${res.sec}s, ${res.model})`
        );
      } else {
        failures.push(res);
        console.error(`[${doneCount}/${jobs.length}] FAIL ${res.jobId}: ${res.error}`);
      }
      if (opts.delayMs > 0 && cursor < jobs.length) {
        await sleep(opts.delayMs);
      }
    }
  }

  await Promise.all(Array.from({ length: Math.min(opts.concurrency, jobs.length) }, () => worker()));

  const totalSec = ((Date.now() - tStart) / 1000).toFixed(1);
  console.log(
    `Finished ${jobs.length - failures.length}/${jobs.length} OK in ${totalSec}s. Failures: ${failures.length}`
  );
  if (failures.length > 0) {
    console.error("Failed IDs:", failures.map((f) => f.jobId).join(","));
    process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
