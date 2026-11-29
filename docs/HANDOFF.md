# Handoff

## Goal
"fully rework and redesign the divide using jumpstart:product, tracking what needs to be done in the github issues". The owner then chose: "stick with the gilded look, just rebuild cleanly".

## Done so far
- Tracker rdtrevino/the-divide#22 with sub-issues #23 to #32, on branch `claude/adoring-shannon-o9wdgn` (`git log --oneline main..HEAD`).
- **The table ships.** Finish review 5 (the project `reviewer` agent; the jumpstart finish-reviewer is not installed in cloud sessions) returned ship after reviews 2 to 4 returned fix. Closed #25, #26, #27 and #32. Latest commits: 58c152d, 001c064, f7957c4. Recorded in `DECISIONS.md`.
- Design system: `game/apps/web/DESIGN.md` and `.impeccable/design.json`. Product truth: `game/apps/web/PRODUCT.md`. Direction contract: `game/apps/web/.impeccable/surfaces/src-table.md`.

## Next step
- #29 Learn is done (1da5d1b, closed).
- A blind comparison is running in a separate session ("Blind review: two table designs for The Divide"). It compares the shipped table (B, f7957c4) with an alternative that shows the Evening on the Altar itself (A, branch `claude/adoring-shannon-o9wdgn-alt-table`, 00ce63e). The owner decides what to do with its verdict.
- Then #30 Rules, Cards, Stats and Replay, then #31 accessibility (axe on home, lobby, table, learn, rules, cards, stats; include the site nav links, about 38px tall on phones). Close #22 when all of its sub-issues are closed.

## Known tight spots (table)
- Phone 390x844, Judgment Day: the hand clears the sticky bar by only 1 to 2px. Any extra phone height pushes it under.
- Phone: `.board:not(:has(.event-slot)) .t-center { margin-top: -42px }` pulls the piles up into the "Show their cards" row. The Advanced game (with an Event) keeps the two rows.
- Judgment Day: choosing a chip lifts nothing on the board (a hand card has two possible actions). The reviewer noted this as an observation, not a fix item.

## How to capture
Scripts are in `game/apps/web/.impeccable/capture/`: `cap.cjs` (a game, shot by shot), `jd.cjs` (plays to Judgment Day) and `open.cjs` (phone, opponents opened). Build first, then restart `npm run dev` in `game/`. Run them from a scratch folder. Copy the chosen shots into `.impeccable/review/` (gitignored). Names are claimed per browser, so the scripts use random names.

## Open questions for the owner
- Merge the jumpstart Impeccable refresh to main? Default: leave it on its branch until asked.
- Open a pull request for the redesign? Default: no PR until asked.
- 5 and 6 player tables are not offered (retired in V45). Reopening them is a separate rules and engine job.

## Read first
- `game/apps/web/DESIGN.md`
- `game/apps/web/.impeccable/surfaces/src-table.md`
- `game/apps/web/PRODUCT.md`
- `game/SITE.md` (local run: `npm run dev` in `game/`, http://127.0.0.1:8787)
