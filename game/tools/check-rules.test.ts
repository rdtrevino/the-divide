import { describe, expect, it } from 'vitest';
import {
  checkRules,
  formatReport,
  loadRepoInputs,
  type CheckRulesInput,
  type EngineFacts,
  type Mismatch,
} from './check-rules-lib';

const CLEAN_CARDS = {
  version: 'V45',
  date: '2026-11-19',
  hosts: [
    {
      id: 'host-michael',
      name: 'Michael',
      text: "On your turn: Discard a card from another player's Choir, then discard this card.",
      openGame: true,
      number: 1,
      alignment: 'light',
      value: 1,
      cadence: 'On your turn',
      oncePerGame: false,
    },
    {
      id: 'host-hymn',
      name: 'Hymn',
      text: 'When you Offer this card, it goes face up.',
      openGame: true,
      number: 2,
      alignment: 'light',
      value: 2,
      cadence: 'When you Offer',
      oncePerGame: false,
    },
    {
      id: 'host-fig-leaves',
      name: 'Fig Leaves',
      text: 'In the Evening, before the Altar is revealed: You may take back into your hand one facedown card you Offered this Day.',
      openGame: true,
      number: 3,
      alignment: 'dark',
      value: 1,
      cadence: 'In the Evening',
      oncePerGame: false,
    },
    {
      id: 'host-lamentation',
      name: 'Lamentation',
      text: 'When you Offer this card, it goes face up.',
      openGame: true,
      number: 4,
      alignment: 'dark',
      value: 2,
      cadence: 'When you Offer',
      oncePerGame: false,
    },
    {
      id: 'host-shroud',
      name: 'Acolyte',
      text: "This card's color matches the most recent Day won: Light after a Light Day, Dark after a Dark Day. Before any Day is won, it is Light.",
      openGame: true,
      number: 5,
      alignment: 'variable',
      value: 1,
      cadence: 'Passive',
      oncePerGame: false,
    },
    {
      id: 'host-twilight',
      name: 'Twilight',
      text: 'At the end of the Day: If the other cards in your Choir hold as many Light cards as Dark cards (at least 1 each), gain 2 Glory.',
      openGame: true,
      number: 6,
      alignment: 'light',
      value: 1,
      cadence: 'At the end of the Day',
      oncePerGame: false,
    },
    {
      id: 'host-bounty',
      name: 'Bounty',
      text: 'In the Morning: You may name a player. At the end of the Day, if their Choir scored nothing, gain 1 Glory; if it scored, lose 1 Glory.',
      openGame: true,
      number: 7,
      alignment: 'dark',
      value: 1,
      cadence: 'In the Morning',
      oncePerGame: false,
    },
    {
      id: 'host-urim',
      name: 'Urim',
      text: 'On your turn: Secretly look at up to 3 facedown cards on the Altar.',
      openGame: false,
      number: 8,
      alignment: 'neutral',
      value: 0,
      cadence: 'On your turn',
      oncePerGame: false,
    },
  ],
  celestials: [
    {
      id: 'celestial-the-eclipse',
      name: 'The Eclipse',
      text: 'In the Morning: Choose a Light or Dark card in your Choir. It counts as the other color this Day.',
      openGame: true,
      numeral: 'I',
    },
    {
      id: 'celestial-the-echo',
      name: 'The Echo',
      text: 'On your turn: Use the On your turn ability of a card in another player\'s Choir, as if it were yours. Spent cards cannot be copied.',
      openGame: true,
      numeral: 'II',
    },
    {
      id: 'celestial-the-oracle',
      name: 'The Oracle',
      text: 'In the Morning: Look at the top 2 Event cards. Play one, and put the other on the bottom of the Event deck.',
      openGame: true,
      numeral: 'III',
    },
  ],
  events: [
    {
      id: 'event-creation',
      name: 'Creation',
      text: 'In the Morning, reveal 3 Host cards from the deck onto the Altar.',
      openGame: true,
    },
    {
      id: 'event-the-flood',
      name: 'The Flood',
      text: 'The abilities of Light Host cards in Choirs do not work this Day, including abilities that work on their own. The cards still score at the Reaping.',
      openGame: true,
    },
    {
      id: 'event-the-sabbath',
      name: 'The Sabbath',
      text: 'The Balance marker does not move this Day. The Reaping still occurs.',
      openGame: false,
    },
  ],
  fates: [],
};

