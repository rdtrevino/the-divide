# Design system

Source of truth for how the site looks. It describes what the code does today. Tokens live in `src/styles/base.css`. The direction contract is `.impeccable/surfaces/src-table.md`. A machine-readable summary is `.impeccable/design.json`.

## Purpose and thesis

The site is the gilded dark table, played straight and finished. The Altar is the center of the screen, and the one decision in front of you is the only strong gold. It refuses the habit of gilding everything: no tracked capitals on every label, no glow on every edge, no border on every box. The ground is warm near-black. There are two surface steps of dark brown and one burnished gold for "now". Light is pale vellum-gold with a sun mark. Dark is deep violet-ink with a crescent mark. Panels are flat tinted surfaces at one radius, with hairlines only where they separate. The surfaces are home, lobby, table, learn, rules, cards, stats and replay. The table is the primary one.

## Tokens

All tokens are CSS variables on `:root` in `base.css`.

### Color

| Token | Hex | Its one job |
|---|---|---|
| `--void` | #14100c | Page ground, table ground, input fill |
| `--night` | #1b1611 | Panels, the decision bar when idle, the side column |
| `--ember` | #221b14 | The Altar surface, option chips |
| `--ember-2` | #2c231a | Buttons, badges, empty measure track |
| `--line` | #3a3024 | Borders on controls and dividers |
| `--line-soft` | #2a2219 | Quiet borders on panels and rows |
| `--cream` | #efe6d2 | Body text |
| `--cream-bright` | #fbf4e4 | Text on the gold bar, hover text |
| `--muted` | #b5a98f | Labels and secondary text |
| `--faint` | #857a66 | Placeholders, past log lines, hints |
| `--gold` | #d4ab4f | Primary button, the wordmark, the Altar title |
| `--gold-bright` | #e6c36a | Links, Glory, focus ring, chosen card ring |
| `--gold-deep` | #8a6c2c | Hover borders, the Altar border, hidden marks |
| `--gold-soft` | #c7a764 | Hints and small gold text |
| `--gold-ink` | #1d1406 | Text on gold fills |
| `--light` | #e9d08a | The Light side: fills and text |
| `--light-ink` | #2a1f0c | Text on the Light fill |
| `--dark` | #8f84d6 | The Dark side: bars and borders |
| `--dark-deep` | #4b4290 | The Dark side: fills |
| `--dark-text` | #bcb3f2 | Dark side text |
| `--neutral` | #9a9186 | Neither side |
| `--danger` | #e0684f | Low clock, errors, unread dot |
| `--parchment` | #f1e6cb | Parchment surfaces |
| `--seat-0` | #e48aa8 | Seat identity dot |
| `--seat-1` | #6ab8b8 | Seat identity dot |
| `--seat-2` | #e8814a | Seat identity dot |
| `--seat-3` | #a9a2e6 | Seat identity dot |

`--hair` and `--hair-soft` are legacy names for `--line` and `--line-soft`. Do not use them in new code.

A side is never shown by color alone. It always carries its mark: a sun for Light, a crescent for Dark (`SideMark` in `Marks.tsx`).

### Type

| Role | Family | Used for |
|---|---|---|
| Wordmark | Cinzel Decorative 700 | "The Divide" only |
| Titles | Cinzel | Page titles, the Altar title, the Day, the Evening verdict, log Day lines |
| UI and reading | Alegreya Sans 400 and 700 | Everything read or clicked |
| Card face | IM Fell English | Card rules text and Event text |
| Figures | Alegreya Sans with `tabular-nums` | Glory, clocks, counts (`.num`) |

Base size is 17px. Labels are sentence case with no tracking. The one exception is the wordmark, which is uppercase with wide spacing. The printed deck's card faces keep their own tracked capitals.

### Shape and motion

| Token | Value | Used for |
|---|---|---|
| `--r-sm` | 6px | Buttons, fields |
| `--r` | 10px | Opponent panels, action buttons |
| `--r-lg` | 14px | Panels, the Altar, the decision bar |
| `--ease` | cubic-bezier(0.22, 0.8, 0.26, 1) | Every card move and panel entrance |

Chips are fully rounded pills. Tokens and Tide pips are round or lozenge. With `prefers-reduced-motion: reduce`, all animation and transition durations drop to near zero.

