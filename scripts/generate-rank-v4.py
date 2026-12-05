#!/usr/bin/env python3
"""
DaltoSaju (달토사주) Today's Fortune Rank Card Generator — v4 (Humanized Rabbit + Realistic Scenic Graphics)
Uses the official Google GenAI SDK (>=3.5.0) Interactions API (`client.interactions.create`)
with `gemini-nano-banana-2.1` (Nano Banana 2.1) and multi-image reference fusion driven by
the user's 12 curated reference images (7 Female + 5 Male humanized moon-rabbits).

Outputs 20 optimized 1200x900 (4:3) WebP illustrations into `scripts/rank-v4-preview/`
plus an interactive comparison gallery `scripts/rank-v4-gallery.html`.
"""

from __future__ import annotations

import argparse
import base64
import concurrent.futures
import html
import io
import json
import os
import sys
import time
from dataclasses import dataclass
from pathlib import Path
from typing import Any

from PIL import Image, ImageDraw

REPO_ROOT = Path(__file__).resolve().parent.parent
EXISTING_RANKS_DIR = REPO_ROOT / "public" / "images" / "ranks"
PREVIEW_DIR = REPO_ROOT / "scripts" / "rank-v4-preview"
PROMPTS_PATH = REPO_ROOT / "scripts" / "rank-v4-prompts.json"
GALLERY_PATH = REPO_ROOT / "scripts" / "rank-v4-gallery.html"
ENV_LOCAL_PATH = REPO_ROOT / ".env.local"
DEFAULT_MODEL = "gemini-nano-banana-2.1"


def load_api_key() -> str:
    """Load GEMINI_API_KEY from environment or .env.local without ever logging it."""
    key = os.environ.get("GEMINI_API_KEY", "").strip()
    if key:
        return key
    if ENV_LOCAL_PATH.exists():
        raw = ENV_LOCAL_PATH.read_text(encoding="utf-8-sig")
        for line in raw.splitlines():
            stripped = line.strip()
            if not stripped or stripped.startswith("#") or "=" not in stripped:
                continue
            k, v = stripped.split("=", 1)
            if k.strip() == "GEMINI_API_KEY":
                val = v.strip().strip('"').strip("'")
                if val:
                    return val
    raise RuntimeError("GEMINI_API_KEY not found in environment or .env.local")


def encode_clean_reference(path: Path, max_dim: int = 1024) -> tuple[str, str]:
    """Load a reference image, cleanly trim bottom 12% to strip any legacy corner star watermark, encode as JPEG."""
    with Image.open(path) as im:
        rgb = im.convert("RGB")
        w, h = rgb.size
        # Strip bottom 12% where corner sparkle watermark appears on several source references
        rgb = rgb.crop((0, 0, w, int(h * 0.88)))
        rgb.thumbnail((max_dim, max_dim), Image.Resampling.LANCZOS)
        buf = io.BytesIO()
        rgb.save(buf, format="JPEG", quality=92)
        return base64.b64encode(buf.getvalue()).decode("utf-8"), "image/jpeg"


def save_optimized_webp(
    raw_bytes: bytes,
    dest: Path,
    target_size: tuple[int, int] = (1200, 900),
    quality: int = 88,
) -> tuple[int, int, int]:
    dest.parent.mkdir(parents=True, exist_ok=True)
    with Image.open(io.BytesIO(raw_bytes)) as im:
        rgb = im.convert("RGB")
        w, h = rgb.size
        tw, th = target_size
        target_ratio = tw / th
        cur_ratio = w / h
        if abs(cur_ratio - target_ratio) > 0.015:
            if cur_ratio > target_ratio:
                new_w = round(h * target_ratio)
                left = (w - new_w) // 2
                rgb = rgb.crop((left, 0, left + new_w, h))
            else:
                new_h = round(w / target_ratio)
                top = (h - new_h) // 2
                rgb = rgb.crop((0, top, w, top + new_h))
        if rgb.size != (tw, th):
            rgb = rgb.resize((tw, th), Image.Resampling.LANCZOS)
        rgb.save(dest, format="WEBP", quality=quality, method=6)
    return tw, th, dest.stat().st_size


