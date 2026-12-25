import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { WORLD_DECK, WorldGame, worldBotAnswer, type GameConfig } from '@divide/engine';
import { A, AB, ACT, AMT, BASE_AB, K, LIGHT, create, limitPolicy, playGame, policy, runFrom, setTop, type S, type Top } from './sim';

const config = (seed: number, n: number): GameConfig => ({ seed, mode: 'open', players: Array.from({ length: n }, (_, i) => ({ name: 'ABCD'[i], isBot: true })) });
interface Step { seat: number; tag: string; choice: string[]; options: number; bot: string[] }

/** Play an engine game with random or site-bot choices and keep every decision. */
function engineGame(seed: number, n: number, wild: boolean) {
  const g = new WorldGame(config(seed, n));
  const steps: Step[] = [];
  let r = seed;
  const rnd = () => { r = (Math.imul(r, 1103515245) + 12345) & 0x7fffffff; return r / 0x7fffffff; };
  while (!g.over) for (const d of [...g.pending]) {
    const bot = worldBotAnswer(g.state, d, () => 0.5);
    const choice = wild ? [...d.options].sort(() => rnd() - 0.5).slice(0, d.min).map((o) => o.id) : worldBotAnswer(g.state, d, rnd);
    steps.push({ seat: d.seat, tag: d.tag, choice, options: d.options.length, bot });
    g.answer(d.seat, d.id, choice);
  }
  return { g, steps };
}
const TAGS: Record<number, string> = { [K.gift]: 'gift', [K.action]: 'action', [K.room]: 'makeRoom', [K.look]: 'belialLook', [K.swap]: 'belialSwap', [K.lose]: 'lose', [K.scape]: 'scapegoat' };

function toAct(s: S, seat: number, id: string): number {
  const [k, a, b] = id.split(':');
  if (k === 'pass') return 6000;
  if (k !== 'gather') return ({ offer: ACT.offer, offerc: ACT.offerc, exalt: ACT.exalt, tempt: ACT.tempt } as Record<string, number>)[k] * 1000 + Number(a);
  const i = s.aKey.indexOf(Number(b)), hid = s.aDown[i] && !((s.aSeen[i] >> seat) & 1);
  return (a === 'hand' ? (hid ? ACT.uHand : ACT.gHand) : hid ? ACT.uChoir : ACT.gChoir) * 1000 + Number(b);
}

function replay(seed: number, n: number, wild: boolean) {
  const { g, steps } = engineGame(seed, n, wild);
  let at = 0;
  const s = create(seed, n);
  const next = (seat: number, tag: string) => { const x = steps[at++]; assert.equal(`${x.seat}:${x.tag}`, `${seat}:${tag}`, `seed ${seed} step ${at}`); return x; };
  const top: Top = {
    snap: null, answers: [], where: 0, a: 0, b: 0, lightLost: [], stats: null,
    decide(st, seat, kind, opts, aux) {
      const x = next(seat, TAGS[kind]);
      const num = (id: string) => (kind === K.action ? toAct(st, seat, id) : id === 'none' ? -1 : Number(id.split(':')[1]));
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
  it('leaves no card behind, with Monte Carlo players', () => {
    const { s } = playGame(3, 3, [{ playouts: 2, halving: true, margin: 0.5, prior: 0.01, giftTilt: 0.1, hideTilt: 0 }, null, null]);
    assert.equal(new Set([...s.deck, ...s.disc, ...s.aU, ...s.hand.flat(), ...s.choir.flat()]).size, 68);
  });
});
void A; void AB; void AMT; void BASE_AB; void LIGHT; void WORLD_DECK;
