// The computer players of the shared-world game: one quick look at every option, using only what their seat can see.
// It is the hand-written policy from the design tests (design/shared-world.md); the study's stronger bots also play
// each option out many times, which does not fit the free plan's time limit.
import type { Decision, Seat } from '../types';
import { WORLD_DECK, type Ability } from './cards';
import { choirLean, colorOf, needOf, signed, withAbility } from './rules';
import { WORLD_RULES as R, type WorldState } from './types';

const WORTH: Partial<Record<Ability, number>> = { hymn: 0.5, wisdom: 0.6, martyr: 0.35, seraphim: 0.5, cherubim: 0.3, abaddon: 0.5, leviathan: 0.6, lilith: 0.4, belial: 0.3, snare: 0.5, temptation: 0.5, providence: 0.5, mammon: 0.5, scapegoat: 0.3 };

/**
 * The policy's numbers, fitted so a table of these bots plays like the study's strong bots: the world falls in about
 * 4 games in 10, and Offers, Gathers and Exalts come out about even. (Tuning for wins alone made every world fall.)
 */
const B = {
  /** Worth of drawing and utility abilities. */
  ability: 0.27,
  /** How much the world's fate matters next to your own cards. */
  world: 17.5,
  /** Pull toward keeping the world alive. */
  light: 0.81,
  /** Light expected from each turn still to come, and from each other Morning gift. */
  later: 0.41, gift: 0.36,
  /** Worth of the Glory for an Offer. */
  offer: 1.3,
  /** Worth of a full Choir, per Day left. */
  full: 0.57,
  /** Worth of matching the Day, per Day left. */
  match: 0.26,
  /** Weight of a hand card's future in the Choir. */
  keep: 0.4,
  /** Pull toward the side you already hold. */
  own: 0.62,
  /** Worth of an unseen card. */
  blind: 1.3,
  /** Expected steps toward ruin a Day, when judging whether the world will fall. */
  slide: 0.59,
};

const logistic = (x: number) => 1 / (1 + Math.exp(-x));
const strength = (u: number) => WORLD_DECK[u].strength;
const abilityOf = (u: number) => WORLD_DECK[u].def.ability;
const count = (s: WorldState, seat: Seat, a: Ability) => withAbility(s, seat, a).length;

/** How likely the world is to fall, from its steps and the Days left. */
const fallChance = (s: WorldState) => logistic(1.1 * (s.ruin + B.slide * (R.days - s.day + 1) - R.fall));

/** What the end-of-game and Evening abilities add to a card in a Choir. */
function extra(s: WorldState, seat: Seat, u: number, q: number, there: boolean): number {
  const light = colorOf(u) === 'light';
  const chance = light ? 1 - q : q;
  const same = s.players[seat].choir.filter((c) => colorOf(c) === colorOf(u)).length - (there ? 1 : 0);
  const left = R.days - s.day;
  const a = abilityOf(u);
  let x = 0;
  if (a === 'covenant') x += 0.45 * left;
  else if (a === 'beelzebub') x += 0.35 * left;
  else if (a === 'tree-of-life' || a === 'legion') x += chance * same;
  else if (a === 'jubilee') x += chance * 0.6 * (same + 1);
  else if (a === 'knowledge') x += chance * 1.2;
  const others = (ab: Ability) => count(s, seat, ab) - (there && a === ab ? 1 : 0);
  return x + chance * (light ? others('tree-of-life') + 0.6 * others('jubilee') : others('legion'));
}

const lean = (s: WorldState, seat: Seat) => [...s.players[seat].choir, ...s.players[seat].hand].reduce((t, u) => t + signed(u), 0);

function value(s: WorldState, seat: Seat, u: number, inChoir: boolean, q: number): number {
  const light = colorOf(u) === 'light';
  const chance = light ? 1 - q : q;
  let x: number;
  if (inChoir) {
    const there = s.players[seat].choir.includes(u);
    x = (strength(u) + (s.markers[u] ?? 0)) * chance + B.ability * (WORTH[abilityOf(u)!] ?? 0) * ((R.days - s.day) / R.days) * 3 + extra(s, seat, u, q, there);
    const c = s.players[seat].choir.reduce((t, v) => t + signed(v), 0);
    x += B.match * (R.days - s.day) * (light ? 1 : -1) * Math.tanh(0.5 * c);
    // Filling the Choir doubles a matching Evening.
    if (!there && s.players[seat].choir.length === R.choirMax - 1) x += B.full * (R.days - s.day);
  } else x = chance * (light ? 1 + count(s, seat, 'knowledge') : 1);
  return x + B.own * Math.tanh(0.35 * lean(s, seat)) * signed(u) * 0.6;
}

const worst = (s: WorldState, seat: Seat, q: number) => [...s.players[seat].choir].sort((a, b) => value(s, seat, a, true, q) - value(s, seat, b, true, q))[0];

/** How far ahead of the best rival this player is, if this side wins. Other hands are unknown. */
function ahead(s: WorldState, seat: Seat, side: 1 | -1): number {
  const choir = (p: number) => s.players[p].choir.filter((u) => signed(u) * side > 0).reduce((t, u) => t + strength(u) + (s.markers[u] ?? 0), 0);
  const mine = choir(seat) + s.players[seat].hand.filter((u) => signed(u) * side > 0).length;
  return mine - Math.max(...s.players.filter((p) => p.seat !== seat).map((p) => choir(p.seat) + 1.2));
}

