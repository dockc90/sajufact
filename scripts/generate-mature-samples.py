#!/usr/bin/env python3
"""
DaltoSaju Mature-Yet-Cute Rabbit Direction — 3-Sample Generator (Nano Banana 2.1)
Generates 3 samples (#01 King, #05 Royal Inspector, #16 Farmer) in `scripts/rank-v3-mature-samples/`
using a refined, graceful ~3.8-head stylized 3D animated-film moon-rabbit character design
(charming & cute yet poised, slender, and mature — moving away from round 2-head chibi plush).
"""

from __future__ import annotations

import argparse
import base64
import io
import os
import sys
import time
from pathlib import Path
from typing import Any

from PIL import Image, ImageDraw

REPO_ROOT = Path(__file__).resolve().parent.parent
OUT_DIR = REPO_ROOT / "scripts" / "rank-v3-mature-samples"
V2_DIR = REPO_ROOT / "scripts" / "rank-v2-preview"
ENV_LOCAL_PATH = REPO_ROOT / ".env.local"
MODEL_ID = "gemini-nano-banana-2.1"

CHARACTER_BIBLE = (
    "Cinematic, high-budget 3D stylized animated feature-film still (modern Disney/Pixar Zootopia-level craftsmanship "
    "blended with dreamy Korean Pastel Moonlight Atelier storybook aesthetics), featuring rich volumetric lighting, "
    "delicate fine micro-fur shading, luxurious naturally draping Korean Joseon silk/linen fabrics, and gentle cinematic depth of field. "
    "HERO CHARACTER DESIGN (CUTE YET MATURE MOON-RABBIT): "
    "A charming, poised, charismatic young-adult anthropomorphic Korean white moon-rabbit (달토끼) with graceful, slender "
    "~3.8-to-4-head animated-film proportions — NEVER a squat round 2-head baby plush toy, NEVER inflated round mochi cheeks, "
    "NEVER stubby toddler limbs, and NEVER uncanny photorealistic taxidermy. "
    "Sculpted slender-oval rabbit face with refined delicate muzzle, subtle warm peach blush, dainty pink nose, "
    "large expressive slightly almond-shaped luminous dark-espresso eyes with gentle eyelashes and warm intelligent catchlights, "
    "subtle expressive eyebrows, and a poised, warm, gently confident smile that feels both irresistibly cute/appealing AND gracefully mature. "
    "Fine, sleek, soft velvety cream-white animated fur (NOT fuzzy teddy-bear felt). "
    "Tall, slender, graceful upright rabbit ears with soft pastel-peach inner ears that frame Korean Joseon headwear elegantly. "
    "Natural slender shoulders, graceful articulated paws/hands, and refined standing posture wearing exquisitely tailored Hanbok. "
    "COMPOSITION: Clean 4:3 landscape composition for mobile cards — subject centered in the middle 65% horizontal safe zone, "
    "three-quarter-to-full body nicely framed with generous 20-25% open airy sky/atmosphere headroom above ears and headwear. "
    "STRICTLY NO text, NO Korean or Chinese letters, NO calligraphy, NO logos, NO borders, NO corner star or sparkle watermark."
)

