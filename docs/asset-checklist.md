# Asset checklist — global-rankings feature

All paths are under `public/`. Every consumer already has an `onError` fallback,
so the app works with any subset present; drop them in as you make them.

Style note: the app renders these with `image-rendering: pixelated` on dark
tiles, so author them as **pixel-art game icons, transparent background (PNG
alpha), square 1:1**, bold enough to read at ~48px.

## Required (12)

| # | Save to | Purpose / where it shows |
|---|---------|--------------------------|
| 1 | `public/crown.png` | 👑 Crown next to the #1 fellowship's name in the fellowship card header |
| 2 | `public/trophy.png` | Bottom-left round shortcut button that opens your fellowship card |
| 3 | `public/badges/week-pooled.png` | Weekly-win badge — "most total miles that week" (trophy shelf) |
| 4 | `public/badges/week-percapita.png` | Weekly-win badge — "most miles per member that week" (must look distinct from #3) |
| 5 | `public/medals/shire.png` | Location medal — reached The Shire |
| 6 | `public/medals/rivendell.png` | Location medal — reached Rivendell |
| 7 | `public/medals/moria.png` | Location medal — reached Moria |
| 8 | `public/medals/lothlorien.png` | Location medal — reached Lothlórien |
| 9 | `public/medals/rauros.png` | Location medal — reached the Falls of Rauros |
| 10 | `public/medals/minas-tirith.png` | Location medal — reached Minas Tirith |
| 11 | `public/medals/black-gate.png` | Location medal — reached the Black Gate |
| 12 | `public/medals/mount-doom.png` | Location medal — reached Mount Doom |

Unreached medals are auto-greyed by CSS (grayscale + dim), so make full-color originals.

## Optional (1) — needs a 1-line code change I'll do when you send it

| # | Save to | Purpose |
|---|---------|---------|
| 13 | `public/badges/member-week.png` | "Member of the Week" badge shown in the backpack (currently an 🏅 emoji) |

## Existing assets to send ChatGPT as style references

Upload 2–3 of these so it matches palette + pixel style:
- `public/sprites/frodo.png` (character pixel style)
- `public/scenes/rivendell.png`, `public/scenes/moria.png` (landmark art / palette)
- `public/ring.png`, `public/pack.png`, `public/globe.png` (UI icon style)

## Master style prompt (prepend to every asset)

> Pixel-art game icon in the style of a 16-bit high-fantasy RPG, Lord of the
> Rings themed, matching the attached reference images' palette and pixel size.
> Warm gold and bronze tones, deep brown shadows, a subtle warm magical glow.
> Clean thick outlines, chunky readable pixels, centered with a little padding.
> Fully transparent background (PNG with alpha) — no scene, no baked-in drop
> shadow, no text, no rectangular frame. Square 1:1 canvas, bold and legible when
> scaled down to a ~48px icon. [SUBJECT]

## Per-asset subjects (drop into `[SUBJECT]`)

- **crown.png** — An ornate but simple golden royal crown with small red and
  green gem accents, worn look, radiant. Reads as "champion / #1".
- **trophy.png** — A golden fantasy trophy chalice with laurel accents and a
  small base, the kind of "trophy case" icon that invites a tap.
- **badges/week-pooled.png** — A round gold medallion for "Fellowship of the
  Week (total miles)": a shield or laurel wreath around a small group of runners
  / crossed swords, with a ribbon at the bottom. Gold + red accent.
- **badges/week-percapita.png** — A round medallion for "Fellowship of the Week
  (per member)": a single winged running boot or lone runner inside a laurel
  wreath, ribbon at the bottom. Make it clearly DIFFERENT from the pooled badge —
  use a silver-and-emerald accent instead of gold-and-red.
- **badges/member-week.png** — A personal "Member of the Week" ribbon/medal: a
  star or laurel over a small hero silhouette, warm gold, first-place feel.
- **medals/shire.png** — Round medal engraved with The Shire: green rolling
  hobbit hills and a round green door, ribbon at top.
- **medals/rivendell.png** — Round medal engraved with Rivendell: elven
  waterfalls and autumn spires, ribbon at top.
- **medals/moria.png** — Round medal engraved with Moria: the dwarven west-gate
  arch / dark mines, ribbon at top.
- **medals/lothlorien.png** — Round medal engraved with Lothlórien: golden
  mallorn trees and lantern light, ribbon at top.
- **medals/rauros.png** — Round medal engraved with the Falls of Rauros / the
  Argonath: two great stone kings beside a waterfall, ribbon at top.
- **medals/minas-tirith.png** — Round medal engraved with Minas Tirith: the white
  tiered city and tower, ribbon at top.
- **medals/black-gate.png** — Round medal engraved with the Black Gate of Mordor:
  dark iron gates between towers, ribbon at top.
- **medals/mount-doom.png** — Round medal engraved with Mount Doom: an erupting
  volcano with lava glow, ribbon at top.

## Tips

- ChatGPT/DALL·E often adds a background — explicitly say "transparent
  background," and if it bakes one in, ask it to redo on transparent or knock the
  background out afterward.
- Keep the two weekly badges visually distinct (color + motif) so pooled vs
  per-capita reads at a glance.
- Medals share a common frame (ring + ribbon), varying only the engraved scene,
  so the shelf looks like a matched set.
