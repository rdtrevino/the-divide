# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Two audiences, weighted equally (confirmed November 29, 2026):

- **Robert and his friends, playtesting.** A small group playing real-time 3 and 4 player games on laptops and phones, often with computer players in empty seats, learning the current rules (V45), and reading the Stats page to inform balance decisions.
- **New players arriving cold.** People sent a link, or finding the site, who need to understand what the game is and how to play fast, and who judge it as a finished product.

## Product Purpose

The Divide is a hidden-allegiance card game for 3 or 4 players. The site lets people play it together in the browser in real time, learn it, read the full rules and every card, and see how cards and Celestials perform in real games. Success: a group can go from a shared link to a game in under a minute, a new player can follow their first game without the rulebook open, and the playtest group gets trustworthy evidence from every game played.

## Positioning

Every card played is a choice between helping yourself and helping a side you can never be sure is yours: a public-goods dilemma with uncertain, shifting allegiance, played on one shared, contested Altar (`design/vision.md`). Each player secretly holds a mix of Light and Dark allegiance tokens; each Day the Altar's heavier side wins; at the end every token scores for each Day its side won. Offering pushes the shared Altar, Gathering and Exalting build your private Choir, and no one can be sure who their allies are.

## Operating Context

- Games are played in real time, usually with voice or table talk alongside, on laptops and phones, often by people who also own the printed deck.
- A table is a link plus a 5-letter code; anyone who opens it takes an empty seat. The host adds bots, sets 3 or 4 seats, the turn timer, and the Advanced game (Celestials and Events).
- Each decision has a clock (90 seconds by default); missed decisions are played by a bot.
- The game lasts 7 Days; each Day is Morning (First Fruits), Noon (one action each: Offer, Gather or Exalt), Evening (reveal, the heavier side wins the Day, Choirs score, leftover tokens are handed out). Day 7 is Judgment Day, when everyone chooses in secret.
- The site's pages: Home, Learn (one practice Day of the new rules; the classic game keeps its 14 steps with two click-to-try demos), the table and its lobby, Cards, Rules (rulebook and quick guide), Stats, and game Replays.

## Capabilities and Constraints

- The rules engine runs on the server; the browser shows only what the engine lets that seat see. The UI never reimplements a rule.
- Card text comes from the card data (`packages/engine/src/cards.data.json`) and is drawn live; card text changes never happen by hand.
- Stack in place: Preact and Vite for the site, a Cloudflare Worker with Durable Objects, D1 and KV, on the free plan.
- Online tables are 3 or 4 players. (The current home page says "3 to 6", which is out of date.)
- Terminology is fixed by the rulebook: Altar, Offer, Gather, Exalt, Choir, First Fruits, Glory, Tide, Day, Morning, Noon, Evening, Judgment Day, Host, Celestial, Event, Light, Dark, allegiance tokens.

## Brand Commitments

- The name: The Divide.
- The card illustrations in `art/` (Hosts, Celestials, Events) stay; frames and type around them may change.
- Light and Dark remain the game's two visual poles.
- Everything else about the current look is open to replacement (confirmed November 29, 2026).

## Evidence on Hand

- 69 Host cards plus Celestials and Events, each with illustration and current text.
- The rulebook (`rules/The_Divide_Rulebook_v15.md`) and the two-page quick guide.
- Real game records and stats in the `divide-stats` database, plus a 10,000-game bot baseline (`src/data/bot-baseline.json`).
- No testimonials, reviews, press, or player counts exist; none may be invented.

## Product Principles

1. **The Altar is the heart.** The shared, contested middle should be the visual and attentional center of play, as it is the center of the design.
2. **Hidden things look hidden.** Facedown Offers, secret tokens and uncertain allegiance should feel withheld, never merely absent; reads and bluffs need clear public facts to read.
3. **One decision at a time.** The player always knows what is being asked of them now, what each choice does, and how long they have.
4. **Teach by playing.** A new player learns from the table itself, not by leaving it.
5. **Plain words, no slogans.** Site copy describes the game the way you would to someone who has never played: what it is, how many play, how long it takes. No taglines, no mood lines, no game terms (Days, Choir, Tide) before they are explained, and every claim matches what the site actually offers (owner, November 29, 2026).
6. **Evidence over impressions.** Stats and records are exact, labelled with what they can and cannot show, and never mix rule versions.

## Accessibility & Inclusion

Light and Dark must be distinguishable without color alone (shape, label or position as well), cards must be readable at phone width, and every decision must be operable by keyboard and touch.