SAMPLES: list[dict[str, str]] = [
    {
        "id": "rank-01-king",
        "rank": "01",
        "title_ko": "임금",
        "outfit": (
            "Exquisitely tailored regal crimson-red silk Joseon royal dragon robe (곤룡포) draping naturally over his slender noble shoulders, "
            "richly embroidered with fine golden dragon roundels on the chest and shoulders, an ornate golden-jade royal belt (옥대), "
            "and a sleek miniature black silk winged royal crown cap (익선관) sitting crisply between his tall, slender upright cream-white rabbit ears."
        ),
        "scene": (
            "Standing with serene royal charisma and a warm, dignified knowing smile atop the carved white marble terrace (월대) of a grand Korean royal palace hall "
            "at radiant golden-lavender twilight. One graceful paw holds a slender carved pale-jade ceremonial royal tablet (규/홀) glowing softly with delicate golden starlight, "
            "while the other rests lightly near an ornate dark-wood carved dragon stand holding a luminous emerald-jade royal seal (옥새). "
            "Behind him stands a richly detailed painted Sun, Moon, and Five Peaks royal folding screen (일월오봉도), flanked by soaring traditional dancheong painted palace eaves, "
            "warm glowing silk palace lanterns, delicate swirling golden stardust, and an expansive starry violet-lavender upper sky with a luminous crescent moon."
        ),
    },
    {
        "id": "rank-05-inspector",
        "rank": "05",
        "title_ko": "암행어사",
        "outfit": (
            "Sleek, gracefully tailored twilight-indigo and deep slate-teal silk Joseon scholar travel overcoat (도포) with crisp white inner collar, "
            "flowing layered sleeves, braided waist cord with rich crimson silk tassels billowing softly in the night breeze, "
            "and a classic translucent black horsehair scholar hat (갓) with a fine amber-and-jade beaded chin strap resting cleanly over his tall slender upright rabbit ears."
        ),
        "scene": (
            "Stepping smoothly forward in a cool, dashing three-quarter stride out from beneath a mossy carved Korean stone palace-town archway (홍예문) "
            "onto a misty lantern-lit cobblestone lane framed by swaying bamboo and sculpted dark pines. "
            "With a sharp, clever, charismatic half-smile and bright composed eyes, he raises one graceful paw forward to present a gleaming antique circular bronze royal horse medallion (마패) "
            "trailing a vibrant crimson silk tassel that shimmers with subtle golden dust, while his other paw holds a crimson-tied rolled secret scroll at his side. "
            "Warm glowing wooden lanterns line the misty stone path behind him beneath an expansive starry indigo-lavender sky and crisp glowing full moon."
        ),
    },
    {
        "id": "rank-16-farmer",
        "rank": "16",
        "title_ko": "농부",
        "outfit": (
            "Neat, charmingly tailored natural oatmeal-cream linen Joseon countryside farmer Hanbok with crisply rolled sleeves, "
            "a soft sage-green cloth waist sash, tidy cloth ankle ties, and a stylish wide-brimmed woven straw sun hat (삿갓/밀짚모자) "
            "worn with both tall slender upright cream-white rabbit ears emerging gracefully and cleanly from the crown."
        ),
        "scene": (
            "Standing relaxed and warmly in a sun-drenched terraced Korean countryside vegetable garden bathed in crisp, luminous golden morning sunlight. "
            "With a genuine, refreshing, heartwarming smile (cute yet poised and mature), one graceful paw holds a freshly harvested plump glossy bright-orange carrot with lush feathery green leaves, "
            "while his other arm comfortably carries a finely woven wicker harvest basket filled with crisp carrots, radishes, and leafy greens. "
            "Lush dewy garden rows, blooming yellow squash blossoms, and a picturesque straw-thatched countryside cottage (초가집) nestled against misty emerald hills glow in soft bokeh behind, "
            "under a wide, bright, airy pastel morning sky with warm sunlit clouds."
        ),
    },
]


def load_api_key() -> str:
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


def encode_image(path: Path, max_dim: int = 1024) -> tuple[str, str]:
    with Image.open(path) as im:
        rgb = im.convert("RGB")
        rgb.thumbnail((max_dim, max_dim), Image.Resampling.LANCZOS)
        buf = io.BytesIO()
        rgb.save(buf, format="JPEG", quality=92)
        return base64.b64encode(buf.getvalue()).decode("utf-8"), "image/jpeg"


def save_webp(raw_bytes: bytes, dest: Path, target_size: tuple[int, int] = (1200, 900)) -> tuple[int, int, int]:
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
        rgb.save(dest, format="WEBP", quality=88, method=6)
    return tw, th, dest.stat().st_size