## The one gold rule

Gold means "now". On the table it appears in two places:

- The decision bar, when the decision is yours: gold border and ring on a warm dark fill, with the primary action in gold.
- The card you have chosen: a bright gold ring, lifted.

Cards you can choose also get a thin gold ring, so you can see what is pickable. Everything else is quiet surfaces. Nothing else glows. Glory numbers and links use bright gold as text colour only. The Altar has a deep-gold border, which is a rim, not a glow. The "1st" badge (first player this Day) is a small soft-gold label (`--gold-soft` fill), a fact rather than a call to act.

## Layout of the table

The table is one screen at desktop sizes. Nothing scrolls and nothing is covered.

Rows, top to bottom:

1. Top bar: wordmark, Day and phase, the seven-Day Tide track in the center, table code. A button opens the log on narrow screens.
2. The board: opponents in a row, then the Altar row, then your area (name, Glory, tokens, Celestial, Choir, hand).
3. The decision bar, pinned at the bottom.

The log is a 300px column at the right. At 1080px wide and below it becomes a panel that slides over from the right.

**The fitter.** `lib/fit.ts` measures the space between the bars and sets two sizes: `--u` for your cards and `--uo` for opponents' cards. It makes opponents' cards fit in one row, then picks the larger of two arrangements for you: hand beside Choir, or hand on its own row under it. Then it finds the largest `--u` whose board fits the height. If it still does not fit, the board scales down as one unit. Limits: `--u` from 50 to 180px, `--uo` from 40 to 120px, and opponents' cards are at most 0.68 of yours. When opponents' cards would drop under 64px, their facts move above their cards.

**The Altar is the largest element.** Its cards are as large as yours until its row is full, then they shrink together and stay on one row. The middle row takes all spare height, so no empty band opens above or below the Altar. The shared Light, hidden and Dark measure sits at the Altar's right.

**The decision bar has a fixed height**: 132px, or 96px on short screens. The board never reflows when the question changes.

**Short screens.** At 700px high or less (and wider than 760px) the bars and gaps tighten, the bar drops to 96px, and older recent-events lines are hidden. At 800px high or less, your facts stack tighter and Glory shrinks from 44px to 32px.

**Phones (760px wide or less).** The page scrolls, because a whole table on a phone would be too small to read. Card sizes come from the width, not from the fitter.

- Opponents are one compact strip: name, Glory, counts. Their cards open on request.
- The hand comes before the Choir, on its own full-width row. It stays one row, and its cards shrink together when it is full.
- The decision bar is one row, sticky at the bottom, with action buttons stacked icon over label and hints hidden.
- The top bar takes two lines, and the Tide track gets its own line.

## The shared-world table (playtest)

`src/world/` and `src/styles/world.css`. It uses the same tokens, buttons, top bar, log column and card faces, with a simpler layout: the board scrolls between the top bar and the decision bar, and nothing is fitted.

- **Tap, then act.** Tapping any card reads it in the bar. If it can answer the decision, the bar shows what you can do with it (Offer it, Exalt it, Gather to hand, Gather to Choir).
- **Strength is always shown.** Every small card carries a chip with its side mark and strength, whatever its size.
- **The world track** sits in the top bar: five steps, filled violet as the world slides.
- **Outlook.** Under your cards: the side you hold now, and your points if the world survives or falls.

### Learn: the practice Day

`src/world/lessons/` and `src/styles/learn.css`. One idea per screen, with one thing to do, on the shared-world table's own cards, marks and words.

- **Three parts:** what to know (title and at most a few lines), the table, and the dock with the one ask. On phones the dock stays at the bottom; from 1000px the words and the dock sit left of the table.
- **The table shows the moves.** Between the Altar, your Choir and your hand, small arrows name the move that goes that way: Offer up to the Altar, Gather down from it, Exalt up to your Choir. Tapping a card lights the paths it can take and outlines where it would land in thin gold; the dock then offers those moves.
- **Cards fill the height.** Card sizes come from the screen's height as well as its width, so tall phones get larger cards rather than empty bands, and nothing scrolls except on phones held sideways.
- **Others act one at a time,** 1.5 seconds apart, with a button to skip ahead. With reduced motion they all act at once.

## Cards

