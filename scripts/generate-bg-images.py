#!/usr/bin/env python3
"""
DaltoSaju (달토사주) Saju Card Background Image Generator
Uses the official Google GenAI SDK (>=3.5.0) Interactions API (`client.interactions.create`)
with multi-image style referencing to generate consistent Korean moon-rabbit illustrations
and save optimized 4:3 WebP files directly to `public/images/bg/`.

Usage examples (via uv):
  # 1. Run A/B sample test (4 images: Nano Banana 2.1 vs Nano Banana Pro)
  uv run --with "google-genai>=3.5.0" --with pillow python scripts/generate-bg-images.py --mode ab

  # 2. Generate all 120 remaining images (-5 to -10) with chosen model
  uv run --with "google-genai>=3.5.0" --with pillow python scripts/generate-bg-images.py --mode generate --model gemini-nano-banana-2.1 --concurrency 4

  # 3. Generate a specific theme or specific filenames (e.g. reruns)
  uv run --with "google-genai>=3.5.0" --with pillow python scripts/generate-bg-images.py --mode generate --filter wood-tree
  uv run --with "google-genai>=3.5.0" --with pillow python scripts/generate-bg-images.py --mode generate --only wood-tree-m-5,fire-sun-f-5 --overwrite

  # 4. Rebuild HTML review gallery only
  uv run --with pillow python scripts/generate-bg-images.py --mode gallery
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
BG_DIR = REPO_ROOT / "public" / "images" / "bg"
PROMPTS_PATH = REPO_ROOT / "scripts" / "bg-prompts.json"
AB_DIR = REPO_ROOT / "scripts" / "ab-samples"
GALLERY_PATH = REPO_ROOT / "scripts" / "gallery.html"
ENV_LOCAL_PATH = REPO_ROOT / ".env.local"

DEFAULT_MODELS_AB = [
    ("nb21", "gemini-nano-banana-2.1", "Nano Banana 2.1"),
    ("pro", "gemini-3-pro-image", "Nano Banana Pro"),
]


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


def encode_reference_image(path: Path, max_dim: int = 1024) -> tuple[str, str]:
    """Load a local WebP/PNG/JPG reference image, convert to clean JPEG bytes, and base64-encode."""
    with Image.open(path) as im:
        rgb = im.convert("RGB")
        rgb.thumbnail((max_dim, max_dim), Image.Resampling.LANCZOS)
        buf = io.BytesIO()
        rgb.save(buf, format="JPEG", quality=90)
        b64 = base64.b64encode(buf.getvalue()).decode("utf-8")
        return b64, "image/jpeg"


def save_optimized_webp(raw_bytes: bytes, dest: Path, max_width: int = 1200, quality: int = 86) -> tuple[int, int, int]:
    """Decode generated image bytes, enforce clean sizing, and save optimized WebP."""
    dest.parent.mkdir(parents=True, exist_ok=True)
    with Image.open(io.BytesIO(raw_bytes)) as im:
        rgb = im.convert("RGB")
        w, h = rgb.size
        if w > max_width:
            new_h = round(h * (max_width / w))
            rgb = rgb.resize((max_width, new_h), Image.Resampling.LANCZOS)
            w, h = rgb.size
        rgb.save(dest, format="WEBP", quality=quality, method=6)
    size_bytes = dest.stat().st_size
    return w, h, size_bytes


@dataclass
class Job:
    job_id: str
    theme: str
    label_ko: str
    gender: str
    variant: int
    prompt: str
    ref_paths: list[Path]
    dest_path: Path


def build_jobs(catalog: dict[str, Any]) -> list[Job]:
    style_master = catalog["style_master"]
    jobs: list[Job] = []
    for theme_key, theme_data in catalog["themes"].items():
        label_ko = theme_data["label_ko"]
        for gender, g_data in theme_data["genders"].items():
            outfit = g_data["outfit"]
            ref_paths = [BG_DIR / name for name in g_data["references"] if (BG_DIR / name).exists()]
            for var_str, scene_desc in g_data["scenes"].items():
                variant = int(var_str)
                job_id = f"{theme_key}-{gender}-{variant}"
                prompt = (
                    f"{style_master}\n\n"
                    f"CHARACTER & OUTFIT: {outfit}\n\n"
                    f"NEW SCENE TO ILLUSTRATE (do NOT copy the background or pose of the reference images; "
                    f"use them strictly for character design, art style, brush texture, and Hanbok palette): {scene_desc}\n\n"
                    f"IMPORTANT: Do NOT include any text, letters, signatures, borders, or corner sparkle/star watermark icons."
                )
                dest_path = BG_DIR / f"{job_id}.webp"
                jobs.append(
                    Job(
                        job_id=job_id,
                        theme=theme_key,
                        label_ko=label_ko,
                        gender=gender,
                        variant=variant,
                        prompt=prompt,
                        ref_paths=ref_paths,
                        dest_path=dest_path,
                    )
                )
    return jobs


def generate_one(
    api_key: str,
    model: str,
    job: Job,
    dest_path: Path,
    image_size: str = "1K",
    max_retries: int = 4,
) -> dict[str, Any]:
    from google import genai

    client = genai.Client(api_key=api_key)

    input_blocks: list[dict[str, Any]] = [{"type": "text", "text": job.prompt}]
    for rp in job.ref_paths:
        b64, mime = encode_reference_image(rp)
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
            w, h, size_bytes = save_optimized_webp(raw_bytes, dest_path)
            elapsed = round(time.time() - t0, 1)
            return {
                "ok": True,
                "job_id": job.job_id,
                "model": model,
                "path": str(dest_path),
                "width": w,
                "height": h,
                "kb": round(size_bytes / 1024, 1),
                "elapsed": elapsed,
            }
        except Exception as e:
            last_err = e
            wait = min(30, 2 ** attempt)
            print(f"[WARN] {job.job_id} ({model}) attempt {attempt}/{max_retries} failed: {e} -> retrying in {wait}s", flush=True)
            time.sleep(wait)

    return {
        "ok": False,
        "job_id": job.job_id,
        "model": model,
        "error": str(last_err),
    }


def build_ab_comparison_sheet(ab_results: list[dict[str, Any]], jobs_by_id: dict[str, Job], out_sheet: Path) -> None:
    """Create a 2-row x 3-column sheet: [Existing Reference] | [Nano Banana 2.1] | [Nano Banana Pro]."""
    sample_ids = []
    for r in ab_results:
        if r["job_id"] not in sample_ids:
            sample_ids.append(r["job_id"])

    thumb_w, thumb_h = 540, 405
    label_h = 34
    cols = 3
    rows = len(sample_ids)

    sheet = Image.new("RGB", (cols * thumb_w, rows * (thumb_h + label_h)), (24, 20, 36))
    draw = ImageDraw.Draw(sheet)

    lookup = {(r["job_id"], r["model"]): r for r in ab_results if r.get("ok")}

    for r_idx, sid in enumerate(sample_ids):
        job = jobs_by_id[sid]
        cells = [
            (f"EXISTING REF: {job.ref_paths[0].name}", job.ref_paths[0]),
            (f"Nano Banana 2.1 ({sid})", Path(lookup[(sid, "gemini-nano-banana-2.1")]["path"]) if (sid, "gemini-nano-banana-2.1") in lookup else None),
            (f"Nano Banana Pro ({sid})", Path(lookup[(sid, "gemini-3-pro-image")]["path"]) if (sid, "gemini-3-pro-image") in lookup else None),
        ]
        for c_idx, (label, img_path) in enumerate(cells):
            x = c_idx * thumb_w
            y = r_idx * (thumb_h + label_h)
            if img_path and img_path.exists():
                with Image.open(img_path) as im:
                    rgb = im.convert("RGB")
                    rgb = rgb.resize((thumb_w, thumb_h), Image.Resampling.LANCZOS)
                    sheet.paste(rgb, (x, y))
            draw.rectangle([x, y + thumb_h, x + thumb_w, y + thumb_h + label_h], fill=(34, 27, 54))
            draw.text((x + 12, y + thumb_h + 10), label, fill=(247, 215, 140))

    out_sheet.parent.mkdir(parents=True, exist_ok=True)
    sheet.save(out_sheet, "JPEG", quality=92)
    print(f"Saved A/B comparison sheet -> {out_sheet}")


def build_gallery_html(catalog: dict[str, Any]) -> None:
    """Generate a lightweight local HTML review gallery for all 200 slots (1..10 per combo)."""
    sections = []
    total_present = 0
    for theme_key, theme_data in catalog["themes"].items():
        label_ko = theme_data["label_ko"]
        for gender in ["m", "f"]:
            gender_ko = "남성" if gender == "m" else "여성"
            cards = []
            for v in range(1, 11):
                fname = f"{theme_key}-{gender}.webp" if v == 1 else f"{theme_key}-{gender}-{v}.webp"
                fpath = BG_DIR / fname
                rel = f"../public/images/bg/{fname}"
                if fpath.exists():
                    total_present += 1
                    kb = round(fpath.stat().st_size / 1024)
                    badge = "NEW" if v >= 5 else "기존"
                    cls = "badge new" if v >= 5 else "badge old"
                    cards.append(
                        f'<div class="card"><img loading="lazy" src="{html.escape(rel)}" alt="{html.escape(fname)}">'
                        f'<div class="meta"><span class="{cls}">{badge}</span> '
                        f'<strong>{html.escape(fname)}</strong> <span class="kb">{kb}KB</span></div></div>'
                    )
                else:
                    cards.append(
                        f'<div class="card missing"><div class="placeholder">미생성</div>'
                        f'<div class="meta"><strong>{html.escape(fname)}</strong></div></div>'
                    )
            sections.append(
                f'<section><h2>{html.escape(label_ko)} · {gender_ko} (<code>{theme_key}-{gender}</code>)</h2>'
                f'<div class="grid">{"".join(cards)}</div></section>'
            )

    doc = f"""<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8" />