@dataclass
class RankV4Job:
    rank: int
    rank_id: str
    gender: str
    title_ko: str
    subtitle_ko: str
    score_range: str
    mood_headline: str
    prompt: str
    ref_paths: list[Path]
    existing_path: Path
    dest_path: Path


def build_jobs(catalog: dict[str, Any]) -> list[RankV4Job]:
    refs_dir = Path(catalog["user_refs_dir"])
    ref_map = catalog["ref_map"]
    style_common = catalog["style_master_common"]
    gender_styles = catalog["gender_style"]

    jobs: list[RankV4Job] = []
    for item in catalog["ranks"]:
        rank_id = item["id"]
        gender = item["gender"]
        ref_paths = [refs_dir / ref_map[k] for k in item["refs"] if (refs_dir / ref_map[k]).exists()]
        prompt = (
            f"{style_common}\n\n"
            f"{gender_styles[gender]}\n\n"
            f"REFERENCE USAGE: Match the EXACT artistic style, humanized anthropomorphic rabbit facial proportions, "
            f"articulated hands, delicate contour shading, and richly detailed semi-realistic Korean environmental graphics "
            f"of the attached reference images — while illustrating the completely NEW Joseon rank, costume, pose, and scenic environment below.\n\n"
            f"JOSEON RANK THEME: Rank #{item['rank']} — {item['title_ko']} ({item['subtitle_ko']})\n\n"
            f"CHARACTER COSTUME & HEADWEAR: {item['outfit']}\n\n"
            f"SCENE, POSE & LIGHTING TO ILLUSTRATE: {item['scene']}\n\n"
            f"FINAL CHECK: Highly anthropomorphized graceful rabbit matching the references (NOT round 2-head plush ball!), "
            f"rich semi-realistic Korean background graphic fidelity, tall upright white rabbit ears, center-safe framing with "
            f"generous top headroom, strictly NO text, NO Korean/Chinese letters on signboards or anywhere, NO borders, NO corner star/sparkle watermark."
        )
        jobs.append(
            RankV4Job(
                rank=item["rank"],
                rank_id=rank_id,
                gender=gender,
                title_ko=item["title_ko"],
                subtitle_ko=item["subtitle_ko"],
                score_range=item["score_range"],
                mood_headline=item["mood_headline"],
                prompt=prompt,
                ref_paths=ref_paths,
                existing_path=EXISTING_RANKS_DIR / f"{rank_id}.webp",
                dest_path=PREVIEW_DIR / f"{rank_id}.webp",
            )
        )
    return jobs


def generate_one(
    api_key: str,
    model: str,
    job: RankV4Job,
    image_size: str = "1K",
    max_retries: int = 4,
) -> dict[str, Any]:
    from google import genai

    client = genai.Client(api_key=api_key)
    input_blocks: list[dict[str, Any]] = [{"type": "text", "text": job.prompt}]
    for rp in job.ref_paths:
        b64, mime = encode_clean_reference(rp)
        input_blocks.append({"type": "image", "data": b64, "mime_type": mime})

    last_err: Exception | None = None
    for attempt in range(1, max_retries + 1):
        t0 = time.time()
        try:
            interaction = client.interactions.create(
                model=model,
                input=input_blocks,
                response_format={
                    "type": "image",
                    "aspect_ratio": "4:3",
                    "image_size": image_size,
                },
            )
            out_img = getattr(interaction, "output_image", None)
            if not out_img or not getattr(out_img, "data", None):
                raise RuntimeError(
                    f"No output_image returned (status={getattr(interaction, 'status', '?')}, "
                    f"text={getattr(interaction, 'output_text', '')!r})"
                )
            raw = base64.b64decode(out_img.data)
            w, h, sz = save_optimized_webp(raw, job.dest_path)
            return {
                "ok": True,
                "rank": job.rank,
                "rank_id": job.rank_id,
                "gender": job.gender,
                "title_ko": job.title_ko,
                "path": str(job.dest_path),
                "width": w,
                "height": h,
                "kb": round(sz / 1024, 1),
                "elapsed": round(time.time() - t0, 1),
            }
        except Exception as e:
            last_err = e
            wait = min(30, 2 ** attempt)
            print(f"[WARN] {job.rank_id} attempt {attempt}/{max_retries} failed: {e} -> retry in {wait}s", flush=True)
            time.sleep(wait)
    return {
        "ok": False,
        "rank": job.rank,
        "rank_id": job.rank_id,
        "title_ko": job.title_ko,
        "error": str(last_err),
    }


