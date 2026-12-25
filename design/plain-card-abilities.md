# Abilities for the eight plain cards

Eight of the shared world's 68 cards have no ability: Mercy, Sanctuary, Gabriel, Michael, Envy, Hubris, Azazel and Moloch. Robert wants every card to have one ([issue #58](https://github.com/rdtrevino/the-divide/issues/58)). **Approved by Robert and built on December 25, 2026** ("Yes, all eight"), with the five rulings below. "Today" and "before" in this report mean the deck without the eight abilities.

**The recommendation was to adopt the eight below as one set.** In testing, no card became too strong or too weak, and the game as a whole played the same. The main cost is reading: 28 different abilities in the deck instead of 20.

## The eight abilities

Win share: 1.00 is a fair share, and the target for every card is 0.75 to 1.25. "Before" and "after" are for players who start with the card, on the same deals, without and with its ability.

| Card | Text | Why it fits | Before → after, 3 players | Before → after, 4 players | Runner-up |
|---|---|---|---|---|---|
| **Mercy** (Light 2) | On a dark Day, gain 1 Glory if you let the player on your right lose nothing. | You are paid to spare a rival, and it gives you something to bargain with (principles 2 and 7) | 0.90 → 0.95 | 0.84 → 0.98 | When another player Gathers a card you Offered, gain 1 Glory. |
| **Sanctuary** (Light 2) | On a dark Day, if your Choir is all Light, it loses nothing. | Taking a Dark card into your Choir helps the world but breaks your shelter (1, 5) | 0.83 → 1.01 | 0.81 → 0.98 | When you Offer a card, no one else may Gather it. |
| **Gabriel** (Light 3) | When you Offer, look at a facedown Altar card, and you may turn it face up. | You choose whether the table learns what you saw (3, 4) | 0.76 → 0.83 | 0.90 → 0.91 | When you Offer, look at a random card in another player's hand. |
| **Michael** (Light 3) | When you Gather a Dark card, you may discard it and gain 1 Glory. | A new way to clear the Altar of Dark (3) | 0.95 → 0.99 | 0.86 → 0.91 | On a dark Day, take the card your Choir loses into your hand. |
| **Envy** (Dark 2) | When you Gather a card another player Offered, gain 1 Glory. | You profit by undoing someone's gift to the world (1, 3) | 0.97 → 1.07 | 0.97 → 1.06 | When you Gather, if another player has more Glory than you, gain 1 Glory. |
| **Hubris** (Dark 2) | On a dark Day, you may pay 1 Glory to lose no card. | Points now, or a stronger Choir later (5) | 0.98 → 0.99 | 1.04 → 1.11 | Your Choir can hold 5 cards. |
| **Azazel** (Dark 3) | When you Offer from your hand, you may Offer facedown. | Sabotage no one can prove (2, 3, 4) | 0.97 → 0.90 | 0.95 → 1.04 | On a dark Day, put the card your Choir loses into another player's hand. |
| **Moloch** (Dark 3) | When you Gather a Light card, you may discard it and gain 1 Glory. | You are paid to burn what the world needs (1, 3) | 0.94 → 1.02 | 1.03 → 1.08 | When you Offer a card from your Choir, gain 1 more Glory. |

Principle numbers are from `vision.md`. Each result is from 2,800 to 5,760 games, except Gabriel and Envy (1,440 and 1,600), whose texts changed after the first round. The noise on a before-and-after difference is about ±0.06, or ±0.08 for Gabriel and Envy. (Noise here is one standard error: trust a difference only when it is at least twice that.)

Each ability works once a Day, like the others. None adds a marker or a new way for one ability to set off another.

### How big are these effects?

The average of the 3 and 4-player gains, next to eight abilities already in the deck, tested the same way:

| New | Gain | Existing | Gain |
|---|---|---|---|
| Sanctuary | +0.18 | Covenant | +0.40 |
| Envy | +0.10 | Snare | +0.13 |
| Mercy | +0.09 | Leviathan | +0.09 |
| Moloch | +0.07 | Belial | +0.07 |
| Michael | +0.05 | Wisdom | +0.03 |
| Gabriel | +0.04 | Abaddon | -0.01 |
| Hubris | +0.04 | Cherubim | -0.02 |
| Azazel | +0.01 | Beelzebub | -0.03 |

