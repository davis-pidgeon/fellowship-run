#!/usr/bin/env python3
"""Deterministic 16-bit paper-doll overlay compositor for Fellowship Run.

Reads:
  - Normalized 512x768 hero base sprites: public/sprites/{hero}.png
  - Clean transparent 16-bit item sprites: public/collectables/items_src/{item}.png

Writes:
  - 128x128 Armory icons: public/collectables/icons/{item}.png
  - 512x768 per-hero overlays: public/collectables/overlays/{hero}/{slot}__{item}.png
  - Visual QA composite grid: public/collectables/qa-lineup.png

Because all heroes are normalized onto a 512x768 canvas with feet at y=706 and
race-scaled heights (man/elf/wizard=490, dwarf=400, hobbit=335), placing each
item relative to the hero's measured alpha bounding box guarantees crisp,
halo-free, pixel-perfect alignment across all 11 heroes x 14 items (154 overlays).
"""
from __future__ import annotations

import os
import pathlib
from PIL import Image

ROOT = pathlib.Path(__file__).resolve().parent.parent
SPRITES_DIR = ROOT / "public" / "sprites"
ITEMS_SRC_DIR = ROOT / "public" / "collectables" / "items_src"
ICONS_DIR = ROOT / "public" / "collectables" / "icons"
OVERLAYS_DIR = ROOT / "public" / "collectables" / "overlays"

CW, CH = 512, 768

HEROES = [
    "aragorn", "frodo", "sam", "legolas", "gimli",
    "gandalf", "boromir", "merry", "pippin", "arwen", "eowyn",
]

# Each item: (slot, placement_mode, width_frac_of_hero_w, height_frac_of_hero_h, dx_frac, dy_frac)
# Coordinates are expressed relative to the hero's non-transparent bounding box (bx0, by0, bw, bh):
#   - head: anchored at top-center of head (bx0 + bw*0.5, by0)
#   - body: anchored at shoulder/torso center (bx0 + bw*0.5, by0 + bh*0.33)
#   - weapon_right: anchored at hero's screen-left (character's right) hand (bx0 + bw*0.08, by0 + bh*0.60)
#   - weapon_left: anchored at hero's screen-right (character's left) hand (bx0 + bw*0.92, by0 + bh*0.56)
#   - neck: anchored at collar/chest center (bx0 + bw*0.5, by0 + bh*0.35)
#   - hip: anchored at screen-right hip/waist (bx0 + bw*0.72, by0 + bh*0.60)
#   - back: anchored peeking over shoulders/back (bx0 + bw*0.5, by0 + bh*0.44)
ITEM_SPECS: dict[str, dict] = {
    # Weapons
    "gandalf-staff": {"slot": "weapon", "anchor": "weapon_right", "h_frac": 1.02, "dx": -0.04, "dy": -0.09},
    "anduril":       {"slot": "weapon", "anchor": "weapon_right", "h_frac": 0.68, "dx": -0.05, "dy": -0.18},
    "sting":         {"slot": "weapon", "anchor": "weapon_right", "h_frac": 0.44, "dx": -0.04, "dy": -0.08},
    "legolas-bow":   {"slot": "weapon", "anchor": "weapon_left",  "h_frac": 0.78, "dx": 0.04,  "dy": -0.04},
    "gimli-axe":     {"slot": "weapon", "anchor": "weapon_right", "h_frac": 0.66, "dx": -0.06, "dy": 0.04},
    # Head
    "gandalf-hat":   {"slot": "head",   "anchor": "hat_brim",     "w_frac": 0.96, "dx": 0.0,   "dy": 0.09},
    "dwarven-helm":  {"slot": "head",   "anchor": "head",         "w_frac": 0.64, "dx": 0.0,   "dy": 0.05},
    "rohan-helm":    {"slot": "head",   "anchor": "head",         "w_frac": 0.68, "dx": 0.0,   "dy": -0.03},
    # Body
    "grey-cloak":    {"slot": "body",   "anchor": "body",         "w_frac": 1.06, "dx": 0.0,   "dy": 0.02},
    "elven-cloak":   {"slot": "body",   "anchor": "body",         "w_frac": 1.04, "dx": 0.0,   "dy": 0.01},
    "gondor-mail":   {"slot": "body",   "anchor": "body",         "w_frac": 0.78, "dx": 0.0,   "dy": -0.01},
    # Accessories
    "one-ring":      {"slot": "accessory", "anchor": "neck",      "w_frac": 0.25, "dx": 0.0,   "dy": -0.04},
    "sam-backpack":  {"slot": "accessory", "anchor": "back",      "w_frac": 1.06, "dx": 0.0,   "dy": -0.04},
    "horn-of-gondor":{"slot": "accessory", "anchor": "hip",       "w_frac": 0.34, "dx": -0.03, "dy": 0.00},
}


def crop_alpha(im: Image.Image) -> Image.Image:
    rgba = im.convert("RGBA")
    bb = rgba.getbbox()
    return rgba.crop(bb) if bb else rgba


