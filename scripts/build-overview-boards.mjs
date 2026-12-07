#!/usr/bin/env node
/**
 * Build 5 clean, simple, high-resolution DaltoSaju overview boards:
 *   1_saju_default_10.jpg        (5x2)
 *   2_saju_collection_12.jpg     (4x3)
 *   3_lucky_top10_default.jpg    (5x2)
 *   4_lucky_bottom10_default.jpg (5x2)
 *   5_lucky_collection_12.jpg    (4x3)
 */

import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";
import sharp from "sharp";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "..");
const EXPORT_DIR = path.join(REPO_ROOT, "exports", "overview");
const ARTIFACT_DIR = "C:\\Users\\user\\.gemini\\antigravity\\brain\\2c76f922-e4c9-412d-9c37-9f5205bb5b51";
const ARTIFACT_OVERVIEW_DIR = path.join(ARTIFACT_DIR, "overview_boards");
const SCRATCH_DIR = path.join(ARTIFACT_DIR, "scratch", "overview_html");
const CHROME_PATH = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";

const ELEM_PILL = {
  wood: { bg: "#dcfce7", color: "#14532d", border: "#86efac" },
  fire: { bg: "#ffe4e6", color: "#9f1239", border: "#fda4af" },
  earth: { bg: "#fef3c7", color: "#78350f", border: "#fcd34d" },
  metal: { bg: "#eef2f7", color: "#334155", border: "#cbd5e1" },
  water: { bg: "#e0eaff", color: "#1e3a8a", border: "#93c5fd" },
};