const CLEAN_RULEBOOK = `# **THE DIVIDE: Rulebook**

**Players:** 3 or 4 | **Play Time:** 25 to 35 minutes

## **Ways to Play**

| Game | Players | What it adds |
| ----- | ----- | ----- |
| **Base game** | 3 or 4 | The Host cards. |
| **Advanced game** | 3 or 4 | Celestials and Events. |

Both use the same deck of 7 Host cards.

## **What's in the Box**

* **7 Host cards:** 3 Light, 3 Dark, and Acolyte, whose color changes. Every card is Light or Dark.
* **24 allegiance tokens:** 12 Light and 12 Dark (use 9 of each with 3 players).
* **The Tide track:** 7 spaces, one per Day.
* **3 Celestial cards** and **2 Event cards** *(Advanced)*.

### **The Places on the Table**

| Place | What it is |
| ----- | ----- |
| **Your Choir** | Your row of up to 4 face-up cards; you start with 2. |
| **Your hand** | Your hidden Host cards, normally 3, refilled each Evening. |

### **Reading a Host Card**

* **An Offering value:** Light +1 or Dark +1; Hymn and Lamentation are +2.

## **Setup**

1. **Shuffle the Host deck** (7 cards).
2. **Deal the allegiance tokens.** Use 9 Light and 9 Dark with 3 players, 12 and 12 with 4. Shuffle them facedown and deal **6 to each player**.
3. **Deal Host cards.** Each player takes a hidden hand of 3, then 2 more face up in a row in front of them: their starting Choir.

**Advanced game:** also shuffle the 2 Events and deal each player a Celestial, face up. The Dominion takes a hand of 5.

## **A Day at a Glance**

Every game lasts **7 Days**.

| Phase | Step | What happens |
| ----- | ----- | ----- |
| **Evening** | 3. The Reaping | If you Offered this Day, every Choir card of the winning color scores 2 Glory. Then *At the end of the Day* abilities. |

## **Noon: Your Turn**

| Action | What you do | What it does |
| ----- | ----- | ----- |
| **Offer** | Play 1 card or token. | A token counts **2** for its color. |

## **Evening**

1. **Reveal the Altar.** First, abilities marked *In the Evening* (Fig Leaves). Then shuffle.
2. **The Day is won.** Total the Light on the Altar against the Dark (each token counts 2 for its color).
3. **The Reaping.** Every face-up Host card in the Choir of **every player who Offered this Day**, **of the winning color, scores 2 Glory** (no offering, no harvest). Nothing is lost at the Reaping. Then resolve every ability marked *At the end of the Day*.

## **Advanced: The Nine Celestials**

| Celestial | Power |
| ----- | ----- |
| **I. The Eclipse** | In the Morning: Choose a Light or Dark card in your Choir. It counts as the other color this Day. |
| **II. The Echo** | On your turn: Use the On your turn ability of a card in another player's Choir, as if it were yours. Spent cards cannot be copied. |
| **III. The Oracle** | In the Morning: Look at the top 2 Event cards. Play one, and put the other on the bottom of the Event deck. |

## **Advanced: Event Cards**

| Event | Effect |
| ----- | ----- |
| **Creation** | In the Morning, reveal 3 Host cards from the deck onto the Altar. |
| **The Flood** | The abilities of Light Host cards in Choirs do not work this Day, including abilities that work on their own. The cards still score at the Reaping. |

## **Rulings**

### **General**

**Spent cards.** A card that says "then discard this card" goes to the discard pile as soon as its ability is used (Michael).

### **The Altar and Facedown Cards**

**Fig Leaves.** In the Evening, before the reveal, you may take one facedown card you Offered this Day back into your hand.

### **Scoring and the Reaping**

**The Eclipse.** Chosen in the Morning, before First Fruits: the chosen card counts as the other color, in your Choir, for the whole Day.

**Bounty.** Named in the Morning, settled at the end of the Day.

### **Other Cards**

**The Echo.** Copies only *On your turn* abilities, and not spent cards.

## **Glossary**

**At the end of the Day.** A timing. The ability resolves after the Choirs score at the Reaping.

**Reaping.** The Evening scoring step: if you Offered this Day, every Choir card of the winning color scores 2 Glory.
`;

