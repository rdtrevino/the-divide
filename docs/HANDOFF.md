# Handoff

## Goal
"fully rework and redesign the divide using jumpstart:product, tracking what needs to be done in the github issues". The owner then chose: "stick with the gilded look, just rebuild cleanly".

## Done so far
- Tracker rdtrevino/the-divide#22, sub-issues #23 to #32, on branch `claude/adoring-shannon-o9wdgn`.
- Design system, drawn marks, table, cards and home rebuilt: commit 4fb6c1c onward (`git log --oneline main..HEAD`).
- Headings first, readable small cards, phone fixes: 5a2e62d. Phone home order: 609e855.
- A fresh finish review returned **fix**. Its mechanical items are done in the latest commit: one gold, the Day in tabular figures, labels no longer clipped or ellipsized, equal action buttons, home links, the Learn and blockquote cleanups.
- Impeccable v4.12.0 refreshed in rdtrevino/jumpstart on its `claude/adoring-shannon-o9wdgn` branch (not merged; the kit ships on merge to main).

## Decisions
- `DECISIONS.md` (2026-11-29 line). Product truth: `game/apps/web/PRODUCT.md`. Direction contract: `game/apps/web/.impeccable/surfaces/src-table.md`.

## Next step
TASK: finish-review fixes, structural (#25, #26, #27)
Goal: close the four open items from the finish review, then rerun it.
1. Make the Altar the largest element in the stage. In `src/styles/table.css` and `src/lib/fit.ts`, `--cw-altar` should be at least `--cw-me` at 1440, and the Altar row should absorb spare height so no empty bands open above or below it. Give the Altar its own treatment (ground or edge) so it is not just another panel.
2. Stop the board reflowing when the prompt changes height. Give `.prompt` a fixed desktop height matching its tallest state, and reserve the card lift above the hand row, so the lifted card no longer covers "Your hand".
3. Phone first screen at 390x844: the Altar row and your hand must sit above the sticky decision bar. Collapse the opponents into one compact strip, and keep the bar to a single row of actions.
4. Evening: never two asks at once. Either hold the next First Fruits prompt and its clock until "On to Day N" is pressed (check `apps/server/src/roomCore.ts` for timer behaviour first; any server change needs `npm test`), or reveal inline on the Altar with no overlay. On mobile, the Reaping and Glory lists must scroll above the panel's foot.
Acceptance: `npm run typecheck` and `npm test` in `game/`, live captures at 1440x900 and 390x844 into `game/apps/web/.impeccable/review/`, then a fresh `jumpstart:impeccable-finish-reviewer` run with the same packet as before. Then spawn `jumpstart:impeccable-documenter` to write `game/apps/web/DESIGN.md` and `.impeccable/design.json` (#32).
After that: #29 Learn, #30 Rules, Cards, Stats and Replay, #31 accessibility (axe).

## Open questions for the owner
- Merge the jumpstart Impeccable refresh to main? Default: leave it on the branch until asked.
- Open a pull request for the-divide redesign? Default: no PR until asked.

## Read first
- `game/apps/web/.impeccable/surfaces/src-table.md`
- `game/apps/web/PRODUCT.md`
- `game/apps/web/src/styles/table.css`
- `game/apps/web/src/lib/fit.ts`
- `game/SITE.md` (local run: `npm run dev` in `game/`, http://127.0.0.1:8787; restart it after every build)