const BOARDS = [
  {
    file: "1_saju_default_10.jpg",
    cols: 5,
    width: 1920,
    height: 980,
    tag: "사주카드 · 10천간",
    title: "달토 사주카드 10천간 한눈에 보기",
    subtitle: "일간(10천간)별 #1 무료 대표 일러스트 · 총 120종(10천간 × 12변형)",
    cards: [
      { img: "public/images/bg/wood-tree.webp", title: "갑목(甲) · 큰나무", pill: "목 · #1 무료", pillStyle: ELEM_PILL.wood },
      { img: "public/images/bg/wood-flower.webp", title: "을목(乙) · 화초 정원", pill: "목 · #1 무료", pillStyle: ELEM_PILL.wood },
      { img: "public/images/bg/fire-sun.webp", title: "병화(丙) · 태양", pill: "화 · #1 무료", pillStyle: ELEM_PILL.fire },
      { img: "public/images/bg/fire-candle.webp", title: "정화(丁) · 촛불", pill: "화 · #1 무료", pillStyle: ELEM_PILL.fire },
      { img: "public/images/bg/earth-mountain.webp", title: "무토(戊) · 큰산", pill: "토 · #1 무료", pillStyle: ELEM_PILL.earth },
      { img: "public/images/bg/earth-field.webp", title: "기토(己) · 논밭", pill: "토 · #1 무료", pillStyle: ELEM_PILL.earth },
      { img: "public/images/bg/metal-rock.webp", title: "경금(庚) · 바위", pill: "금 · #1 무료", pillStyle: ELEM_PILL.metal },
      { img: "public/images/bg/metal-gem.webp", title: "신금(辛) · 보석", pill: "금 · #1 무료", pillStyle: ELEM_PILL.metal },
      { img: "public/images/bg/water-ocean.webp", title: "임수(壬) · 바다", pill: "수 · #1 무료", pillStyle: ELEM_PILL.water },
      { img: "public/images/bg/water-rain.webp", title: "계수(癸) · 빗물", pill: "수 · #1 무료", pillStyle: ELEM_PILL.water },
    ],
  },
  {
    file: "2_saju_collection_12.jpg",
    cols: 4,
    width: 1920,
    height: 1520,
    tag: "사주카드 · 12종 컬렉션",
    title: "달토 사주카드 12종 변형 한눈에 보기",
    subtitle: "#1 무료 기본 · #2~#8 스페셜 · #9~#12 히든 레어 (10천간 대표 큐레이션)",
    cards: [
      { img: "public/images/bg/wood-tree.webp", title: "#1 기본 정석", sub: "갑목 · 큰나무", tier: "free" },
      { img: "public/images/bg/water-ocean-2.webp", title: "#2 파스텔 새벽", sub: "임수 · 바다", tier: "special" },
      { img: "public/images/bg/fire-sun-3.webp", title: "#3 황금 노을", sub: "병화 · 태양", tier: "special" },
      { img: "public/images/bg/earth-field-4.webp", title: "#4 한옥 툇마루", sub: "기토 · 논밭", tier: "special" },
      { img: "public/images/bg/wood-flower-5.webp", title: "#5 포근한 꽃잠", sub: "을목 · 화초", tier: "special" },
      { img: "public/images/bg/fire-candle-6.webp", title: "#6 달빛 여정", sub: "정화 · 촛불", tier: "special" },
      { img: "public/images/bg/metal-gem-7.webp", title: "#7 소원 연등제", sub: "신금 · 보석", tier: "special" },
      { img: "public/images/bg/water-rain-8.webp", title: "#8 계절 눈보라", sub: "계수 · 빗물", tier: "special" },
      { img: "public/images/bg/earth-mountain-9.webp", title: "#9 초승달 그네", sub: "무토 · 큰산", tier: "hidden" },
      { img: "public/images/bg/metal-rock-10.webp", title: "#10 은하수 오로라", sub: "경금 · 바위", tier: "hidden" },
      { img: "public/images/bg/wood-flower-11.webp", title: "#11 진주 프리즘", sub: "을목 · 화초", tier: "hidden" },
      { img: "public/images/bg/water-ocean-12.webp", title: "#12 만월 마스터피스", sub: "임수 · 바다", tier: "hidden" },
    ],
  },
  {
    file: "3_lucky_top10_default.jpg",
    cols: 5,
    width: 1920,
    height: 980,
    tag: "행운카드 · 상위 1~10위",
    title: "오늘의 행운카드 · 조선 상위 10계급",
    subtitle: "50~100점 구간 #1 무료 대표 일러스트 · 총 240종(20계급 × 12변형)",
    cards: [
      { img: "public/images/ranks/rank-01-king.webp", title: "1위 임금", pill: "95~100점" },
      { img: "public/images/ranks/rank-02-prince.webp", title: "2위 왕세자", pill: "90~94점" },
      { img: "public/images/ranks/rank-03-prime.webp", title: "3위 영의정", pill: "85~89점" },
      { img: "public/images/ranks/rank-04-general.webp", title: "4위 대장군", pill: "80~84점" },
      { img: "public/images/ranks/rank-05-inspector.webp", title: "5위 암행어사", pill: "75~79점" },
      { img: "public/images/ranks/rank-06-magistrate.webp", title: "6위 사또", pill: "70~74점" },
      { img: "public/images/ranks/rank-07-top-scholar.webp", title: "7위 장원급제", pill: "65~69점" },
      { img: "public/images/ranks/rank-08-noble.webp", title: "8위 양반 대감", pill: "60~64점" },
      { img: "public/images/ranks/rank-09-merchant.webp", title: "9위 거상", pill: "55~59점" },
      { img: "public/images/ranks/rank-10-doctor.webp", title: "10위 어의", pill: "50~54점" },
    ],
  },
  {
    file: "4_lucky_bottom10_default.jpg",
    cols: 5,
    width: 1920,
    height: 980,
    tag: "행운카드 · 하위 11~20위",
    title: "오늘의 행운카드 · 조선 하위 10계급",
    subtitle: "0~49점 구간 #1 무료 대표 일러스트 · 계급별 12종 공용 컬렉션",
    cards: [
      { img: "public/images/ranks/rank-11-artist.webp", title: "11위 도화서 화원", pill: "45~49점" },
      { img: "public/images/ranks/rank-12-scholar.webp", title: "12위 선비", pill: "40~44점" },
      { img: "public/images/ranks/rank-13-musician.webp", title: "13위 풍류 악사", pill: "35~39점" },
      { img: "public/images/ranks/rank-14-innkeeper.webp", title: "14위 주막 주모", pill: "30~34점" },
      { img: "public/images/ranks/rank-15-peddler.webp", title: "15위 보부상", pill: "25~29점" },
      { img: "public/images/ranks/rank-16-farmer.webp", title: "16위 농부", pill: "20~24점" },
      { img: "public/images/ranks/rank-17-blacksmith.webp", title: "17위 대장장이", pill: "15~19점" },
      { img: "public/images/ranks/rank-18-clown.webp", title: "18위 광대", pill: "10~14점" },
      { img: "public/images/ranks/rank-19-butcher.webp", title: "19위 백정", pill: "5~9점" },
      { img: "public/images/ranks/rank-20-servant.webp", title: "20위 노비", pill: "0~4점" },
    ],
  },
  {
    file: "5_lucky_collection_12.jpg",
    cols: 4,
    width: 1920,
    height: 1520,
    tag: "행운카드 · 12종 컬렉션",
    title: "오늘의 행운카드 12종 변형 한눈에 보기",
    subtitle: "#1 무료 기본 · #2~#8 스페셜 일상/코믹 · #9~#12 히든 레어 (20계급 대표 큐레이션)",
    cards: [
      { img: "public/images/ranks/rank-01-king.webp", title: "#1 기본 대표", sub: "1위 임금", tier: "free" },
      { img: "public/images/ranks/rank-02-prince-2.webp", title: "#2 상쾌한 아침", sub: "2위 왕세자", tier: "special" },
      { img: "public/images/ranks/rank-12-scholar-3.webp", title: "#3 달콤 티타임", sub: "12위 선비", tier: "special" },
      { img: "public/images/ranks/rank-20-servant-4.webp", title: "#4 봄비 우산", sub: "20위 노비", tier: "special" },
      { img: "public/images/ranks/rank-16-farmer-5.webp", title: "#5 꾸벅 낮잠", sub: "16위 농부", tier: "special" },
      { img: "public/images/ranks/rank-07-top-scholar-6.webp", title: "#6 계절 나들이", sub: "7위 장원급제", tier: "special" },
      { img: "public/images/ranks/rank-05-inspector-7.webp", title: "#7 소원 연등제", sub: "5위 암행어사", tier: "special" },
      { img: "public/images/ranks/rank-14-innkeeper-8.webp", title: "#8 열일 코믹", sub: "14위 주막 주모", tier: "special" },
      { img: "public/images/ranks/rank-18-clown-9.webp", title: "#9 초승달 그네", sub: "18위 광대", tier: "hidden" },
      { img: "public/images/ranks/rank-13-musician-10.webp", title: "#10 은하수 오로라", sub: "13위 풍류 악사", tier: "hidden" },
      { img: "public/images/ranks/rank-09-merchant-11.webp", title: "#11 진주 위시코어", sub: "9위 거상", tier: "hidden" },
      { img: "public/images/ranks/rank-01-king-12.webp", title: "#12 만월 마스터피스", sub: "1위 임금", tier: "hidden" },
    ],
  },
];

