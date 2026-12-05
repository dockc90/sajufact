#!/usr/bin/env python3
"""
DaltoSaju (달토사주) 200-Card Fortune Rank Generator (20 Ranks x 10 Variants = 200 WebP Images)
Uses the official Google GenAI SDK (>=3.5.0) Interactions API (`client.interactions.create`)
with `gemini-nano-banana-2.1` (Nano Banana 2.1).

For each rank's variants 2..10, passes:
  - Reference 1: That rank's approved v4 variant-1 image (`public/images/ranks/<rank_id>.webp`)
                 to lock in the exact character face, gender, hairstyle/headwear, and costume DNA.
  - Reference 2 & 3: Cleanly cropped user-uploaded style references to lock in the high-craft
                     humanized rabbit & realistic scenic graphic quality.

Outputs 1200x900 (4:3) optimized WebP files directly to `public/images/ranks/<rank_id>-<2..10>.webp`.
Supports automatic skip/resume, parallel generation, contact sheet generation, and HTML gallery!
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
RANKS_DIR = REPO_ROOT / "public" / "images" / "ranks"
BASE_PROMPTS_PATH = REPO_ROOT / "scripts" / "rank-v4-prompts.json"
VARIANTS_PROMPTS_PATH = REPO_ROOT / "scripts" / "rank-v4-200-prompts.json"
GALLERY_PATH = REPO_ROOT / "scripts" / "rank-200-gallery.html"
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


def encode_image(path: Path, max_dim: int = 1024, strip_bottom_watermark: bool = False) -> tuple[str, str]:
    with Image.open(path) as im:
        rgb = im.convert("RGB")
        if strip_bottom_watermark:
            w, h = rgb.size
            rgb = rgb.crop((0, 0, w, int(h * 0.88)))
        rgb.thumbnail((max_dim, max_dim), Image.Resampling.LANCZOS)
        buf = io.BytesIO()
        rgb.save(buf, format="JPEG", quality=92)
        return base64.b64encode(buf.getvalue()).decode("utf-8"), "image/jpeg"


def save_optimized_webp(
    raw_bytes: bytes,
    dest: Path,
    target_size: tuple[int, int] = (1200, 900),
    quality: int = 86,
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
class VariantJob:
    rank: int
    rank_id: str
    variant: int
    job_id: str
    gender: str
    title_ko: str
    subtitle_ko: str
    prompt: str
    anchor_ref: Path
    style_refs: list[Path]
    dest_path: Path


def build_jobs(base_catalog: dict[str, Any], var_catalog: dict[str, Any]) -> list[VariantJob]:
    refs_dir = Path(base_catalog["user_refs_dir"])
    ref_map = base_catalog["ref_map"]
    style_common = base_catalog["style_master_common"]
    gender_styles = base_catalog["gender_style"]
    variant_scenes = var_catalog["variant_scenes"]

    jobs: list[VariantJob] = []
    for item in base_catalog["ranks"]:
        rank_id = item["id"]
        gender = item["gender"]
        anchor_ref = RANKS_DIR / f"{rank_id}.webp"
        # Pick top 2 user-uploaded references alongside the rank's own v4 variant-1 anchor
        style_refs = [
            refs_dir / ref_map[k]
            for k in item["refs"][:2]
            if (refs_dir / ref_map[k]).exists()
        ]
        scenes = variant_scenes.get(rank_id, {})
        for v_str, scene_desc in sorted(scenes.items(), key=lambda kv: int(kv[0])):
            variant = int(v_str)
            job_id = f"{rank_id}-{variant}"
            prompt = (
                f"{style_common}\n\n"
                f"{gender_styles[gender]}\n\n"
                f"REFERENCE USAGE: Reference Image 1 is THIS EXACT RANK's canonical character design — STRICTLY keep "
                f"the exact same humanized moon-rabbit character face, gender, hairstyle/headwear, ears, and Joseon rank costume palette "
                f"from Reference Image 1, while matching the rich semi-realistic environmental graphic quality of Reference Images 1-3. "
                f"HOWEVER, create a COMPLETELY BRAND-NEW scene, pose, camera angle, lighting, season/time-of-day, and background "
                f"as specified below (do NOT duplicate Reference Image 1's old background or pose!).\n\n"
                f"JOSEON RANK THEME: Rank #{item['rank']} — {item['title_ko']} ({item['subtitle_ko']}), Variant #{variant}/10\n\n"
                f"CHARACTER COSTUME & HEADWEAR: {item['outfit']}\n\n"
                f"NEW SCENE, POSE & LIGHTING TO ILLUSTRATE: {scene_desc}\n\n"
                f"FINAL CHECK: Same humanized graceful rabbit & Joseon rank identity as Reference Image 1 (NOT round 2-head plush ball!), "
                f"rich semi-realistic Korean background graphics, tall upright white rabbit ears, center-safe framing with generous top headroom, "
                f"strictly NO text, NO Korean/Chinese letters on signboards/scrolls/banners, NO borders, NO corner star/sparkle watermark."
            )
            jobs.append(
                VariantJob(
                    rank=item["rank"],
                    rank_id=rank_id,
                    variant=variant,
                    job_id=job_id,
                    gender=gender,
                    title_ko=item["title_ko"],
                    subtitle_ko=item["subtitle_ko"],
                    prompt=prompt,
                    anchor_ref=anchor_ref,
                    style_refs=style_refs,
                    dest_path=RANKS_DIR / f"{job_id}.webp",
                )
            )
    return jobs


def generate_one(
    api_key: str,
    model: str,
    job: VariantJob,
    image_size: str = "1K",
    max_retries: int = 5,
) -> dict[str, Any]:
    from google import genai

    client = genai.Client(api_key=api_key)
    input_blocks: list[dict[str, Any]] = [{"type": "text", "text": job.prompt}]
    if job.anchor_ref.exists():
        b64, mime = encode_image(job.anchor_ref, strip_bottom_watermark=False)
        input_blocks.append({"type": "image", "data": b64, "mime_type": mime})
    for rp in job.style_refs:
        if rp.exists():
            b64, mime = encode_image(rp, strip_bottom_watermark=True)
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
                "job_id": job.job_id,
                "title_ko": job.title_ko,
                "width": w,
                "height": h,
                "kb": round(sz / 1024, 1),
                "elapsed": round(time.time() - t0, 1),
            }
        except Exception as e:
            last_err = e
            wait = min(45, 2 ** attempt)
            print(f"[WARN] {job.job_id} attempt {attempt}/{max_retries} failed: {e} -> retry in {wait}s", flush=True)
            time.sleep(wait)
    return {
        "ok": False,
        "rank": job.rank,
        "job_id": job.job_id,
        "title_ko": job.title_ko,
        "error": str(last_err),
    }


def build_contact_sheets(base_catalog: dict[str, Any], out_dir: Path) -> list[Path]:
    """Generate 4 contact sheets (5 ranks x 10 variants = 50 cards per sheet -> 200 total!) for full visual QA."""
    out_dir.mkdir(parents=True, exist_ok=True)
    ranks = base_catalog["ranks"]
    saved: list[Path] = []
    # 5 ranks per sheet; each rank takes 2 rows x 5 cols = 10 thumbnails => 10 rows x 5 cols per sheet!
    tw, th, lh = 320, 240, 22
    for sheet_idx in range(4):
        chunk = ranks[sheet_idx * 5 : (sheet_idx + 1) * 5]
        cols = 5
        rows = len(chunk) * 2
        sheet = Image.new("RGB", (cols * tw, rows * (th + lh)), (24, 20, 36))
        draw = ImageDraw.Draw(sheet)
        for r_i, item in enumerate(chunk):
            rank_id = item["id"]
            for v in range(1, 11):
                fname = f"{rank_id}.webp" if v == 1 else f"{rank_id}-{v}.webp"
                fpath = RANKS_DIR / fname
                sub_r, c = divmod(v - 1, cols)
                row = r_i * 2 + sub_r
                x = c * tw
                y = row * (th + lh)
                if fpath.exists():
                    with Image.open(fpath) as im:
                        sheet.paste(im.convert("RGB").resize((tw, th), Image.Resampling.LANCZOS), (x, y))
                else:
                    draw.rectangle([x, y, x + tw, y + th], fill=(54, 34, 68))
                bar = (88, 52, 134) if v == 1 else (38, 30, 62)
                draw.rectangle([x, y + th, x + tw, y + th + lh], fill=bar)
                draw.text((x + 6, y + th + 4), f"#{item['rank']:02d} {rank_id} v{v}", fill=(247, 215, 140))
        out_p = out_dir / f"ranks_200_qa_sheet{sheet_idx + 1}.jpg"
        sheet.save(out_p, "JPEG", quality=88)
        saved.append(out_p)
    return saved


def build_gallery_html(base_catalog: dict[str, Any]) -> None:
    sections = []
    total_present = 0
    for item in base_catalog["ranks"]:
        rank_id = item["id"]
        cards = []
        for v in range(1, 11):
            fname = f"{rank_id}.webp" if v == 1 else f"{rank_id}-{v}.webp"
            fpath = RANKS_DIR / fname
            rel = f"../public/images/ranks/{fname}"
            if fpath.exists():
                total_present += 1
                kb = round(fpath.stat().st_size / 1024)
                cards.append(
                    f'<div class="card"><img loading="lazy" src="{html.escape(rel)}" alt="{html.escape(fname)}" />'
                    f'<div class="meta"><strong>v{v}</strong> <span>{kb}KB</span></div></div>'
                )
            else:
                cards.append(
                    f'<div class="card missing"><div class="ph">미생성</div>'
                    f'<div class="meta"><strong>v{v}</strong></div></div>'
                )
        g_ko = "여성" if item["gender"] == "female" else "남성"
        sections.append(
            f'<section><h2>#{item["rank"]:02d} {html.escape(item["title_ko"])} · {html.escape(item["subtitle_ko"])} '
            f'<small>({g_ko} · <code>{html.escape(rank_id)}</code>)</small></h2>'
            f'<div class="grid">{"".join(cards)}</div></section>'
        )

    doc = f"""<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8" />