def generate_sample(api_key: str, spec: dict[str, str], anchor_path: Path | None) -> dict[str, Any]:
    from google import genai

    client = genai.Client(api_key=api_key)
    ref_instruction = ""
    if anchor_path and anchor_path.exists():
        ref_instruction = (
            "\n\nCHARACTER CONSISTENCY REFERENCE: Use the attached reference image STRICTLY to match the EXACT same "
            "mature-yet-cute moon-rabbit character face, refined muzzle, almond dark-brown eyes, sleek cream-white fur texture, "
            "tall slender upright ears, and ~3.8-head graceful body proportions, while placing him in the completely brand-new "
            "Joseon costume, pose, lighting, and environment described below."
        )

    prompt = (
        f"{CHARACTER_BIBLE}{ref_instruction}\n\n"
        f"JOSEON RANK: #{spec['rank']} {spec['title_ko']}\n\n"
        f"COSTUME & HEADWEAR: {spec['outfit']}\n\n"
        f"SCENE, POSE & LIGHTING: {spec['scene']}\n\n"
        f"FINAL CHECK: Cute yet gracefully mature ~3.8-head stylized 3D animated film rabbit (NOT round chibi plush), "
        f"tall upright ears, generous top headroom, strictly NO text, NO letters, NO borders, NO corner star/sparkle mark."
    )

    input_blocks: list[dict[str, Any]] = [{"type": "text", "text": prompt}]
    if anchor_path and anchor_path.exists():
        b64, mime = encode_image(anchor_path)
        input_blocks.append({"type": "image", "data": b64, "mime_type": mime})

    dest = OUT_DIR / f"{spec['id']}.webp"
    last_err: Exception | None = None
    for attempt in range(1, 5):
        t0 = time.time()
        try:
            interaction = client.interactions.create(
                model=MODEL_ID,
                input=input_blocks,
                response_format={
                    "type": "image",
                    "aspect_ratio": "4:3",
                    "image_size": "1K",
                },
            )
            out_img = getattr(interaction, "output_image", None)
            if not out_img or not getattr(out_img, "data", None):
                raise RuntimeError(f"No output_image returned (status={getattr(interaction, 'status', '?')})")
            raw = base64.b64decode(out_img.data)
            w, h, sz = save_webp(raw, dest)
            return {
                "ok": True,
                "id": spec["id"],
                "title_ko": spec["title_ko"],
                "path": str(dest),
                "kb": round(sz / 1024, 1),
                "elapsed": round(time.time() - t0, 1),
            }
        except Exception as e:
            last_err = e
            wait = min(30, 2 ** attempt)
            print(f"[WARN] {spec['id']} attempt {attempt} failed: {e} -> retry in {wait}s", flush=True)
            time.sleep(wait)
    return {"ok": False, "id": spec["id"], "error": str(last_err)}


def build_compare_sheet(out_path: Path) -> None:
    """Build 3-row x 2-col sheet comparing v2 (Round Chibi) vs v3 (Cute-Yet-Mature)."""
    tw, th, lh = 560, 420, 34
    cols, rows = 2, len(SAMPLES)
    sheet = Image.new("RGB", (cols * tw + 8, rows * (th + lh)), (24, 20, 36))
    draw = ImageDraw.Draw(sheet)

    for r, spec in enumerate(SAMPLES):
        v2_p = V2_DIR / f"{spec['id']}.webp"
        v3_p = OUT_DIR / f"{spec['id']}.webp"
        cells = [
            (f"v2 Round Plush | #{spec['rank']} {spec['id']}", v2_p, (54, 44, 82), (212, 202, 232)),
            (f"v3 Mature-Cute | #{spec['rank']} {spec['id']}", v3_p, (92, 54, 148), (247, 215, 140)),
        ]
        for c, (label, p, bg, fg) in enumerate(cells):
            x = c * (tw + 8)
            y = r * (th + lh)
            if p.exists():
                with Image.open(p) as im:
                    sheet.paste(im.convert("RGB").resize((tw, th), Image.Resampling.LANCZOS), (x, y))
            draw.rectangle([x, y + th, x + tw, y + th + lh], fill=bg)
            draw.text((x + 12, y + th + 10), label, fill=fg)

    out_path.parent.mkdir(parents=True, exist_ok=True)
    sheet.save(out_path, "JPEG", quality=92)
    print(f"Saved comparison sheet -> {out_path}", flush=True)


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--only", default="", help="Comma-separated sample IDs")
    parser.add_argument("--use-anchor", action="store_true", help="Pass rank-01-king as character reference for non-anchor samples")
    parser.add_argument("--compare-out", default="", help="Optional comparison JPEG output path")
    args = parser.parse_args()

    api_key = load_api_key()
    selected = SAMPLES
    if args.only:
        only_set = {s.strip() for s in args.only.split(",") if s.strip()}
        selected = [s for s in SAMPLES if s["id"] in only_set]

    anchor = OUT_DIR / "rank-01-king.webp"
    for spec in selected:
        use_ref = anchor if (args.use_anchor and spec["id"] != "rank-01-king" and anchor.exists()) else None
        res = generate_sample(api_key, spec, use_ref)
        if res["ok"]:
            print(f"[OK] {res['id']} ({res['title_ko']}) -> {res['kb']}KB ({res['elapsed']}s)", flush=True)
        else:
            print(f"[ERR] {res['id']}: {res['error']}", flush=True)
            return 1

    if args.compare_out:
        build_compare_sheet(Path(args.compare_out))
    return 0


if __name__ == "__main__":
    sys.exit(main())