const CLEAN_ENGINE_TS = `
export const DAYS = 7;
export const TOKENS_EACH = DEFAULT_RULES.tokensEach;
export const CHOIR_PAY = 2;
export const TOKEN_WEIGHT = 2;
export const OPEN_SET_ASIDE_HOSTS: readonly string[] = [H.urim];
export const OPEN_SET_ASIDE_EVENTS: readonly string[] = [E.sabbath];
export function createState(cfg: GameConfig) {
  if (cfg.players.length < 3 || cfg.players.length > 4) throw new Error('The Divide is for 3 or 4 players.');
}
export const STARTING_CHOIR = 2;
export function* morning(s: GameState) {
  const oracle = s.players.find((p) => p.celestial === C.oracle);
  const eclipse = s.players.find((p) => p.celestial === C.eclipse);
  if (hasActive(s, p.seat, H.bounty)) {
    yield* chooseOne(s, p.seat, 'bounty.player', 'Bounty: name a player. At the end of the Day, if their Choir scored nothing, gain 1; if it scored, lose 1.');
  }
  if (s.currentEvent === E.creation) {}
}
export function* evening(s: GameState, finalDay: boolean) {
  if (hasActive(s, seat, H.figLeaves)) {}
  yield* reaping(s, tide, order);
}
export function* reaping(s: GameState, tide: TideRecord, order: Seat[]) {
  if (!p.offeredToday) continue;
  if (hasActive(s, seat, H.twilight)) {}
  if (hasActive(s, seat, H.bounty)) {}
}
`;

const CLEAN_ABILITIES_TS = `
function repeatable(id: string): boolean {
  const a = TURN[id];
  return !!a && !a.once && !a.spent;
}
export const TURN: Record<string, TurnAbility> = {
  [H.michael]: {
    spent: true,
    can: () => true,
    *run() {},
  },
  [C.echo]: {
    once: 'day',
    can: () => true,
    *run() {},
  },
};
`;

const CLEAN_CORE_TS = `
export const baseHandLimit = (s: GameState, seat: Seat) => (isCelestial(s, seat, C.dominion) ? 5 : 3);
export const CHOIR_LIMIT = 4;
`;

const CLEAN_TRIGGERS_TS = `
export function* morningTriggers(s: GameState) {}
export function* endOfDayTriggers(s: GameState) {}
`;

const CLEAN_RULES_TS = `
export const DEFAULT_RULES: CoreRules = { tokensEach: 6, devotion: 0 };
`;

const CLEAN_FACTS: EngineFacts = {
  days: 7,
  tokensEach: 6,
  choirLimit: 4,
  startingChoir: 2,
  choirPay: 2,
  tokenWeight: 2,
  openSetAsideHosts: ['host-urim'],
  openSetAsideEvents: ['event-the-sabbath'],
  minPlayers: 3,
  maxPlayers: 4,
  baseHandLimit: 3,
  dominionHandLimit: 5,
};

function makeInput(overrides: Partial<CheckRulesInput> = {}): CheckRulesInput {
  const json = JSON.stringify(CLEAN_CARDS, null, 2);
  return {
    rulebook: { file: 'rules/The_Divide_Rulebook_v15.md', content: CLEAN_RULEBOOK },
    cardsJson: { file: 'cards/cards.json', content: json },
    engineCardsJson: { file: 'game/packages/engine/src/cards.data.json', content: json },
    engineTs: { file: 'game/packages/engine/src/engine.ts', content: CLEAN_ENGINE_TS },
    abilitiesTs: { file: 'game/packages/engine/src/abilities.ts', content: CLEAN_ABILITIES_TS },
    triggersTs: { file: 'game/packages/engine/src/triggers.ts', content: CLEAN_TRIGGERS_TS },
    coreTs: { file: 'game/packages/engine/src/core.ts', content: CLEAN_CORE_TS },
    rulesTs: { file: 'game/packages/engine/src/rules.ts', content: CLEAN_RULES_TS },
    engineFacts: CLEAN_FACTS,
    ...overrides,
  };
}