def build_contact_sheets(jobs: list[RankV4Job], out_dir: Path) -> list[Path]:
    """Generate two 10-rank sheets of the new v4 cards (2x5 large thumbs per page) for crystal-clear visual inspection."""
    out_dir.mkdir(parents=True, exist_ok=True)
    saved: list[Path] = []
    for page_idx, chunk in enumerate([jobs[:10], jobs[10:]], 1):
        tw, th, lh = 560, 420, 32
        cols, rows = 2, 5
        sheet = Image.new("RGB", (cols * tw + 8, rows * (th + lh)), (24, 20, 36))
        draw = ImageDraw.Draw(sheet)
        for idx, job in enumerate(chunk):
            r, c = divmod(idx, cols)
            x = c * (tw + 8)
            y = r * (th + lh)
            if job.dest_path.exists():
                with Image.open(job.dest_path) as im:
                    sheet.paste(im.convert("RGB").resize((tw, th), Image.Resampling.LANCZOS), (x, y))
            else:
                draw.rectangle([x, y, x + tw, y + th], fill=(42, 32, 66))
            g_tag = "F" if job.gender == "female" else "M"
            bar = (92, 52, 134) if job.gender == "female" else (48, 66, 126)
            draw.rectangle([x, y + th, x + tw, y + th + lh], fill=bar)
            draw.text((x + 12, y + th + 8), f"#{job.rank:02d} [{g_tag}] {job.rank_id}", fill=(247, 215, 140))
        out_path = out_dir / f"ranks_v4_sheet_page{page_idx}.jpg"
        sheet.save(out_path, "JPEG", quality=92)
        saved.append(out_path)
    return saved


