import { describe, expect, it } from 'vitest';
import { WORLD_DECK, WORLD_RULES, WorldGame, scoreFor, worldBotAnswer, worldViewFor, type WorldState } from '../src';
import type { GameConfig } from '../src/types';

const config = (n: number, seed = 1): GameConfig => ({ seed, mode: 'open', players: Array.from({ length: n }, (_, i) => ({ name: 'ABCD'[i], isBot: true })) });
/** A copy of a card by name and strength. */
const uid = (name: string, strength?: number) => WORLD_DECK.find((c) => c.def.name === name && (strength === undefined || c.strength === strength))!.uid;

interface Deal { choirs?: number[][]; hands?: number[][]; ruin?: number; day?: number }
/** A 3 player game dealt exactly as given; A goes first. Every other card is in the deck. */
function deal(d: Deal) {
  return new WorldGame(config(3), (s: WorldState) => {
    const used = new Set([...(d.choirs ?? []).flat(), ...(d.hands ?? []).flat()]);
    s.players.forEach((p, i) => { p.choir = [...(d.choirs?.[i] ?? [])]; p.hand = [...(d.hands?.[i] ?? [])]; });
    s.deck = WORLD_DECK.map((c) => c.uid).filter((u) => !used.has(u));
    s.first = 0;
    s.ruin = d.ruin ?? 0;
    s.day = d.day ?? 1;
  });
}
/** Answer the open decision of a seat. */
function say(g: WorldGame, seat: number, ...choice: string[]) {
  const d = g.waitingOn(seat)[0];
  if (!d) throw new Error(`Nothing for ${seat}; open: ${g.pending.map((x) => `${x.seat}:${x.tag}`)}`);
  g.answer(seat, d.id, choice);
}
const passAll = (g: WorldGame) => { const day = g.state.day; while (!g.over && g.state.day === day && g.pending[0]?.tag === 'action') say(g, g.pending[0].seat, 'pass'); };
const give = (g: WorldGame, gifts: number[]) => gifts.forEach((u, i) => { if (g.waitingOn(i).length) say(g, i, `card:${u}`); });
/** Any Light or Dark card of a strength, for hands and gifts. */
const L = (n: number) => uid(n === 2 ? 'Mercy' : 'Wisdom', n);
const D = (n: number) => uid(n === 2 ? 'Envy' : 'Snare', n);

describe('the shared-world deck', () => {
  it('has 68 cards: 28 abilities, 20 with three copies and 8 with one, half of them Light', () => {
    expect(WORLD_DECK.length).toBe(68);
    expect(WORLD_DECK.filter((c) => c.def.color === 'light').length).toBe(34);
    const copies = new Map<string, number>();
    for (const c of WORLD_DECK) copies.set(c.def.ability, (copies.get(c.def.ability) ?? 0) + 1);
    expect([...copies.values()].filter((n) => n === 3).length).toBe(20);
    expect([...copies.values()].filter((n) => n === 1).length).toBe(8);
  });
});

describe('a Day', () => {
  it('takes one facedown card from everyone, then two laps of one action each', () => {
    const g = new WorldGame(config(4));
    expect(g.pending.map((d) => d.tag)).toEqual(['gift', 'gift', 'gift', 'gift']);
    for (const d of [...g.pending]) g.answer(d.seat, d.id, [d.options[0].id]);
    expect(g.state.altar.every((a) => a.facedown && a.by === null)).toBe(true);
    const seats: number[] = [];
    while (g.pending[0]?.tag === 'action') { seats.push(g.pending[0].seat); say(g, g.pending[0].seat, 'pass'); }
    const f = seats[0];
    expect(seats).toEqual([0, 1, 2, 3, 0, 1, 2, 3].map((i) => (f + i) % 4));
    expect(g.state.first).toBe((f + 1) % 4);
  });

  it('an Offer goes face up, pays 1 Glory, and the next player may take it into hand or Choir', () => {
    const g = deal({ hands: [[L(3), L(1)], [L(2)], [D(2)]] });
    give(g, [L(1), L(2), D(2)]);
    say(g, 0, `offer:${L(3)}`);
    expect(g.state.players[0].glory).toBe(1);
    const slot = g.state.altar.find((a) => a.uid === L(3))!;
    expect(slot).toMatchObject({ facedown: false, by: 0 });
    const ids = g.waitingOn(1)[0].options.map((o) => o.id);
    expect(ids).toContain(`gather:hand:${slot.key}`);
    say(g, 1, `gather:choir:${slot.key}`);
    expect(g.state.players[1].choir).toEqual([L(3)]);
  });

  it('a full Choir discards one card before a fifth enters', () => {
    const full = [uid('Hymn', 1), uid('Hymn', 2), uid('Hymn', 3), uid('Martyr', 1)];
    const g = deal({ choirs: [full], hands: [[L(3), L(1)], [L(2)], [D(2)]] });
    give(g, [L(1), L(2), D(2)]);
    say(g, 0, `exalt:${L(3)}`);
    expect(g.pending[0].tag).toBe('makeRoom');
    expect(g.pending[0].options.map((o) => o.id)).toEqual(full.map((u) => `card:${u}`));
    say(g, 0, `card:${full[0]}`);
    expect(g.state.players[0].choir).toEqual([...full.slice(1), L(3)]);
  });

  it('draws 2 and discards down to 5', () => {
    const g = deal({ hands: [[L(1), L(2), L(3), D(1), D(2), D(3)], [], []] });
    say(g, 0, `card:${L(2)}`);
    passAll(g);
    const d = g.waitingOn(0).find((x) => x.tag === 'handLimit')!;
    expect(d.min).toBe(2);
    say(g, 0, `card:${L(1)}`, `card:${L(3)}`);
    expect(g.state.players[0].hand.length).toBe(5);
  });
});

