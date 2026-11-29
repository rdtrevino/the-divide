# Handoff

## Goal
"fully rework and redesign the divide using jumpstart:product, tracking what needs to be done in the github issues". The owner then chose: "stick with the gilded look, just rebuild cleanly".

## Done so far
- Tracker rdtrevino/the-divide#22, sub-issues #23 to #32, on branch `claude/adoring-shannon-o9wdgn` (`git log --oneline main..HEAD`).
- Design system, drawn marks, table, cards, home: 21d72ec onward. Finish-review mechanical fixes: ccf8e6c.
- Copy pass, from the owner (d56ea3b, #28): plain descriptions, no taglines. Home says "3 or 4 players · 25 to 35 minutes" (the owner asked for 3 to 6, then confirmed 3 or 4 because the lobby only offers 3 or 4). Rule: `game/apps/web/PRODUCT.md` principle 5.
- Structural finish-review items (3749e12, #25 #26 #27): Altar largest and absorbing spare height, fixed-height bar, lift room above the hand, phone first screen (opponent strip, hand before Choir, one-row bar), the Evening holds the next Day's question in the bar, soft-hyphenated small card names.
- A second finish review (project `reviewer` agent; the jumpstart finish-reviewer agent is not installed in this session) was run: its result is recorded below (STATUS: fix).

## Decisions
- `DECISIONS.md` (2026-11-29 lines). Product truth: `game/apps/web/PRODUCT.md`. Direction contract: `game/apps/web/.impeccable/surfaces/src-table.md`.

## Next step
TASK: DESIGN.md (#32), then a third review
1. Review 2's eight items are fixed (see the commit after ddaea3c). Item 6 was the capture script scrolling, and the script now scrolls to the top before each shot. The same-Evening deferral (Table.tsx `deferred`) is checked by reading the code only: no capture has caught a same-Evening decision yet.
2. Recapture with the scripts `cap.cjs` and `home.cjs` (kept beside the captures in `.impeccable/review/`, local only; recreate from the commit message if missing): build, restart the dev server, then `node cap.cjs <dir> 1440 900 table-`, `390 844`, `1280 720 table- 3`. The script names each player at random, because names are claimed per browser.
3. Write `game/apps/web/DESIGN.md` and `.impeccable/design.json` (#32) from the current tokens (`src/styles/base.css`), table rules and the contract.
Acceptance: `npm run typecheck` and `npm test` in `game/`; captures reviewed; a reviewer pass returns ship.
After that: #29 Learn, #30 Rules, Cards, Stats and Replay, #31 accessibility (axe).

## Open questions for the owner
- Merge the jumpstart Impeccable refresh to main? Default: leave it on its branch until asked.
- Open a pull request for the redesign? Default: no PR until asked.
- 5 and 6 player tables: not offered (retired in V45). Reopening them is a separate rules and engine job.

## Review 2 result
STATUS: fix (independent reviewer). The lead's notes are in brackets.
Items: 1 met at 1440, not at 1280x720. 2 met (the bar is 132px in all four states, and the lift is clear). 3 met with defects. 4 not met: in the 1280 Evening capture, the panel shows "Close" while the bar asks a same-Evening question (an Eternity choice) whose cards the panel covers.
Fixes, most important first:
1. During the Evening, put the Evening's own decision inside the panel (or hold every decision). See `Table.tsx` `held`. [Holding a Reaping decision would run its clock out, so the answer is to put it in the panel.]
2. At 1280x720 the Altar cards (46px) are smaller than the hand's (50px), and the Altar row is mostly empty. Check the `.altar-row` cap of 1.35u with `100cqh` in table.css and the fitter. [The fitter sizes u by height, so the Altar could take more of u at short heights.]
3. Small card names still split mid-word ("Lamenta-tion", "Mi-chael", "Kno w-"). The reviewer wants breaks only between words, so a single word must fit (a smaller font for long names, or wider small cards). [`softHyphens` in Card.tsx; the "Kno w" case is a card under 78px wide.]
4. On the phone, the First Fruits prompt is cut at 2 lines ("placed face up on th..."). Shorten the engine's prompt for display, or allow 3 lines on phones.
5. The top-bar Day is in Alegreya Sans, but the contract says Cinzel for the Day (table.css `.t-day b`).
6. In the phone captures, opponent names sit under the sticky top bar. [Probably the capture script scrolling as it clicks: measured at scrollY 0, the strip starts at 98px, below the bar's 88px. Recheck.]
7. At 1440 idle, Asher has the active ring while the bar says "Naomi is choosing". Check `active` in Players.tsx (it uses view.active during noon; the waiting seat may differ, e.g. a reaction).
8. The home page says "Glory" without explaining it. Say "points", or explain it.
Captures cannot show: motion, flips, hover zoom, touch press-and-hold, running timers, real players.

## Read first
- `game/apps/web/.impeccable/surfaces/src-table.md`
- `game/apps/web/PRODUCT.md`
- `game/apps/web/src/styles/table.css` (desktop rules, then `max-height: 700px`, `max-height: 800px`, phone `max-width: 760px`)
- `game/apps/web/src/lib/fit.ts`
- `game/SITE.md` (local run: `npm run dev` in `game/`, http://127.0.0.1:8787; restart it after every build)