Noise is about ±0.04 to ±0.06 for the new abilities and ±0.06 to ±0.07 for the existing ones. Only Sanctuary's gain is well clear of noise. Mercy, Envy and Moloch probably help; the other four could be worth nothing to a computer player.

## The whole game, before and after

1,800 games for each column, all eight abilities together. The same strong players and the same starting deals were used before and after.

| Measure | 3 players, today | 3 players, new | 4 players, today | 4 players, new |
|---|---|---|---|---|
| The world falls | 48% | 47% | 39% | 40% |
| Offer / Gather / Exalt / pass | 38 / 31 / 28 / 4% | 38 / 31 / 27 / 4% | 35 / 33 / 28 / 3% | 35 / 34 / 28 / 3% |
| No one can win | 6% | 5% | 3% | 3% |
| Lowest and highest card | 0.90 to 1.09 | 0.87 to 1.08 | 0.84 to 1.18 | 0.87 to 1.12 |
| Points leader after Day 3 wins | 44% | 41% | 36% | 36% |
| Worst and best seat | 0.88, 1.02 | 0.86, 1.10 | 0.80, 1.03 | 0.86, 1.12 |

Noise: about 1.2 points on how often the world falls and on the leader, 0.5 on games no one can win, 0.06 on a single-copy card and 0.04 on a seat. **No difference in this table is clearly larger than noise.** The cards row counts anyone who held the card at any time.

