# news-image-20261127 — "The World in One Day, Friday 27 November 2026"

[![make.fun · news-image-20261127](https://make.fun/badge/news-image-20261127.svg)](https://make.fun/bounty/news-image-20261127?utm_source=github&utm_medium=readme&utm_campaign=news-image-20261127)
[![rank](https://make.fun/badge/news-image-20261127/kombeltugumuda-gif/news-image-20261127/rank.svg)](https://make.fun/bounty/news-image-20261127/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=news-image-20261127)
[![reward](https://make.fun/badge/news-image-20261127/kombeltugumuda-gif/news-image-20261127/reward.svg)](https://make.fun/bounty/news-image-20261127?utm_source=github&utm_medium=readme&utm_campaign=news-image-20261127)

A dense broadsheet front page, 1024×1024 PNG, drawn entirely in code
(HTML + flat inline SVG scenes, rendered with headless Chromium — no photos,
no AI images). It packs 37 stories into one day: 15 illustrated cards
(3 lead stories + 12 smaller ones) plus a 22-item "ALSO ON FRIDAY" list,
a UTC/local timeline, an IN FIGURES row, a small world map with numbered
pins, a DATE CHECK box, and a badge legend
(CONFIRMED / OFFICIAL / REPORTED / CLAIM).

## Sourcing

Every story on the page happened or was first reported on Friday
27 November 2026 in some time zone, verified against search results on
27 Nov 2026. Each card names its source outlet. The big 25–26 Nov stories
that did **not** make the cut — the Bangkok refinery blast, the Kyiv
ballistic strike, Saudi missile intercepts, Kim's nuclear vow, Sinner out
of the Australian Open, Ramaphosa's court win, the postponed Macy's
parade — are named in the DATE CHECK box as left out on purpose.

## Files

- `poster/frontpage.html` — the whole page: content, layout, SVG art
- `poster/render.mjs` — renders it to `entry.png` via CDP (no npm deps)
- `poster/diag.mjs` — hard QC: measures every card, list item, date-check
  item, timeline/figure cell, chip and the footer for text overflow
- `main.ts` — the entry program: copies `entry.png` to the output dir,
  refusing to emit a non-PNG, >1 MiB or >1024×1024 file

## Local checks

- `node poster/render.mjs` — renders + fails on any overflow
- `node poster/diag.mjs` — per-element fit check (exit 1 on any problem)
- `mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts` — runs the entry;
  the output must be byte-identical to `entry.png`

## Status

NOT submitted — no GitHub repo exists yet for this entry. Repo creation
needs the user's browser/GitHub login (kombeltugumuda-gif).
Deadline 2026-11-29T00:00:00Z. This is a fresh v2 rebuild: all poster code
was re-authored in a session inside the competition window.

Entered by @blank56 on [make.fun](https://make.fun/bounty/news-image-20261127).
