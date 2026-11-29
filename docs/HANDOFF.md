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
TASK: fourth finish review, then close #25 #26 #27 #32
- Review 2's eight items are fixed (34b20bd). Review 3 (STATUS: fix) found 7 of 8 met, with six new items. Fixed in the latest commit:
  1. "Celestials" removed from the home Stats link.
  2. Full printed cards under 130px switch to the compact face.
  3. Evening cards are at least 72px wide.
  4. The tokens box stays inside your facts column.
  5. Phone Altar cards are the same size as your cards (phone `--cw-me` is now 17vw).
  6. DESIGN.md covers the deferred case and the "1st" badge, and its quote is fixed.
- Still open from review 3, minor: when people and bots are both waited on, the bar names only the people, but every waiting seat gets a ring (Players.tsx `active`). On the phone Evening, the verdict's neutral mark sits apart from the wrapped title (Evening.tsx `.verdict`).
- Phone first screen is tight: the hand ends 4 to 5px above the bar at 390x844 (measured with the scratch script m.cjs). Any extra height on the phone breaks it.
- Run a fresh `reviewer` with the same brief as review 3 (the contract, PRODUCT.md, DESIGN.md, captures in `.impeccable/review/`). On ship, close #25 #26 #27 #32.
- Capture: build, restart the dev server, `node cap.cjs <dir> 1440 900 table-` (also 390 844, and 1280 720 table- 3). The scripts are in `.impeccable/review/` (local, gitignored).
Acceptance: `npm run typecheck` and `npm test` in `game/`, and a reviewer returning ship.
After that: #29 Learn, #30 Rules, Cards, Stats and Replay, #31 accessibility (axe).

## Open questions for the owner
- Merge the jumpstart Impeccable refresh to main? Default: leave it on its branch until asked.
- Open a pull request for the redesign? Default: no PR until asked.
- 5 and 6 player tables: not offered (retired in V45). Reopening them is a separate rules and engine job.

## Read first
- `game/apps/web/.impeccable/surfaces/src-table.md`
- `game/apps/web/PRODUCT.md`
- `game/apps/web/src/styles/table.css` (desktop rules, then `max-height: 700px`, `max-height: 800px`, phone `max-width: 760px`)
- `game/apps/web/src/lib/fit.ts`
- `game/SITE.md` (local run: `npm run dev` in `game/`, http://127.0.0.1:8787; restart it after every build)