def build_gallery_html(jobs: list[RankV4Job]) -> None:
    ready = sum(1 for j in jobs if j.dest_path.exists())
    rows_html = []
    for j in jobs:
        old_rel = f"../public/images/ranks/{j.existing_path.name}"
        new_rel = f"./rank-v4-preview/{j.dest_path.name}"
        g_badge = "여성 토끼" if j.gender == "female" else "남성 토끼"
        g_cls = "female" if j.gender == "female" else "male"
        old_kb = round(j.existing_path.stat().st_size / 1024) if j.existing_path.exists() else 0
        if j.dest_path.exists():
            new_kb = round(j.dest_path.stat().st_size / 1024)
            new_cell = (
                f'<div class="img-box new">'
                f'  <span class="tag new">NEW v4 · 의인화·고밀도 ({new_kb}KB)</span>'
                f'  <img loading="lazy" src="{html.escape(new_rel)}" alt="NEW v4 {html.escape(j.rank_id)}" />'
                f'</div>'
            )
        else:
            new_cell = (
                f'<div class="img-box missing">'
                f'  <span class="tag missing">미생성</span>'
                f'  <div class="placeholder">아직 생성되지 않음</div>'
                f'</div>'
            )

        rows_html.append(
            f'<article class="rank-row">'
            f'  <header>'
            f'    <span class="rank-num">#{j.rank:02d}</span>'
            f'    <span class="gender-pill {g_cls}">{g_badge}</span>'
            f'    <h2>{html.escape(j.title_ko)} <small>· {html.escape(j.subtitle_ko)} ({html.escape(j.score_range)}점)</small></h2>'
            f'    <code>{html.escape(j.rank_id)}.webp</code>'
            f'  </header>'
            f'  <p class="mood">“{html.escape(j.mood_headline)}”</p>'
            f'  <div class="pair">'
            f'    <div class="img-box old">'
            f'      <span class="tag old">기존 ({old_kb}KB)</span>'
            f'      <img loading="lazy" src="{html.escape(old_rel)}" alt="OLD {html.escape(j.rank_id)}" />'
            f'    </div>'
            f'    {new_cell}'
            f'  </div>'
            f'</article>'
        )

    doc = f"""<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8" />
<title>달토사주 오늘의 행운카드 20랭크 v4 (의인화·사실적 배경 그래픽) 비교 검수 ({ready}/20)</title>
<style>
  * {{ box-sizing: border-box; }}
  body {{ margin:0; padding:28px; font-family:'Noto Sans KR', system-ui, sans-serif; background:linear-gradient(180deg, #1b1334 0%, #261b48 100%); color:#f7f2ff; min-height:100vh; }}
  .wrap {{ max-width:1280px; margin:0 auto; }}
  h1 {{ font-size:24px; margin:0 0 8px; color:#f7d78c; }}
  p.sub {{ margin:0 0 24px; color:#cfc4e6; font-size:14px; line-height:1.6; }}
  .grid {{ display:grid; grid-template-columns:repeat(2, minmax(0, 1fr)); gap:18px; }}
  @media (max-width:980px) {{ .grid {{ grid-template-columns:1fr; }} }}
  .rank-row {{ background:rgba(255,255,255,0.06); border:1px solid rgba(247,215,140,0.18); border-radius:20px; padding:16px; }}
  .rank-row header {{ display:flex; align-items:center; gap:8px; flex-wrap:wrap; margin-bottom:6px; }}
  .rank-num {{ background:linear-gradient(135deg,#6d42c7,#b54872); color:#fff; font-weight:800; font-size:12px; padding:3px 9px; border-radius:999px; }}
  .gender-pill {{ font-size:11px; font-weight:800; padding:2px 8px; border-radius:999px; }}
  .gender-pill.female {{ background:rgba(219,39,119,0.28); color:#fbcfe8; border:1px solid rgba(244,114,182,0.4); }}
  .gender-pill.male {{ background:rgba(59,130,246,0.28); color:#bfdbfe; border:1px solid rgba(96,165,250,0.4); }}
  h2 {{ margin:0; font-size:16px; color:#fff; }}
  h2 small {{ font-weight:500; color:#cfc4e6; font-size:13px; }}
  code {{ margin-left:auto; color:#f7d78c; font-size:12px; background:rgba(0,0,0,0.25); padding:2px 8px; border-radius:8px; }}
  p.mood {{ margin:0 0 12px; color:#e6dcf7; font-size:12.5px; }}
  .pair {{ display:grid; grid-template-columns:1fr 1fr; gap:10px; }}
  .img-box {{ position:relative; border-radius:14px; overflow:hidden; background:#150f29; border:1px solid rgba(255,255,255,0.12); }}
  .img-box.new {{ border-color:rgba(247,215,140,0.45); }}
  .img-box img {{ width:100%; aspect-ratio:4/3; object-fit:cover; display:block; }}
  .img-box .placeholder {{ aspect-ratio:4/3; display:flex; align-items:center; justify-content:center; color:#8d81a6; font-size:13px; }}
  .tag {{ position:absolute; top:8px; left:8px; font-size:10.5px; font-weight:800; padding:3px 8px; border-radius:999px; backdrop-filter:blur(6px); }}
  .tag.old {{ background:rgba(30,27,46,0.82); color:#ddd6fe; }}
  .tag.new {{ background:linear-gradient(90deg, rgba(109,66,199,0.92), rgba(181,72,114,0.92)); color:#fff; }}
  .tag.missing {{ background:rgba(100,116,139,0.85); color:#fff; }}
</style>
</head>
<body>
<div class="wrap">
  <h1>🐇 달토사주 오늘의 행운카드 20랭크 v4 비교 검수 ({ready} / {len(jobs)})</h1>
  <p class="sub">
    레퍼런스 반영: 첨부 12종(여성 7 · 남성 5) 기반 의인화 달토끼 + 사실적 고밀도 배경 그래픽 (<code>gemini-nano-banana-2.1</code>, 1200×900 WebP)<br/>
    왼쪽: 기존 <code>public/images/ranks/</code> &nbsp;|&nbsp; 오른쪽: 신규 <code>scripts/rank-v4-preview/</code>
  </p>
  <div class="grid">
    {"".join(rows_html)}
  </div>
</div>
</body>
</html>
"""
    GALLERY_PATH.write_text(doc, encoding="utf-8")
    print(f"Saved HTML comparison gallery -> {GALLERY_PATH} ({ready}/{len(jobs)} ready)", flush=True)


