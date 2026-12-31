#!/usr/bin/env python3
"""Generate docs/wearables-qa.md and composite PNG previews for wearables QA.

For every Fellowship hero (11) and every wearable item (18):
- Composites `public/sprites/{hero}.png` + `public/collectables/overlays/{hero}/{slot}__{item}.png`
  on a subtle dark-parchment checkerboard card into `docs/qa-previews/{hero}/{slot}__{item}.png`
  whenever the overlay exists.
- Composites each hero's signature default loadout into
  `docs/qa-previews/{hero}/default-loadout.png` when all default overlays exist, and
  each hero's full 4-piece Holiday loadout (`santa-coat` + `santa-hat` + `candy-cane` +
  `rudolph-nose`) into `docs/qa-previews/{hero}/holiday-loadout.png` when all 4 exist.
- Renders a combined per-hero QA strip `docs/qa-previews/{hero}/strip.png` when overlays exist.
- Writes `docs/wearables-qa.md` with every character's bare base, default loadout,
  holiday loadout, and full 18-item matrix.

Safe to run at any time — read-only with respect to sprites/overlays.
Run: python3 scripts/make-qa-md.py
"""
from __future__ import annotations

import json
import pathlib
from PIL import Image, ImageChops, ImageDraw

ROOT = pathlib.Path(__file__).resolve().parent.parent
SPRITES_DIR = ROOT / "public" / "sprites"
ICONS_DIR = ROOT / "public" / "collectables" / "icons"
OVERLAYS_DIR = ROOT / "public" / "collectables" / "overlays"
PREVIEWS_DIR = ROOT / "docs" / "qa-previews"
OUT_MD = ROOT / "docs" / "wearables-qa.md"
CROWN_MASKS_PATH = ROOT / "shared" / "crown-masks.json"
CROWN_MASKS = json.loads(CROWN_MASKS_PATH.read_text(encoding="utf-8")).get("head", {}) if CROWN_MASKS_PATH.exists() else {}

# Mirrors shared/characters.ts
CHARACTERS = [
    ("frodo", "Frodo (Hobbit)", "hobbit"),
    ("sam", "Sam (Hobbit)", "hobbit"),
    ("aragorn", "Aragorn (Ranger)", "man"),
    ("legolas", "Legolas (Elf)", "elf"),
    ("gimli", "Gimli (Dwarf)", "dwarf"),
    ("gandalf", "Gandalf (Wizard)", "wizard"),
    ("boromir", "Boromir (Warrior)", "man"),
    ("merry", "Merry (Hobbit)", "hobbit"),
    ("pippin", "Pippin (Hobbit)", "hobbit"),
    ("arwen", "Arwen (Elf)", "elf"),
    ("eowyn", "Éowyn (Shieldmaiden)", "man"),
]

# Mirrors shared/collectables.ts DEFAULT_LOADOUTS
DEFAULT_LOADOUTS: dict[str, dict[str, str]] = {
    "frodo": {"weapon": "sting", "body": "elven-cloak", "accessory": "one-ring"},
    "sam": {"body": "elven-cloak", "accessory": "sam-backpack"},
    "aragorn": {"weapon": "anduril", "body": "gondor-mail"},
    "legolas": {"weapon": "legolas-bow", "body": "elven-cloak"},
    "gimli": {"weapon": "gimli-axe", "head": "dwarven-helm"},
    "gandalf": {"weapon": "gandalf-staff", "head": "gandalf-hat", "body": "grey-cloak"},
    "boromir": {"body": "gondor-mail", "accessory": "horn-of-gondor"},
    "merry": {"body": "elven-cloak"},
    "pippin": {"body": "elven-cloak"},
    "arwen": {"body": "elven-cloak"},
    "eowyn": {"head": "rohan-helm"},
}

# Mirrors shared/collectables.ts ITEM_COLLECTABLES (z-order: body, head, weapon, accessory)
ITEMS = [
    ("gandalf-staff", "Gandalf's Staff", "weapon"),
    ("anduril", "Andúril", "weapon"),
    ("sting", "Sting", "weapon"),
    ("legolas-bow", "Elven Bow", "weapon"),
    ("gimli-axe", "Dwarven Axe", "weapon"),
    ("candy-cane", "Candy Cane", "weapon"),
    ("gandalf-hat", "Grey Wizard Hat", "head"),
    ("dwarven-helm", "Dwarven Helm", "head"),
    ("rohan-helm", "Rohan Helm", "head"),
    ("santa-hat", "Santa's Hat", "head"),
    ("grey-cloak", "Grey Wizard Cloak", "body"),
    ("elven-cloak", "Lórien Elven Cloak", "body"),
    ("gondor-mail", "Gondor Mail", "body"),
    ("santa-coat", "Santa's Coat", "body"),
    ("one-ring", "The One Ring", "accessory"),
    ("sam-backpack", "Sam's Pack", "accessory"),
    ("horn-of-gondor", "Horn of Gondor", "accessory"),
    ("rudolph-nose", "Rudolph's Red Nose", "accessory"),
]