function altarNow(s: WorldState, seat: Seat): number {
  return s.altar.reduce((t, a) => t + (a.facedown && !a.seen.includes(seat) ? 0.45 : signed(a.uid)), 0)
    + s.players.reduce((t, p) => t + count(s, p.seat, 'hymn') - count(s, p.seat, 'abaddon'), 0);
}

/** Scores for the options of a Morning gift or a turn. */
export function worldScores(s: WorldState, seat: Seat, ids: string[], gift: boolean): number[] {
  const p = s.players[seat];
  const q = fallChance(s);
  const n = s.players.length;
  const later = gift ? n * R.laps : (R.laps - s.lap) * n + (n - 1 - ((seat - s.first + n) % n));
  const pull = Math.tanh(0.35 * (ahead(s, seat, 1) - ahead(s, seat, -1)) + B.light + 0.6 * Math.tanh(0.35 * lean(s, seat)) + 0.3 * (choirLean(s, seat) === 'light' ? 1 : choirLean(s, seat) === 'dark' ? -1 : 0));
  const gap = altarNow(s, seat) - (needOf(s.day) - 0.5) + (gift ? (n - 1) * B.gift : 0) + later * B.later;
  const width = 1.6 + 0.3 * later;
  const hold = (x: number) => logistic((gap + x) / width);
  const base = hold(0);
  const push = (x: number) => pull * B.world * (1 + 0.5 * s.ruin) * (hold(x) - base);
  const ready = (a: Ability) => withAbility(s, seat, a).some((u) => !s.used.includes(u));
  const offerBonus = B.offer + (ready('wisdom') ? 0.6 : 0) + (ready('belial') ? 0.3 : 0);
  const drop = p.choir.length >= R.choirMax ? value(s, seat, worst(s, seat, q), true, q) : 0;
  const crowded = p.hand.length > R.handMax - R.draw ? 0.3 : 0;
  return ids.map((id) => {
    const [kind, a, b] = id.split(':');
    const u = Number(a);
    switch (kind) {
      case 'card': return push(signed(u)) - value(s, seat, u, false, q) - B.keep * value(s, seat, u, true, q);
      case 'offer': return push(signed(u)) - value(s, seat, u, false, q) - B.keep * value(s, seat, u, true, q) + offerBonus;
      case 'offerc': return push(signed(u)) - value(s, seat, u, true, q) + offerBonus + (ready('martyr') ? 0.6 : 0);
      case 'exalt': return value(s, seat, u, true, q) - value(s, seat, u, false, q) - drop + crowded + (colorOf(u) === 'light' && ready('seraphim') ? 0.6 : 0);
      case 'gather': {
        const slot = s.altar.find((x) => x.key === Number(b))!;
        const known = !slot.facedown || slot.seen.includes(seat);
        if (!known) return push(-0.45) + (a === 'hand' ? B.blind : B.blind + 0.1 - drop);
        const c = slot.uid;
        return push(-signed(c)) + (a === 'hand' ? value(s, seat, c, false, q) + 0.45 * value(s, seat, c, true, q) : value(s, seat, c, true, q) - drop);
      }
      case 'tempt': return value(s, seat, u, true, q) - drop + 0.3;
      default: return 0;
    }
  });
}

/** What a rival's card is worth taking away. */
const threat = (s: WorldState, seat: Seat, u: number) =>
  strength(u) + (s.markers[u] ?? 0) + extra(s, seat, u, colorOf(u) === 'light' ? 0 : 1, true) + 1.2 * (WORTH[abilityOf(u)!] ?? 0) - (abilityOf(u) === 'scapegoat' ? 1.2 : 0);

/** The computer player's answer. `random` (0 to 1) varies close choices, so games differ. */
export function worldBotAnswer(s: WorldState, d: Decision, random: () => number = Math.random): string[] {
  const seat = d.seat;
  const q = fallChance(s);
  const ids = d.options.map((o) => o.id);
  const uid = (id: string) => Number(id.split(':')[1]);
  const top = (score: (id: string) => number, n = 1) => ids.map((id) => ({ id, v: score(id) })).sort((a, b) => b.v - a.v).slice(0, n).map((x) => x.id);
  switch (d.tag) {
    case 'gift':
    case 'action': {
      const v = worldScores(s, seat, ids, d.tag === 'gift');
      const noisy = new Map(ids.map((id, i) => [id, v[i] - 0.3 * Math.log(-Math.log(random() * 0.999998 + 1e-6))]));
      return top((id) => noisy.get(id)!);
    }
    case 'makeRoom': return top((id) => -value(s, seat, uid(id), true, q));
    case 'handLimit': return top((id) => -Math.max(value(s, seat, uid(id), true, q), value(s, seat, uid(id), false, q)), d.min);
    case 'lose': {
      const owner = d.options[0].seat!;
      return owner === seat ? top((id) => -value(s, seat, uid(id), true, q)) : top((id) => threat(s, owner, uid(id)));
    }
    case 'scapegoat': return top((id) => threat(s, d.options.find((o) => o.id === id)!.seat!, uid(id)));
    case 'belialSwap': {
      const seen = Number(d.reveal![0]);
      const wantsLight = ahead(s, seat, 1) >= ahead(s, seat, -1) ? 1 : -1;
      return top((id) => (id === 'none' ? 0.01 : wantsLight * 0.5 * (signed(uid(id)) - signed(seen)) + value(s, seat, seen, true, q) - value(s, seat, uid(id), true, q)));
    }
    default: return ids.slice(0, Math.max(1, d.min));
  }
}

