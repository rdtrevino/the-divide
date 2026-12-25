import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { WorldGame, worldBotAnswer, type GameConfig } from '@divide/engine';
import { applyDeck } from './cards';
import { ACT, K, NAME, create, limitPolicy, losses, playGame, policy, runFrom, setTop, turn, type S, type Top } from './sim';

const config = (seed: number, n: number): GameConfig => ({ seed, mode: 'open', players: Array.from({ length: n }, (_, i) => ({ name: 'ABCD'[i], isBot: true })) });
interface Step { seat: number; tag: string; choice: string[]; options: number; bot: string[] }

/** Play an engine game with random or site-bot choices and keep every decision. */
function engineGame(seed: number, n: number, wild: boolean) {
  const g = new WorldGame(config(seed, n));
  const steps: Step[] = [];
  let r = seed;
  const rnd = () => { r = (Math.imul(r, 1103515245) + 12345) & 0x7fffffff; return r / 0x7fffffff; };
  while (!g.over) for (const d of [...g.pending]) {
    // Asked only so the others learn nothing; there is one answer, and the copy skips it.
    if (d.tag === 'slay' && d.options.length === 1) { g.answer(d.seat, d.id, ['none']); continue; }
    const bot = worldBotAnswer(g.state, d, () => 0.5);
    const choice = wild ? [...d.options].sort(() => rnd() - 0.5).slice(0, d.min).map((o) => o.id) : worldBotAnswer(g.state, d, rnd);
    const what = d.tag === 'action' ? choice[0].split(':').slice(0, choice[0].startsWith('gather') ? 2 : 1).join(':') : `${d.tag}:${choice[0].split(':')[0]}`;
    met.set(what, (met.get(what) ?? 0) + 1);
    steps.push({ seat: d.seat, tag: d.tag, choice, options: d.options.length, bot });
    g.answer(d.seat, d.id, choice);
  }
  return { g, steps };
}
/** Every new kind of choice the replays below went through, so a pass means they were compared. */
const met = new Map<string, number>();
const TAGS: Record<number, string> = { [K.gift]: 'gift', [K.action]: 'action', [K.room]: 'makeRoom', [K.look]: 'look', [K.swap]: 'belialSwap', [K.lose]: 'lose', [K.scape]: 'scapegoat',
  [K.tell]: 'gabrielTurn', [K.slay]: 'slay', [K.spare]: 'mercy', [K.defy]: 'hubris' };
const YES_NO: number[] = [K.tell, K.slay, K.spare, K.defy];

function toAct(s: S, seat: number, id: string): number {
  const [k, a, b] = id.split(':');
  if (k === 'pass') return 6000;
  if (k !== 'gather') return ({ offer: ACT.offer, offerdown: ACT.offerDown, offerc: ACT.offerc, exalt: ACT.exalt, tempt: ACT.tempt } as Record<string, number>)[k] * 1000 + Number(a);
  const i = s.aKey.indexOf(Number(b)), hid = s.aDown[i] && !((s.aSeen[i] >> seat) & 1);
  if (a === 'discard') return ACT.slay * 1000 + Number(b);
  return (a === 'hand' ? (hid ? ACT.uHand : ACT.gHand) : hid ? ACT.uChoir : ACT.gChoir) * 1000 + Number(b);
}

function replay(seed: number, n: number, wild: boolean) {
  const { g, steps } = engineGame(seed, n, wild);
  let at = 0;
  const s = create(seed, n);
  const next = (seat: number, tag: string) => { const x = steps[at++]; assert.equal(`${x.seat}:${x.tag.replace(/^(belial|gabriel)Look$/, 'look')}`, `${seat}:${tag}`, `seed ${seed} step ${at}`); return x; };
  const top: Top = {
    snap: null, answers: [], where: 0, a: 0, b: 0, lightLost: [], stats: null,
    decide(st, seat, kind, opts, aux) {
      const x = next(seat, TAGS[kind]);
      const num = (id: string) => (kind === K.action ? toAct(st, seat, id) : YES_NO.includes(kind) ? (id === 'yes' ? 1 : 0) : id === 'none' ? -1 : Number(id.split(':')[1]));
      const dup = kind === K.action ? st.aU.filter((_, i) => st.aBy[i] < 0 && st.aDown[i] && !((st.aSeen[i] >> seat) & 1)).length : 0;
      assert.equal(opts.length + 2 * Math.max(0, dup - 1), x.options, `options, seed ${seed} step ${at}`);
      // The policy here is the site bot: with its noise off, both pick the same move. (Which of two equal facedown gifts does not matter.)
      if (kind !== K.look) {
        const mine = policy(st, seat, kind, opts, aux, true), theirs = num(x.bot[0]);
        const same = mine === theirs || (kind === K.action && Math.floor(mine / 1000) === Math.floor(theirs / 1000) && mine >= 10000) || dup > 1;
        assert.ok(same, `policy, seed ${seed} step ${at} ${x.tag}: ${mine} vs ${theirs}`);
      }
      return num(x.choice[0]);
    },
    limit(st, seat, k) {
      const x = next(seat, 'handLimit');
      assert.deepEqual(limitPolicy(st, seat, k), x.bot.map((c) => Number(c.split(':')[1])));
      return x.choice.map((c) => Number(c.split(':')[1]));
    },
  };
  // A lone card in hand is a forced Morning gift: the engine still asks, the copy does not.
  const forced = steps.filter((x) => !(x.tag === 'gift' && x.options === 1));
  steps.length = 0; steps.push(...forced);
  setTop(top); runFrom(s, 0, 0, 0, []); setTop(null);
  assert.equal(at, steps.length);
  const r = g.state.result!;
  assert.deepEqual(s.glory, g.state.players.map((p) => p.glory));
  assert.deepEqual(s.hand, g.state.players.map((p) => p.hand));
  assert.deepEqual(s.choir, g.state.players.map((p) => p.choir));
  assert.deepEqual(s.total, r.standings.map((x) => x.total));
  assert.equal(s.survived, r.survived);
  assert.deepEqual(s.win.flatMap((w, i) => (w ? [i] : [])), r.winners);
}

