#!/usr/bin/env python3
"""Extract a pixel-locked transparent 512x768 overlay PNG from a real AI-edited sprite.

Given:
  1. `base_orig`: the bare hero's transparent cutout (`public/sprites/_orig/{hero}.png`)
  2. `edited_orig`: the AI-edited hero wearing/holding ONE item (cut out via cutout-white-bg.py)
  3. `race`: hero race ("man"|"elf"|"wizard"|"dwarf"|"hobbit") to match normalize-sprites.py framing

Computes the exact scale & offset used by `normalize-sprites.py` on `base_orig`, maps BOTH
images into the exact same 512x768 canvas, and extracts ONLY the pixels where `edited` adds
or meaningfully changes pixels relative to `base` (cloak over shoulders/behind back, gripped
weapon + fingers, hat/helm above eyes, etc.). Leaves all unchanged base pixels transparent so
layering base + overlay in CharacterFigure renders seamlessly with zero cardboard-apron overlap.
"""
from __future__ import annotations

import argparse
import pathlib
from PIL import Image

CW, CH = 512, 768
FEET = int(CH * 0.92)
MAXW = 470
GLOW_CUT = 130

RACE_HEIGHTS = {
    "man": 490,
    "elf": 490,
    "wizard": 490,
    "dwarf": 400,
    "hobbit": 335,
}


def strip_glow(im: Image.Image) -> Image.Image:
    rgba = im.convert("RGBA")
    r, g, b, a = rgba.split()
    rgba.putalpha(a.point(lambda v: v if v >= GLOW_CUT else 0))
    return rgba


def map_pair(base_path: pathlib.Path, edit_path: pathlib.Path, race: str) -> tuple[Image.Image, Image.Image]:
    base_im = strip_glow(Image.open(base_path))
    edit_im = strip_glow(Image.open(edit_path))

    # Ensure edit_im matches base_im dimensions before applying base_im's exact framing transform
    if edit_im.size != base_im.size:
        edit_im = edit_im.resize(base_im.size, Image.NEAREST)

    bb = base_im.getbbox()
    if not bb:
        raise ValueError(f"Empty base image: {base_path}")
    bw, bh = bb[2] - bb[0], bb[3] - bb[1]
    target_h = RACE_HEIGHTS.get(race, RACE_HEIGHTS["man"])
    scale = min(target_h / bh, MAXW / bw)
    nw, nh = max(1, round(bw * scale)), max(1, round(bh * scale))

    dx = (CW - nw) // 2 - round(bb[0] * scale)
    dy = (FEET - nh) - round(bb[1] * scale)

    rw, rh = max(1, round(base_im.width * scale)), max(1, round(base_im.height * scale))
    base_scaled = base_im.resize((rw, rh), Image.NEAREST)
    edit_scaled = edit_im.resize((rw, rh), Image.NEAREST)

    base_canvas = Image.new("RGBA", (CW, CH), (0, 0, 0, 0))
    edit_canvas = Image.new("RGBA", (CW, CH), (0, 0, 0, 0))
    base_canvas.paste(base_scaled, (dx, dy), base_scaled)
    edit_canvas.paste(edit_scaled, (dx, dy), edit_scaled)
    return base_canvas, edit_canvas


def extract_diff(base_canvas: Image.Image, edit_canvas: Image.Image, color_thresh: int = 34) -> Image.Image:
    bp = base_canvas.load()
    ep = edit_canvas.load()
    out = Image.new("RGBA", (CW, CH), (0, 0, 0, 0))
    op = out.load()

    for y in range(CH):
        for x in range(CW):
            er, eg, eb, ea = ep[x, y]
            if ea < GLOW_CUT:
                continue
            br, bg, bb_c, ba = bp[x, y]
            if ba < GLOW_CUT:
                # Newly added pixel outside bare silhouette (cloak back, weapon, hat brim, etc.)
                op[x, y] = (er, eg, eb, ea)
            else:
                diff = abs(er - br) + abs(eg - bg) + abs(eb - bb_c)
                if diff >= color_thresh * 3:
                    op[x, y] = (er, eg, eb, ea)
    return out


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("base_orig", help="Bare hero cutout in public/sprites/_orig/<hero>.png")
    parser.add_argument("edited_orig", help="AI-edited hero cutout PNG")
    parser.add_argument("race", choices=list(RACE_HEIGHTS.keys()))
    parser.add_argument("out_overlay", help="Destination overlay PNG path")
    parser.add_argument("--threshold", type=int, default=34)
    args = parser.parse_args()

    base_c, edit_c = map_pair(pathlib.Path(args.base_orig), pathlib.Path(args.edited_orig), args.race)
    overlay = extract_diff(base_c, edit_c, color_thresh=args.threshold)
    out_path = pathlib.Path(args.out_overlay)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    overlay.save(out_path, "PNG")
    print(f"Extracted overlay -> {out_path}")


if __name__ == "__main__":
    main()