A second, simpler kind of player (the site's own computer player) agrees. Over 30,000 games a column, the world falls 41% → 40% with 3 players and 42% → 41% with 4, and every card stays between 0.80 and 1.05. It rates Sanctuary highest too, at +0.18 with 3 players and +0.29 with 4.

### Checked again on the built game

After the eight were built into the real engine, the same test was run again: 1,800 new games at each player count for the strong player and 30,000 for the site's own. The results above still hold.

| Measure | 3 players, strong | 4 players, strong | 3 players, site | 4 players, site |
|---|---|---|---|---|
| The world falls | 47% | 41% | 40% | 41% |
| Offer / Gather / Exalt / pass | 38 / 31 / 27 / 4% | 35 / 34 / 28 / 3% | 39 / 34 / 27 / 0% | 35 / 35 / 30 / 0% |
| No one can win | 6% | 3% | 13% | 12% |
| Lowest and highest card | 0.83 to 1.10 | 0.83 to 1.08 | 0.79 to 0.99 | 0.80 to 1.05 |
| Points leader after Day 3 wins | 44% | 34% | 35% | 30% |
| Worst and best seat | 0.85, 1.02 | 0.83, 1.08 | 0.86, 0.89 | 0.87, 0.90 |

**The site's computer players use all eight.** Holding a card with its ability switched on, against the same deals with it off, changed their win share by this much (30,000 games at each player count, noise about ±0.02):

| Card | 3 players | 4 players |
|---|---|---|
| Sanctuary | +0.14 | +0.28 |
| Michael | +0.06 | +0.10 |
| Envy | +0.06 | +0.07 |
| Mercy | +0.03 | +0.05 |
| Azazel | +0.03 | +0.05 |
| Hubris | +0.02 | +0.03 |
| Moloch | +0.01 | +0.02 |
| Gabriel | +0.01 | 0.00 |

Gabriel is worth about nothing to them: what it learns matters most to players who talk.

## Eight new abilities, or fewer?

I recommended eight. They come down to about five ideas, which softens the reading cost:

- **Michael and Moloch** are one sentence with the color swapped.
- **Mercy, Hubris and Sanctuary** each answer the same moment, losing a card on a dark Day.
- **Gabriel** starts like Belial, which looks at a facedown Altar card and may swap it.
- **Envy and Azazel** each add one new idea.

The alternative is to reuse eight abilities already in the deck. That adds nothing to learn, and it is also balanced: a quick test with the site's computer player gave gains of -0.01 to +0.11. But it makes these named cards extra copies of others, and it adds no new choices about the Altar. If reading proves slow at the table, this is the fallback.

## What only people can answer

Computer players don't talk, bluff or bargain, so their results say little about these:

- **Mercy:** do players strike deals over who is spared?
- **Gabriel:** do they lie about what they saw?
- **Azazel:** does a facedown Offer cause suspicion, or just confusion? The study left facedown Offers out of the rules for everyone; this brings back one a Day, for one card.
- **Reading:** do 28 abilities slow the table?
- **Fun:** a card can be balanced and still dull. Hubris and Michael are the likeliest.

## Things to watch

- **Sanctuary** is the strongest of the eight. If it dominates at the table, use its runner-up. That one measured -0.04 ±0.06, but it makes a card on the Altar safe, which goes against principle 3.
- **Glory for helping.** `vision.md` warns against paying players for what should be a sacrifice. Michael and Mercy lean that way, at 1 Glory a Day.
- **Envy needs a little memory:** which face-up cards were Offered by someone else today. "When you Gather a face-up card, gain 1 Glory" needs none, but it pays you to take back your own Offer, and it measured stronger (+0.25 ±0.07).

## The five rulings

Approved with the eight abilities, and in rulebook v16:

- Mercy's holder decides before Hubris's holder pays.
- The price is paid in turn order, so Mercy can be lost before it gets to spare anyone.
- Scapegoat can still take a card from a player who was spared or sheltered.
- A gift that Gabriel turned face up is not an Offer, so Envy earns nothing for it.
- With Michael or Moloch, you may Gather a facedown card, look at it, then decide whether to discard it.

## How it was tested

**The game.** A fast copy of the shared-world rules, in `game/tools/sim/world/`. A test replays 400 games from the real engine and gets the same result at every move. Each proposed ability has its own test.

**The players.** The strong player tries each option by playing the rest of the game out several times. It uses a new ability in those tries, so it learns the ability's value from results. The quick player inside those tries needs a rough value for each new ability, which I set by hand to match similar existing cards. It takes a Glory bonus at face value and guesses that a facedown Offer is slightly Dark.

**Why my numbers differ from the study's.** The study's own code isn't in this repository, so I rebuilt its player from the description.

- My first version let the world fall in 66% of 4-player games and 55% of 3-player games, from only 150 and 200 different deals.
- The rules copy was not the cause, since it matches the engine.
- The cause was how that player judged its options: it counted only wins, ignoring how close the points were. A player that also counts the points margin beat it in a small test (the wins-only player took 0.71 ±0.08 of a fair share).
- With that change the world falls 39% of the time with 4 players (study: 38%) and 48% with 3 (study: 43%).
- One gap remains. The leader after Day 3 wins more often than in the study: 36% against 27% with 4 players, 44% against 33% with 3.

So every comparison here is with my own baseline, not the study's tables.

**One card at a time.** Each ability was first screened alone with the site's computer player (32,000 games at each player count). The strong player's card results come from games where all eight cards started in play and each ability was switched on in a random half. That isolates each card's effect, but it isn't the same as testing it completely alone. Azazel also had its own 2,880-game run with 3 players, because its first results there looked low (-0.11 and -0.18). With a better guess for what a facedown Offer is worth, that run gave +0.02 ±0.05; the table above combines all three.

**Dropped along the way:** a Gabriel that had to turn a card face up (-0.07 ±0.06, since it helps the next player as much as you), end-of-game bonuses for Envy and Hubris that almost never mattered, and Mercy at 2 Glory (too strong in a first look).

**To repeat it**, from `game/tools/sim` (raw results: `results/world/plain-cards.jsonl`):

```
npx tsx world/run.ts 4 1800                          # the whole game; deck=plain switches the eight off
npx tsx world/run.ts 4 1600 plant=eight mix=1        # each card, without and with its ability
npx tsx world/run.ts 4 30000 brain=policy            # the site's computer player
```

**Not checked:** games between people.