describe('the Evening', () => {
  const evening = (gifts: number[], more: Deal = {}) => { const g = deal({ ...more, hands: gifts.map((u) => [u]) }); give(g, gifts); passAll(g); return g; };

  it('holds when the Light needed is met', () => {
    const g = evening([L(1), L(2), D(2)]);
    expect(g.state.days[0]).toMatchObject({ total: 1, need: 1, move: 0, ruin: 0 });
  });
  it('slides one step when short, two when 5 or more short', () => {
    expect(evening([L(1), L(2), D(3)]).state.days[0]).toMatchObject({ total: 0, move: 1, ruin: 1 });
    expect(evening([D(1), D(3), L(1)]).state.days[0]).toMatchObject({ total: -3, move: 1 });
    expect(evening([D(1), D(3), uid('Envy')]).state.days[0]).toMatchObject({ total: -6, move: 2, ruin: 2 });
  });
  it('climbs back a step when 5 or more over, never above the start', () => {
    expect(evening([L(1), L(2), uid('Gabriel')], { ruin: 2 }).state.days[0]).toMatchObject({ total: 6, move: -1, ruin: 1 });
    expect(evening([L(1), L(2), uid('Gabriel')]).state.days[0]).toMatchObject({ move: 0, ruin: 0 });
  });
  it('pays 1 Glory for a Choir that matches the Day, 2 when it is full, nothing when tied', () => {
    const g = evening([L(1), L(2), D(2)], { choirs: [[uid('Michael')], [uid('Hymn', 1), uid('Martyr', 1), uid('Martyr', 2), uid('Martyr', 3)], [uid('Gabriel'), uid('Azazel')]] });
    expect(g.state.players.map((p) => p.glory)).toEqual([1, 2, 0]);
  });
  it('on a dark Day the player to the left picks the card lost, a Dark one first', () => {
    const g = evening([D(1), D(2), L(1)], { choirs: [[uid('Michael'), uid('Azazel'), uid('Moloch')], [], []] });
    const d = g.pending[0];
    expect(d).toMatchObject({ seat: 1, tag: 'lose' });
    expect(d.options.map((o) => o.id)).toEqual([`card:${uid('Azazel')}`, `card:${uid('Moloch')}`]);
  });
  it('the world falls on the fifth step, and the game ends before any cards are lost', () => {
    const g = evening([D(1), D(2), L(1)], { ruin: 4, choirs: [[uid('Azazel')], [uid('Michael')], []] });
    expect(g.over).toBe(true);
    expect(g.state.result).toMatchObject({ survived: false, winners: [0] });
    expect(g.state.players[1].choir.length).toBe(1);
  });
});