<title>달토사주 오늘의 행운카드 200종 전체 갤러리 ({total_present}/200)</title>
<style>
  body {{ margin:0; padding:24px; font-family:'Noto Sans KR', system-ui, sans-serif; background:#1b1334; color:#f7f2ff; }}
  h1 {{ font-size:22px; margin:0 0 8px; color:#f7d78c; }}
  p.sub {{ margin:0 0 24px; color:#c8bddc; font-size:14px; }}
  section {{ margin-bottom:28px; background:rgba(255,255,255,0.05); border:1px solid rgba(255,255,255,0.12); border-radius:16px; padding:16px; }}
  h2 {{ margin:0 0 12px; font-size:16px; color:#fff; }}
  h2 small {{ color:#cfc4e6; font-weight:500; }}
  code {{ color:#f7d78c; }}
  .grid {{ display:grid; grid-template-columns:repeat(5, minmax(0, 1fr)); gap:10px; }}
  @media (max-width:1100px) {{ .grid {{ grid-template-columns:repeat(2, minmax(0, 1fr)); }} }}
  .card {{ background:#261c46; border-radius:12px; overflow:hidden; border:1px solid rgba(255,255,255,0.1); }}
  .card img {{ width:100%; aspect-ratio:4/3; object-fit:cover; display:block; }}
  .card .ph {{ aspect-ratio:4/3; display:flex; align-items:center; justify-content:center; color:#8d81a6; font-size:12px; }}
  .meta {{ padding:6px 10px; font-size:12px; display:flex; justify-content:space-between; color:#d8cee8; }}
</style>
</head>
<body>
  <h1>🐇 달토사주 오늘의 행운카드 200종 전체 검수 갤러리 ({total_present} / 200)</h1>
  <p class="sub">20개 조선 신분 랭크 × 10장 (Nano Banana 2.1, 1200×900 4:3 WebP)</p>
  {"".join(sections)}
</body>
</html>
"""
    GALLERY_PATH.write_text(doc, encoding="utf-8")
    print(f"Saved 200-card HTML gallery -> {GALLERY_PATH} ({total_present}/200 present)", flush=True)


def main() -> int:
    parser = argparse.ArgumentParser(description="DaltoSaju 200-rank fortune card generator")
    parser.add_argument("--mode", choices=["generate", "gallery"], required=True)
    parser.add_argument("--model", default=DEFAULT_MODEL)
    parser.add_argument("--image-size", default="1K", choices=["1K", "2K", "4K"])
    parser.add_argument("--concurrency", type=int, default=6)
    parser.add_argument("--filter", default="", help="Prefix filter e.g. rank-01")
    parser.add_argument("--only", default="", help="Comma-separated exact job IDs e.g. rank-01-king-2,rank-02-prince-3")
    parser.add_argument("--overwrite", action="store_true")
    parser.add_argument("--contact-dir", default="")
    args = parser.parse_args()

    base_catalog = json.loads(BASE_PROMPTS_PATH.read_text(encoding="utf-8"))
    var_catalog = json.loads(VARIANTS_PROMPTS_PATH.read_text(encoding="utf-8"))
    all_jobs = build_jobs(base_catalog, var_catalog)

    if args.mode == "gallery":
        build_gallery_html(base_catalog)
        if args.contact_dir:
            for s in build_contact_sheets(base_catalog, Path(args.contact_dir)):
                print(f"Saved QA contact sheet -> {s}", flush=True)
        return 0

    api_key = load_api_key()
    selected = all_jobs
    if args.only:
        only_set = {s.strip().removesuffix(".webp") for s in args.only.split(",") if s.strip()}
        selected = [j for j in selected if j.job_id in only_set]
    elif args.filter:
        selected = [j for j in selected if j.job_id.startswith(args.filter)]

    to_run = []
    skipped = 0
    for j in selected:
        if j.dest_path.exists() and not args.overwrite:
            skipped += 1
        else:
            to_run.append(j)

    print(
        f"200-Card Generator | model={args.model} | size={args.image_size} | "
        f"selected={len(selected)} | skipped={skipped} | to_generate={len(to_run)} | concurrency={args.concurrency}",
        flush=True,
    )

    if not to_run:
        build_gallery_html(base_catalog)
        if args.contact_dir:
            for s in build_contact_sheets(base_catalog, Path(args.contact_dir)):
                print(f"Saved QA contact sheet -> {s}", flush=True)
        return 0

    done = 0
    failed = []
    t_start = time.time()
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
                    f"[{done}/{len(to_run)}] OK {res['job_id']}.webp ({res['title_ko']}) "
                    f"-> {res['width']}x{res['height']}, {res['kb']}KB, {res['elapsed']}s",
                    flush=True,
                )
            else:
                failed.append(res)
                print(f"[{done}/{len(to_run)}] FAIL {res['job_id']}: {res['error']}", flush=True)

    total_min = round((time.time() - t_start) / 60, 1)
    build_gallery_html(base_catalog)
    if args.contact_dir:
        for s in build_contact_sheets(base_catalog, Path(args.contact_dir)):
            print(f"Saved QA contact sheet -> {s}", flush=True)

    print(
        f"Finished in {total_min}m: {len(to_run) - len(failed)} succeeded, {len(failed)} failed, {skipped} skipped.",
        flush=True,
    )
    if failed:
        print("Failed IDs:", ",".join(f["job_id"] for f in failed), flush=True)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