describe('checkRules', () => {
  it('returns zero mismatches when rulebook, card files and engine all agree', () => {
    const mismatches = checkRules(makeInput());
    expect(mismatches).toEqual([]);
  });

  it('flags differences between cards/cards.json and engine cards.data.json with line numbers', () => {
    const mutated = structuredClone(CLEAN_CARDS);
    mutated.hosts[0].text = 'On your turn: Different text.';
    const mismatches = checkRules(
      makeInput({
        engineCardsJson: {
          file: 'game/packages/engine/src/cards.data.json',
          content: JSON.stringify(mutated, null, 2),
        },
      }),
    );
    expect(mismatches.some((m) => m.category === 'card-sync' && m.subject === 'Michael')).toBe(true);
    const m = mismatches.find((x) => x.category === 'card-sync' && x.subject === 'Michael')!;
    expect(m.left.file).toBe('cards/cards.json');
    expect(m.left.line).toBeGreaterThan(1);
    expect(m.right.file).toBe('game/packages/engine/src/cards.data.json');
    expect(m.right.line).toBeGreaterThan(1);
  });

  it('flags a missing card in engine cards.data.json', () => {
    const mutated = structuredClone(CLEAN_CARDS);
    mutated.events = mutated.events.filter((e) => e.id !== 'event-the-flood');
    const mismatches = checkRules(
      makeInput({
        engineCardsJson: {
          file: 'game/packages/engine/src/cards.data.json',
          content: JSON.stringify(mutated, null, 2),
        },
      }),
    );
    expect(mismatches.some((m) => m.category === 'card-sync' && m.subject === 'The Flood')).toBe(true);
  });

  it('flags when the rulebook lists a card under the wrong timing label', () => {
    const badRulebook = CLEAN_RULEBOOK.replace(
      'abilities marked *In the Evening* (Fig Leaves)',
      'abilities marked *In the Evening* (Fig Leaves; in the Advanced game, the Eclipse)',
    );
    const mismatches = checkRules(
      makeInput({
        rulebook: { file: 'rules/The_Divide_Rulebook_v15.md', content: badRulebook },
      }),
    );
    expect(mismatches.some((m) => m.category === 'timing' && m.subject === 'The Eclipse')).toBe(true);
  });

  it('flags when a card cadence in cards.json disagrees with its own text timing prefix', () => {
    const mutated = structuredClone(CLEAN_CARDS);
    mutated.hosts[5].cadence = 'At the Reaping'; // Twilight text starts with "At the end of the Day:"
    const json = JSON.stringify(mutated, null, 2);
    const mismatches = checkRules(
      makeInput({
        cardsJson: { file: 'cards/cards.json', content: json },
        engineCardsJson: { file: 'game/packages/engine/src/cards.data.json', content: json },
      }),
    );
    expect(mismatches.some((m) => m.category === 'timing' && m.subject === 'Twilight')).toBe(true);
  });

  it('flags when an At the end of the Day card runs before reaping() in the engine', () => {
    const badEngine = CLEAN_ENGINE_TS.replace(
      'yield* reaping(s, tide, order);',
      'if (hasActive(s, seat, H.twilight)) {}\n  yield* reaping(s, tide, order);',
    ).replace('if (hasActive(s, seat, H.twilight)) {}\n  if (hasActive(s, seat, H.bounty)) {}', 'if (hasActive(s, seat, H.bounty)) {}');
    const mismatches = checkRules(
      makeInput({
        engineTs: { file: 'game/packages/engine/src/engine.ts', content: badEngine },
      }),
    );
    expect(mismatches.some((m) => m.category === 'timing' && m.subject === 'Twilight')).toBe(true);
  });

  it('flags references to Neutral cards when no active Host card is Neutral', () => {
    const badRulebook = CLEAN_RULEBOOK.replace(
      'The cards still score at the Reaping.',
      'The cards still score at the Reaping. Neutral cards are unaffected.',
    );
    const mutated = structuredClone(CLEAN_CARDS);
    mutated.events[0].text += ' Neutral cards are unaffected.';
    const json = JSON.stringify(mutated, null, 2);
    const mismatches = checkRules(
      makeInput({
        rulebook: { file: 'rules/The_Divide_Rulebook_v15.md', content: badRulebook },
        cardsJson: { file: 'cards/cards.json', content: json },
        engineCardsJson: { file: 'game/packages/engine/src/cards.data.json', content: json },
      }),
    );
    const colorIssues = mismatches.filter((m) => m.category === 'card-colors');
    expect(colorIssues.length).toBeGreaterThanOrEqual(2);
  });

  it('flags player count or deck count mismatches between rulebook, data and engine', () => {
    const badRulebook = CLEAN_RULEBOOK.replace('**Players:** 3 or 4', '**Players:** 3 to 6').replace(
      'Both use the same deck of 7 Host cards.',
      'Both use the same deck of 99 Host cards.',
    );
    const mismatches = checkRules(
      makeInput({
        rulebook: { file: 'rules/The_Divide_Rulebook_v15.md', content: badRulebook },
      }),
    );
    expect(mismatches.some((m) => m.category === 'counts' && m.subject.includes('Player count'))).toBe(true);
    expect(mismatches.some((m) => m.category === 'counts' && m.subject.includes('Host deck'))).toBe(true);
  });

  it('flags an unknown or retired card named in the rulebook', () => {
    const badRulebook = CLEAN_RULEBOOK.replace(
      '### **Other Cards**',
      '### **Other Cards**\n\n**Urim.** Retired card named in rulings.',
    );
    const mismatches = checkRules(
      makeInput({
        rulebook: { file: 'rules/The_Divide_Rulebook_v15.md', content: badRulebook },
      }),
    );
    expect(mismatches.some((m) => m.category === 'card-existence' && m.subject === 'Urim')).toBe(true);
  });

  it('flags when the engine allows The Echo to copy spent cards', () => {
    const badAbilities = `
function repeatable(id: string): boolean {
  const a = TURN[id];
  return !!a && !a.once;
}
export const TURN: Record<string, TurnAbility> = {
  [H.michael]: {
    can: () => true,
    *run() {},
  },
  [C.echo]: {
    once: 'day',
    can: () => true,
    *run() {},
  },
};
`;
    const mismatches = checkRules(
      makeInput({
        abilitiesTs: { file: 'game/packages/engine/src/abilities.ts', content: badAbilities },
      }),
    );
    expect(mismatches.some((m) => m.category === 'engine-rule' && m.subject === 'The Echo')).toBe(true);
  });

  it('flags stale engine prompts that claim Glory is lost at the Reaping', () => {
    const badEngine = CLEAN_ENGINE_TS.replace(
      'Bounty: name a player. At the end of the Day, if their Choir scored nothing, gain 1; if it scored, lose 1.',
      'Bounty: name a player. If they lose Glory at the Reaping, you gain 1; if they gain, you lose 1.',
    );
    const mismatches = checkRules(
      makeInput({
        engineTs: { file: 'game/packages/engine/src/engine.ts', content: badEngine },
      }),
    );
    expect(mismatches.some((m) => m.category === 'engine-rule' && m.subject === 'Bounty')).toBe(true);
  });

  it('flags Reaping summaries in the rulebook that omit the Offered requirement', () => {
    const badRulebook = CLEAN_RULEBOOK.replace(
      'If you Offered this Day, every Choir card of the winning color scores 2 Glory. Then *At the end of the Day* abilities.',
      'Every Choir card of the winning color scores 2 Glory. Then *At the end of the Day* abilities.',
    );
    const mismatches = checkRules(
      makeInput({
        rulebook: { file: 'rules/The_Divide_Rulebook_v15.md', content: badRulebook },
      }),
    );
    expect(mismatches.some((m) => m.category === 'rulebook-consistency' && m.subject.includes('Reaping'))).toBe(true);
  });

  it('flags when a Celestial or Event table entry in the rulebook differs from cards.json', () => {
    const badRulebook = CLEAN_RULEBOOK.replace(
      'In the Morning, reveal 3 Host cards from the deck onto the Altar.',
      'In the Morning, reveal 4 Host cards from the deck onto the Altar.',
    );
    const mismatches = checkRules(
      makeInput({
        rulebook: { file: 'rules/The_Divide_Rulebook_v15.md', content: badRulebook },
      }),
    );
    expect(mismatches.some((m) => m.category === 'card-sync' && m.subject === 'Creation')).toBe(true);
  });

  it('formats a clean pass message when there are zero mismatches', () => {
    expect(formatReport([])).toContain('0 mismatches');
  });

  it('formats a readable report with file and line numbers for both sides', () => {
    const badRulebook = CLEAN_RULEBOOK.replace('**Players:** 3 or 4', '**Players:** 3 to 6');
    const mismatches = checkRules(
      makeInput({
        rulebook: { file: 'rules/The_Divide_Rulebook_v15.md', content: badRulebook },
      }),
    );
    const report = formatReport(mismatches);
    expect(report).toContain('rules/The_Divide_Rulebook_v15.md:');
    expect(report).toContain('game/packages/engine/src/engine.ts:');
  });

  it('reports expected statement not found when a required rulebook statement is missing', () => {
    const missingPlayers = CLEAN_RULEBOOK.replace('**Players:** 3 or 4 | **Play Time:** 25 to 35 minutes', '**Play Time:** 25 to 35 minutes');
    const mismatches = checkRules(
      makeInput({
        rulebook: { file: 'rules/The_Divide_Rulebook_v15.md', content: missingPlayers },
      }),
    );
    const missing = mismatches.find(
      (m) => m.category === 'counts' && m.subject === 'Player count' && /expected statement not found/i.test(m.message),
    );
    expect(missing).toBeDefined();
    expect(missing!.left.line).toBe(0);
    expect(formatReport([missing!])).toContain('rules/The_Divide_Rulebook_v15.md (line not found)');
  });

  it('reports when an expected rulebook section (Celestials, Events, Rulings) is missing', () => {
    const missingEvents = CLEAN_RULEBOOK.replace('## **Advanced: Event Cards**', '## **Other Stuff**');
    const mismatches = checkRules(
      makeInput({
        rulebook: { file: 'rules/The_Divide_Rulebook_v15.md', content: missingEvents },
      }),
    );
    const missing = mismatches.find(
      (m) => m.category === 'card-existence' && /Events/i.test(m.subject) && /expected.*not found/i.test(m.message),
    );
    expect(missing).toBeDefined();
    expect(missing!.left.line).toBe(0);
  });

  it('reports missing engine bounds instead of silently falling back to hard-coded defaults', () => {
    const mismatches = checkRules(
      makeInput({
        engineFacts: { ...CLEAN_FACTS, minPlayers: null, maxPlayers: null, baseHandLimit: null, dominionHandLimit: null },
      }),
    );
    expect(mismatches.some((m) => m.category === 'counts' && m.subject === 'Player count' && /not found/i.test(m.message))).toBe(true);
    expect(mismatches.some((m) => m.category === 'counts' && m.subject === 'Hand limit' && /not found/i.test(m.message))).toBe(true);
  });

  it('reports line miss rather than line 1 when an expected engine anchor is absent', () => {
    const badRulebook = CLEAN_RULEBOOK.replace('Every game lasts **7 Days**.', 'Every game lasts **9 Days**.');
    const strippedEngine = CLEAN_ENGINE_TS.replace('export const DAYS = 7;', '// days removed');
    const mismatches = checkRules(
      makeInput({
        rulebook: { file: 'rules/The_Divide_Rulebook_v15.md', content: badRulebook },
        engineTs: { file: 'game/packages/engine/src/engine.ts', content: strippedEngine },
      }),
    );
    const daysMismatch = mismatches.find((m) => m.category === 'counts' && m.subject === 'Days per game');
    expect(daysMismatch).toBeDefined();
    expect(daysMismatch!.right.line).toBe(0);
    expect(formatReport([daysMismatch!])).toContain('(line not found)');
  });

  // The real-repository tests are report-only: they prove the checker runs on the real files and that every
  // mismatch it returns is well formed. They must never fail because the rulebook, cards or engine changed,
  // so they assert no wording, no count of mismatches, and accept a not-found location (line 0).
  // What a line-0 location looks like is pinned in the fixture tests above.
  const CATEGORIES = ['card-sync', 'counts', 'card-colors', 'card-existence', 'timing', 'engine-rule', 'rulebook-consistency'];

  function expectWellFormed(inputs: CheckRulesInput, mismatches: Mismatch[]): void {
    const lineCounts = new Map<string, number>();
    for (const value of Object.values(inputs)) {
      if (value && typeof value === 'object' && 'file' in value && 'content' in value) {
        lineCounts.set(value.file, value.content.split(/\r?\n/).length);
      }
    }
    expect(Array.isArray(mismatches)).toBe(true);
    for (const m of mismatches) {
      const label = `[${m.category}] ${m.subject}`;
      expect(CATEGORIES, label).toContain(m.category);
      expect(typeof m.subject, label).toBe('string');
      expect(m.message.length, label).toBeGreaterThan(0);
      for (const loc of [m.left, m.right]) {
        expect(lineCounts.has(loc.file), `${label}: ${loc.file} is one of the checked files`).toBe(true);
        expect(typeof loc.detail, label).toBe('string');
        // 0 means "not found" (a missing statement, heading or engine anchor); otherwise a real line of that file.
        expect(Number.isInteger(loc.line), `${label}: ${loc.file} line ${loc.line}`).toBe(true);
        expect(loc.line, `${label}: ${loc.file}`).toBeGreaterThanOrEqual(0);
        expect(loc.line, `${label}: ${loc.file}`).toBeLessThanOrEqual(lineCounts.get(loc.file) ?? 0);
      }
    }
    // The report must format whatever came back.
    expect(formatReport(mismatches).length).toBeGreaterThan(0);
  }

  it('runs cleanly against the real repository files and returns well-formed mismatches', () => {
    const inputs = loadRepoInputs();
    expectWellFormed(inputs, checkRules(inputs));
  });

  it('stays report-only when the real rulebook loses every statement and heading the checker looks for', () => {
    // Stands in for any rewording of the rulebook: with no text at all, every required statement and
    // section heading is "not found" (line 0), and that must be reported, not thrown or failed on.
    const real = loadRepoInputs();
    const inputs: CheckRulesInput = { ...real, rulebook: { ...real.rulebook, content: '' } };
    const mismatches = checkRules(inputs);
    expectWellFormed(inputs, mismatches);
    const notFound = mismatches.filter((m) => m.left.file === inputs.rulebook.file && m.left.line === 0);
    expect(notFound.length).toBeGreaterThan(0);
    expect(formatReport(notFound)).toContain(`${inputs.rulebook.file} (line not found)`);
  });

  it('stays report-only when the engine anchors the checker reads are gone from the real engine files', () => {
    // Stands in for an engine refactor that moves or renames what the checker's patterns look for.
    const real = loadRepoInputs();
    const inputs: CheckRulesInput = {
      ...real,
      engineTs: { ...real.engineTs, content: '' },
      abilitiesTs: { ...real.abilitiesTs, content: '' },
      triggersTs: { ...real.triggersTs, content: '' },
      coreTs: { ...real.coreTs, content: '' },
      rulesTs: { ...real.rulesTs, content: '' },
      engineFacts: { ...real.engineFacts, minPlayers: null, maxPlayers: null, baseHandLimit: null, dominionHandLimit: null },
    };
    expectWellFormed(inputs, checkRules(inputs));
  });
});