describe('the fast copy of the shared world', () => {
  it('plays engine games move for move: site bots', () => { for (let i = 0; i < 150; i++) replay(1000 + i, 3 + (i % 2), false); });
  it('plays engine games move for move: random choices', () => { for (let i = 0; i < 250; i++) replay(5000 + i, 3 + (i % 2), true); });
  it('went through every new choice while replaying', () => {
    for (const x of ['offerdown', 'gather:discard', 'slay:yes', 'slay:none', 'gabrielLook:altar', 'gabrielTurn:yes', 'gabrielTurn:none', 'mercy:yes', 'mercy:none', 'hubris:yes', 'hubris:none']) assert.ok((met.get(x) ?? 0) >= 10, `${x}: ${met.get(x) ?? 0}`);
  });
  it('leaves no card behind, with Monte Carlo players', () => {
    const { s } = playGame(3, 3, [{ playouts: 2, halving: true, margin: 0.5, prior: 0.01, giftTilt: 0.1, hideTilt: 0 }, null, null]);
    assert.equal(new Set([...s.deck, ...s.disc, ...s.aU, ...s.hand.flat(), ...s.choir.flat()]).size, 68);
  });
});

/** A 3-player table with these Choirs and hands; seat 0 is first. The rest of the deck is out of the way. */
const id = (name: string, copy = 0) => NAME.flatMap((x, u) => (x === name ? [u] : []))[copy];
function table(choirs: string[][], hands: string[][] = [[], [], []]): S {
  const s = create(1, 3);
  s.first = 0; s.lap = 1; s.glory = [3, 3, 3];
  s.choir = choirs.map((c) => c.map((x) => id(x))); s.hand = hands.map((c) => c.map((x) => id(x)));
  const out = new Set([...s.choir.flat(), ...s.hand.flat()]);
  s.deck = NAME.map((_, u) => u).filter((u) => !out.has(u));
  return s;
}
/** Put a card on the Altar: by a seat face up, or as a facedown gift (by -1). */
function altar(s: S, name: string, by: number) {
  const u = id(name);
  s.deck.splice(s.deck.indexOf(u), 1);
  s.aU.push(u); s.aDown.push(by < 0 ? 1 : 0); s.aBy.push(by); s.aSeen.push(0); s.aKey.push(++s.key); s.aLock.push(0);
  return s.key;
}
/** Run with these answers, in order, and return what each decision offered. */
function script(answers: number[], run: () => void): { seat: number; kind: number; opts: number[] }[] {
  const seen: { seat: number; kind: number; opts: number[] }[] = [];
  setTop({ snap: null, answers: [], where: 0, a: 0, b: 0, lightLost: [], stats: null, limit: () => [],
    decide(_s, seat, kind, opts) { seen.push({ seat, kind, opts: opts.slice() }); const x = answers.shift(); assert.ok(x !== undefined && opts.includes(x), `answer ${x} for kind ${kind} from ${opts}`); return x; } });
  try { run(); } finally { setTop(null); applyDeck('built'); }
  assert.equal(answers.length, 0, 'answers left over');
  return seen;
}
const dark = (s: S) => losses(s, 0, [0, 0, 0]);

