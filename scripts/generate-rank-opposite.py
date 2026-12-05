#!/usr/bin/env python3
"""
DaltoSaju (달토사주) Opposite-Gender 200-Card Fortune Rank Generator
Generates the missing opposite gender for all 20 Joseon ranks (20 ranks x 10 variants = 200 new WebP images)
so every single rank has BOTH 10 male (-m) and 10 female (-f) cards (400 total!).

Uses the official Google GenAI SDK (>=3.5.0) Interactions API (`client.interactions.create`)
with `gemini-nano-banana-2.1` (Nano Banana 2.1).

Modes:
  - anchors:  Generate 20 opposite-gender Variant-1 anchor images into `public/images/ranks/<rank_id>-<g>.webp`
              using the curated gender-matched user style references.
  - variants: Generate 180 opposite-gender Variant 2..10 images into `public/images/ranks/<rank_id>-<g>-<2..10>.webp`
              anchored to each rank's opposite-gender Variant-1 image + top 2 style references.
  - gallery:  Build HTML visual gallery & QA contact sheets for all 200 opposite-gender cards (and full 400-card check).
"""

from __future__ import annotations

import argparse
import base64
import concurrent.futures
import html
import io
import json
import os
import re
import sys
import time
from dataclasses import dataclass
from pathlib import Path
from typing import Any

from PIL import Image, ImageDraw

REPO_ROOT = Path(__file__).resolve().parent.parent
RANKS_DIR = REPO_ROOT / "public" / "images" / "ranks"
OPP_BASE_PROMPTS_PATH = REPO_ROOT / "scripts" / "rank-opposite-prompts.json"
ORIG_VARIANTS_PROMPTS_PATH = REPO_ROOT / "scripts" / "rank-v4-200-prompts.json"
OPP_VARIANTS_PROMPTS_PATH = REPO_ROOT / "scripts" / "rank-opposite-200-prompts.json"
GALLERY_PATH = REPO_ROOT / "scripts" / "rank-400-gallery.html"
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
class GenJob:
    rank: int
    rank_id: str
    gender: str
    g_short: str
    variant: int
    job_id: str
    title_ko: str
    subtitle_ko: str
    prompt: str
    anchor_ref: Path | None
    style_refs: list[Path]
    dest_path: Path


def adapt_scene_for_gender(rank_id: str, scene: str, target_gender: str) -> str:
    """Cleanly adapt variant scene text for the opposite gender (pronouns + costume nouns)."""
    s = scene
    if target_gender == "female":
        # Male -> Female specific costume phrases first
        replacements = [
            ("crimson dragon-embroidered robe", "crimson-and-gold embroidered royal queen robe"),
            ("embroidered crimson dragon robe", "embroidered crimson-and-gold royal court robe"),
            ("royal sapphire-blue robe", "royal sapphire-blue silk princess dangui and skirt"),
            ("sapphire crown prince robe", "sapphire-blue royal princess ceremonial dangui"),
            ("sapphire-blue dragon robe", "sapphire-blue embroidered royal dangui"),
            ("plum-lavender court robe with twin-crane emblem", "plum-lavender silk court lady dangui with twin-crane embroidery"),
            ("deep indigo overcoat and crimson waist tassels", "deep indigo silk travel cloak, pleated skirt, and crimson waist tassels"),
            ("holding his translucent black gat brim lightly with one hand", "steadying her flowing indigo silk sleeve and jeweled hairpin lightly with one hand"),
            ("the wide brim of his black horsehair gat hat and indigo travel coat", "her braided hair updo, jeweled hairpin, and indigo silk travel cloak"),
            ("his turquoise-jade silk court robe", "her turquoise-jade silk court dangui and flowing skirt"),
            ("his turquoise magistrate robe", "her turquoise-jade silk magistrate hanbok"),
            ("his peach-apricot robe", "her peach-apricot embroidered silk hanbok"),
            ("his apricot-silk sleeves", "her apricot-silk sleeves"),
            ("his celadon-mint silk overcoat", "her celadon-mint silk jeogori and flowing skirt"),
            ("his celadon silk robe with jade pendant", "her celadon silk chima skirt with jade norigae pendant"),
            ("his sky-blue scholar robe", "her sky-blue silk jeogori and indigo chima skirt"),
            ("around himself", "around herself"),
            ("himself", "herself"),
            ("his ", "her "),
            ("His ", "Her "),
            (" him ", " her "),
            (" him.", " her."),
            (" him,", " her,"),
            (" he ", " she "),
            (" He ", " She "),
        ]
        for old, new in replacements:
            s = s.replace(old, new)
        # Word-boundary cleanup for pronouns at start/end
        s = re.sub(r"\bhis\b", "her", s)
        s = re.sub(r"\bHis\b", "Her", s)
        s = re.sub(r"\bhim\b", "her", s)
        s = re.sub(r"\bhe\b", "she", s)
        s = re.sub(r"\bHe\b", "She", s)
    else:
        # Female -> Male specific costume phrases first
        replacements = [
            ("her pastel floral crown", "his festive pastel folk-performer hat"),
            ("around her colorful striped hanbok", "around his colorful striped male hanbok"),
            ("around her mid-twirl", "around him mid-twirl"),
            ("on her lap", "on his lap"),
            ("under her arm", "under his arm"),
            ("herself", "himself"),
            ("she ", "he "),
            ("She ", "He "),
        ]
        for old, new in replacements:
            s = s.replace(old, new)
        # Carefully distinguish possessive "her" vs object "her"
        s = re.sub(r"\bher\b(?=\s+[a-zA-Z])", "his", s)
        s = re.sub(r"\bHer\b(?=\s+[a-zA-Z])", "His", s)
        s = re.sub(r"\bher\b", "him", s)
        s = re.sub(r"\bshe\b", "he", s)
        s = re.sub(r"\bShe\b", "He", s)
        # Fix any object "behind his" / "beside his" / "toward his" if followed by punctuation
        s = re.sub(r"\b(behind|beside|around|near|with|to|for|illuminate|illuminating|greet|greeting)\s+his(?=[.,;:\s]|$)", r"\1 him", s)
    return s