<title>달토사주 사주카드 배경 일러스트 검수 갤러리 ({total_present}/200)</title>
<style>
  body {{ margin:0; padding:24px; font-family: 'Noto Sans KR', system-ui, sans-serif; background:#1b1334; color:#f7f2ff; }}
  h1 {{ font-size:22px; margin:0 0 8px; color:#f7d78c; }}
  p.sub {{ margin:0 0 24px; color:#c8bddc; font-size:14px; }}
  section {{ margin-bottom:32px; background:rgba(255,255,255,0.05); border:1px solid rgba(255,255,255,0.12); border-radius:16px; padding:16px; }}
  h2 {{ margin:0 0 12px; font-size:16px; color:#fff; }}
  code {{ color:#f7d78c; font-size:13px; }}
  .grid {{ display:grid; grid-template-columns:repeat(5, minmax(0, 1fr)); gap:12px; }}
  @media (max-width:1100px) {{ .grid {{ grid-template-columns:repeat(2, minmax(0, 1fr)); }} }}
  .card {{ background:#261c46; border-radius:12px; overflow:hidden; border:1px solid rgba(255,255,255,0.1); }}
  .card img {{ width:100%; aspect-ratio:4/3; object-fit:cover; display:block; }}
  .card.missing .placeholder {{ aspect-ratio:4/3; display:flex; align-items:center; justify-content:center; color:#8d81a6; font-size:13px; background:#1e1638; }}
  .meta {{ padding:8px 10px; font-size:12px; display:flex; align-items:center; gap:6px; flex-wrap:wrap; }}
  .badge {{ font-size:10px; font-weight:700; padding:2px 6px; border-radius:999px; }}
  .badge.old {{ background:#475569; color:#fff; }}
  .badge.new {{ background:#6d42c7; color:#fff; }}
  .kb {{ color:#b8adc9; margin-left:auto; }}
</style>
</head>
<body>
  <h1>달토사주 사주카드 일러스트 검수 갤러리 ({total_present} / 200)</h1>
  <p class="sub">어색한 컷이 보이면 파일명을 복사해 <code>--only 파일명 --overwrite</code>로 해당 컷만 바로 재생성할 수 있습니다.</p>
  {"".join(sections)}
</body>
</html>
"""
    GALLERY_PATH.write_text(doc, encoding="utf-8")
    print(f"Saved HTML review gallery -> {GALLERY_PATH} ({total_present}/200 files)")


def main() -> int:
    parser = argparse.ArgumentParser(description="DaltoSaju background image generator")
    parser.add_argument("--mode", choices=["ab", "generate", "gallery"], required=True)
    parser.add_argument("--model", default="gemini-nano-banana-2.1", help="Gemini image model ID")
    parser.add_argument("--image-size", default="1K", choices=["1K", "2K", "4K"])
    parser.add_argument("--concurrency", type=int, default=4, help="Parallel worker count")
    parser.add_argument("--filter", default="", help="Filter by theme prefix (e.g. wood, wood-tree, fire-sun-f)")
    parser.add_argument("--only", default="", help="Comma-separated exact job IDs (e.g. wood-tree-m-5,fire-sun-f-5)")
    parser.add_argument("--overwrite", action="store_true", help="Regenerate even if target .webp already exists")
    args = parser.parse_args()

    catalog = json.loads(PROMPTS_PATH.read_text(encoding="utf-8"))
    all_jobs = build_jobs(catalog)
    jobs_by_id = {j.job_id: j for j in all_jobs}

    if args.mode == "gallery":
        build_gallery_html(catalog)
        return 0

    api_key = load_api_key()

    if args.mode == "ab":
        AB_DIR.mkdir(parents=True, exist_ok=True)
        ab_specs = catalog["ab_samples"]
        tasks = []
        for spec in ab_specs:
            job = jobs_by_id[spec["id"]]
            for short_tag, model_id, _label in DEFAULT_MODELS_AB:
                dest = AB_DIR / f"{job.job_id}__{short_tag}.webp"
                tasks.append((model_id, job, dest))

        print(f"Running A/B sample test: {len(tasks)} images (image_size={args.image_size})...", flush=True)
        results = []
        with concurrent.futures.ThreadPoolExecutor(max_workers=4) as ex:
            futs = [
                ex.submit(generate_one, api_key, model_id, job, dest, args.image_size)
                for model_id, job, dest in tasks
            ]
            for fut in concurrent.futures.as_completed(futs):
                res = fut.result()
                results.append(res)
                if res["ok"]:
                    print(f"  [OK] {res['job_id']} | {res['model']} -> {res['width']}x{res['height']} ({res['kb']}KB, {res['elapsed']}s)", flush=True)
                else:
                    print(f"  [ERR] {res['job_id']} | {res['model']} -> {res['error']}", flush=True)

        if any(r["ok"] for r in results):
            build_ab_comparison_sheet(results, jobs_by_id, AB_DIR / "ab_comparison.jpg")
        ok_count = sum(1 for r in results if r["ok"])
        print(f"A/B test complete: {ok_count}/{len(tasks)} succeeded.")
        return 0 if ok_count == len(tasks) else 1

    # mode == "generate"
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
        f"Generate mode | model={args.model} | size={args.image_size} | "
        f"selected={len(selected)} | skipped={skipped} | to_generate={len(to_run)} | concurrency={args.concurrency}",
        flush=True,
    )

    if not to_run:
        build_gallery_html(catalog)
        return 0

    done = 0
    failed = []
    with concurrent.futures.ThreadPoolExecutor(max_workers=max(1, args.concurrency)) as ex:
        fut_map = {
            ex.submit(generate_one, api_key, args.model, j, j.dest_path, args.image_size): j
            for j in to_run
        }
        for fut in concurrent.futures.as_completed(fut_map):
            res = fut.result()
            done += 1
            if res["ok"]:
                print(
                    f"[{done}/{len(to_run)}] OK {res['job_id']}.webp "
                    f"({res['width']}x{res['height']}, {res['kb']}KB, {res['elapsed']}s)",
                    flush=True,
                )
            else:
                failed.append(res)
                print(f"[{done}/{len(to_run)}] FAIL {res['job_id']}: {res['error']}", flush=True)

    build_gallery_html(catalog)
    print(f"Finished: {len(to_run) - len(failed)} succeeded, {len(failed)} failed, {skipped} skipped.")
    if failed:
        print("Failed IDs:", ",".join(f["job_id"] for f in failed))
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