describe('the eight abilities of 2026-12-25', () => {
  it('Mercy: spares the player on the right for 1 Glory', () => {
    const s = table([['Mercy'], [], ['Wisdom', 'Envy']]); // seat 0 sits to the left of seat 2
    s.first = 2; // the price is paid from the first player on
    const seen = script([1], () => dark(s));
    assert.deepEqual([seen[0].seat, seen[0].kind], [0, K.spare]);
    assert.equal(s.choir[2].length, 2);
    assert.deepEqual(s.glory, [4, 3, 3]);
    assert.equal(s.choir[0].length, 0); // Mercy itself is still lost
  });
  it('Sanctuary: an all-Light Choir loses nothing, a mixed one does', () => {
    const s = table([['Sanctuary', 'Wisdom'], [], []]);
    script([], () => dark(s));
    assert.equal(s.choir[0].length, 2);
    const t = table([['Sanctuary', 'Envy'], [], []]);
    script([], () => dark(t));
    assert.deepEqual(t.choir[0], [id('Sanctuary')]);
  });
  it('Gabriel: an Offer shows its player a facedown card, and the table only if they say so', () => {
    for (const tell of [1, 0]) {
      const s = table([['Gabriel'], [], []], [['Wisdom'], [], []]);
      const k = altar(s, 'Lilith', -1); altar(s, 'Hymn', -1);
      script([ACT.offer * 1000 + id('Wisdom'), k, tell], () => turn(s, 0));
      assert.deepEqual([s.aDown[0], s.aSeen[0]], tell ? [0, 255] : [1, 1]);
      assert.deepEqual([s.aDown[1], s.aSeen[1]], [1, 0]);
    }
  });
  it('Michael and Moloch: discard a Gathered card of the right color for 1 Glory', () => {
    for (const [card, prey, other] of [['Michael', 'Lilith', 'Hymn'], ['Moloch', 'Hymn', 'Lilith']]) {
      const s = table([[card], [], []]);
      const k = altar(s, prey, 1), no = altar(s, other, 1);
      const seen = script([ACT.slay * 1000 + k], () => turn(s, 0));
      assert.ok(!seen[0].opts.includes(ACT.slay * 1000 + no));
      assert.equal(s.glory[0], 4);
      assert.ok(s.disc.includes(id(prey)) && !s.hand[0].length && s.choir[0].length === 1);
    }
  });
  it('Michael: a facedown Gather may be discarded once it is seen', () => {
    const s = table([['Michael'], [], []]);
    const k = altar(s, 'Lilith', -1);
    script([ACT.uHand * 1000 + k, 1], () => turn(s, 0));
    assert.equal(s.glory[0], 4);
    assert.equal(s.hand[0].length, 0);
  });
  it("Envy: 1 Glory for taking another player's Offer, not a gift or your own, once a Day", () => {
    const s = table([['Envy'], [], []]);
    const gift = altar(s, 'Lilith', -1), own = altar(s, 'Hymn', 0), one = altar(s, 'Snare', 1), two = altar(s, 'Martyr', 2);
    script([ACT.uHand * 1000 + gift, ACT.gHand * 1000 + own, ACT.gHand * 1000 + one, ACT.gHand * 1000 + two], () => { turn(s, 0); turn(s, 0); assert.equal(s.glory[0], 3); turn(s, 0); turn(s, 0); });
    assert.equal(s.glory[0], 4);
  });
  it('Hubris: pays 1 Glory to lose nothing, and cannot without Glory', () => {
    const s = table([['Hubris'], [], []]);
    script([1], () => dark(s));
    assert.equal(s.choir[0].length, 1);
    assert.equal(s.glory[0], 2);
    const t = table([['Hubris'], [], []]);
    t.glory = [0, 3, 3];
    script([], () => dark(t));
    assert.equal(t.choir[0].length, 0);
  });
  it('Azazel: one facedown Offer a Day, known only to the player who made it', () => {
    const s = table([['Azazel'], [], []], [['Wisdom', 'Lilith'], [], []]);
    const seen = script([ACT.offerDown * 1000 + id('Lilith'), 6000], () => { turn(s, 0); turn(s, 0); });
    assert.deepEqual([s.aDown[0], s.aSeen[0], s.glory[0]], [1, 1, 4]);
    assert.ok(!seen[1].opts.some((x) => Math.floor(x / 1000) === ACT.offerDown));
  });
  it('plays whole games with Monte Carlo players and all eight abilities', () => {
    for (let i = 0; i < 4; i++) { const { s } = playGame(40 + i, 3, [{ playouts: 2, halving: true, margin: 1, prior: 0.02, giftTilt: 0, hideTilt: 0 }, null, null]); assert.equal(new Set([...s.deck, ...s.disc, ...s.aU, ...s.hand.flat(), ...s.choir.flat()]).size, 68); }
  });
  it('plays whole games with each set of eight, and loses no card', () => {
    for (const deck of ['draft', 'runnersUp', 'plain']) {
      applyDeck(deck);
      for (let i = 0; i < 200; i++) {
        const { s } = playGame(9000 + i, 3 + (i % 2), [null, null, null, null]);
        assert.equal(new Set([...s.deck, ...s.disc, ...s.aU, ...s.hand.flat(), ...s.choir.flat()]).size, 68);
        assert.equal(s.deck.length + s.disc.length + s.aU.length + s.hand.flat().length + s.choir.flat().length, 68);
      }
    }
    applyDeck('built');
  });
});
