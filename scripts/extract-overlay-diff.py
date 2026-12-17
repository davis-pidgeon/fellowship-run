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
from collections import deque
from PIL import Image, ImageChops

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


def _align_edit_to_base(
    base_canvas: Image.Image,
    edit_im: Image.Image,
    anchor: str,
    s_init: float | None = None,
) -> Image.Image:
    """Align AI-edited cutout onto the 512x768 normalized base_canvas using invariant anchors."""
    bb = base_canvas.getbbox()
    eb = edit_im.getbbox()
    if not bb or not eb:
        raise ValueError("Cannot align empty base or edit image")

    bh = bb[3] - bb[1]
    eh = eb[3] - eb[1]

    if anchor == "head":
        # Head edits keep lower body/legs/feet invariant while hat/helm rises above head.
        low_box = (bb[0], bb[1] + int(bh * 0.60), bb[2], bb[3])
        anchor_boxes = [low_box]
        b_low_bb = base_canvas.crop(low_box).getbbox()
        b_low_w = (b_low_bb[2] - b_low_bb[0]) if b_low_bb else (bb[2] - bb[0])
        b_cx = (bb[0] + (b_low_bb[0] + b_low_bb[2]) / 2) if b_low_bb else (bb[0] + bb[2]) / 2
        est_s = s_init if s_init and s_init > 0 else (bh / eh)
        e_low_h = max(1, round((bh * 0.40) / est_s))
        e_low_bb = edit_im.crop((0, max(0, eb[3] - e_low_h), edit_im.width, eb[3])).getbbox()
        s0 = (b_low_w / (e_low_bb[2] - e_low_bb[0])) if e_low_bb and (e_low_bb[2] > e_low_bb[0]) else est_s
        si_range = range(-10, 11)
        d_lim = 3
    else:
        # Body/weapon/accessory edits keep top-of-head and bottom-of-feet invariant.
        s0 = bh / eh
        anchor_boxes = [
            (bb[0], bb[1], bb[2], bb[1] + int(bh * 0.25)),
            (bb[0], bb[3] - int(bh * 0.10), bb[2], bb[3]),
        ]
        b_ref = base_canvas.crop((bb[0], bb[1], bb[2], bb[1] + int(bh * 0.25))).getbbox()
        b_cx = (bb[0] + (b_ref[0] + b_ref[2]) / 2) if b_ref else (bb[0] + bb[2]) / 2
        si_range = range(-5, 6)
        d_lim = 2

    b_crops = [base_canvas.crop(box) for box in anchor_boxes]

    best_err = float("inf")
    best_canvas: Image.Image | None = None

    for si in si_range:
        sy = s0 * (1.0 + si * 0.0025)
        rw, rh = max(1, round(edit_im.width * sy)), max(1, round(edit_im.height * sy))
        sc = edit_im.resize((rw, rh), Image.NEAREST)
        sb = sc.getbbox()
        if not sb:
            continue
        sh = sb[3] - sb[1]
        if anchor == "head":
            sc_low_top = max(sb[1], sb[3] - int(bh * 0.40))
            s_ref = sc.crop((sb[0], sc_low_top, sb[2], sb[3])).getbbox()
        else:
            s_ref = sc.crop((sb[0], sb[1], sb[2], sb[1] + int(sh * 0.25))).getbbox()
        s_cx = (sb[0] + (s_ref[0] + s_ref[2]) / 2) if s_ref else (sb[0] + sb[2]) / 2
        dx0 = round(b_cx - s_cx)
        dy0 = bb[3] - sb[3]

        for dx in range(dx0 - d_lim, dx0 + d_lim + 1):
            for dy in range(dy0 - d_lim, dy0 + d_lim + 1):
                c = Image.new("RGBA", (CW, CH), (0, 0, 0, 0))
                c.paste(sc, (dx, dy), sc)
                err = sum(sum(ImageChops.difference(bc, c.crop(box)).tobytes()) for box, bc in zip(anchor_boxes, b_crops))
                if err < best_err:
                    best_err = err
                    best_canvas = c

    assert best_canvas is not None
    return best_canvas


