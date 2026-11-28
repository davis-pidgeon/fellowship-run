# Fellowship Run — Evergreen Project Context

> Always read this file at the start of any pipeline session on **Fellowship Run**, and update it whenever a durable architectural, art, or deployment lesson is discovered.

## 1. Art & Visual Style (Golden Standard — Locked)
- **Golden-Standard References:** `git show main:public/sprites/aragorn.png` and `git show main:public/sprites/gandalf.png`, plus the locked bare style anchor `public/sprites/_orig/aragorn.png`.
- **Pixel-Art DNA:** Coarse **~28–34px Octopath Traveler / FF6 HD-2D** chunky pixel grid, iconic **2px vertical dark slit eyes** (NO white cartoon sclera, NO drawn eyebrows/nose/mouth), snug grounded shoulders (no skinny neck), moody muted Tolkien earth tones with pixel-by-pixel dithering, NO cast ground shadow, pure solid white bg → `scripts/cutout-white-bg.py` → `scripts/normalize-sprites.py`.
- **Wearable Overlays Rule (Strict):** NEVER use flat PNG sticker-stamping (`compose-overlays.py` was rejected & removed). Every wearable overlay MUST be a **real AI image-edit** of that exact hero's bare base sprite, extracted into a pixel-locked 512×768 transparent diff via `scripts/extract-overlay-diff.py`.
- **Visual Sign-Off Gate:** Before batch-generating any new art set, show `@davispidgeon81` 1 bare prototype + 2–3 real AI-edited equipment iterations uploaded directly into a Linear comment via `prepare_file_upload`.

## 2. Deployment & Platform Constraints
- **Vercel Hobby 12-Function Limit & 2-Cron Limit:** Vercel Hobby caps serverless functions under `api/` at **12** (currently **12/12**) and crons in `vercel.json` at **2** (currently **2/2**: Monday `finalize-weeks` + daily 9 PM ET `?kind=daily-sync`). Consolidate related endpoints via query/method routing (e.g., `/api/loadout` -> `/api/character?kind=loadout`, Strava webhooks -> `/api/sync?kind=webhook`, daily sync cron -> `/api/cron/finalize-weeks?kind=daily-sync`) instead of adding new top-level files under `api/`.
- **Strava Auto-Sync (`PIDG-9`):** Shared per-user sync logic lives in `api/_lib/syncUser.ts` (used by manual `POST /api/sync`, real-time Strava webhooks on `GET/POST /api/sync?kind=webhook`, and nightly 9 PM ET catch-up cron on `GET/POST /api/cron/finalize-weeks?kind=daily-sync`). Requires `STRAVA_WEBHOOK_VERIFY_TOKEN` and `CRON_SECRET`. Use `npx tsx scripts/register-strava-webhook.ts --list|--register` to manage Strava webhook subscriptions across the default app and custom fellowship apps.
- **Supabase Environments:**
  - **Stage:** `fellowship-run-test` (`plnfdfszuzomoumowasz`) — free to migrate & backfill autonomously.
  - **Prod:** `fellowship-run` (`qdwuzvztnzxtouowjmjx`) — strictly gated on `pipeline:ship` from `@davispidgeon81`.
- **Stage Preview vs. Strava OAuth:** Production Vercel env vars aren't set on Preview by default, and Strava OAuth only allows one callback domain per app (`fellowship-run.vercel.app` + `localhost`). Local Stage QA runs via `vercel dev` (`http://localhost:3000`); for mobile Preview QA, `GET/POST /api/me?kind=preview-login` provides a Preview-only (`VERCEL_ENV === "preview"`, strictly `403` in production) 1-tap Stage demo sign-in, and Settings includes a **Send Test Push** button (`POST /api/me?kind=push` with `{ test: true }`).
- **Contact Sheet:** `public/collectables/contact-sheet.html` is gitignored — upload rendered PNG QA sheets directly to Linear comments so Davis can inspect on mobile.