describe('the end', () => {
  it('only the side that matches the world can win; if no one is on it, everyone loses', () => {
    const g = deal({ day: 7, hands: [[uid('Gabriel')], [uid('Mercy')], [L(1)]], choirs: [[uid('Azazel'), uid('Moloch')], [uid('Envy')], [uid('Hubris')]] });
    give(g, [uid('Gabriel'), uid('Mercy'), L(1)]);
    passAll(g);
    expect(g.over).toBe(true);
    expect(g.state.result).toMatchObject({ survived: true, winners: [] });
  });
  it('counts strength for sides, and Glory, matching Choir strength and 1 a hand card for points', () => {
    const g = deal({ choirs: [[uid('Michael'), uid('Azazel')]], hands: [[uid('Mercy'), uid('Envy'), L(1)]] });
    g.state.players[0].glory = 4;
    expect(scoreFor(g.state, 0, true, true)).toMatchObject({ light: 6, dark: 5, side: 'light', eligible: true, strength: 3, hand: 2, total: 9 });
    expect(scoreFor(g.state, 0, false)).toMatchObject({ eligible: false });
  });
  it('Tree of Life, Jubilee, Knowledge, Legion and markers add up', () => {
    const g = deal({ choirs: [[uid('Tree of Life', 2), uid('Jubilee', 1), uid('Knowledge', 1), uid('Providence', 2)], [uid('Legion', 1), uid('Mammon', 2), uid('Azazel')]], hands: [[uid('Mercy'), uid('Gabriel')]] });
    g.state.markers[uid('Providence', 2)] = 3;
    g.state.markers[uid('Mammon', 2)] = 2;
    // Tree 3 others, Jubilee 4 Light cards, 3 markers; the hand pays 2 a card.
    expect(scoreFor(g.state, 0, true, true)).toMatchObject({ strength: 6, bonus: 10, hand: 4 });
    expect(scoreFor(g.state, 0, true, false).bonus).toBe(6);
    expect(scoreFor(g.state, 1, false)).toMatchObject({ strength: 6, bonus: 4 });
  });
});

describe('abilities during the Day', () => {
  it('Covenant adds Glory on a match; Providence grows when the world holds', () => {
    const g = deal({ choirs: [[uid('Covenant', 1), uid('Providence', 2)]], hands: [[L(1)], [L(2)], []] });
    give(g, [L(1), L(2)]);
    passAll(g);
    expect(g.state.players[0].glory).toBe(2);
    expect(g.state.markers[uid('Providence', 2)]).toBe(1);
  });
  it('Wisdom draws on an Offer, once a Day', () => {
    const g = deal({ choirs: [[uid('Wisdom', 2)]], hands: [[L(1), D(1), D(2)], [L(2)], [uid('Michael')]] });
    give(g, [L(1), L(2), uid('Michael')]);
    say(g, 0, `offer:${D(1)}`);
    expect(g.state.players[0].hand.length).toBe(2);
    say(g, 1, 'pass'); say(g, 2, 'pass');
    say(g, 0, `offer:${D(2)}`);
    expect(g.state.players[0].hand.length).toBe(1);
  });
  it('Belial looks at a facedown card and may swap it, and only its owner knows', () => {
    const g = deal({ choirs: [[uid('Belial', 2)]], hands: [[L(1), D(1), D(3)], [L(2)], [uid('Michael')]] });
    give(g, [L(1), L(2), uid('Michael')]);
    say(g, 0, `offer:${D(1)}`);
    const key = g.state.altar.find((a) => a.uid === uid('Michael'))!.key;
    say(g, 0, `altar:${key}`);
    expect(g.pending[0].reveal).toEqual([String(uid('Michael'))]);
    say(g, 0, `card:${D(3)}`);
    expect(g.state.players[0].hand).toContain(uid('Michael'));
    expect(worldViewFor(g.state, 0).altar.find((a) => a.key === key)!.uid).toBe(D(3));
    expect(worldViewFor(g.state, 1).altar.find((a) => a.key === key)!.uid).toBe(null);
  });
  it('Lilith takes a card discarded from another Choir, and Martyr draws for its owner', () => {
    const g = deal({ choirs: [[uid('Azazel'), uid('Martyr', 1)], [uid('Lilith', 1)], []], hands: [[D(1)], [D(2)], [L(1)]] });
    give(g, [D(1), D(2), L(1)]);
    passAll(g);
    expect(g.state.players[1].hand).toContain(uid('Azazel'));
    expect(g.state.players[0].hand.length).toBe(3);
  });
  it('Cherubim lets you choose; Scapegoat takes someone with it; Beelzebub is paid for Light cards lost', () => {
    const g = deal({
      choirs: [[uid('Cherubim', 1), uid('Scapegoat', 1)], [uid('Michael'), uid('Gabriel')], [uid('Beelzebub', 1), uid('Azazel')]],
      hands: [[D(1)], [D(2)], [D(3)]],
    });
    give(g, [D(1), D(2), D(3)]);
    passAll(g);
    // A's only Dark card is the Scapegoat, so it goes without asking; then A chooses who loses a card too.
    expect(g.pending[0]).toMatchObject({ seat: 0, tag: 'scapegoat' });
    say(g, 0, `card:${uid('Michael')}`);
    // B then loses Gabriel on the dark Day, the only card left; C's card is picked by A.
    expect(g.pending[0]).toMatchObject({ seat: 0, tag: 'lose' });
    const before = g.state.players[2].glory;
    say(g, 0, `card:${uid('Azazel')}`);
    expect(g.state.players[2].glory - before).toBe(2);
  });
  it('Temptation takes a strength 1 card from another Choir and is discarded', () => {
    const g = deal({ choirs: [[uid('Temptation', 2)], [uid('Hymn', 1), uid('Hymn', 2)], []], hands: [[L(1)], [L(2)], [uid('Michael')]] });
    give(g, [L(1), L(2), uid('Michael')]);
    expect(g.pending[0].options.filter((o) => o.id.startsWith('tempt')).map((o) => o.id)).toEqual([`tempt:${uid('Hymn', 1)}`]);
    say(g, 0, `tempt:${uid('Hymn', 1)}`);
    expect(g.state.players[0].choir).toEqual([uid('Hymn', 1)]);
    expect(g.state.discard).toContain(uid('Temptation', 2));
  });
  it('a Temptation taken by Lilith and Exalted again has already worked today', () => {
    const t = uid('Temptation', 2);
    const g = deal({ choirs: [[t], [uid('Lilith', 1), uid('Hymn', 1)], [uid('Covenant', 1)]], hands: [[L(1)], [L(2)], [uid('Michael')]] });
    give(g, [L(1), L(2), uid('Michael')]);
    say(g, 0, `tempt:${uid('Hymn', 1)}`);
    expect(g.state.players[1].hand).toContain(t);
    say(g, 1, `exalt:${t}`);
    say(g, 2, 'pass');
    say(g, 0, 'pass');
    expect(g.pending[0].seat).toBe(1);
    expect(g.pending[0].options.filter((o) => o.id.startsWith('tempt'))).toEqual([]);
  });
  it('Snare draws when another player Gathers; Seraphim when you Exalt a Light card; Leviathan when the world slides', () => {
    const g = deal({ choirs: [[uid('Seraphim', 1)], [uid('Snare', 1)], [uid('Leviathan', 1)]], hands: [[D(3), L(1)], [D(2)], [uid('Azazel')]] });
    give(g, [D(3), D(2), uid('Azazel')]);
    say(g, 0, `exalt:${L(1)}`);
    expect(g.state.players[0].hand.length).toBe(1);
    say(g, 1, 'pass');
    say(g, 2, g.waitingOn(2)[0].options.find((o) => o.id.startsWith('gather:hand'))!.id);
    expect(g.state.players[1].hand.length).toBe(1);
    const n = g.state.players[2].hand.length;
    while (g.pending[0]?.tag === 'action') say(g, g.pending[0].seat, 'pass');
    while (g.pending[0]?.tag === 'lose') say(g, g.pending[0].seat, g.pending[0].options[0].id);
    expect(g.state.players[2].hand.length).toBe(n + 2 + WORLD_RULES.draw);
  });
});