def ensure_opp_variants_json(base_catalog: dict[str, Any]) -> dict[str, Any]:
    if OPP_VARIANTS_PROMPTS_PATH.exists():
        return json.loads(OPP_VARIANTS_PROMPTS_PATH.read_text(encoding="utf-8"))
    orig = json.loads(ORIG_VARIANTS_PROMPTS_PATH.read_text(encoding="utf-8"))
    orig_scenes = orig["variant_scenes"]
    adapted: dict[str, dict[str, str]] = {}
    for item in base_catalog["ranks"]:
        rid = item["id"]
        g = item["gender"]
        scenes = orig_scenes[rid]
        adapted[rid] = {
            v_str: adapt_scene_for_gender(rid, desc, g)
            for v_str, desc in scenes.items()
        }
    out_obj = {
        "base_prompts_file": "scripts/rank-opposite-prompts.json",
        "variant_scenes": adapted,
    }
    OPP_VARIANTS_PROMPTS_PATH.write_text(
        json.dumps(out_obj, ensure_ascii=False, indent=2),
        encoding="utf-8",
    )
    print(f"Created gender-adapted variant prompts -> {OPP_VARIANTS_PROMPTS_PATH}", flush=True)
    return out_obj


def build_anchor_jobs(base_catalog: dict[str, Any]) -> list[GenJob]:
    refs_dir = Path(base_catalog["user_refs_dir"])
    ref_map = base_catalog["ref_map"]
    style_common = base_catalog["style_master_common"]
    gender_styles = base_catalog["gender_style"]

    jobs: list[GenJob] = []
    for item in base_catalog["ranks"]:
        rank_id = item["id"]
        gender = item["gender"]
        g_short = "f" if gender == "female" else "m"
        job_id = f"{rank_id}-{g_short}"
        style_refs = [
            refs_dir / ref_map[k]
            for k in item["refs"]
            if (refs_dir / ref_map[k]).exists()
        ]
        prompt = (
            f"{style_common}\n\n"
            f"{gender_styles[gender]}\n\n"
            f"REFERENCE USAGE: Match the EXACT artistic style, humanized anthropomorphic rabbit facial proportions, "
            f"gender silhouette, articulated hands, delicate contour shading, and richly detailed semi-realistic Korean environmental graphics "
            f"of the attached reference images — while illustrating the Joseon rank, costume, pose, and scenic environment below.\n\n"
            f"JOSEON RANK THEME: Rank #{item['rank']} — {item['title_ko']} ({item['subtitle_ko']})\n\n"
            f"CHARACTER COSTUME & HEADWEAR: {item['outfit']}\n\n"
            f"SCENE, POSE & LIGHTING TO ILLUSTRATE: {item['scene']}\n\n"
            f"FINAL CHECK: Strictly {gender.upper()} humanized graceful moon-rabbit matching the attached references (NOT round 2-head plush ball!), "
            f"rich semi-realistic Korean background graphic fidelity, tall upright white rabbit ears, center-safe framing with "
            f"generous top headroom, strictly NO text, NO Korean/Chinese letters on signboards/scrolls/banners, NO borders, NO corner star/sparkle watermark."
        )
        jobs.append(
            GenJob(
                rank=item["rank"],
                rank_id=rank_id,
                gender=gender,
                g_short=g_short,
                variant=1,
                job_id=job_id,
                title_ko=item["title_ko"],
                subtitle_ko=item["subtitle_ko"],
                prompt=prompt,
                anchor_ref=None,
                style_refs=style_refs,
                dest_path=RANKS_DIR / f"{job_id}.webp",
            )
        )
    return jobs


