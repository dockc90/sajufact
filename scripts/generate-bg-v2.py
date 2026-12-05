#!/usr/bin/env python3
"""
DaltoSaju v2 Semi-Realistic Cinematic 200-Image Generator (1..10 across all 20 combos).
Uses official Google GenAI SDK (>=3.5.0) Interactions API with the user's curated
master style reference pool (cropped cleanly to exclude bottom corner marks).

Usage:
  # 1. Verify style lock with 2 canary samples (1 male + 1 female)
  uv run --with "google-genai>=3.5.0" --with pillow python scripts/generate-bg-v2.py --mode canary

  # 2. Generate all 200 images (2K -> 1200x896 crisp WebP) with resume manifest
  uv run --with "google-genai>=3.5.0" --with pillow python scripts/generate-bg-v2.py --mode generate --concurrency 8

  # 3. Regenerate specific IDs (e.g. wood-tree-m, fire-sun-f-3)
  uv run --with "google-genai>=3.5.0" --with pillow python scripts/generate-bg-v2.py --mode generate --only wood-tree-m,fire-sun-f-3 --force
"""

from __future__ import annotations

import argparse
import base64
import concurrent.futures
import io
import json
import os
import sys
import threading
import time
from dataclasses import dataclass
from pathlib import Path
from typing import Any

from PIL import Image, ImageDraw

REPO_ROOT = Path(__file__).resolve().parent.parent
BG_DIR = REPO_ROOT / "public" / "images" / "bg"
PROMPTS_V2_PATH = REPO_ROOT / "scripts" / "bg-prompts-v2.json"
ENV_LOCAL_PATH = REPO_ROOT / ".env.local"

SCRATCH_ROOT = Path(r"C:\Users\ggang\.gemini\antigravity\brain\fecd329e-127d-483c-8733-083c9fc0ff92\scratch")
MASTER_REFS_DIR = SCRATCH_ROOT / "master_refs"
CANARY_DIR = Path(r"C:\Users\ggang\.gemini\antigravity\brain\fecd329e-127d-483c-8733-083c9fc0ff92\canary_v2")
MANIFEST_PATH = SCRATCH_ROOT / "v2_done_manifest.json"
QA_SHEETS_DIR = SCRATCH_ROOT / "v2_qa_sheets"

manifest_lock = threading.Lock()
ref_cache: dict[str, tuple[str, str]] = {}


def load_api_key() -> str:
    key = os.environ.get("GEMINI_API_KEY", "").strip()
    if key:
        return key
    if ENV_LOCAL_PATH.exists():
        for line in ENV_LOCAL_PATH.read_text(encoding="utf-8-sig").splitlines():
            s = line.strip()
            if s.startswith("GEMINI_API_KEY="):
                val = s.split("=", 1)[1].strip().strip('"').strip("'")
                if val:
                    return val
    raise RuntimeError("GEMINI_API_KEY missing in env or .env.local")


def encode_clean_ref(path: Path, max_dim: int = 1024) -> tuple[str, str]:
    """Encode reference image, trimming bottom 8% strip so no corner marks ever leak into references."""
    key = str(path)
    if key in ref_cache:
        return ref_cache[key]
    with Image.open(path) as im:
        rgb = im.convert("RGB")
        w, h = rgb.size
        rgb = rgb.crop((0, 0, w, int(h * 0.91)))
        rgb.thumbnail((max_dim, max_dim), Image.Resampling.LANCZOS)
        buf = io.BytesIO()
        rgb.save(buf, format="JPEG", quality=92)
        encoded = (base64.b64encode(buf.getvalue()).decode("utf-8"), "image/jpeg")
        ref_cache[key] = encoded
        return encoded


def save_crisp_webp(raw_bytes: bytes, dest: Path, quality: int = 88) -> tuple[int, int, float]:
    dest.parent.mkdir(parents=True, exist_ok=True)
    with Image.open(io.BytesIO(raw_bytes)) as im:
        rgb = im.convert("RGB").resize((1200, 896), Image.Resampling.LANCZOS)
        rgb.save(dest, format="WEBP", quality=quality, method=6)
    return 1200, 896, round(dest.stat().st_size / 1024, 1)


@dataclass
class Job:
    job_id: str        # e.g. "wood-tree-m" (v=1) or "wood-tree-m-5" (v=5)
    filename: str      # e.g. "wood-tree-m.webp"
    theme: str
    gender: str
    variant: int
    prompt: str
    ref_paths: list[Path]
    dest_path: Path