describe('whole games', () => {
  it('bots finish every game, no card is lost or copied, and a replay gives the same game', () => {
    let q = 7;
    const random = () => (q = (q * 48271) % 2147483647) / 2147483647;
    for (let seed = 1; seed <= 150; seed++) {
      const c = config(3 + (seed % 2), seed * 101);
      const g = new WorldGame(c);
      for (let i = 0; !g.over; i++) {
        if (i > 1000) throw new Error('stuck');
        const d = g.pending.find((x) => g.waitingOn(x.seat).includes(x))!;
        // Now and then a random legal answer, to reach odd corners.
        const answer = random() < 0.15 ? [...d.options].sort(() => random() - 0.5).slice(0, d.min).map((o) => o.id) : worldBotAnswer(g.state, d, random);
        g.answer(d.seat, d.id, answer);
        for (const p of g.state.players) expect(p.choir.length).toBeLessThanOrEqual(WORLD_RULES.choirMax);
      }
      const s = g.state;
      const all = [...s.deck, ...s.discard, ...s.altar.map((a) => a.uid), ...s.players.flatMap((p) => [...p.hand, ...p.choir])];
      expect(all.length).toBe(68);
      expect(new Set(all).size).toBe(68);
      expect(s.day).toBeLessThanOrEqual(7);
      expect(WorldGame.replay(c, g.inputs).state).toEqual(s);
    }
  });

  it('a view never shows another hand, a facedown card, or a private line', () => {
    const g = new WorldGame(config(4, 9));
    for (const d of [...g.pending]) g.answer(d.seat, d.id, [d.options[0].id]);
    const v = worldViewFor(g.state, 1, g.pending);
    expect(v.players.filter((p) => p.hand).map((p) => p.seat)).toEqual([1]);
    expect(v.altar.every((a) => a.uid === null)).toBe(true);
    expect(v.gift).toBe(g.state.players[1].gift);
    expect(v.log.some((e) => e.visibility !== 'public' && !e.visibility.includes(1))).toBe(false);
    expect(v.decisions.every((d) => d.seat === 1)).toBe(true);
    expect(worldViewFor(g.state, null).gift).toBe(null);
  });
});