def build_variant_jobs(base_catalog: dict[str, Any], var_catalog: dict[str, Any]) -> list[GenJob]:
    refs_dir = Path(base_catalog["user_refs_dir"])
    ref_map = base_catalog["ref_map"]
    style_common = base_catalog["style_master_common"]
    gender_styles = base_catalog["gender_style"]
    variant_scenes = var_catalog["variant_scenes"]

    jobs: list[GenJob] = []
    for item in base_catalog["ranks"]:
        rank_id = item["id"]
        gender = item["gender"]
        g_short = "f" if gender == "female" else "m"
        anchor_ref = RANKS_DIR / f"{rank_id}-{g_short}.webp"
        style_refs = [
            refs_dir / ref_map[k]
            for k in item["refs"][:2]
            if (refs_dir / ref_map[k]).exists()
        ]
        scenes = variant_scenes.get(rank_id, {})
        for v_str, scene_desc in sorted(scenes.items(), key=lambda kv: int(kv[0])):
            variant = int(v_str)
            job_id = f"{rank_id}-{g_short}-{variant}"
            prompt = (
                f"{style_common}\n\n"
                f"{gender_styles[gender]}\n\n"
                f"REFERENCE USAGE: Reference Image 1 is THIS EXACT RANK's canonical {gender.upper()} character design — STRICTLY keep "
                f"the exact same humanized {gender} moon-rabbit character face, gender, hairstyle/headwear, ears, and Joseon rank costume palette "
                f"from Reference Image 1, while matching the rich semi-realistic environmental graphic quality of Reference Images 1-3. "
                f"HOWEVER, create a COMPLETELY BRAND-NEW scene, pose, camera angle, lighting, season/time-of-day, and background "
                f"as specified below (do NOT duplicate Reference Image 1's old background or pose!).\n\n"
                f"JOSEON RANK THEME: Rank #{item['rank']} — {item['title_ko']} ({item['subtitle_ko']}), Variant #{variant}/10\n\n"
                f"CHARACTER COSTUME & HEADWEAR: {item['outfit']}\n\n"
                f"NEW SCENE, POSE & LIGHTING TO ILLUSTRATE: {scene_desc}\n\n"
                f"FINAL CHECK: Same {gender.upper()} humanized graceful rabbit & Joseon rank identity as Reference Image 1 (NOT round 2-head plush ball!), "
                f"rich semi-realistic Korean background graphics, tall upright white rabbit ears, center-safe framing with generous top headroom, "
                f"strictly NO text, NO Korean/Chinese letters on signboards/scrolls/banners, NO borders, NO corner star/sparkle watermark."
            )
            jobs.append(
                GenJob(
                    rank=item["rank"],
                    rank_id=rank_id,
                    gender=gender,
                    g_short=g_short,
                    variant=variant,
                    job_id=job_id,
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
    job: GenJob,
    image_size: str = "1K",
    max_retries: int = 5,
) -> dict[str, Any]:
    from google import genai

    client = genai.Client(api_key=api_key)
    input_blocks: list[dict[str, Any]] = [{"type": "text", "text": job.prompt}]
    if job.anchor_ref and job.anchor_ref.exists():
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
                "gender": job.gender,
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
        "gender": job.gender,
        "title_ko": job.title_ko,
        "error": str(last_err),
    }


def build_anchor_contact_sheets(jobs: list[GenJob], out_dir: Path) -> list[Path]:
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
            bar = (92, 52, 134) if job.gender == "female" else (48, 66, 126)
            draw.rectangle([x, y + th, x + tw, y + th + lh], fill=bar)
            draw.text((x + 12, y + th + 8), f"#{job.rank:02d} [{job.g_short.upper()}] {job.job_id}", fill=(247, 215, 140))
        out_path = out_dir / f"opp_anchors_page{page_idx}.jpg"
        sheet.save(out_path, "JPEG", quality=90)
        saved.append(out_path)
    return saved


