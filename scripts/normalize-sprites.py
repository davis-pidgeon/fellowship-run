#!/usr/bin/env python3
"""Normalize character sprites to a consistent frame with race-based sizing.

AI-generated sprites arrive inconsistently framed: some carry a large soft glow
baked into the PNG, and each character's feet sit at a different height. This
strips the glow, then re-frames every sprite on a uniform 512x768 (2:3) canvas.

On-screen SIZE is set by the character's RACE (men/elves/wizards largest, dwarves
smaller, hobbits smallest) — the character is scaled so its height in the canvas
equals RACE_HEIGHTS[race]. POSITIONING is identical for every character (feet on a
common baseline, horizontally centered), so different-sized races still line up
wherever sprites are shown (map, settings, player card, cluster picker).

Race per character is read from shared/characters.ts (single source of truth), so
adding a future character is: give it a race there, drop its PNG in public/sprites,
and re-run this script. Originals are backed up once to public/sprites/_orig/ and
are the source each run, so re-running is safe. Requires Pillow.
"""
from PIL import Image
import os, re, shutil

HERE = os.path.dirname(__file__)
SPR = os.path.join(HERE, "..", "public", "sprites")
CHARS_TS = os.path.join(HERE, "..", "shared", "characters.ts")

CW, CH = 512, 768            # canvas (2:3, matches CHAR_W/CHAR_H in MapView)
FEET = int(CH * 0.92)        # shared feet baseline (=> FOOT_FRAC 0.08 in MapView)
MAXW = 470                   # safety cap so an unusually wide character can't clip
GLOW_CUT = 130               # alpha below this is treated as baked glow and removed

# On-screen character height in canvas px, by race. "man" is the reference size.
RACE_HEIGHTS = {
    "man": 490,
    "elf": 490,
    "wizard": 490,
    "dwarf": 400,
    "hobbit": 335,
}

def load_races():
    """Parse `key: "x", ... race: "y"` pairs out of shared/characters.ts."""
    txt = open(CHARS_TS).read()
    return {m.group(1): m.group(2)
            for m in re.finditer(r'key:\s*"(\w+)"[^}]*?race:\s*"(\w+)"', txt)}

def main():
    races = load_races()
    os.makedirs(os.path.join(SPR, "_orig"), exist_ok=True)
    for f in sorted(os.listdir(SPR)):
        if not f.endswith(".png"):
            continue
        key = f[:-4]
        target_h = RACE_HEIGHTS.get(races.get(key, "man"), RACE_HEIGHTS["man"])
        p = os.path.join(SPR, f); orig = os.path.join(SPR, "_orig", f)
        if not os.path.exists(orig):
            shutil.copy2(p, orig)
        im = Image.open(orig).convert("RGBA")
        r, g, b, a = im.split()
        im.putalpha(a.point(lambda v: v if v >= GLOW_CUT else 0))  # strip baked glow
        bb = im.getbbox()
        if not bb:
            continue
        ch = im.crop(bb); cw2, ch2 = ch.size
        s = min(target_h / ch2, MAXW / cw2)                        # scale to race height
        nw, nh = max(1, round(cw2 * s)), max(1, round(ch2 * s))
        ch = ch.resize((nw, nh), Image.LANCZOS)
        canvas = Image.new("RGBA", (CW, CH), (0, 0, 0, 0))
        canvas.paste(ch, ((CW - nw) // 2, FEET - nh), ch)          # centered, feet on baseline
        canvas.save(p)
        print(f"{key:9s} race={races.get(key,'?'):7s} -> {nw}x{nh}")

if __name__ == "__main__":
    main()