async function toThumbDataUrl(relPath, w, h) {
  const buf = await sharp(path.join(REPO_ROOT, relPath))
    .resize(w, h, { fit: "cover" })
    .jpeg({ quality: 92 })
    .toBuffer();
  return `data:image/jpeg;base64,${buf.toString("base64")}`;
}

function tierBadgeHtml(tier) {
  if (tier === "free") {
    return `<span class="corner-badge free">#1 무료</span>`;
  }
  if (tier === "hidden") {
    return `<span class="corner-badge hidden">★ 히든</span>`;
  }
  return "";
}

async function renderBoard(board) {
  const thumbW = board.cols === 5 ? 520 : 620;
  const thumbH = Math.round((thumbW * 3) / 4);
  const cardsHtml = [];
  for (const c of board.cards) {
    const dataUrl = await toThumbDataUrl(c.img, thumbW, thumbH);
    const pillCss = c.pillStyle
      ? `background:${c.pillStyle.bg};color:${c.pillStyle.color};border:1px solid ${c.pillStyle.border};`
      : `background:#f5efff;color:#4e3a8f;border:1px solid #e4d8f8;`;
    const isHidden = c.tier === "hidden";
    cardsHtml.push(`
      <div class="card ${isHidden ? "card-hidden" : ""}">
        <div class="thumb">
          <img src="${dataUrl}" />
          ${c.tier ? tierBadgeHtml(c.tier) : ""}
        </div>
        <div class="meta">
          <span class="cname">${c.title}</span>
          ${
            c.pill
              ? `<span class="cpill" style="${pillCss}">${c.pill}</span>`
              : `<span class="csub">${c.sub || ""}</span>`
          }
        </div>
      </div>
    `);
  }

  const html = `<!DOCTYPE html>
<html lang="ko"><head><meta charset="utf-8"/>
<link rel="preconnect" href="https://fonts.googleapis.com"/>
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin/>
<link href="https://fonts.googleapis.com/css2?family=Noto+Sans+KR:wght@600;700;800&family=Noto+Serif+KR:wght@700;900&display=swap" rel="stylesheet"/>
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body {
    width: ${board.width}px; height: ${board.height}px; overflow: hidden;
    background: linear-gradient(155deg, #fdf7f2 0%, #f8f1fb 52%, #fff9f3 100%);
    font-family: "Noto Sans KR", "Malgun Gothic", sans-serif;
    color: #261e3c;
  }
  .page {
    width: ${board.width}px; height: ${board.height}px;
    padding: 46px 56px 44px;
    display: flex; flex-direction: column; gap: 30px;
  }
  .header {
    display: flex; align-items: flex-end; justify-content: space-between;
    padding-bottom: 18px;
    border-bottom: 1.5px solid rgba(109, 66, 199, 0.12);
  }
  .h-left { display: flex; flex-direction: column; gap: 8px; }
  .tag {
    display: inline-flex; align-self: flex-start;
    padding: 5px 15px; border-radius: 999px;
    background: linear-gradient(90deg, #4e3a8f, #6d42c7, #b54872);
    color: #fff; font-size: 15px; font-weight: 800; letter-spacing: 0.01em;
  }
  h1 {
    font-family: "Noto Serif KR", "Noto Sans KR", serif;
    font-size: 38px; font-weight: 900; color: #261e3c; letter-spacing: -0.025em;
  }
  .sub { font-size: 17px; font-weight: 600; color: #6a5f7d; }
  .brand {
    font-family: "Noto Serif KR", serif;
    font-size: 18px; font-weight: 900; color: #55447a; letter-spacing: 0.08em;
  }
  .grid {
    flex: 1;
    display: grid;
    grid-template-columns: repeat(${board.cols}, minmax(0, 1fr));
    gap: ${board.cols === 5 ? "22px" : "26px"};
    align-content: center;
  }
  .card {
    background: rgba(255, 255, 255, 0.92);
    border: 1.5px solid rgba(255, 255, 255, 0.95);
    border-radius: 22px;
    padding: 10px 10px 14px;
    box-shadow: 0 10px 26px rgba(59, 40, 102, 0.08);
    display: flex; flex-direction: column; gap: 11px;
  }
  .card-hidden {
    border: 2px solid #e7c278;
    box-shadow: 0 12px 30px rgba(109, 66, 199, 0.14);
  }
  .thumb {
    position: relative; width: 100%; aspect-ratio: 4 / 3;
    border-radius: 15px; overflow: hidden; background: #f3ecfa;
  }
  .thumb img { width: 100%; height: 100%; object-fit: cover; display: block; }
  .corner-badge {
    position: absolute; top: 10px; left: 10px;
    padding: 4px 11px; border-radius: 999px;
    font-size: 13px; font-weight: 800;
    box-shadow: 0 4px 12px rgba(20, 12, 42, 0.22);
  }
  .corner-badge.free { background: rgba(4, 120, 87, 0.94); color: #fff; }
  .corner-badge.hidden {
    background: linear-gradient(90deg, #1b1334, #4e3a8f);
    color: #f7d78c; border: 1px solid rgba(247, 215, 140, 0.75);
  }
  .meta {
    display: flex; align-items: center; justify-content: space-between;
    padding: 0 6px; gap: 8px;
  }
  .cname {
    font-size: ${board.cols === 5 ? "16.5px" : "19px"};
    font-weight: 800; color: #261e3c; letter-spacing: -0.02em; white-space: nowrap;
  }
  .cpill {
    padding: 3px 10px; border-radius: 999px;
    font-size: 12.5px; font-weight: 800; white-space: nowrap;
  }
  .csub {
    font-size: 14.5px; font-weight: 700; color: #6a5f7d; white-space: nowrap;
  }
</style></head>
<body><div class="page">
  <div class="header">
    <div class="h-left">
      <span class="tag">${board.tag}</span>
      <h1>${board.title}</h1>
      <p class="sub">${board.subtitle}</p>
    </div>
    <div class="brand">daltosaju.com</div>
  </div>
  <div class="grid">${cardsHtml.join("")}</div>
</div></body></html>`;

  fs.mkdirSync(SCRATCH_DIR, { recursive: true });
  fs.mkdirSync(EXPORT_DIR, { recursive: true });
  fs.mkdirSync(ARTIFACT_OVERVIEW_DIR, { recursive: true });

  const tmpHtml = path.join(SCRATCH_DIR, `${board.file}.html`);
  const tmpPng = path.join(SCRATCH_DIR, `${board.file}.png`);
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
      `--window-size=${board.width},${board.height}`,
      `--screenshot=${tmpPng}`,
      pathToFileURL(tmpHtml).href,
    ],
    { stdio: "pipe", timeout: 30000 }
  );

  const outExport = path.join(EXPORT_DIR, board.file);
  const outArtifact = path.join(ARTIFACT_OVERVIEW_DIR, board.file);
  await sharp(tmpPng).resize(board.width, board.height).jpeg({ quality: 92 }).toFile(outExport);
  fs.copyFileSync(outExport, outArtifact);
  console.log(`Built ${board.file} (${Math.round(fs.statSync(outExport).size / 1024)} KB)`);
}

async function main() {
  for (const b of BOARDS) {
    await renderBoard(b);
  }
  console.log("All 5 overview boards complete!");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