def map_pair(
    base_path: pathlib.Path,
    edit_path: pathlib.Path,
    race: str,
    align: bool = True,
    anchor: str = "body",
) -> tuple[Image.Image, Image.Image]:
    base_im = strip_glow(Image.open(base_path))
    edit_im = strip_glow(Image.open(edit_path))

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

    base_canvas = Image.new("RGBA", (CW, CH), (0, 0, 0, 0))
    base_canvas.paste(base_scaled, (dx, dy), base_scaled)

    if align:
        edit_canvas = _align_edit_to_base(
            base_canvas,
            edit_im,
            anchor=anchor,
            s_init=scale * (base_im.width / edit_im.width),
        )
    else:
        if edit_im.size != base_im.size:
            edit_im = edit_im.resize(base_im.size, Image.NEAREST)
        edit_scaled = edit_im.resize((rw, rh), Image.NEAREST)
        edit_canvas = Image.new("RGBA", (CW, CH), (0, 0, 0, 0))
        edit_canvas.paste(edit_scaled, (dx, dy), edit_scaled)

    return base_canvas, edit_canvas


def _is_bg_white(r: int, g: int, b: int, a: int) -> bool:
    return a >= GLOW_CUT and r >= 238 and g >= 238 and b >= 238 and max(r, g, b) - min(r, g, b) <= 22


def _strip_enclosed_bg_outside_base(base_canvas: Image.Image, edit_canvas: Image.Image) -> None:
    """Remove enclosed white background gaps outside the bare silhouette (e.g. between cloak & boots)
    without ever touching bright chest emblems (like Gondor's White Tree) inside the hero torso."""
    bp = base_canvas.load()
    ep = edit_canvas.load()
    vis = [[False] * CW for _ in range(CH)]

    for y in range(1, CH - 1):
        for x in range(1, CW - 1):
            if vis[y][x] or bp[x, y][3] >= GLOW_CUT:
                continue
            r, g, b, a = ep[x, y]
            if not _is_bg_white(r, g, b, a):
                continue

            comp: list[tuple[int, int]] = []
            q: deque[tuple[int, int]] = deque([(x, y)])
            vis[y][x] = True
            dark_border = 0
            total_border = 0
            while q:
                cx, cy = q.popleft()
                comp.append((cx, cy))
                for nx, ny in ((cx - 1, cy), (cx + 1, cy), (cx, cy - 1), (cx, cy + 1)):
                    if 0 <= nx < CW and 0 <= ny < CH:
                        nr, ng, nb, na = ep[nx, ny]
                        if not vis[ny][nx] and bp[nx, ny][3] < GLOW_CUT and _is_bg_white(nr, ng, nb, na):
                            vis[ny][nx] = True
                            q.append((nx, ny))
                        elif na >= GLOW_CUT and not _is_bg_white(nr, ng, nb, na):
                            total_border += 1
                            is_dark = False
                            for step in (1, 2, 3):
                                sx = cx + (nx - cx) * step
                                sy = cy + (ny - cy) * step
                                if 0 <= sx < CW and 0 <= sy < CH:
                                    sr, sg, sb, sa = ep[sx, sy]
                                    if sa >= GLOW_CUT and sr < 100 and sg < 100 and sb < 100:
                                        is_dark = True
                                        break
                            if is_dark:
                                dark_border += 1

            if len(comp) >= 20 and total_border > 0 and (dark_border / total_border) >= 0.45:
                cleared_set = set(comp)
                for cx, cy in comp:
                    ep[cx, cy] = (0, 0, 0, 0)
                # Trim 1px near-white AA fringe directly bordering the cleared pocket (outside bare base)
                fringe: list[tuple[int, int]] = []
                for cx, cy in comp:
                    for nx, ny in ((cx - 1, cy), (cx + 1, cy), (cx, cy - 1), (cx, cy + 1)):
                        if 0 <= nx < CW and 0 <= ny < CH and (nx, ny) not in cleared_set and bp[nx, ny][3] < GLOW_CUT:
                            fr, fg, fb, fa = ep[nx, ny]
                            if fa >= GLOW_CUT and fr >= 205 and fg >= 205 and fb >= 205 and max(fr, fg, fb) - min(fr, fg, fb) <= 25:
                                fringe.append((nx, ny))
                for fx, fy in fringe:
                    ep[fx, fy] = (0, 0, 0, 0)


