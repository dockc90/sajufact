#!/usr/bin/env node
/**
 * DaltoSaju v3 — Generate seamless 4s 720p 16:9 looping MP4 of A-2 watercolor Dalto rabbit
 * pounding its moon-mortar via Gemini Omni 1.2 Flash (`gemini-omni-1.2-flash`).
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "..");
const ENV_LOCAL_PATH = path.join(REPO_ROOT, ".env.local");
const SRC_WEBP = path.join(REPO_ROOT, "public", "mascot", "dalto-mortar-v3.webp");
const OUT_MP4 = path.join(REPO_ROOT, "public", "mascot", "dalto-mortar-loop-v3.mp4");

function loadApiKey() {
  if (process.env.GEMINI_API_KEY?.trim()) return process.env.GEMINI_API_KEY.trim();
  if (fs.existsSync(ENV_LOCAL_PATH)) {
    const raw = fs.readFileSync(ENV_LOCAL_PATH, "utf-8");
    const m = raw.match(/^GEMINI_API_KEY=(.+)$/m);
    if (m?.[1]) return m[1].trim().replace(/^["']|["']$/g, "");
  }
  throw new Error("GEMINI_API_KEY missing in env or .env.local");
}

function findVideoPayload(obj) {
  if (!obj || typeof obj !== "object") return null;
  if (obj.type === "video" && (obj.data || obj.uri)) return obj;
  if (obj.output_video && (obj.output_video.data || obj.output_video.uri)) return obj.output_video;
  if (Array.isArray(obj)) {
    for (const item of obj) {
      const hit = findVideoPayload(item);
      if (hit) return hit;
    }
  } else {
    for (const v of Object.values(obj)) {
      if (v && typeof v === "object") {
        const hit = findVideoPayload(v);
        if (hit) return hit;
      }
    }
  }
  return null;
}

async function main() {
  const apiKey = loadApiKey();
  const pngBuf = await sharp(SRC_WEBP).resize(1280, 720, { fit: "cover" }).png().toBuffer();
  const imgB64 = pngBuf.toString("base64");

  const prompt = [
    "Use the first image as the starting frame and the second image as the final frame for a seamless infinite loop.",
    "Single continuous unbroken stationary camera shot, strictly NO camera cuts, NO zoom, NO camera pan, NO scene changes.",
    "Strictly preserve the EXACT 2D Korean watercolor and gouache storybook illustration art style, soft dark-plum ink linework, and adorable cream-white baby moon-rabbit character with its pastel lavender ear ribbon and cream collar capelet throughout every frame (ZERO 3D CGI conversion).",
    "Motion: Sitting happily atop the curved glowing moon, the cheerful baby moon-rabbit rhythmically and adorably pounds the wooden pestle up and down inside the carved wooden moon-mortar with both tiny paws in a lively smooth beat (3 to 4 joyful pounding cycles).",
    "With each rhythmic bounce, its fluffy ears bounce gently, its glossy dark eyes blink happily with a bright smile, and sparkling streams of golden stardust, tiny pastel stars, and cute mini glowing orange carrots playfully pop and float upward out of the mortar into the twinkling starry lavender-indigo sky while soft watercolor clouds drift very subtly in the background.",
    "Return smoothly to the exact starting pose at the end for a seamless loop. Strictly NO dialogue, NO text, NO watermarks.",
  ].join(" ");

  console.log("Sending request to gemini-omni-1.2-flash (4s, 720p, 16:9 seamless loop)...");
  const t0 = Date.now();
  const res = await fetch("https://generativelanguage.googleapis.com/v1beta/interactions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-goog-api-key": apiKey,
    },
    body: JSON.stringify({
      model: "gemini-omni-1.2-flash",
      input: [
        { type: "image", mime_type: "image/png", data: imgB64 },
        { type: "image", mime_type: "image/png", data: imgB64 },
        { type: "text", text: prompt },
      ],
      response_format: {
        type: "video",
        aspect_ratio: "16:9",
        duration: "4s",
        resolution: "720p",
      },
    }),
  });

  const elapsed = ((Date.now() - t0) / 1000).toFixed(1);
  if (!res.ok) {
    const errTxt = (await res.text()).slice(0, 800);
    throw new Error(`HTTP ${res.status} after ${elapsed}s: ${errTxt}`);
  }

  const json = await res.json();
  console.log(`Received response in ${elapsed}s. Interaction ID: ${json.id || "n/a"}, Status: ${json.status || "n/a"}`);
  if (json.usage) {
    console.log("Usage:", JSON.stringify(json.usage));
  }

  const videoObj = findVideoPayload(json);
  if (!videoObj) {
    throw new Error("No video found in response: " + JSON.stringify(json).slice(0, 600));
  }

  let videoBuf;
  if (videoObj.data) {
    videoBuf = Buffer.from(videoObj.data, "base64");
  } else if (videoObj.uri) {
    const dlUrl = videoObj.uri.includes("?")
      ? `${videoObj.uri}&alt=media`
      : `${videoObj.uri}?alt=media`;
    const dlRes = await fetch(dlUrl, { headers: { "x-goog-api-key": apiKey } });
    if (!dlRes.ok) throw new Error(`Failed downloading video URI: HTTP ${dlRes.status}`);
    videoBuf = Buffer.from(await dlRes.arrayBuffer());
  }

  fs.writeFileSync(OUT_MP4, videoBuf);
  console.log(`Saved looping video -> ${OUT_MP4} (${Math.round(videoBuf.length / 1024)} KB)`);
}

main().catch((err) => {
  console.error(err.message || err);
  process.exit(1);
});