def main() -> int:
    parser = argparse.ArgumentParser(description="DaltoSaju v4 20-rank generator")
    parser.add_argument("--mode", choices=["smoke", "generate", "gallery"], required=True)
    parser.add_argument("--model", default=DEFAULT_MODEL)
    parser.add_argument("--image-size", default="1K", choices=["1K", "2K", "4K"])
    parser.add_argument("--concurrency", type=int, default=4)
    parser.add_argument("--only", default="")
    parser.add_argument("--overwrite", action="store_true")
    parser.add_argument("--contact-dir", default="")
    args = parser.parse_args()

    catalog = json.loads(PROMPTS_PATH.read_text(encoding="utf-8"))
    all_jobs = build_jobs(catalog)

    if args.mode == "gallery":
        build_gallery_html(all_jobs)
        if args.contact_dir:
            for s in build_contact_sheets(all_jobs, Path(args.contact_dir)):
                print(f"Saved contact sheet -> {s}", flush=True)
        return 0

    api_key = load_api_key()
    if args.mode == "smoke":
        smoke_ids = set(catalog["smoke_test_ids"])
        selected = [j for j in all_jobs if j.rank_id in smoke_ids]
    else:
        selected = all_jobs
        if args.only:
            only_set = {s.strip().removesuffix(".webp") for s in args.only.split(",") if s.strip()}
            selected = [j for j in selected if j.rank_id in only_set]

    to_run = []
    skipped = 0
    for j in selected:
        if j.dest_path.exists() and not args.overwrite:
            skipped += 1
        else:
            to_run.append(j)

    print(
        f"v4 Mode={args.mode} | model={args.model} | size={args.image_size} | "
        f"selected={len(selected)} | skipped={skipped} | to_generate={len(to_run)} | concurrency={args.concurrency}",
        flush=True,
    )

    if not to_run:
        build_gallery_html(all_jobs)
        return 0

    done = 0
    failed = []
    with concurrent.futures.ThreadPoolExecutor(max_workers=max(1, args.concurrency)) as ex:
        fut_map = {
            ex.submit(generate_one, api_key, args.model, j, args.image_size): j
            for j in to_run
        }
        for fut in concurrent.futures.as_completed(fut_map):
            res = fut.result()
            done += 1
            if res["ok"]:
                print(
                    f"[{done}/{len(to_run)}] OK #{res['rank']:02d} [{res['gender'][0].upper()}] "
                    f"{res['rank_id']}.webp ({res['title_ko']}) -> {res['width']}x{res['height']}, {res['kb']}KB, {res['elapsed']}s",
                    flush=True,
                )
            else:
                failed.append(res)
                print(f"[{done}/{len(to_run)}] FAIL #{res['rank']:02d} {res['rank_id']}: {res['error']}", flush=True)

    build_gallery_html(all_jobs)
    if args.contact_dir:
        for s in build_contact_sheets(all_jobs, Path(args.contact_dir)):
            print(f"Saved contact sheet -> {s}", flush=True)

    print(f"Finished: {len(to_run) - len(failed)} succeeded, {len(failed)} failed, {skipped} skipped.", flush=True)
    if failed:
        print("Failed IDs:", ",".join(f["rank_id"] for f in failed), flush=True)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