def build_variant_contact_sheets(base_catalog: dict[str, Any], out_dir: Path) -> list[Path]:
    out_dir.mkdir(parents=True, exist_ok=True)
    ranks = base_catalog["ranks"]
    saved: list[Path] = []
    tw, th, lh = 320, 240, 22
    for sheet_idx in range(4):
        chunk = ranks[sheet_idx * 5 : (sheet_idx + 1) * 5]
        cols = 5
        rows = len(chunk) * 2
        sheet = Image.new("RGB", (cols * tw, rows * (th + lh)), (24, 20, 36))
        draw = ImageDraw.Draw(sheet)
        for r_i, item in enumerate(chunk):
            rank_id = item["id"]
            g_short = "f" if item["gender"] == "female" else "m"
            for v in range(1, 11):
                fname = f"{rank_id}-{g_short}.webp" if v == 1 else f"{rank_id}-{g_short}-{v}.webp"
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
                draw.text((x + 6, y + th + 4), f"#{item['rank']:02d} {rank_id}-{g_short} v{v}", fill=(247, 215, 140))
        out_p = out_dir / f"opp_200_qa_sheet{sheet_idx + 1}.jpg"
        sheet.save(out_p, "JPEG", quality=86)
        saved.append(out_p)
    return saved


def main() -> int:
    parser = argparse.ArgumentParser(description="DaltoSaju opposite-gender 200-rank generator")
    parser.add_argument("--mode", choices=["anchors", "variants", "qa"], required=True)
    parser.add_argument("--model", default=DEFAULT_MODEL)
    parser.add_argument("--image-size", default="1K", choices=["1K", "2K", "4K"])
    parser.add_argument("--concurrency", type=int, default=8)
    parser.add_argument("--filter", default="")
    parser.add_argument("--only", default="")
    parser.add_argument("--overwrite", action="store_true")
    parser.add_argument("--contact-dir", default="")
    args = parser.parse_args()

    base_catalog = json.loads(OPP_BASE_PROMPTS_PATH.read_text(encoding="utf-8"))
    var_catalog = ensure_opp_variants_json(base_catalog)

    anchor_jobs = build_anchor_jobs(base_catalog)
    variant_jobs = build_variant_jobs(base_catalog, var_catalog)

    if args.mode == "qa":
        if args.contact_dir:
            for s in build_anchor_contact_sheets(anchor_jobs, Path(args.contact_dir)):
                print(f"Saved anchor sheet -> {s}", flush=True)
            for s in build_variant_contact_sheets(base_catalog, Path(args.contact_dir)):
                print(f"Saved variant sheet -> {s}", flush=True)
        return 0

    api_key = load_api_key()
    all_jobs = anchor_jobs if args.mode == "anchors" else variant_jobs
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
        f"Opposite-Gender Generator | mode={args.mode} | model={args.model} | size={args.image_size} | "
        f"selected={len(selected)} | skipped={skipped} | to_generate={len(to_run)} | concurrency={args.concurrency}",
        flush=True,
    )

    if not to_run:
        if args.contact_dir:
            if args.mode == "anchors":
                for s in build_anchor_contact_sheets(anchor_jobs, Path(args.contact_dir)):
                    print(f"Saved anchor sheet -> {s}", flush=True)
            else:
                for s in build_variant_contact_sheets(base_catalog, Path(args.contact_dir)):
                    print(f"Saved variant sheet -> {s}", flush=True)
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
                    f"[{done}/{len(to_run)}] OK #{res['rank']:02d} [{res['gender'][0].upper()}] "
                    f"{res['job_id']}.webp ({res['title_ko']}) -> {res['width']}x{res['height']}, {res['kb']}KB, {res['elapsed']}s",
                    flush=True,
                )
            else:
                failed.append(res)
                print(f"[{done}/{len(to_run)}] FAIL #{res['rank']:02d} {res['job_id']}: {res['error']}", flush=True)

    total_min = round((time.time() - t_start) / 60, 1)
    if args.contact_dir:
        if args.mode == "anchors":
            for s in build_anchor_contact_sheets(anchor_jobs, Path(args.contact_dir)):
                print(f"Saved anchor sheet -> {s}", flush=True)
        else:
            for s in build_variant_contact_sheets(base_catalog, Path(args.contact_dir)):
                print(f"Saved variant sheet -> {s}", flush=True)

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
