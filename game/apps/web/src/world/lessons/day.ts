// The practice Day behind Learn: the real engine, with the cards stacked and the other two players scripted.
// Everything the page says about the Day is read from what the engine did, so it always matches the rules.
import { WORLD_DECK, WORLD_RULES, WorldGame, colorOf, scoreFor, worldViewFor, type Color, type Decision, type WorldState, type WorldView } from '@divide/engine';

export const uidOf = (id: string, strength: number) => WORLD_DECK.find((c) => c.def.id === id && c.strength === strength)!.uid;
export const YOU = 0, ANA = 1, BEN = 2;
export const NAMES = ['You', 'Ana', 'Ben'];

// Cards whose abilities are short, and never stop the lesson to ask a question.
const HANDS = [
  [uidOf('seraphim', 3), uidOf('knowledge', 2), uidOf('snare', 2), uidOf('abaddon', 1)],
  [uidOf('beelzebub', 1), uidOf('mammon', 2), uidOf('legion', 2), uidOf('beelzebub', 2)],
  [uidOf('providence', 1), uidOf('martyr', 2), uidOf('covenant', 1), uidOf('tree-of-life', 2)],
];
const CHOIRS = [
  [uidOf('wisdom', 2), uidOf('legion', 1)],
  [uidOf('martyr', 1), uidOf('leviathan', 3)],
  [uidOf('covenant', 2), uidOf('temptation', 1)],
];
/** The cards the learner's abilities may draw, first to last. */
const NEXT = [uidOf('tree-of-life', 1), uidOf('providence', 2), uidOf('jubilee', 1), uidOf('covenant', 3)];

function deal(s: WorldState) {
  s.first = YOU;
  s.players.forEach((p, i) => { p.hand = [...HANDS[i]]; p.choir = [...CHOIRS[i]]; });
  const used = new Set([...HANDS, ...CHOIRS, NEXT].flat());
  s.deck = [...WORLD_DECK.map((c) => c.uid).filter((u) => !used.has(u)), ...[...NEXT].reverse()];
}

/** What the other two do: Ana gives and Offers Dark, Ben gives Light and takes from the Altar, then both build. */
function scripted(s: WorldState, d: Decision): string {
  const has = (id: string) => d.options.some((o) => o.id === id);
  if (d.tag === 'gift') return `card:${HANDS[d.seat][0]}`;
  // The card a neighbour's Choir loses: take the strongest.
  if (d.tag !== 'action') return [...d.options].sort((a, b) => WORLD_DECK[Number(b.card)].strength - WORLD_DECK[Number(a.card)].strength)[0].id;
  if (d.seat === ANA) return s.lap === 1 ? `offer:${HANDS[ANA][1]}` : `exalt:${HANDS[ANA][2]}`;
  if (s.lap === 1) {
    const yours = s.altar.find((a) => !a.facedown && a.by === YOU && colorOf(a.uid) === 'light');
    const take = yours ?? s.altar.find((a) => a.facedown);
    if (take && has(`gather:hand:${take.key}`)) return `gather:hand:${take.key}`;
  }
  return `exalt:${HANDS[BEN][1]}`;
}

/** One thing somebody did, and the table right after it. */
export interface Beat { seat: number; kind: string; uid: number | null; to: 'hand' | 'choir' | null; from: 'hand' | 'choir' | null; yours: boolean; drew: string[]; view: WorldView }

export interface Dusk {
  altar: { uid: number; by: number | null }[];
  light: number; dark: number; abaddon: number; total: number; need: number; held: boolean; steps: number; ruin: number;
  /** The learner's Choir as the Evening found it. */
  lean: Color | null; full: boolean; choir: number[];
  glory: number; lost: number | null;
  after: { view: WorldView; survives: ReturnType<typeof scoreFor>; falls: ReturnType<typeof scoreFor>; sideBefore: Color | null };
}

export interface Practice { deal: WorldView; gifted: WorldView | null; laps: Beat[][]; options: string[]; dusk: Dusk | null }

const strength = (uids: number[], c: Color) => uids.filter((u) => colorOf(u) === c).reduce((t, u) => t + WORLD_DECK[u].strength, 0);

/** Plays the Day again from the learner's choices so far, and stops where the next one is needed. */
export function practise(choices: string[]): Practice {
  const g = new WorldGame({ seed: 7, mode: 'open', players: NAMES.map((name, i) => ({ name, isBot: i > 0 })) }, deal);
  const view = () => worldViewFor(g.state, YOU);
  const out: Practice = { deal: view(), gifted: null, laps: [[], []], options: [], dusk: null };
  const mine = [...choices];
  let eve: WorldView | null = null;
  while (g.pending.length && g.state.day === 1 && g.pending[0].tag !== 'handLimit') {
    const d = g.pending.find((x) => g.waitingOn(x.seat).includes(x))!;
    if (d.seat === YOU && !mine.length) { out.options = d.options.map((o) => o.id); return out; }
    const choice = d.seat === YOU ? mine.shift()! : scripted(g.state, d);
    const lap = g.state.lap, before = view(), logged = g.state.log.length;
    const [kind, a, b] = choice.split(':');
    const slot = kind === 'gather' ? g.state.altar.find((x) => x.key === Number(b)) : undefined;
    // A card gathered to someone else's hand stays unknown if it was facedown.
    const uid = slot ? (slot.facedown && a === 'hand' && d.seat !== YOU ? null : slot.uid) : Number(a);
    g.answer(d.seat, d.id, [choice]);
    if (d.tag === 'gift') { if (g.state.phase === 'turns') out.gifted = view(); continue; }
    if (d.tag !== 'action') continue;
    const drew = g.state.log.slice(logged).flatMap((e) => (e.kind === 'draw' ? /^You draws .*\((.+)\)$/.exec(e.text)?.[1] ?? [] : []));
    const ended = g.state.days.length > 0 || g.state.phase !== 'turns';
    out.laps[lap - 1].push({
      seat: d.seat, kind, uid, to: kind === 'gather' ? (a as 'hand' | 'choir') : null, from: kind === 'offerc' ? 'choir' : kind === 'offer' ? 'hand' : null,
      yours: slot?.by === YOU, drew: ended ? [] : drew,
      // The last action runs straight on into the Evening; it never touches the learner's cards or the Altar.
      view: ended ? before : view(),
    });
    if (ended) eve = before;
  }
  if (eve) out.dusk = dusk(g, eve);
  return out;
}

function dusk(g: WorldGame, before: WorldView): Dusk {
  const s = g.state, day = s.days[0], me = s.players[YOU];
  const altar = s.lastAltar.map((a) => ({ ...a }));
  const uids = altar.map((a) => a.uid);
  // The Day has already turned: put back the cards drawn for the next one, so the page can stop at the Evening.
  const night = structuredClone(s);
  night.players[YOU].hand = me.hand.slice(0, -WORLD_RULES.draw);
  const was = before.players[YOU];
  const { light, dark } = before.outlook!.survives;
  const lost = was.choir.find((u) => !me.choir.includes(u)) ?? null;
  const all = strength(uids, 'light'), against = strength(uids, 'dark');
  return {
    altar, light: all, dark: against, abaddon: all - against - day.total, total: day.total, need: day.need, held: day.total >= day.need, steps: day.move, ruin: day.ruin,
    lean: was.lean, full: was.choir.length >= WORLD_RULES.choirMax, choir: was.choir, glory: me.glory - was.glory, lost,
    after: { view: worldViewFor(night, YOU), survives: scoreFor(night, YOU, true, true), falls: scoreFor(night, YOU, false), sideBefore: light > dark ? 'light' : dark > light ? 'dark' : null },
  };
}
