# The shared world (playtest rules, December 2026)

The new core Robert and Claude worked out in December 2026, now playable on the site beside the classic game (V45). The rules are `rules/The_Divide_Rulebook_v16.md`; the engine is `game/packages/engine/src/world/`. Nothing here is settled until people have played it.

## The idea

Everyone gives cards to keep one shared world alive. If it survives 7 Days, only players holding more Light can win; if it falls, only players holding more Dark can. Nobody is dealt a side.

## Which principles it serves

| Principle (`vision.md`) | How |
|---|---|
| 1. Self versus side, every turn | The Light card that saves the world is one you wanted to keep |
| 2. Uncertain allegiance | Your side is your cards at the end, and part of them stay in your hand |
| 3. The Altar is the contested middle | Offers are face up and anyone may take them; Morning gifts are anonymous |
| 4. Reads, not luck | Everyone knows how much Light is missing, and no one can prove who held back |
| 5. Engines that plug into the tension | A Choir pays only when it matches what happened to the world |
| 6. Least complexity | One track, one number a Day, markers on two cards |

It replaces two load-bearing mechanisms from `vision.md`: secret Fates (or tokens), and the Tide as a contest between two sides.

## What the bots showed

This table is from before December 25, 2026, when the eight cards with no ability each gained one. Games with all 28 abilities, and the before and after, are in `plain-card-abilities.md`; the game as a whole played the same.

600 games at each player count with Monte Carlo players (20 playouts an option), outside this repository. Win shares: 1.00 is fair, and differences under about 0.15 may be noise.

| Measure | 4 players | 3 players |
|---|---|---|
| The world falls | 38% | 43% |
| Offer, Gather, Exalt, pass | 30%, 33%, 31%, 6% | 31%, 32%, 30%, 7% |
| Holders of each card | 0.76 to 1.10 | 0.74 to 1.09 |
| Points leader after Day 3 wins (chance 25%, 33%) | 27% | 33% |
| Offers, share of the winner's points | 19% | 21% |
| The Choir, share of the winner's points | 63% | 61% |
| Only build on Days 1 to 3 | 0.81 | 0.82 |
| Only Offer on Days 1 to 3 | 0.74 | 0.74 |
| Don't build until Day 5 | 0.42 | 0.69 |
| Only Offer, all game | 0.21 | 0.23 |
| Choir abilities off | 0.32 | not run |
| No one can win | 6% | 9% |

**Games with no winner stay in.** In a further 600 games with 3 players, nearly all of them were worlds that fell while everyone was still Light (21% of falls). That is the social dilemma working: everyone held back, and no one planned for it.

## Passed on, and when to bring it back

| Choice | In the playtest | Passed on | Bring one back if |
|---|---|---|---|
| Offer | Face up, +1 Glory | Facedown; pay for Light only; draw a card instead | Glory decides too much |
| Exalt | Free | Costs 1 Glory (players skipped it by Gathering into the Choir) | Choirs fill too easily |
| Cards drawn a Day | 2 | 3 (Gathering stopped mattering) | Hands feel thin |
| Evening Glory | 1, or 2 with a full matching Choir | A flat 1; the Choir's strength | The leader runs away |
| Dark Day | Everyone loses a Choir card | Only on very bad Days (the world fell in 57% of games) | Dark Days feel too harsh |
| Your side | Strength of Choir and hand | 1 a card; Choir only | The final count is slow |
| Choir size | 4 | 5 or 7 | 4 feels cramped |

## What only people can answer

Is it fun, does the Choir feel like it matters, does the end feel decided early, does reading 28 abilities slow the table, how long does it take. Known soft spots: seats are uneven (the worst wins about 0.7 of its share), Glory is about half the winner's points, and the site's computer players are much weaker than the study's.

## The site's computer players

`world/bot.ts` looks once at every option. It is fitted to play like the study's bots (the world falls in about 42% of its games), because the study's players need far more time than the free plan allows. Tuned for wins alone, a table of them let the world fall in 9 games out of 10.
