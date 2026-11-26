#!/usr/bin/env python3
"""Remove solid white (#FFFFFF) background from pixel-art images via border flood-fill.

Preserves interior bright/white pixels (shirts, eyes, highlights, steel) because only
pixels connected to the outer border (plus any white enclosed gaps between legs/arms
when `--remove-enclosed-white` is set) are turned transparent.
"""
from __future__ import annotations

import argparse
from collections import deque
from PIL import Image


def is_bg_white(r: int, g: int, b: int, threshold: int) -> bool:
    return r >= threshold and g >= threshold and b >= threshold and max(r, g, b) - min(r, g, b) <= 22


def remove_white_bg(src_path: str, dst_path: str, threshold: int = 232, enclosed: bool = True) -> None:
    im = Image.open(src_path).convert("RGBA")
    w, h = im.size
    px = im.load()

    visited = [[False] * w for _ in range(h)]
    q: deque[tuple[int, int]] = deque()

    # Seed all border pixels that are near-white
    for x in range(w):
        for y in (0, h - 1):
            r, g, b, a = px[x, y]
            if a == 0 or is_bg_white(r, g, b, threshold):
                visited[y][x] = True
                q.append((x, y))
    for y in range(h):
        for x in (0, w - 1):
            if not visited[y][x]:
                r, g, b, a = px[x, y]
                if a == 0 or is_bg_white(r, g, b, threshold):
                    visited[y][x] = True
                    q.append((x, y))

    while q:
        x, y = q.popleft()
        px[x, y] = (0, 0, 0, 0)
        for nx, ny in ((x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1)):
            if 0 <= nx < w and 0 <= ny < h and not visited[ny][nx]:
                r, g, b, a = px[nx, ny]
                if a == 0 or is_bg_white(r, g, b, threshold):
                    visited[ny][nx] = True
                    q.append((nx, ny))

    # Also remove pure-white enclosed gaps (e.g. between arms and torso or between legs)
    # when surrounded by dark outline pixels and not small eye highlights (< 120px)
    if enclosed:
        enc_vis = [[False] * w for _ in range(h)]
        for y in range(1, h - 1):
            for x in range(1, w - 1):
                if visited[y][x] or enc_vis[y][x]:
                    continue
                r, g, b, a = px[x, y]
                if a > 0 and is_bg_white(r, g, b, 245):
                    comp: list[tuple[int, int]] = []
                    cq: deque[tuple[int, int]] = deque([(x, y)])
                    enc_vis[y][x] = True
                    dark_border = 0
                    total_border = 0
                    while cq:
                        cx, cy = cq.popleft()
                        comp.append((cx, cy))
                        for nx, ny in ((cx - 1, cy), (cx + 1, cy), (cx, cy - 1), (cx, cy + 1)):
                            if 0 <= nx < w and 0 <= ny < h:
                                if not visited[ny][nx] and not enc_vis[ny][nx]:
                                    nr, ng, nb, na = px[nx, ny]
                                    if na > 0 and is_bg_white(nr, ng, nb, 238):
                                        enc_vis[ny][nx] = True
                                        cq.append((nx, ny))
                                    elif na > 0:
                                        total_border += 1
                                        # Check 1-3px outward because 1px AA gray fringe sits between white and black outline
                                        is_dark = False
                                        for step in (1, 2, 3):
                                            sx = cx + (nx - cx) * step
                                            sy = cy + (ny - cy) * step
                                            if 0 <= sx < w and 0 <= sy < h:
                                                sr, sg, sb, sa = px[sx, sy]
                                                if sa > 0 and sr < 90 and sg < 90 and sb < 90:
                                                    is_dark = True
                                                    break
                                        if is_dark:
                                            dark_border += 1
                    # Gaps between arm-torso or legs are mostly pure white & enclosed by black outlines
                    if len(comp) >= 100 and total_border > 0 and (dark_border / total_border) >= 0.50:
                        for cx, cy in comp:
                            px[cx, cy] = (0, 0, 0, 0)

    # 1-pass soft white fringe trim on pixels immediately adjacent to transparent
    to_clear: list[tuple[int, int]] = []
    for y in range(1, h - 1):
        for x in range(1, w - 1):
            r, g, b, a = px[x, y]
            if a == 0:
                continue
            if r >= 205 and g >= 205 and b >= 205 and max(r, g, b) - min(r, g, b) <= 25:
                if any(px[nx, ny][3] == 0 for nx, ny in ((x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1))):
                    to_clear.append((x, y))
    for x, y in to_clear:
        px[x, y] = (0, 0, 0, 0)

    im.save(dst_path, "PNG")


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("src")
    parser.add_argument("dst")
    parser.add_argument("--threshold", type=int, default=232)
    parser.add_argument("--no-enclosed", action="store_true")
    args = parser.parse_args()
    remove_white_bg(args.src, args.dst, threshold=args.threshold, enclosed=not args.no_enclosed)


if __name__ == "__main__":
    main()
