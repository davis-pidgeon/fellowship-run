# Fellowship Run — Release Pipeline Files

This directory holds local, git-backed state for the Linear-driven autonomous release pipeline:

- `project.json` — Project metadata, Linear linkage (`P-THE-1`), and test/build commands.
- `specs/` — Markdown copies of approved and in-review Release Specs (`<ISSUE-ID>.md`).
- `active/` — Atomic task checkpoint files (`<ISSUE-ID>.json`) for builds in progress so Gemini can automatically resume from the exact next unfinished task after any token/quota reset.
