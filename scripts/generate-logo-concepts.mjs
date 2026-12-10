#!/usr/bin/env node
/**
 * Generate 3 DaltoSaju A-2 Dalto Rabbit logo concepts + real-size comparison preview board.
 */

import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";
import sharp from "sharp";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "..");
const ENV_LOCAL_PATH = path.join(REPO_ROOT, ".env.local");
const HEAD_REF_PATH = path.join(REPO_ROOT, "scripts", "dalto-v3-refs", "master-rabbit-head.jpg");
const ARTIFACT_DIR = "C:\\Users\\user\\.gemini\\antigravity\\brain\\5f464ea7-1e3e-44fc-b4c9-851609185961";
const OUT_DIR = path.join(ARTIFACT_DIR, "logo_concepts");
const CHROME_PATH = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";

function loadApiKey() {
  if (process.env.GEMINI_API_KEY?.trim()) return process.env.GEMINI_API_KEY.trim();
  const raw = fs.readFileSync(ENV_LOCAL_PATH, "utf-8");
  return raw.match(/^GEMINI_API_KEY=(.+)$/m)[1].trim().replace(/^["']|["']$/g, "");
}

const CONCEPTS = [
  {
    id: "logo-1-emblem",
    num: "시안 ①",
    title: "크림 달토끼 얼굴 + 초승달 엠블럼",
    desc: "딥 인디고 달빛 바탕 위에 A-2 아기 달토끼 얼굴과 황금 초승달을 선명하게 배치한 브랜드 심볼",
    useRef: true,
    prompt:
      "Clean, iconic 1:1 square Korean luxury mobile app icon / brand emblem illustration, strictly matching the adorable cream-white baby moon-rabbit character face design (plump soft rosy cheeks, big glossy dark-brown eyes, tiny pink nose, cute gentle smile, tall soft upright ears with subtle pale-gold glow, crisp dark-plum ink outline — ZERO 3D CGI, ZERO photorealistic fur) from the attached reference. DESIGN: Centered bold close-up head portrait of the cream-white baby moon-rabbit cradled cleanly by a sleek luminous warm champagne-gold crescent moon curving around the lower-left and bottom, set against a clean, rich, smooth deep twilight royal-indigo gradient background (#241744 to #4c3380) with just 3 crisp minimal four-point golden sparkles. Bold, clean, uncluttered icon composition that reads crystal-clear even when scaled down to 24px. STRICT FULL-BLEED edge-to-edge background, NO frames, NO rounded border drawn inside the image, NO text, NO letters, NO watermarks.",
  },
  {
    id: "logo-2-goldline",
    num: "시안 ②",
    title: "골드 라인 미니멀 달토끼",
    desc: "16px 파비콘·모바일 헤더에서도 칼같이 선명한 샴페인 골드 모노라인 초승달+달토끼 심볼",
    useRef: true,
    prompt:
      "Minimalist luxury 1:1 square flat vector brand logo emblem inspired by the cute plump cheeks and tall upright ears of the baby moon-rabbit in the attached reference. DESIGN: Ultra-clean, smooth, refined warm champagne-gold luminous monoline emblem (#f7d78c to #e2b462) centered on a solid smooth deep midnight-indigo twilight gradient background (#1d1338 to #362266). The gold icon seamlessly combines a charming minimalist baby rabbit head silhouette (plump round cheeks, tall upright softly rounded rabbit ears, minimal adorable curved eyes and tiny nose) nested harmoniously inside a sleek crescent moon arc with 2 tiny geometric four-point golden stars. Clean modern Korean beauty/atelier brand mark aesthetic — super crisp, bold line weight, readable at 16px favicon size. STRICT FULL-BLEED dark indigo background, NO outer border box, NO busy details, NO text, NO letters, NO watermarks.",
  },
  {
    id: "logo-3-pastelbadge",
    num: "시안 ③",
    title: "파스텔 문라이트 아틀리에 뱃지형",
    desc: "따뜻한 크림-라벤더 파스텔 배경 위 초승달에 기대어 빼꼼 웃는 A-2 달토끼 앱 아이콘",
    useRef: true,
    prompt:
      "Adorable 1:1 square 2D Korean watercolor-ink pastel app icon emblem strictly matching the exact adorable cream-white baby moon-rabbit design (plump rosy cheeks, glossy dark eyes, tiny pink nose, happy sweet smile, tall soft upright ears, crisp dark-plum ink outline — ZERO 3D CGI, ZERO photo fur) from the attached reference. DESIGN: Centered cute baby moon-rabbit head and two tiny fluffy paws resting playfully atop a glowing warm butter-gold crescent moon, wearing a tiny dainty lavender-violet ribbon bow beside one ear, set against a clean luminous soft pastel lavender-cream-peach sky gradient (#efe4fb to #fdf1e6) with 3 minimal twinkling gold stars. Bold, clear, super-charming icon framing with generous breathing space so it stays readable at 24px–512px. STRICT FULL-BLEED pastel background edge-to-edge, NO drawn frame/border, NO text, NO letters, NO watermarks.",
  },
];

async function generateOne(apiKey, concept, refB64) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-nano-banana-3:generateContent?key=${encodeURIComponent(
    apiKey
  )}`;
  const parts = [{ text: concept.prompt }];
  if (concept.useRef) parts.push({ inlineData: { mimeType: "image/jpeg", data: refB64 } });
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      contents: [{ role: "user", parts }],
      generationConfig: {
        responseModalities: ["IMAGE"],
        imageConfig: { aspectRatio: "1:1", imageSize: "2K" },
      },
    }),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}: ${(await res.text()).slice(0, 300)}`);
  const json = await res.json();
  const imgPart = (json?.candidates?.[0]?.content?.parts || []).find((p) => p.inlineData?.data);
  if (!imgPart) throw new Error(`No image for ${concept.id}`);
  const outPng = path.join(OUT_DIR, `${concept.id}.png`);
  await sharp(Buffer.from(imgPart.inlineData.data, "base64"))
    .resize(512, 512, { fit: "cover" })
    .png()
    .toFile(outPng);
  console.log(`Generated ${concept.id}.png`);
  return outPng;
}

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const apiKey = loadApiKey();
  const refB64 = fs.readFileSync(HEAD_REF_PATH).toString("base64");

  const paths = await Promise.all(CONCEPTS.map((c) => generateOne(apiKey, c, refB64)));
  const b64s = paths.map((p) => fs.readFileSync(p).toString("base64"));

  const cardsHtml = CONCEPTS.map(
    (c, i) => `
    <div class="col">
      <div class="pill">${c.num}</div>
      <h2>${c.title}</h2>
      <p class="desc">${c.desc}</p>
      <div class="hero-wrap">
        <img class="hero-icon" src="data:image/png;base64,${b64s[i]}" />
      </div>
      <div class="preview-box">
        <div class="pv-label">실제 상단 헤더 적용 미리보기 (36px)</div>
        <div class="gnb-sim">
          <div class="gnb-left">
            <img class="gnb-icon" src="data:image/png;base64,${b64s[i]}" />
            <span class="gnb-title">달토사주</span>
          </div>
          <span class="gnb-pill">당근 3개</span>
        </div>
      </div>
      <div class="preview-row">
        <div class="mini-box">
          <div class="pv-label">파비콘 (18px)</div>
          <div class="tab-sim">
            <img class="fav-icon" src="data:image/png;base64,${b64s[i]}" />
            <span>달토사주 | 990원 사주</span>
          </div>
        </div>
        <div class="mini-box">
          <div class="pv-label">앱 아이콘 (56px)</div>
          <img class="app-icon" src="data:image/png;base64,${b64s[i]}" />
        </div>
      </div>
    </div>`
  ).join("");

  const html = `<!DOCTYPE html>
<html lang="ko"><head><meta charset="utf-8"/>
<link rel="preconnect" href="https://fonts.googleapis.com"/>
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin/>
<link href="https://fonts.googleapis.com/css2?family=Noto+Sans+KR:wght@600;700;800&family=Noto+Serif+KR:wght@700;900&display=swap" rel="stylesheet"/>
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body {
    width: 1680px; height: 920px; overflow: hidden;
    background: linear-gradient(155deg, #fdf7f2 0%, #f8f1fb 55%, #fff9f3 100%);
    font-family: "Noto Sans KR", "Malgun Gothic", sans-serif; color: #261e3c;
  }
  .page { padding: 42px 52px; display: flex; flex-direction: column; gap: 26px; height: 100%; }
  .header { display: flex; justify-content: space-between; align-items: flex-end; border-bottom: 1.5px solid rgba(109,66,199,0.14); padding-bottom: 16px; }
  h1 { font-family: "Noto Serif KR", serif; font-size: 34px; font-weight: 900; letter-spacing: -0.02em; }
  .sub { font-size: 16px; color: #6a5f7d; font-weight: 600; margin-top: 4px; }
  .brand { font-family: "Noto Serif KR", serif; font-size: 17px; font-weight: 900; color: #55447a; letter-spacing: 0.08em; }
  .grid { flex: 1; display: grid; grid-template-columns: repeat(3, 1fr); gap: 28px; }
  .col {
    background: rgba(255,255,255,0.92); border: 1.5px solid #fff; border-radius: 28px;
    padding: 26px 26px 24px; box-shadow: 0 14px 36px rgba(59,40,102,0.09);
    display: flex; flex-direction: column; align-items: center; gap: 14px;
  }
  .pill {
    padding: 5px 16px; border-radius: 999px; font-size: 14px; font-weight: 800; color: #fff;
    background: linear-gradient(90deg, #4e3a8f, #6d42c7, #b54872);
  }
  h2 { font-family: "Noto Serif KR", serif; font-size: 22px; font-weight: 900; text-align: center; }
  .desc { font-size: 13.5px; color: #6a5f7d; text-align: center; line-height: 1.45; min-height: 40px; }
  .hero-wrap {
    width: 260px; height: 260px; border-radius: 56px; overflow: hidden;
    box-shadow: 0 18px 42px rgba(42,26,78,0.22); border: 3px solid #fff;
    margin: 4px 0;
  }
  .hero-icon { width: 100%; height: 100%; object-fit: cover; display: block; }
  .preview-box { width: 100%; display: flex; flex-direction: column; gap: 6px; margin-top: 4px; }
  .pv-label { font-size: 11.5px; font-weight: 800; color: #7a6d92; text-align: left; }
  .gnb-sim {
    width: 100%; background: #ffffff; border: 1.5px solid #ede4f7; border-radius: 16px;
    padding: 10px 16px; display: flex; align-items: center; justify-content: space-between;
    box-shadow: 0 4px 12px rgba(42,26,78,0.06);
  }
  .gnb-left { display: flex; align-items: center; gap: 10px; }
  .gnb-icon { width: 38px; height: 38px; border-radius: 11px; object-fit: cover; box-shadow: 0 3px 8px rgba(42,26,78,0.18); }
  .gnb-title { font-family: "Noto Serif KR", serif; font-size: 19px; font-weight: 900; color: #261e3c; }
  .gnb-pill { background: #fff5eb; border: 1px solid #fed7aa; color: #9a3412; padding: 4px 11px; border-radius: 999px; font-size: 12px; font-weight: 800; }
  .preview-row { width: 100%; display: grid; grid-template-columns: 1.4fr 1fr; gap: 12px; margin-top: 2px; }
  .mini-box { display: flex; flex-direction: column; gap: 6px; }
  .tab-sim {
    background: #f1f3f6; border: 1px solid #dce1ea; border-radius: 10px;
    padding: 9px 11px; display: flex; align-items: center; gap: 8px;
    font-size: 12px; font-weight: 700; color: #334155; white-space: nowrap; overflow: hidden;
  }
  .fav-icon { width: 18px; height: 18px; border-radius: 4px; object-fit: cover; shrink: 0; }
  .app-icon { width: 56px; height: 56px; border-radius: 14px; object-fit: cover; box-shadow: 0 6px 16px rgba(42,26,78,0.2); border: 1.5px solid #fff; }
</style></head>
<body><div class="page">
  <div class="header">
    <div>
      <h1>달토사주 A-2 달토끼 로고 3종 시안 비교</h1>
      <p class="sub">대형 심볼 · 실제 상단 GNB 헤더 · 18px 브라우저 파비콘 · 56px 모바일 앱 아이콘 시인성 비교</p>
    </div>
    <div class="brand">daltosaju.com</div>
  </div>
  <div class="grid">${cardsHtml}</div>
</div></body></html>`;

  const tmpHtml = path.join(OUT_DIR, "_board.html");
  const tmpPng = path.join(OUT_DIR, "_board.png");
  const boardJpg = path.join(OUT_DIR, "daltosaju-logo-3concepts.jpg");
  fs.writeFileSync(tmpHtml, html, "utf-8");

  execFileSync(
    CHROME_PATH,
    [
      "--headless=new",
      "--disable-gpu",
      "--no-sandbox",
      "--hide-scrollbars",
      "--force-device-scale-factor=1",
      "--virtual-time-budget=4000",
      "--window-size=1680,920",
      `--screenshot=${tmpPng}`,
      pathToFileURL(tmpHtml).href,
    ],
    { stdio: "pipe", timeout: 30000 }
  );

  await sharp(tmpPng).resize(1680, 920).jpeg({ quality: 92 }).toFile(boardJpg);
  console.log(`Logo comparison board -> ${boardJpg}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