def build_jobs(catalog: dict[str, Any]) -> list[Job]:
    style_master = catalog["style_master"]
    f_note = catalog["female_anatomy_note"]
    m_note = catalog["male_anatomy_note"]
    ref_sets = catalog["ref_sets"]

    jobs: list[Job] = []
    for theme_key, theme_data in catalog["themes"].items():
        for gender in ["m", "f"]:
            g_data = theme_data["genders"][gender]
            anatomy_note = f_note if gender == "f" else m_note
            outfit = g_data["outfit"]
            ref_names = ref_sets[g_data["ref_set"]]
            ref_paths = [MASTER_REFS_DIR / n for n in ref_names if (MASTER_REFS_DIR / n).exists()]
            if not ref_paths:
                raise RuntimeError(f"No reference images found for {theme_key}-{gender} in {MASTER_REFS_DIR}")

            for v in range(1, 11):
                scene_desc = g_data["scenes"][str(v)]
                job_id = f"{theme_key}-{gender}" if v == 1 else f"{theme_key}-{gender}-{v}"
                filename = f"{job_id}.webp"
                prompt = (
                    f"{style_master}\n\n"
                    f"{anatomy_note}\n\n"
                    f"CHARACTER OUTFIT & HEADWEAR: {outfit}\n\n"
                    f"NEW SCENE TO RENDER (strictly adopt the semi-realistic cinematic 3D-painterly graphic quality, sculpted plush fur, "
                    f"volumetric lighting, humanized anatomy, and realistic background materials of the attached reference images, while creating "
                    f"this completely fresh scene & composition): {scene_desc}\n\n"
                    f"FULL-BLEED 4:3 EDGE-TO-EDGE IMAGE. Strictly NO text, NO letters, NO signatures, NO borders."
                )
                jobs.append(
                    Job(
                        job_id=job_id,
                        filename=filename,
                        theme=theme_key,
                        gender=gender,
                        variant=v,
                        prompt=prompt,
                        ref_paths=ref_paths,
                        dest_path=BG_DIR / filename,
                    )
                )
    return jobs


def load_manifest() -> set[str]:
    if MANIFEST_PATH.exists():
        try:
            return set(json.loads(MANIFEST_PATH.read_text(encoding="utf-8")))
        except Exception:
            return set()
    return set()


def mark_done(job_id: str) -> None:
    with manifest_lock:
        done = load_manifest()
        done.add(job_id)
        MANIFEST_PATH.parent.mkdir(parents=True, exist_ok=True)
        MANIFEST_PATH.write_text(json.dumps(sorted(done), indent=2), encoding="utf-8")


def generate_one(api_key: str, model: str, job: Job, dest: Path, image_size: str = "2K", max_retries: int = 4) -> dict[str, Any]:
    from google import genai

    client = genai.Client(api_key=api_key)
    input_blocks: list[dict[str, Any]] = [{"type": "text", "text": job.prompt}]
    for rp in job.ref_paths:
        b64, mime = encode_clean_ref(rp)
        input_blocks.append({"type": "image", "data": b64, "mime_type": mime})

    last_err: Exception | None = None
    for attempt in range(1, max_retries + 1):
        t0 = time.time()
        try:
            inter = client.interactions.create(
                model=model,
                input=input_blocks,
                response_format={
                    "type": "image",
                    "aspect_ratio": "4:3",
                    "image_size": image_size,
                },
            )
            out_img = getattr(inter, "output_image", None)
            if not out_img or not getattr(out_img, "data", None):
                raise RuntimeError(f"No output_image (status={getattr(inter, 'status', '?')})")
            raw = base64.b64decode(out_img.data)
            w, h, kb = save_crisp_webp(raw, dest)
            return {"ok": True, "job_id": job.job_id, "kb": kb, "sec": round(time.time() - t0, 1), "path": str(dest)}
        except Exception as e:
            last_err = e
            wait = min(30, 2 ** attempt)
            print(f"[WARN] {job.job_id} attempt {attempt}/{max_retries} failed: {e} -> retry {wait}s", flush=True)
            time.sleep(wait)

    return {"ok": False, "job_id": job.job_id, "error": str(last_err)}