Z_ORDER = ["body", "head", "weapon", "accessory"]
UNIVERSAL_BODY_ITEMS = {"elven-cloak", "gondor-mail", "grey-cloak"}
UNIVERSAL_HEAD_ITEMS = {"gandalf-hat", "dwarven-helm", "rohan-helm"}
UNIVERSAL_ACCESSORY_ITEMS = {"one-ring", "sam-backpack", "horn-of-gondor"}
UNIVERSAL_WEAPON_P1_ITEMS = {"sting", "anduril", "legolas-bow"}
HOLIDAY_ITEMS = {"rudolph-nose", "santa-hat", "santa-coat", "candy-cane"}
HOLIDAY_LOADOUT = {
    "body": "santa-coat",
    "head": "santa-hat",
    "weapon": "candy-cane",
    "accessory": "rudolph-nose",
}
PREVIEW_SIZE = (192, 288)


def make_checkerboard(width: int, height: int, cell: int = 12) -> Image.Image:
    bg = Image.new("RGBA", (width, height), (42, 36, 28, 255))
    draw = ImageDraw.Draw(bg)
    for y in range(0, height, cell):
        for x in range(0, width, cell):
            if ((x // cell) + (y // cell)) % 2 == 0:
                draw.rectangle([x, y, x + cell - 1, y + cell - 1], fill=(56, 48, 38, 255))
    return bg


def composite_layers(
    base_path: pathlib.Path,
    overlay_paths: list[pathlib.Path],
    hero_key: str | None = None,
    head_item: str | None = None,
) -> Image.Image:
    base = Image.open(base_path).convert("RGBA")
    if hero_key and head_item:
        poly = CROWN_MASKS.get(head_item, {}).get(hero_key)
        if poly:
            mask = Image.new("L", base.size, 0)
            ImageDraw.Draw(mask).polygon([tuple(pt) for pt in poly], fill=255)
            r, g, b, a = base.split()
            base.putalpha(ImageChops.darker(a, mask))
    canvas = Image.new("RGBA", base.size, (0, 0, 0, 0))
    canvas.alpha_composite(base)
    for ov_path in overlay_paths:
        ov = Image.open(ov_path).convert("RGBA")
        if ov.size != base.size:
            ov = ov.resize(base.size, Image.NEAREST)
        canvas.alpha_composite(ov)
    thumb = canvas.resize(PREVIEW_SIZE, Image.NEAREST)
    framed = make_checkerboard(*PREVIEW_SIZE)
    framed.alpha_composite(thumb)
    return framed


def render_hero_strip(cards: list[tuple[str, Image.Image]]) -> Image.Image:
    pad = 10
    label_h = 24
    cols = min(len(cards), 8)
    rows = (len(cards) + cols - 1) // cols
    cell_w, cell_h = PREVIEW_SIZE[0], PREVIEW_SIZE[1] + label_h
    sheet = Image.new("RGBA", (pad + cols * (cell_w + pad), pad + rows * (cell_h + pad)), (27, 22, 16, 255))
    draw = ImageDraw.Draw(sheet)
    for idx, (label, img) in enumerate(cards):
        r, c = divmod(idx, cols)
        x = pad + c * (cell_w + pad)
        y = pad + r * (cell_h + pad)
        sheet.alpha_composite(img, (x, y))
        draw.text((x + 4, y + PREVIEW_SIZE[1] + 5), label[:26], fill=(232, 220, 192, 255))
    return sheet


def main() -> None:
    PREVIEWS_DIR.mkdir(parents=True, exist_ok=True)

    icon_count = sum(1 for key, _, _ in ITEMS if (ICONS_DIR / f"{key}.png").exists())
    base_count = sum(1 for key, _, _ in CHARACTERS if (SPRITES_DIR / f"{key}.png").exists())

    total_combos = len(CHARACTERS) * len(ITEMS)
    total_signature = sum(len(DEFAULT_LOADOUTS.get(k, {})) for k, _, _ in CHARACTERS)
    total_pidg12 = sum(
        1
        for k, _, _ in CHARACTERS
        for item_key in UNIVERSAL_BODY_ITEMS
        if DEFAULT_LOADOUTS.get(k, {}).get("body") != item_key
    )
    total_body = len(CHARACTERS) * len(UNIVERSAL_BODY_ITEMS)
    total_pidg13 = sum(
        1
        for k, _, _ in CHARACTERS
        for item_key in UNIVERSAL_HEAD_ITEMS
        if DEFAULT_LOADOUTS.get(k, {}).get("head") != item_key
    )
    total_head = len(CHARACTERS) * len(UNIVERSAL_HEAD_ITEMS)
    total_pidg14 = sum(
        1
        for k, _, _ in CHARACTERS
        for item_key in UNIVERSAL_ACCESSORY_ITEMS
        if DEFAULT_LOADOUTS.get(k, {}).get("accessory") != item_key
    )
    total_accessory = len(CHARACTERS) * len(UNIVERSAL_ACCESSORY_ITEMS)
    total_pidg15 = sum(
        1
        for k, _, _ in CHARACTERS
        for item_key in UNIVERSAL_WEAPON_P1_ITEMS
        if DEFAULT_LOADOUTS.get(k, {}).get("weapon") != item_key
    )
    total_weapon_p1 = len(CHARACTERS) * len(UNIVERSAL_WEAPON_P1_ITEMS)
    total_holiday = len(CHARACTERS) * len(HOLIDAY_ITEMS)
    total_deferred = total_combos - total_signature - total_pidg12 - total_pidg13 - total_pidg14 - total_pidg15 - total_holiday
    ready_signature = 0
    ready_pidg12 = 0
    ready_body = 0
    ready_pidg13 = 0
    ready_head = 0
    ready_pidg14 = 0
    ready_accessory = 0
    ready_pidg15 = 0
    ready_weapon_p1 = 0
    ready_holiday = 0
    ready_deferred = 0

    hero_sections: list[str] = []
    toc_rows: list[str] = []

    for hero_key, hero_name, race in CHARACTERS:
        base_path = SPRITES_DIR / f"{hero_key}.png"
        hero_prev_dir = PREVIEWS_DIR / hero_key
        defaults = DEFAULT_LOADOUTS.get(hero_key, {})
        default_labels = ", ".join(f"`{slot}: {item}`" for slot, item in defaults.items()) or "_None_"

        hero_sig_ready = 0
        hero_ready = 0
        strip_cards: list[tuple[str, Image.Image]] = []
        if base_path.exists():
            strip_cards.append(("bare-base", composite_layers(base_path, [])))

        # Default loadout composite if all default overlays exist
        default_ov_paths: list[pathlib.Path] = []
        for slot in Z_ORDER:
            item_key = defaults.get(slot)
            if item_key:
                ov_path = OVERLAYS_DIR / hero_key / f"{slot}__{item_key}.png"
                if ov_path.exists():
                    default_ov_paths.append(ov_path)

        default_preview_md = "⏳ Pending `gs4` (waiting on image-gen quota reset)"
        if defaults and len(default_ov_paths) == len(defaults) and base_path.exists():
            hero_prev_dir.mkdir(parents=True, exist_ok=True)
            def_img = composite_layers(base_path, default_ov_paths)
            def_out = hero_prev_dir / "default-loadout.png"
            def_img.save(def_out, "PNG")
            strip_cards.append(("default-loadout", def_img))
            default_preview_md = f"![{hero_key} default loadout](qa-previews/{hero_key}/default-loadout.png)"

        holiday_ov_paths: list[pathlib.Path] = []
        for slot in Z_ORDER:
            item_key = HOLIDAY_LOADOUT.get(slot)
            if item_key:
                ov_path = OVERLAYS_DIR / hero_key / f"{slot}__{item_key}.png"
                if ov_path.exists():
                    holiday_ov_paths.append(ov_path)

        holiday_preview_md = "⏳ Pending `PIDG-27`"
        if len(holiday_ov_paths) == len(HOLIDAY_LOADOUT) and base_path.exists():
            hero_prev_dir.mkdir(parents=True, exist_ok=True)
            hol_img = composite_layers(base_path, holiday_ov_paths)
            hol_out = hero_prev_dir / "holiday-loadout.png"
            hol_img.save(hol_out, "PNG")
            strip_cards.append(("holiday-loadout", hol_img))
            holiday_preview_md = f"![{hero_key} holiday loadout](qa-previews/{hero_key}/holiday-loadout.png)"

        item_rows: list[str] = []
        for item_key, item_name, slot in ITEMS:
            icon_path = ICONS_DIR / f"{item_key}.png"
            icon_cell = (
                f"![{item_key}](../public/collectables/icons/{item_key}.png)"
                if icon_path.exists()
                else f"⏳ Pending (`gs3`)"
            )
            is_default = defaults.get(slot) == item_key
            is_pidg12 = (not is_default) and (item_key in UNIVERSAL_BODY_ITEMS)
            is_pidg13 = (not is_default) and (item_key in UNIVERSAL_HEAD_ITEMS)
            is_pidg14 = (not is_default) and (item_key in UNIVERSAL_ACCESSORY_ITEMS)
            is_pidg15 = (not is_default) and (item_key in UNIVERSAL_WEAPON_P1_ITEMS)
            is_holiday = item_key in HOLIDAY_ITEMS
            if is_default:
                role_cell = "⭐ **Signature**"
            elif is_pidg12:
                role_cell = "🧥 **Universal (`PIDG-12`)**"
            elif is_pidg13:
                role_cell = "🪖 **Universal (`PIDG-13`)**"
            elif is_pidg14:
                role_cell = "💍 **Universal (`PIDG-14`)**"
            elif is_pidg15:
                role_cell = "⚔️ **Universal (`PIDG-15`)**"
            elif is_holiday:
                role_cell = "🎄 **Holiday (`PIDG-27`)**"
            else:
                role_cell = "Deferred (`PIDG-16`)"

            ov_path = OVERLAYS_DIR / hero_key / f"{slot}__{item_key}.png"
            if ov_path.exists() and base_path.exists():
                hero_prev_dir.mkdir(parents=True, exist_ok=True)
                prev_img = composite_layers(base_path, [ov_path], hero_key=hero_key, head_item=item_key if slot == "head" else None)
                prev_out = hero_prev_dir / f"{slot}__{item_key}.png"
                prev_img.save(prev_out, "PNG")
                strip_cards.append((item_key, prev_img))
                preview_cell = f"![{hero_key} + {item_key}](qa-previews/{hero_key}/{slot}__{item_key}.png)"
                status_cell = "✅ Ready"
                if slot == "body" and item_key in UNIVERSAL_BODY_ITEMS:
                    ready_body += 1
                if slot == "head" and item_key in UNIVERSAL_HEAD_ITEMS:
                    ready_head += 1
                if slot == "accessory" and item_key in UNIVERSAL_ACCESSORY_ITEMS:
                    ready_accessory += 1
                if slot == "weapon" and item_key in UNIVERSAL_WEAPON_P1_ITEMS:
                    ready_weapon_p1 += 1
                if is_default:
                    ready_signature += 1
                    hero_sig_ready += 1
                elif is_pidg12:
                    ready_pidg12 += 1
                elif is_pidg13:
                    ready_pidg13 += 1
                elif is_pidg14:
                    ready_pidg14 += 1
                elif is_pidg15:
                    ready_pidg15 += 1
                elif is_holiday:
                    ready_holiday += 1
                else:
                    ready_deferred += 1
                hero_ready += 1
            else:
                if is_default:
                    preview_cell = "_Overlay not generated yet (`gs4`)_"
                    status_cell = "⏳ Pending `gs4`"
                elif is_pidg12:
                    preview_cell = "_Pending `PIDG-12` batch_"
                    status_cell = "⏳ Pending `PIDG-12`"
                elif is_pidg13:
                    preview_cell = "_Pending `PIDG-13` batch_"
                    status_cell = "⏳ Pending `PIDG-13`"
                elif is_pidg14:
                    preview_cell = "_Pending `PIDG-14` batch_"
                    status_cell = "⏳ Pending `PIDG-14`"
                elif is_pidg15:
                    preview_cell = "_Pending `PIDG-15` batch_"
                    status_cell = "⏳ Pending `PIDG-15`"
                elif is_holiday:
                    preview_cell = "_Pending `PIDG-27` batch_"
                    status_cell = "⏳ Pending `PIDG-27`"
                else:
                    preview_cell = "_Deferred to `PIDG-16`_"
                    status_cell = "🗓️ Weekly follow-up"

            item_rows.append(
                f"| `{slot}` | **{item_name}** (`{item_key}`) | {role_cell} | {icon_cell} | {preview_cell} | {status_cell} |"
            )

        strip_md = ""
        if len(strip_cards) > 1:
            hero_prev_dir.mkdir(parents=True, exist_ok=True)
            strip_out = hero_prev_dir / "strip.png"
            render_hero_strip(strip_cards).save(strip_out, "PNG")
            strip_md = f"\n**Full Hero QA Strip:**\n\n![{hero_name} QA Strip](qa-previews/{hero_key}/strip.png)\n"

        anchor = hero_key
        toc_rows.append(
            f"| [{hero_name}](#{anchor}) | `{race}` | {default_labels} | {hero_sig_ready}/{len(defaults)} | {hero_ready}/{len(ITEMS)} |"
        )

        base_img_md = (
            f"![{hero_name} bare base](../public/sprites/{hero_key}.png)"
            if base_path.exists()
            else "_Missing base sprite_"
        )

        hero_sections.append(
            f"""<a id="{anchor}"></a>
## {hero_name}

- **Race:** `{race}`
- **Default Loadout:** {default_labels}
- **Signature Overlays Ready:** `{hero_sig_ready}/{len(defaults)}` *(Total: `{hero_ready}/{len(ITEMS)}`)*

| Bare Base Sprite | Signature Default Loadout | Holiday Loadout (`PIDG-27`) |
| :---: | :---: | :---: |
| {base_img_md} | {default_preview_md} | {holiday_preview_md} |
{strip_md}
| Slot | Item | Loadout Tier | Armory Icon | Equipped Preview | Status |
| :--- | :--- | :--- | :---: | :---: | :--- |
{chr(10).join(item_rows)}
"""
        )

    icon_note = "" if icon_count == len(ITEMS) else f" *({len(ITEMS) - icon_count} remaining)*"

    md = f"""# Wearables Quality Check — Characters × Items Matrix

> Auto-generated by `scripts/make-qa-md.py`. Re-run `python3 scripts/make-qa-md.py` after each overlay batch to refresh composite previews.

## Current Asset Progress
- **Golden-Standard Bare Hero Bases (`gs1` + `gs2`):** `{base_count}/{len(CHARACTERS)}` complete
- **Armory Icons (`gs3`):** `{icon_count}/{len(ITEMS)}` complete{icon_note}
- **Signature Overlays (`PIDG-5`):** `{ready_signature}/{total_signature}` complete
- **Universal Body Overlays (`PIDG-12` new):** `{ready_pidg12}/{total_pidg12}` complete *(Total Body Slot: `{ready_body}/{total_body}`)*
- **Universal Head Overlays (`PIDG-13` new):** `{ready_pidg13}/{total_pidg13}` complete *(Total Base Head Slot: `{ready_head}/{total_head}`)*
- **Universal Accessory Overlays (`PIDG-14` new):** `{ready_pidg14}/{total_pidg14}` complete *(Total Base Accessory Slot: `{ready_accessory}/{total_accessory}`)*
- **Universal Weapon Part 1 Overlays (`PIDG-15` new):** `{ready_pidg15}/{total_pidg15}` complete *(Total Blades & Bow: `{ready_weapon_p1}/{total_weapon_p1}`)*
- **Holiday Overlays (`PIDG-27`):** `{ready_holiday}/{total_holiday}` complete
- **Deferred Cross-Character Overlays (`PIDG-16`):** `{ready_deferred}/{total_deferred}` complete

## Hero Summary
| Character | Race | Signature Default Loadout | Signature Ready | Total Ready |
| :--- | :--- | :--- | :---: | :---: |
{chr(10).join(toc_rows)}

---

{chr(10).join(hero_sections)}"""

    OUT_MD.parent.mkdir(parents=True, exist_ok=True)
    OUT_MD.write_text(md, encoding="utf-8")
    print(f"Wrote {OUT_MD} ({base_count}/{len(CHARACTERS)} bases, {icon_count}/{len(ITEMS)} icons, {ready_signature}/{total_signature} signature, {ready_pidg12}/{total_pidg12} PIDG-12, {ready_body}/{total_body} total body, {ready_pidg13}/{total_pidg13} PIDG-13, {ready_head}/{total_head} total base head, {ready_pidg14}/{total_pidg14} PIDG-14, {ready_accessory}/{total_accessory} total base accessory, {ready_pidg15}/{total_pidg15} PIDG-15, {ready_weapon_p1}/{total_weapon_p1} total weapon p1, {ready_holiday}/{total_holiday} PIDG-27 holiday, {ready_deferred}/{total_deferred} deferred)")


if __name__ == "__main__":
    main()