Card faces follow the printed deck. Every measure on a face is in `em`, and the font size follows the card width, so one design scales from thumbnail to full size.

| Variable | Used for |
|---|---|
| `--cw-me` | Your hand and Choir (`--u`) |
| `--cw-opp` | Opponents' cards (`--uo`) |
| `--cw-altar` | Altar cards (`--u`; on phones, the same as your cards). They grow into spare height, up to 1.35 × `--u`, and shrink together only when the row is full |
| `--cw-event` | Today's Event (1.3 × `--u`) |
| `--cw-pile` | Deck and discard (0.48 × `--u`) |
| `--cw-reveal` | Revealed cards in the bar (46px) |

On phones these are set from the viewport width with `clamp()`.

- **Compact faces.** Small cards drop the rules text and enlarge the number, kind and name. Hovering or long-pressing shows the full card.
- **Small full cards.** A full printed card under 130px wide (your hand and Choir on short screens and phones) switches to the compact face, because its rules text would be unreadable. Hover or long-press shows the full card.
- **Very small cards.** At 78px wide or less, the head and foot are removed. The name is set in the UI face, in sentence case, sized from the length of its longest word.
- **Names never split a word.** `Card.tsx` passes the longest word's length as `--len`, and the font size is chosen so that word fits on one line. A name may wrap between words, but never inside one.
- **Sides.** Light cards use a pale field, Dark cards a near-black field, Neutral cards a gray one. Celestials carry their own jewel-toned field. Events are landscape.
- **Illustrations** in `art/` stay as they are.

## Interaction

- **Choosing.** When you are asked to pick a card, the cards you can pick are ringed and everything else steps back (dimmed). When you pick one, it lifts and scales up, and the other choices step back too. Hovering a pickable card lifts it slightly.
- **Motion.** Cards move with one ease-out, `--ease`. Reveals flip once, then stay.
- **One ask at a time.** The decision bar asks one question. If it is yours, the bar is gold. If someone else is deciding, it is quiet.
- **The Evening rule.** The Evening shows on the Altar itself, never in a panel. When the Tide is set, the Altar's head carries the verdict and the final Light and Dark, its row deals in the revealed cards, and a column beside them (beneath them on phones) gives the Glory standings, then what happened in the Evening and the Reaping. Nothing to dismiss: it stays until the next Day's First Fruits land (a card kept on the Altar, such as Eternity, does not end it). The decision bar stays the only thing that asks, so a next-Day question never waits behind the Evening. On phones and short desktop screens the Glory line is hidden (every panel shows Glory) and the revealed cards are small, so your hand stays above the bar. At the end of the game the last Evening shows for a moment before the result opens.
- **Clock.** Each decision shows a countdown. It turns red and pulses when low.

## Copy

Plain words, no slogans (principle 5 in `PRODUCT.md`). Describe the game the way you would to someone who has never played: what it is, how many play, how long it takes. No taglines, no mood lines. No game term (Day, Choir, Tide) before it is explained. Every claim must match what the site offers.

Example, from the home page: "A strategy card game of secret sides, played online with friends" Then the facts line: "3 or 4 players · 25 to 35 minutes · Free in your browser."

Use the rulebook's terms exactly: Altar, Offer, Gather, Exalt, Choir, First Fruits, Glory, Tide, Day, Morning, Noon, Evening, Judgment Day, Host, Celestial, Event, Light, Dark.

## Accessibility

What is in the code now:

- Focus: every button, link, input, select and focusable element gets a 2px bright-gold outline with 2px offset (`:focus-visible` in `base.css`).
- The decision bar's recent-events list is an `aria-live="polite"` region.
- Tooltips: any element with `data-tip` shows a label on hover or keyboard focus (`components/Tip.tsx`, `role="tooltip"`).
- Sides are drawn marks (sun, crescent), not color alone. Tokens and the shared measure carry `aria-label`s.
- Reduced motion is respected (see Tokens).
- Buttons are at least 42px high, fields 44px, action buttons 48px on phones.

Not yet audited. See issue #31.

## Change process

- Tokens live in `src/styles/base.css`. Change them there, never as literals in other files.
- Update this file and `.impeccable/design.json` in the same commit as any change to a token, a type role, a layout rule or an interaction rule.
- New copy follows the Copy section.