def build_qa_sheets(catalog: dict[str, Any]) -> None:
    QA_SHEETS_DIR.mkdir(parents=True, exist_ok=True)
    tw, th, lh = 320, 240, 24
    for theme_key in catalog["themes"]:
        names = []
        for g in ["m", "f"]:
            names.append(f"{theme_key}-{g}.webp")
            for v in range(2, 11):
                names.append(f"{theme_key}-{g}-{v}.webp")
        # 4 rows x 5 cols = 20 images per theme!
        sheet = Image.new("RGB", (5 * tw, 4 * (th + lh)), (24, 20, 36))
        draw = ImageDraw.Draw(sheet)
        for idx, n in enumerate(names):
            r, c = divmod(idx, 5)
            x, y = c * tw, r * (th + lh)
            p = BG_DIR / n
            if p.exists():
                with Image.open(p) as im:
                    sheet.paste(im.convert("RGB").resize((tw, th), Image.Resampling.LANCZOS), (x, y))
            draw.rectangle([x, y + th, x + tw, y + th + lh], fill=(32, 26, 50))
            draw.text((x + 8, y + th + 5), n, fill=(247, 215, 140))
        out = QA_SHEETS_DIR / f"qa_{theme_key}.jpg"
        sheet.save(out, "JPEG", quality=86)
        print(f"Saved QA sheet -> {out}")


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--mode", choices=["canary", "generate", "sheets"], required=True)
    parser.add_argument("--model", default="gemini-nano-banana-2.1")
    parser.add_argument("--image-size", default="2K", choices=["1K", "2K"])
    parser.add_argument("--concurrency", type=int, default=8)
    parser.add_argument("--only", default="", help="Comma-separated exact job IDs (e.g. wood-tree-m,fire-sun-f-3)")
    parser.add_argument("--filter", default="", help="Prefix filter (e.g. wood-tree)")
    parser.add_argument("--force", action="store_true", help="Regenerate even if already in v2 manifest")
    args = parser.parse_args()

    catalog = json.loads(PROMPTS_V2_PATH.read_text(encoding="utf-8"))
    all_jobs = build_jobs(catalog)
    by_id = {j.job_id: j for j in all_jobs}

    if args.mode == "sheets":
        build_qa_sheets(catalog)
        return 0

    api_key = load_api_key()

    # Pre-warm reference cache once before launching threads
    for j in all_jobs:
        for rp in j.ref_paths:
            encode_clean_ref(rp)

    if args.mode == "canary":
        CANARY_DIR.mkdir(parents=True, exist_ok=True)
        canary_ids = ["wood-tree-m", "fire-candle-f-2", "metal-rock-m-7"]
        print(f"Running v2 style-lock canary ({len(canary_ids)} images at {args.image_size})...", flush=True)
        with concurrent.futures.ThreadPoolExecutor(max_workers=3) as ex:
            futs = [
                ex.submit(generate_one, api_key, args.model, by_id[cid], CANARY_DIR / f"{cid}.webp", args.image_size)
                for cid in canary_ids
            ]
            for fut in concurrent.futures.as_completed(futs):
                r = fut.result()
                if r["ok"]:
                    print(f"  [OK] {r['job_id']} ({r['kb']}KB, {r['sec']}s) -> {r['path']}", flush=True)
                else:
                    print(f"  [FAIL] {r['job_id']}: {r['error']}", flush=True)
        return 0

    # mode == "generate"
    selected = all_jobs
    if args.only:
        only_set = {s.strip().removesuffix(".webp") for s in args.only.split(",") if s.strip()}
        selected = [j for j in selected if j.job_id in only_set]
    elif args.filter:
        selected = [j for j in selected if j.job_id.startswith(args.filter)]

    done_set = set() if args.force else load_manifest()
    to_run = [j for j in selected if j.job_id not in done_set]
    skipped = len(selected) - len(to_run)

    print(
        f"v2 Generate | model={args.model} | size={args.image_size} | "
        f"selected={len(selected)} | skipped={skipped} | to_generate={len(to_run)} | concurrency={args.concurrency}",
        flush=True,
    )

    if not to_run:
        build_qa_sheets(catalog)
        return 0

    completed = 0
    failed = []
    with concurrent.futures.ThreadPoolExecutor(max_workers=max(1, args.concurrency)) as ex:
        fut_map = {
            ex.submit(generate_one, api_key, args.model, j, j.dest_path, args.image_size): j
            for j in to_run
        }
        for fut in concurrent.futures.as_completed(fut_map):
            r = fut.result()
            completed += 1
            if r["ok"]:
                mark_done(r["job_id"])
                print(f"[{completed}/{len(to_run)}] OK {r['job_id']}.webp ({r['kb']}KB, {r['sec']}s)", flush=True)
            else:
                failed.append(r)
                print(f"[{completed}/{len(to_run)}] FAIL {r['job_id']}: {r['error']}", flush=True)

    build_qa_sheets(catalog)
    print(f"v2 Finished: {len(to_run) - len(failed)} succeeded, {len(failed)} failed, {skipped} skipped.")
    if failed:
        print("Failed IDs:", ",".join(f["job_id"] for f in failed))
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