def extract_diff(
    base_canvas: Image.Image,
    edit_canvas: Image.Image,
    color_thresh: int = 18,
    min_component: int = 95,
    morph_clean: bool = True,
) -> Image.Image:
    _strip_enclosed_bg_outside_base(base_canvas, edit_canvas)
    bp = base_canvas.load()
    ep = edit_canvas.load()

    out_mask = [[False] * CW for _ in range(CH)]
    in_mask = [[False] * CW for _ in range(CH)]
    min_sum = color_thresh * 3
    min_max_ch = max(18, color_thresh + 4)

    for y in range(CH):
        for x in range(CW):
            er, eg, eb, ea = ep[x, y]
            if ea < GLOW_CUT:
                continue
            br, bg, bb_c, ba = bp[x, y]
            if ba < GLOW_CUT:
                out_mask[y][x] = True
            else:
                dr, dg, db = abs(er - br), abs(eg - bg), abs(eb - bb_c)
                if (dr + dg + db) >= min_sum or max(dr, dg, db) >= min_max_ch:
                    in_mask[y][x] = True

    if morph_clean:
        comb = [[out_mask[y][x] or in_mask[y][x] for x in range(CW)] for y in range(CH)]
        eroded = [[False] * CW for _ in range(CH)]
        for y in range(1, CH - 1):
            for x in range(1, CW - 1):
                if comb[y][x] and comb[y - 1][x] and comb[y + 1][x] and comb[y][x - 1] and comb[y][x + 1]:
                    eroded[y][x] = True
        opened = [[False] * CW for _ in range(CH)]
        for y in range(1, CH - 1):
            for x in range(1, CW - 1):
                if eroded[y][x] or eroded[y - 1][x] or eroded[y + 1][x] or eroded[y][x - 1] or eroded[y][x + 1]:
                    if comb[y][x]:
                        opened[y][x] = True
        final_mask = [[out_mask[y][x] or opened[y][x] for x in range(CW)] for y in range(CH)]
    else:
        final_mask = [[out_mask[y][x] or in_mask[y][x] for x in range(CW)] for y in range(CH)]

    vis = [[False] * CW for _ in range(CH)]
    out = Image.new("RGBA", (CW, CH), (0, 0, 0, 0))
    op = out.load()
    for y in range(CH):
        for x in range(CW):
            if final_mask[y][x] and not vis[y][x]:
                comp: list[tuple[int, int]] = []
                q: deque[tuple[int, int]] = deque([(x, y)])
                vis[y][x] = True
                while q:
                    cx, cy = q.popleft()
                    comp.append((cx, cy))
                    for nx, ny in ((cx - 1, cy), (cx + 1, cy), (cx, cy - 1), (cx, cy + 1)):
                        if 0 <= nx < CW and 0 <= ny < CH and final_mask[ny][nx] and not vis[ny][nx]:
                            vis[ny][nx] = True
                            q.append((nx, ny))
                if len(comp) >= min_component:
                    for cx, cy in comp:
                        op[cx, cy] = ep[cx, cy]
    return out


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("base_orig", help="Bare hero cutout in public/sprites/_orig/<hero>.png")
    parser.add_argument("edited_orig", help="AI-edited hero cutout PNG")
    parser.add_argument("race", choices=list(RACE_HEIGHTS.keys()))
    parser.add_argument("out_overlay", help="Destination overlay PNG path")
    parser.add_argument("--threshold", type=int, default=18)
    parser.add_argument("--min-component", type=int, default=95)
    parser.add_argument("--no-align", action="store_true")
    parser.add_argument("--no-morph", action="store_true")
    parser.add_argument("--anchor", choices=["auto", "body", "head"], default="auto")
    args = parser.parse_args()

    out_path = pathlib.Path(args.out_overlay)
    anchor = ("head" if out_path.name.startswith("head__") else "body") if args.anchor == "auto" else args.anchor
    base_c, edit_c = map_pair(
        pathlib.Path(args.base_orig),
        pathlib.Path(args.edited_orig),
        args.race,
        align=not args.no_align,
        anchor=anchor,
    )
    overlay = extract_diff(
        base_c,
        edit_c,
        color_thresh=args.threshold,
        min_component=args.min_component,
        morph_clean=not args.no_morph,
    )
    out_path.parent.mkdir(parents=True, exist_ok=True)
    overlay.save(out_path, "PNG")
    print(f"Extracted overlay -> {out_path}")


if __name__ == "__main__":
    main()
