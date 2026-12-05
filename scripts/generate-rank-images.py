#!/usr/bin/env python3
"""
DaltoSaju (달토사주) Today's Fortune Rank Card Image Generator (v2 Preview)
Uses the official Google GenAI SDK (>=3.5.0) Interactions API (`client.interactions.create`)
with `gemini-nano-banana-2.1` (Nano Banana 2.1) and multi-image reference fusion to generate
20 consistent 3D soft-plush Joseon moon-rabbit rank illustrations in `scripts/rank-v2-preview/`
plus a side-by-side HTML comparison gallery (`scripts/rank-v2-gallery.html`).

Usage examples (via uv):
  # 1. Run 2-card smoke test (rank-01-king, rank-16-farmer)
  uv run --with "google-genai>=3.5.0" --with pillow python scripts/generate-rank-images.py --mode smoke

  # 2. Generate all 20 rank cards into scripts/rank-v2-preview/
  uv run --with "google-genai>=3.5.0" --with pillow python scripts/generate-rank-images.py --mode generate --concurrency 4

  # 3. Regenerate specific ranks only
  uv run --with "google-genai>=3.5.0" --with pillow python scripts/generate-rank-images.py --mode generate --only rank-07-top-scholar,rank-11-artist --overwrite

  # 4. Rebuild comparison HTML gallery & contact sheets only
  uv run --with pillow python scripts/generate-rank-images.py --mode gallery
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
PREVIEW_DIR = REPO_ROOT / "scripts" / "rank-v2-preview"
PROMPTS_PATH = REPO_ROOT / "scripts" / "rank-prompts.json"
GALLERY_PATH = REPO_ROOT / "scripts" / "rank-v2-gallery.html"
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

    raise RuntimeError(
        "GEMINI_API_KEY not found in environment or .env.local. "
        "Please set GEMINI_API_KEY in .env.local first."
    )


def encode_reference_image(path: Path, max_dim: int = 1024, mask_corner_watermark: bool = False) -> tuple[str, str]:
    """Load a local WebP/PNG/JPG reference image, convert to clean JPEG bytes, and base64-encode."""
    with Image.open(path) as im:
        rgb = im.convert("RGB")
        if mask_corner_watermark:
            # Gently trim bottom 10% edge where legacy star watermark sat on rank-01-king
            w, h = rgb.size
            rgb = rgb.crop((0, 0, w, int(h * 0.90)))
        rgb.thumbnail((max_dim, max_dim), Image.Resampling.LANCZOS)
        buf = io.BytesIO()
        rgb.save(buf, format="JPEG", quality=92)
        b64 = base64.b64encode(buf.getvalue()).decode("utf-8")
        return b64, "image/jpeg"


def save_optimized_webp(
    raw_bytes: bytes,
    dest: Path,
    target_size: tuple[int, int] = (1200, 900),
    quality: int = 88,
) -> tuple[int, int, int]:
    """Decode generated image bytes, enforce crisp 4:3 1200x900 sizing, and save optimized WebP."""
    dest.parent.mkdir(parents=True, exist_ok=True)
    with Image.open(io.BytesIO(raw_bytes)) as im:
        rgb = im.convert("RGB")
        w, h = rgb.size
        tw, th = target_size
        # Center-crop gently to exact 4:3 if model aspect differs by a few pixels, then resize cleanly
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
        w, h = rgb.size
    size_bytes = dest.stat().st_size
    return w, h, size_bytes


@dataclass
class RankJob:
    rank: int
    rank_id: str
    title_ko: str
    subtitle_ko: str
    score_range: str
    mood_headline: str
    prompt: str
    master_ref_paths: list[Path]
    existing_ref_path: Path
    dest_path: Path


def build_jobs(catalog: dict[str, Any]) -> list[RankJob]:
    style_master = catalog["style_master"]
    master_refs = [
        EXISTING_RANKS_DIR / name
        for name in catalog["master_character_refs"]
        if (EXISTING_RANKS_DIR / name).exists()
    ]
    jobs: list[RankJob] = []
    for item in catalog["ranks"]:
        rank_id = item["id"]
        existing_ref = EXISTING_RANKS_DIR / item["existing_ref"]
        prompt = (
            f"{style_master}\n\n"
            f"JOSEON RANK THEME: Rank #{item['rank']} — {item['title_ko']} ({item['subtitle_ko']})\n\n"
            f"CHARACTER COSTUME & HEADWEAR: {item['outfit']}\n\n"
            f"NEW SCENE, POSE & LIGHTING TO ILLUSTRATE: {item['scene']}\n\n"
            f"FINAL CHECKLIST: Both rabbit ears MUST be upright rounded plush ears (matching Reference Images 1 and 2); "
            f"soft fuzzy cream-white plush velvet texture; center-safe horizontal framing with generous open sky/atmosphere headroom at top; "
            f"NO text, NO letters, NO signatures, NO borders, NO bottom-right star or sparkle watermark."
        )
        jobs.append(
            RankJob(
                rank=item["rank"],
                rank_id=rank_id,
                title_ko=item["title_ko"],
                subtitle_ko=item["subtitle_ko"],
                score_range=item["score_range"],
                mood_headline=item["mood_headline"],
                prompt=prompt,
                master_ref_paths=master_refs,
                existing_ref_path=existing_ref,
                dest_path=PREVIEW_DIR / f"{rank_id}.webp",
            )
        )
    return jobs


def generate_one(
    api_key: str,
    model: str,
    job: RankJob,
    image_size: str = "1K",
    max_retries: int = 4,
) -> dict[str, Any]:
    from google import genai

    client = genai.Client(api_key=api_key)

    input_blocks: list[dict[str, Any]] = [{"type": "text", "text": job.prompt}]
    seen_refs: set[Path] = set()
    # Avoid using the rank's own existing image as a master pose anchor; substitute rank-06-magistrate when needed
    fallback_char_ref = EXISTING_RANKS_DIR / "rank-06-magistrate.webp"
    effective_master_refs: list[Path] = []
    for rp in job.master_ref_paths:
        if rp == job.existing_ref_path and fallback_char_ref.exists():
            effective_master_refs.append(fallback_char_ref)
        else:
            effective_master_refs.append(rp)

    for rp in effective_master_refs:
        if rp.exists() and rp not in seen_refs:
            b64, mime = encode_reference_image(rp)
            input_blocks.append({"type": "image", "data": b64, "mime_type": mime})
            seen_refs.add(rp)

    if job.existing_ref_path.exists() and job.existing_ref_path not in seen_refs:
        mask_wm = job.rank_id == "rank-01-king"
        b64, mime = encode_reference_image(job.existing_ref_path, mask_corner_watermark=mask_wm)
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

            raw_bytes = base64.b64decode(out_img.data)
            w, h, size_bytes = save_optimized_webp(raw_bytes, job.dest_path)
            elapsed = round(time.time() - t0, 1)
            return {
                "ok": True,
                "rank": job.rank,
                "rank_id": job.rank_id,
                "title_ko": job.title_ko,
                "model": model,
                "path": str(job.dest_path),
                "width": w,
                "height": h,
                "kb": round(size_bytes / 1024, 1),
                "elapsed": elapsed,
            }
        except Exception as e:
            last_err = e
            wait = min(30, 2 ** attempt)
            print(
                f"[WARN] {job.rank_id} ({model}) attempt {attempt}/{max_retries} failed: {e} -> retrying in {wait}s",
                flush=True,
            )
            time.sleep(wait)

    return {
        "ok": False,
        "rank": job.rank,
        "rank_id": job.rank_id,
        "title_ko": job.title_ko,
        "model": model,
        "error": str(last_err),
    }


def build_contact_sheets(jobs: list[RankJob], out_dir: Path) -> list[Path]:
    """Generate two 10-rank side-by-side contact sheets (Existing vs New) for rapid visual QA."""
    out_dir.mkdir(parents=True, exist_ok=True)
    saved: list[Path] = []
    chunks = [jobs[:10], jobs[10:]]
    for page_idx, chunk in enumerate(chunks, 1):
        tw, th, lh = 480, 360, 30
        gap_x = 12
        # 2 ranks per row => 4 images per row: [Old A | New A | Old B | New B]
        cols_pairs = 2
        rows = (len(chunk) + 1) // 2
        pair_w = tw * 2 + 4
        total_w = cols_pairs * pair_w + gap_x
        total_h = rows * (th + lh)
        sheet = Image.new("RGB", (total_w, total_h), (24, 20, 36))
        draw = ImageDraw.Draw(sheet)

        for idx, job in enumerate(chunk):
            r, pair_c = divmod(idx, cols_pairs)
            base_x = pair_c * (pair_w + gap_x)
            base_y = r * (th + lh)

            for sub_c, (tag, p) in enumerate([("OLD", job.existing_ref_path), ("NEW", job.dest_path)]):
                x = base_x + sub_c * (tw + 4)
                y = base_y
                if p.exists():
                    with Image.open(p) as im:
                        rgb = im.convert("RGB").resize((tw, th), Image.Resampling.LANCZOS)
                        sheet.paste(rgb, (x, y))
                else:
                    draw.rectangle([x, y, x + tw, y + th], fill=(42, 32, 66))
                bar_fill = (50, 40, 76) if tag == "OLD" else (78, 52, 132)
                txt_fill = (210, 200, 228) if tag == "OLD" else (247, 215, 140)
                draw.rectangle([x, y + th, x + tw, y + th + lh], fill=bar_fill)
                draw.text((x + 10, y + th + 8), f"{tag} | #{job.rank:02d} {job.rank_id}", fill=txt_fill)

        out_path = out_dir / f"ranks_v2_compare_page{page_idx}.jpg"
        sheet.save(out_path, "JPEG", quality=90)
        saved.append(out_path)
    return saved


def build_gallery_html(jobs: list[RankJob]) -> None:
    """Generate an interactive side-by-side comparison HTML gallery (Existing vs New v2 Preview)."""
    ready = sum(1 for j in jobs if j.dest_path.exists())
    rows_html = []
    for j in jobs:
        old_rel = f"../public/images/ranks/{j.existing_ref_path.name}"
        new_rel = f"./rank-v2-preview/{j.dest_path.name}"
        old_kb = round(j.existing_ref_path.stat().st_size / 1024) if j.existing_ref_path.exists() else 0
        if j.dest_path.exists():
            new_kb = round(j.dest_path.stat().st_size / 1024)
            new_cell = (
                f'<div class="img-box new">'
                f'  <span class="tag new">NEW · Nano Banana 2.1 ({new_kb}KB)</span>'
                f'  <img loading="lazy" src="{html.escape(new_rel)}" alt="NEW {html.escape(j.rank_id)}" />'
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
<title>달토사주 오늘의 행운카드 20랭크 기존 vs 신규(Nano Banana 2.1) 비교 검수 ({ready}/20)</title>
<style>
  * {{ box-sizing: border-box; }}
  body {{ margin:0; padding:28px; font-family:'Noto Sans KR', system-ui, sans-serif; background:linear-gradient(180deg, #1b1334 0%, #261b48 100%); color:#f7f2ff; min-height:100vh; }}
  .wrap {{ max-width:1240px; margin:0 auto; }}
  h1 {{ font-size:24px; margin:0 0 8px; color:#f7d78c; }}
  p.sub {{ margin:0 0 24px; color:#cfc4e6; font-size:14px; line-height:1.6; }}
  .grid {{ display:grid; grid-template-columns:repeat(2, minmax(0, 1fr)); gap:18px; }}
  @media (max-width:980px) {{ .grid {{ grid-template-columns:1fr; }} }}
  .rank-row {{ background:rgba(255,255,255,0.06); border:1px solid rgba(247,215,140,0.18); border-radius:20px; padding:16px; }}
  .rank-row header {{ display:flex; align-items:center; gap:8px; flex-wrap:wrap; margin-bottom:6px; }}
  .rank-num {{ background:linear-gradient(135deg,#6d42c7,#b54872); color:#fff; font-weight:800; font-size:12px; padding:3px 9px; border-radius:999px; }}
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
  <h1>🐇 달토사주 오늘의 행운카드 20랭크 비교 검수 ({ready} / {len(jobs)})</h1>
  <p class="sub">
    왼쪽: 기존 <code>public/images/ranks/</code> &nbsp;|&nbsp; 오른쪽: 신규 <code>scripts/rank-v2-preview/</code> (모델: <code>gemini-nano-banana-2.1</code>, 1200×900 4:3 WebP)<br/>
    마음에 들지 않는 랭크만 <code>--only rank-XX-name --overwrite</code>로 개별 재생성할 수 있습니다.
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
    parser = argparse.ArgumentParser(description="DaltoSaju 20-rank fortune card image generator")
    parser.add_argument("--mode", choices=["smoke", "generate", "gallery"], required=True)
    parser.add_argument("--model", default=DEFAULT_MODEL, help="Gemini image model ID")
    parser.add_argument("--image-size", default="1K", choices=["1K", "2K", "4K"])
    parser.add_argument("--concurrency", type=int, default=4, help="Parallel worker count")
    parser.add_argument("--only", default="", help="Comma-separated exact rank IDs (e.g. rank-01-king,rank-16-farmer)")
    parser.add_argument("--overwrite", action="store_true", help="Regenerate even if target .webp already exists")
    parser.add_argument("--contact-dir", default="", help="Optional directory to also save Existing vs New contact sheets")
    args = parser.parse_args()

    catalog = json.loads(PROMPTS_PATH.read_text(encoding="utf-8"))
    all_jobs = build_jobs(catalog)

    if args.mode == "gallery":
        build_gallery_html(all_jobs)
        if args.contact_dir:
            sheets = build_contact_sheets(all_jobs, Path(args.contact_dir))
            for s in sheets:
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
        f"Mode={args.mode} | model={args.model} | size={args.image_size} | "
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
                    f"[{done}/{len(to_run)}] OK #{res['rank']:02d} {res['rank_id']}.webp ({res['title_ko']}) "
                    f"-> {res['width']}x{res['height']}, {res['kb']}KB, {res['elapsed']}s",
                    flush=True,
                )
            else:
                failed.append(res)
                print(
                    f"[{done}/{len(to_run)}] FAIL #{res['rank']:02d} {res['rank_id']}: {res['error']}",
                    flush=True,
                )

    build_gallery_html(all_jobs)
    if args.contact_dir:
        sheets = build_contact_sheets(all_jobs, Path(args.contact_dir))
        for s in sheets:
            print(f"Saved contact sheet -> {s}", flush=True)

    print(
        f"Finished: {len(to_run) - len(failed)} succeeded, {len(failed)} failed, {skipped} skipped.",
        flush=True,
    )
    if failed:
        print("Failed IDs:", ",".join(f["rank_id"] for f in failed), flush=True)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