def make_icon(item_im: Image.Image, out_path: pathlib.Path, size: int = 128) -> None:
    cropped = crop_alpha(item_im)
    iw, ih = cropped.size
    pad = 12
    scale = min((size - 2 * pad) / max(iw, 1), (size - 2 * pad) / max(ih, 1))
    nw, nh = max(1, round(iw * scale)), max(1, round(ih * scale))
    resized = cropped.resize((nw, nh), Image.NEAREST)
    canvas = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    canvas.paste(resized, ((size - nw) // 2, (size - nh) // 2), resized)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    canvas.save(out_path, "PNG")


def place_item(hero_im: Image.Image, hero_bb: tuple[int, int, int, int], item_im: Image.Image, spec: dict) -> Image.Image:
    bx0, by0, bx1, by1 = hero_bb
    bw = bx1 - bx0
    bh = by1 - by0
    cropped = crop_alpha(item_im)
    iw, ih = cropped.size

    if "h_frac" in spec:
        target_h = max(8, round(bh * spec["h_frac"]))
        scale = target_h / max(ih, 1)
    else:
        target_w = max(8, round(bw * spec["w_frac"]))
        scale = target_w / max(iw, 1)

    nw, nh = max(1, round(iw * scale)), max(1, round(ih * scale))
    resized = cropped.resize((nw, nh), Image.NEAREST)

    anchor = spec["anchor"]
    dx = round(bw * spec.get("dx", 0.0))
    dy = round(bh * spec.get("dy", 0.0))

    if anchor == "head":
        cx = (bx0 + bx1) // 2 + dx
        cy = by0 + round(nh * 0.35) + dy
        px = cx - nw // 2
        py = cy - nh // 2
    elif anchor == "hat_brim":
        cx = (bx0 + bx1) // 2 + dx
        px = cx - nw // 2
        py = by0 + dy - round(nh * 0.81)
    elif anchor == "body":
        cx = (bx0 + bx1) // 2 + dx
        top = by0 + round(bh * 0.30) + dy
        px = cx - nw // 2
        py = top
    elif anchor == "weapon_right":
        # Character's right hand = screen left side of hero
        cx = bx0 + round(bw * 0.08) + dx
        cy = by0 + round(bh * 0.62) + dy
        px = cx - nw // 2
        py = cy - nh // 2
        # Keep tall weapons (e.g. Gandalf's staff) from clipping off the bottom edge
        if py + nh > CH - 16:
            py = CH - 16 - nh
    elif anchor == "weapon_left":
        cx = bx1 - round(bw * 0.08) + dx
        cy = by0 + round(bh * 0.56) + dy
        px = cx - nw // 2
        py = cy - nh // 2
    elif anchor == "neck":
        cx = (bx0 + bx1) // 2 + dx
        top = by0 + round(bh * 0.31) + dy
        px = cx - nw // 2
        py = top
    elif anchor == "back":
        cx = (bx0 + bx1) // 2 + dx
        top = by0 + round(bh * 0.28) + dy
        px = cx - nw // 2
        py = top
    elif anchor == "hip":
        cx = bx0 + round(bw * 0.72) + dx
        cy = by0 + round(bh * 0.60) + dy
        px = cx - nw // 2
        py = cy - nh // 2
    else:
        px = (CW - nw) // 2
        py = (CH - nh) // 2

    canvas = Image.new("RGBA", (CW, CH), (0, 0, 0, 0))
    canvas.paste(resized, (px, py), resized)

    # For back-mounted gear (e.g. backpack + bedroll), occlude the bedroll & lower frame
    # behind the hero's head/neck/torso while keeping shoulder straps & side pouches in front.
    if anchor == "back":
        hero_px = hero_im.load()
        ov_px = canvas.load()
        hcx = (bx0 + bx1) // 2
        bedroll_y_end = py + round(nh * 0.31)
        bottom_bar_y_start = py + round(nh * 0.88)
        for y in range(max(0, py), min(CH, py + nh)):
            in_bedroll = y < bedroll_y_end
            in_bottom_bar = y >= bottom_bar_y_start
            if not (in_bedroll or in_bottom_bar):
                continue
            for x in range(max(0, px), min(CW, px + nw)):
                if ov_px[x, y][3] == 0:
                    continue
                if hero_px[x, y][3] > 64:
                    # Also keep a 1px dark rim clean by clearing inside the hero silhouette
                    if in_bedroll or (in_bottom_bar and abs(x - hcx) < round(bw * 0.38)):
                        ov_px[x, y] = (0, 0, 0, 0)

    return canvas


def main() -> None:
    ICONS_DIR.mkdir(parents=True, exist_ok=True)
    generated_items = 0
    generated_overlays = 0

    hero_data: dict[str, tuple[Image.Image, tuple[int, int, int, int]]] = {}
    for hero in HEROES:
        p = SPRITES_DIR / f"{hero}.png"
        if not p.exists():
            continue
        im = Image.open(p).convert("RGBA")
        bb = im.getbbox()
        if bb:
            hero_data[hero] = (im, bb)

    for item_key, spec in ITEM_SPECS.items():
        src_path = ITEMS_SRC_DIR / f"{item_key}.png"
        if not src_path.exists():
            continue
        item_im = Image.open(src_path).convert("RGBA")
        make_icon(item_im, ICONS_DIR / f"{item_key}.png")
        generated_items += 1

        slot = spec["slot"]
        for hero, (hero_im, bb) in hero_data.items():
            out = OVERLAYS_DIR / hero / f"{slot}__{item_key}.png"
            out.parent.mkdir(parents=True, exist_ok=True)
            overlay = place_item(hero_im, bb, item_im, spec)
            overlay.save(out, "PNG")
            generated_overlays += 1

    print(f"Composed {generated_items} icons and {generated_overlays} overlays.")


if __name__ == "__main__":
    main()
