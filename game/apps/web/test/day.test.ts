// The practice Day behind /learn: every Day a learner can play is played here, and what the page says about it is checked
// against the rules. Run by `npm test` in game/.
import { WORLD_DECK, WORLD_RULES, type Color } from '@divide/engine';
import { describe, expect, it } from 'vitest';
import { ANA, BEN, YOU, practise, type Dusk, type Practice } from '../src/world/lessons/day';

const color = (u: number) => WORLD_DECK[u].def.color;
const sum = (uids: number[], c: Color) => uids.filter((u) => color(u) === c).reduce((t, u) => t + WORLD_DECK[u].strength, 0);
const lean = (uids: number[]): Color | null => { const d = sum(uids, 'light') - sum(uids, 'dark'); return d > 0 ? 'light' : d < 0 ? 'dark' : null; };

/** Every full list of three choices: the gift, then two moves. */
const days: { choices: string[]; day: Practice; dusk: Dusk }[] = [];
const asked: { choices: string[]; day: Practice }[] = [];
(function play(choices: string[]) {
  const day = practise(choices);
  if (day.dusk) { days.push({ choices, day, dusk: day.dusk }); return; }
  asked.push({ choices, day });
  for (const o of day.options) play([...choices, o]);
})([]);

describe('the practice Day', () => {
  it('always asks for a gift and then two moves, and always reaches the Evening', () => {
    expect(days.length).toBeGreaterThan(500);
    for (const { choices, day } of days) {
      expect(choices).toHaveLength(3);
      for (const lap of day.laps) expect(lap.map((b) => b.seat), choices.join()).toEqual([YOU, ANA, BEN]);
    }
  });

  it('only ever asks for something the page has a button for', () => {
    for (const { choices, day } of asked) {
      expect(day.options.length, choices.join()).toBeGreaterThan(0);
      // Passing is allowed, but the lesson does not teach it.
      for (const o of day.options) expect(o).toMatch(choices.length ? /^(offer|offerc|exalt):\d+$|^gather:(hand|choir):\d+$|^pass$/ : /^card:\d+$/);
    }
  });

  it('gives the same Day for the same choices, so going back and choosing again is safe', () => {
    const [a, b] = [days[0], days[days.length - 1]];
    const first = JSON.stringify(practise(a.choices));
    practise(b.choices);
    expect(JSON.stringify(practise(a.choices))).toBe(first);
    expect(practise(a.choices.slice(0, 2)).laps[0]).toEqual(a.day.laps[0]);
  });

  it('hides what the learner may not see: the gifts, and a facedown card someone else takes', () => {
    for (const { day } of days) {
      expect(day.gifted!.altar.map((a) => [a.uid, a.by])).toEqual([[null, null], [null, null], [null, null]]);
      for (const b of day.laps.flat()) if (b.seat !== YOU && b.kind === 'gather' && !b.yours) expect(b.uid).toBeNull();
    }
  });

  it('adds up the Altar as the page shows it: Light, minus Dark, minus the learner\'s Abaddon', () => {
    for (const { choices, dusk: d } of days) {
      const why = choices.join();
      expect(d.light, why).toBe(sum(d.altar.map((a) => a.uid), 'light'));
      expect(d.dark, why).toBe(sum(d.altar.map((a) => a.uid), 'dark'));
      expect(d.abaddon, why).toBe(d.choir.filter((u) => WORLD_DECK[u].def.ability === 'abaddon').length);
      expect(d.light - d.dark - d.abaddon, why).toBe(d.total);
      expect(d.need, why).toBe(WORLD_RULES.need[0]);
      expect(d.held, why).toBe(d.total >= d.need);
      expect(d.steps, why).toBe(d.held ? 0 : d.need - d.total >= WORLD_RULES.big ? 2 : 1);
      expect(d.ruin, why).toBe(d.steps);
    }
  });

  it('pays the Evening as the page says: 1 Glory if the Choir matches, or 2 if it is full', () => {
    for (const { choices, dusk: d } of days) {
      expect(d.lean, choices.join()).toBe(lean(d.choir));
      expect(d.full, choices.join()).toBe(d.choir.length === WORLD_RULES.choirMax);
      expect(d.glory, choices.join()).toBe(d.lean === (d.held ? 'light' : 'dark') ? (d.full ? 2 : 1) : 0);
    }
  });

  it('takes a Choir card on a slide only, and a Dark one if there is one', () => {
    for (const { choices, dusk: d } of days) {
      const why = choices.join();
      if (d.held || !d.choir.length) { expect(d.lost, why).toBeNull(); continue; }
      expect(d.choir, why).toContain(d.lost);
      if (d.choir.some((u) => color(u) === 'dark')) expect(color(d.lost!), why).toBe('dark');
    }
  });

  it('ends on the cards the learner holds that Evening, with nothing drawn for the next Day', () => {
    for (const { choices, day, dusk: d } of days) {
      const why = choices.join(), me = d.after.players[YOU];
      expect(me.choir, why).toEqual(d.choir.filter((u) => u !== d.lost));
      expect(me.hand, why).toEqual(day.laps[1][2].view.players[YOU].hand);
      const side = lean([...me.choir, ...me.hand!]);
      for (const [s, want] of [[d.after.outlook!.survives, 'light'], [d.after.outlook!.falls, 'dark']] as const) {
        expect(s.side, why).toBe(side);
        expect(s.eligible, why).toBe(side === want);
        expect(s.glory, why).toBe(me.glory);
        expect(s.strength, why).toBe(sum(me.choir, want));
        expect(s.total, why).toBe(s.glory + s.strength + s.hand + s.bonus);
      }
    }
  });

  it('can end every way the page has words for', () => {
    const seen = (f: (d: Dusk) => boolean) => days.some(({ dusk }) => f(dusk));
    expect(seen((d) => d.held)).toBe(true);
    expect(seen((d) => d.steps === 1)).toBe(true);
    expect(seen((d) => d.steps === 2)).toBe(true);
    expect(seen((d) => d.glory === 2)).toBe(true);
    expect(seen((d) => !d.choir.length)).toBe(true);
    for (const side of ['light', 'dark', null] as const) expect(seen((d) => d.after.outlook!.survives.side === side)).toBe(true);
  });
});
