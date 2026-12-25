// A fast copy of the shared-world rules for Monte Carlo players, with switches for other abilities on the eight one-copy cards.
// The engine (packages/engine/src/world) stays the reference: sim.test.ts replays engine games here move for move.
// Same random numbers, same order of draws, so one seed gives one game in both. No log, no labels.
import { MARKER_CAP, WORLD_DECK, WORLD_RULES as R } from '@divide/engine';

const NAMES = [
  '', 'providence', 'covenant', 'martyr', 'wisdom', 'knowledge', 'seraphim', 'hymn', 'jubilee', 'cherubim', 'tree-of-life',
  'mammon', 'scapegoat', 'leviathan', 'belial', 'lilith', 'snare', 'legion', 'abaddon', 'temptation', 'beelzebub',
  'mercy', 'sanctuary', 'gabriel', 'michael', 'envy', 'hubris', 'azazel', 'moloch',
  // Candidates that were not chosen. Texts are in cards.ts.
  'lock', 'reveal', 'charity', 'peek', 'guard', 'envyGlory', 'fifth', 'passSin', 'burn', 'hubrisGlory', 'covetUp', 'envyGather',
] as const;
export type Ab = (typeof NAMES)[number];
/** Ability numbers by name. */
export const A = Object.fromEntries(NAMES.map((n, i) => [n, i])) as Record<Ab, number>;
export const FIRST_NEW = A.mercy;
const NAB = NAMES.length;

export const DECK = WORLD_DECK.length;
export const STR = new Int8Array(DECK), SGN = new Int8Array(DECK), LIGHT = new Uint8Array(DECK), AB = new Uint8Array(DECK);
export const NAME: string[] = [];
export const BASE_AB = new Uint8Array(DECK);
WORLD_DECK.forEach((c, u) => {
  STR[u] = c.strength; LIGHT[u] = c.def.color === 'light' ? 1 : 0; SGN[u] = LIGHT[u] ? c.strength : -c.strength;
  BASE_AB[u] = AB[u] = c.def.ability ? A[c.def.ability] : 0; NAME[u] = c.def.name;
});
/** What an ability pays or costs, in Glory. */
export const AMT = new Int8Array(NAB).fill(1);
/** The policy's worth of holding an ability (drawing and utility), on the scale of the site bot's table. */
export const WORTH = new Float64Array(NAB);
for (const [k, v] of Object.entries({ hymn: 0.5, wisdom: 0.6, martyr: 0.35, seraphim: 0.5, cherubim: 0.3, abaddon: 0.5, leviathan: 0.6, lilith: 0.4, belial: 0.3, snare: 0.5, temptation: 0.5, providence: 0.5, mammon: 0.5, scapegoat: 0.3,
  mercy: 0.4, lock: 0.3, reveal: 0.3, michael: 0.4, envy: 0.5, hubris: 0.4, azazel: 0.3, moloch: 0.4, charity: 0.4, sanctuary: 0.5, peek: 0.3, guard: 0.4, fifth: 0.3, passSin: 0.3, burn: 0.4, covetUp: 0.5, envyGather: 0.5, gabriel: 0.3,
})) WORTH[A[k as Ab]] = v;

export interface S {
  n: number; day: number; lap: number; ruin: number; first: number; held: boolean; rng: number;
  hand: number[][]; choir: number[][]; glory: number[]; gift: number[];
  mk: Uint8Array; used: Uint8Array;
  /** Who knows a card that sits in a hand, as seat bits. */
  pub: Uint8Array;
  aU: number[]; aDown: number[]; aBy: number[]; aSeen: number[]; aKey: number[]; aLock: number[]; key: number;
  /** Seats that took a facedown gift into hand today. */
  takers: number[];
  deck: number[]; disc: number[];
  survived: boolean; total: number[]; elig: boolean[]; win: number[];
}

export function clone(s: S): S {
  const hand = new Array<number[]>(s.n), choir = new Array<number[]>(s.n);
  for (let i = 0; i < s.n; i++) { hand[i] = s.hand[i].slice(); choir[i] = s.choir[i].slice(); }
  return {
    n: s.n, day: s.day, lap: s.lap, ruin: s.ruin, first: s.first, held: s.held, rng: s.rng, hand, choir, glory: s.glory.slice(), gift: s.gift.slice(),
    mk: s.mk.slice(), used: s.used.slice(), pub: s.pub.slice(),
    aU: s.aU.slice(), aDown: s.aDown.slice(), aBy: s.aBy.slice(), aSeen: s.aSeen.slice(), aKey: s.aKey.slice(), aLock: s.aLock.slice(), key: s.key,
    takers: s.takers.slice(), deck: s.deck.slice(), disc: s.disc.slice(), survived: false, total: [], elig: [], win: [],
  };
}

export function rand(s: { rng: number }): number {
  let t = (s.rng = (s.rng + 0x6d2b79f5) | 0);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
function shuffle(s: { rng: number }, a: number[]) {
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand(s) * (i + 1)); const t = a[i]; a[i] = a[j]; a[j] = t; }
  return a;
}

// ---------------------------------------------------------------- decisions

export const K = { gift: 0, action: 1, room: 2, look: 3, swap: 4, lose: 5, scape: 6, limit: 7, spare: 8, defy: 9, pass: 10, slay: 11, peek: 12, tell: 13 } as const;
/** Actions are kind * 1000 + card (or Altar key). */
export const ACT = { offer: 0, offerc: 1, exalt: 2, gHand: 3, gChoir: 4, tempt: 5, pass: 6, offerDown: 7, slay: 9, uHand: 10, uChoir: 11 } as const;

/** The real game's decider and its place in the Day, so a player can play the rest out from here. Null inside playouts. */
export interface Top {
  decide(s: S, seat: number, kind: number, opts: number[], aux: number): number;
  limit(s: S, seat: number, n: number): number[];
  snap: S | null; answers: number[]; where: number; a: number; b: number; lightLost: number[];
  stats: Stats | null;
}
export interface Stats {
  acts: number[]; ever: Set<number>[]; leader3: number[] | null; fires: number[]; chances: number[];
  /** Signed strength and count of gifts and of facedown Offers, for what players should expect of them. */
  giftSum: number; giftN: number; hideSum: number; hideN: number; slides: number;
}
let TOP: Top | null = null;
let FORCED: number[] = [], FI = 0, FGS = -1, FGC = -1;
export const setTop = (t: Top | null) => { TOP = t; };

function ask(s: S, seat: number, kind: number, opts: number[], aux = -1): number {
  if (opts.length === 1) return opts[0];
  if (FI < FORCED.length) return FORCED[FI++];
  const r = TOP ? TOP.decide(s, seat, kind, opts, aux) : policy(s, seat, kind, opts, aux);
  if (TOP) TOP.answers.push(r);
  return r;
}
const mark = (s: S, where: number, a: number, b: number, lightLost: number[]) => {
  if (TOP) { TOP.snap = clone(s); TOP.answers = []; TOP.where = where; TOP.a = a; TOP.b = b; TOP.lightLost = lightLost.slice(); }
};
const count = (s: S, seat: number, a: number) => { const c = s.choir[seat]; let k = 0; for (let i = 0; i < c.length; i++) if (AB[c[i]] === a) k++; return k; };
const has = (s: S, seat: number, a: number) => { const c = s.choir[seat]; for (let i = 0; i < c.length; i++) if (AB[c[i]] === a) return true; return false; };
/** A copy that has not worked today, or -1. */
const ready = (s: S, seat: number, a: number) => { const c = s.choir[seat]; for (let i = 0; i < c.length; i++) if (AB[c[i]] === a && !s.used[c[i]]) return c[i]; return -1; };
const use = (s: S, u: number) => { s.used[u] = 1; if (TOP?.stats) TOP.stats.fires[AB[u]]++; };
const chance = (a: number) => { if (TOP?.stats) TOP.stats.chances[a]++; };
function fire(s: S, seat: number, a: number): number {
  const c = s.choir[seat]; let k = 0;
  for (let i = 0; i < c.length; i++) if (AB[c[i]] === a && !s.used[c[i]]) { use(s, c[i]); k++; }
  return k;
}
export const cap = (s: S, seat: number) => R.choirMax + count(s, seat, A.fifth);
const sum = (c: number[]) => { let t = 0; for (let i = 0; i < c.length; i++) t += SGN[c[i]]; return t; };
const drop = (a: number[], u: number) => { a.splice(a.indexOf(u), 1); };

function draw(s: S, seat: number, n: number) {
  for (let i = 0; i < n; i++) {
    if (!s.deck.length) { if (!s.disc.length) return; s.deck = shuffle(s, s.disc); s.disc = []; }
    const u = s.deck.pop()!;
    s.pub[u] = 0;
    s.hand[seat].push(u);
  }
}

// ---------------------------------------------------------------- the rules

function left(s: S, seat: number, u: number, discarded: boolean) {
  s.mk[u] = 0;
  const m = fire(s, seat, A.martyr);
  if (m) draw(s, seat, m);
  if (!discarded) return;
  for (let i = 1; i < s.n; i++) {
    const q = (seat + i) % s.n, l = ready(s, q, A.lilith);
    if (l < 0) continue;
    use(s, l);
    s.hand[q].push(u); s.pub[u] = 255;
    return;
  }
  s.disc.push(u);
}
function enter(s: S, seat: number, u: number) {
  while (s.choir[seat].length >= cap(s, seat)) {
    const out = ask(s, seat, K.room, s.choir[seat].slice(), u);
    drop(s.choir[seat], out);
    left(s, seat, out, true);
  }
  s.choir[seat].push(u);
  TOP?.stats?.ever[seat].add(u);
}
function putAltar(s: S, u: number, down: number, by: number, seen: number, lock = 0) {
  s.aU.push(u); s.aDown.push(down); s.aBy.push(by); s.aSeen.push(seen); s.aKey.push(++s.key); s.aLock.push(lock);
}
function takeAltar(s: S, i: number) { s.aU.splice(i, 1); s.aDown.splice(i, 1); s.aBy.splice(i, 1); s.aSeen.splice(i, 1); s.aKey.splice(i, 1); s.aLock.splice(i, 1); }

function offered(s: S, seat: number, u: number, fromChoir: boolean, down: boolean) {
  putAltar(s, u, down ? 1 : 0, seat, down ? 1 << seat : 0);
  s.glory[seat]++;
  if (down) { use(s, ready(s, seat, A.azazel)); if (TOP?.stats) { TOP.stats.hideSum += SGN[u]; TOP.stats.hideN++; } }
  if (fromChoir) {
    left(s, seat, u, false);
    const b = fire(s, seat, A.burn);
    if (b) s.glory[seat] += b * AMT[A.burn];
  }
  const w = fire(s, seat, A.wisdom);
  if (w) draw(s, seat, w);
  if (fire(s, seat, A.lock)) s.aLock[s.aLock.length - 1] = 1;
  const pk = ready(s, seat, A.peek);
  if (pk >= 0) {
    const t: number[] = []; for (let i = 1; i < s.n; i++) { const q = (seat + i) % s.n; if (s.hand[q].length) t.push(q); }
    if (t.length) { const q = ask(s, seat, K.peek, t); use(s, pk); const h = s.hand[q]; s.pub[h[Math.floor(rand(s) * h.length)]] |= 1 << seat; }
  }
  if (has(s, seat, A.reveal)) {
    const r = ready(s, seat, A.reveal), i = r < 0 ? -1 : s.aDown.findIndex((d, k) => d === 1 && !((s.aSeen[k] >> seat) & 1));
    if (i >= 0) { use(s, r); s.aDown[i] = 0; s.aSeen[i] = 255; }
  }
  if (has(s, seat, A.gabriel)) {
    // Every facedown card counts, seen or not, so a replay of this turn offers the same choice.
    const r = ready(s, seat, A.gabriel), downs = s.aKey.filter((_, i) => s.aDown[i]);
    if (r >= 0 && downs.length) {
      use(s, r);
      const k = ask(s, seat, K.look, downs), i = s.aKey.indexOf(k), was = TOP?.snap ? TOP.snap.aKey.indexOf(k) : -1;
      s.aSeen[i] |= 1 << seat;
      if (was >= 0) TOP!.snap!.aSeen[was] |= 1 << seat; // the next choice may use what was seen
      if (ask(s, seat, K.tell, [1, 0], s.aU[i])) { s.aDown[i] = 0; s.aSeen[i] = 255; }
    }
  }
  if (!has(s, seat, A.belial)) return;
  for (const b of s.choir[seat].filter((c) => AB[c] === A.belial && !s.used[c])) {
    const downs: number[] = []; for (let i = 0; i < s.aU.length; i++) if (s.aDown[i]) downs.push(s.aKey[i]);
    if (!downs.length) break;
    use(s, b);
    const i = s.aKey.indexOf(ask(s, seat, K.look, downs));
    s.aSeen[i] |= 1 << seat;
    const h = s.hand[seat];
    if (!h.length) continue;
    const give = ask(s, seat, K.swap, [...h, -1], s.aU[i]);
    if (give < 0) continue;
    const got = s.aU[i];
    h[h.indexOf(give)] = got; s.pub[got] = s.aSeen[i]; s.pub[give] = 0;
    s.aU[i] = give; s.aSeen[i] = 1 << seat;
  }
}
function snares(s: S, seat: number) { for (let i = 1; i < s.n; i++) { const q = (seat + i) % s.n, k = fire(s, q, A.snare); if (k) draw(s, q, k); } }

const behind = (s: S, seat: number) => { for (let p = 0; p < s.n; p++) if (s.glory[p] > s.glory[seat]) return true; return false; };
const unseen = (s: S, seat: number, i: number) => s.aDown[i] === 1 && !((s.aSeen[i] >> seat) & 1);
/** How many equal facedown gifts one listed Gather stands for. */
let DUP = 0;
export function actions(s: S, seat: number): number[] {
  const o: number[] = [], h = s.hand[seat], c = s.choir[seat];
  for (let i = 0; i < h.length; i++) { o.push(h[i]); o.push(2000 + h[i]); }
  for (let i = 0; i < c.length; i++) o.push(1000 + c[i]);
  if (ready(s, seat, A.azazel) >= 0) for (let i = 0; i < h.length; i++) o.push(7000 + h[i]);
  const sd = ready(s, seat, A.michael) >= 0, sl = ready(s, seat, A.moloch) >= 0;
  DUP = 0;
  for (let i = 0; i < s.aU.length; i++) {
    if (s.aLock[i] && s.aBy[i] !== seat) continue;
    const k = s.aKey[i];
    if (unseen(s, seat, i)) {
      if (s.aBy[i] < 0 && ++DUP > 1) continue; // facedown gifts are all alike
      o.push(10000 + k, 11000 + k);
    } else {
      o.push(3000 + k, 4000 + k);
      if (LIGHT[s.aU[i]] ? sl : sd) o.push(9000 + k);
    }
  }
  if (ready(s, seat, A.temptation) >= 0) for (let q = 0; q < s.n; q++) if (q !== seat) for (const u of s.choir[q]) if (STR[u] === 1) o.push(5000 + u);
  o.push(6000);
  return o;
}

export function turn(s: S, seat: number) {
  const act = ask(s, seat, K.action, actions(s, seat));
  const kind = Math.floor(act / 1000), a = act % 1000;
  const st = TOP?.stats;
  if (st) { st.acts[kind]++; for (const u of s.choir[seat]) if (AB[u] >= FIRST_NEW) st.chances[AB[u]]++; }
  if (kind === ACT.pass) return;
  if (kind === ACT.offer || kind === ACT.offerDown) { drop(s.hand[seat], a); s.pub[a] = 0; offered(s, seat, a, false, kind === ACT.offerDown); return; }
  if (kind === ACT.offerc) { drop(s.choir[seat], a); offered(s, seat, a, true, false); return; }
  if (kind === ACT.exalt) {
    const k = LIGHT[a] ? fire(s, seat, A.seraphim) : 0;
    drop(s.hand[seat], a); s.pub[a] = 0;
    enter(s, seat, a);
    if (k) draw(s, seat, k);
    return;
  }
  if (kind === ACT.tempt) {
    let from = 0; while (!s.choir[from].includes(a)) from++;
    const t = ready(s, seat, A.temptation);
    use(s, t);
    drop(s.choir[from], a); left(s, from, a, false);
    drop(s.choir[seat], t); left(s, seat, t, true);
    enter(s, seat, a);
    snares(s, seat);
    return;
  }
  const i = s.aKey.indexOf(a), u = s.aU[i], by = s.aBy[i], down = s.aDown[i], seen = s.aSeen[i];
  // The taker now knows a facedown card, so what they decide next may use it.
  if (TOP?.snap && down) TOP.snap.aSeen[TOP.snap.aKey.indexOf(a)] |= kind === ACT.uChoir ? 255 : 1 << seat;
  takeAltar(s, i);
  if (by >= 0 && by !== seat) {
    const c = fire(s, seat, A.envy); if (c) s.glory[seat] += c * AMT[A.envy];
    const g = fire(s, by, A.charity); if (g) s.glory[by] += g * AMT[A.charity];
  }
  if (!down) { const c = fire(s, seat, A.covetUp); if (c) s.glory[seat] += c * AMT[A.covetUp]; }
  if (behind(s, seat)) { const c = fire(s, seat, A.envyGather); if (c) s.glory[seat] += c * AMT[A.envyGather]; }
  const slayer = LIGHT[u] ? A.moloch : A.michael;
  let slain = kind === ACT.slay;
  if ((kind === ACT.uHand || kind === ACT.uChoir) && ready(s, seat, slayer) >= 0) slain = ask(s, seat, K.slay, [1, 0], u) === 1;
  if (slain) { use(s, ready(s, seat, slayer)); s.glory[seat] += AMT[slayer]; s.disc.push(u); }
  else if (kind === ACT.gHand || kind === ACT.uHand) {
    s.hand[seat].push(u); s.pub[u] = down ? seen | (1 << seat) : 255;
    if (down && by < 0) s.takers.push(seat);
  } else enter(s, seat, u);
  snares(s, seat);
}

function morning(s: S) {
  mark(s, 0, 0, 0, []);
  const gifts: number[] = [], who: number[] = [];
  for (let i = 0; i < s.n; i++) {
    const q = (s.first + i) % s.n;
    if (!s.hand[q].length) continue;
    who.push(q);
    if (q === FGS) { gifts.push(FGC); FGS = -1; } else gifts.push(ask(s, q, K.gift, s.hand[q].slice()));
  }
  who.forEach((q, i) => { drop(s.hand[q], gifts[i]); s.pub[gifts[i]] = 0; s.gift[q] = gifts[i]; });
  if (TOP?.stats) for (const u of gifts) { TOP.stats.giftSum += SGN[u]; TOP.stats.giftN++; }
  shuffle(s, gifts);
  for (const u of gifts) putAltar(s, u, 1, -1, 0);
}

/** On a dark Day a Dark card is lost first. */
const canLose = (s: S, seat: number) => { const c = s.choir[seat]; const d = c.filter((u) => !LIGHT[u]); return d.length ? d : c.slice(); };

export function losses(s: S, from: number, lightLost: number[]) {
  for (let i = from; i < s.n; i++) {
    const seat = (s.first + i) % s.n;
    const opts = canLose(s, seat);
    if (!opts.length) continue;
    mark(s, 2, i, 0, lightLost);
    const l = (seat + 1) % s.n;
    if (ready(s, seat, A.sanctuary) >= 0 && s.choir[seat].every((u) => LIGHT[u])) { use(s, ready(s, seat, A.sanctuary)); continue; }
    if (ready(s, l, A.mercy) >= 0) {
      chance(A.mercy);
      if (ask(s, l, K.spare, [1, 0], seat)) { use(s, ready(s, l, A.mercy)); s.glory[l] += AMT[A.mercy]; continue; }
    }
    if (ready(s, seat, A.hubris) >= 0 && s.glory[seat] >= AMT[A.hubris]) {
      chance(A.hubris);
      if (ask(s, seat, K.defy, [1, 0])) { use(s, ready(s, seat, A.hubris)); s.glory[seat] -= AMT[A.hubris]; continue; }
    }
    const picker = has(s, seat, A.cherubim) ? seat : l;
    const u = ask(s, picker, K.lose, opts, seat);
    if (LIGHT[u]) lightLost[seat]++;
    // Read before the card leaves, so each works on its own loss too, as Scapegoat does.
    const guard = ready(s, seat, A.guard), sin = ready(s, seat, A.passSin);
    drop(s.choir[seat], u);
    if (guard >= 0) { use(s, guard); left(s, seat, u, false); s.hand[seat].push(u); s.pub[u] = 255; }
    else if (sin >= 0) {
      use(s, sin); left(s, seat, u, false);
      const t: number[] = []; for (let k = 1; k < s.n; k++) t.push((seat + k) % s.n);
      const q = ask(s, seat, K.pass, t, u); s.hand[q].push(u); s.pub[u] = 255;
    } else left(s, seat, u, true);
    if (AB[u] !== A.scapegoat) continue;
    const t: number[] = []; for (let k = 1; k < s.n; k++) t.push(...canLose(s, (seat + k) % s.n));
    if (!t.length) continue;
    const hit = ask(s, seat, K.scape, t);
    let owner = 0; while (!s.choir[owner].includes(hit)) owner++;
    if (LIGHT[hit]) lightLost[owner]++;
    drop(s.choir[owner], hit); left(s, owner, hit, true);
  }
  let all = 0; for (const x of lightLost) all += x;
  if (all) for (let p = 0; p < s.n; p++) s.glory[p] += count(s, p, A.beelzebub) * (all - lightLost[p]);
}

/** The Evening up to the price of a dark Day. Returns true when the world has fallen. */
function evening(s: S): boolean {
  let total = sum(s.aU);
  for (let p = 0; p < s.n; p++) for (const u of s.choir[p]) { if (AB[u] === A.hymn) total++; else if (AB[u] === A.abaddon) total--; }
  for (const u of s.aU) s.disc.push(u);
  s.aU = []; s.aDown = []; s.aBy = []; s.aSeen = []; s.aKey = []; s.aLock = [];
  const need = R.need[s.day - 1];
  if (total < need) s.ruin = Math.min(R.fall, s.ruin + (need - total >= R.big ? 2 : 1));
  else if (total - need >= R.big && s.ruin > 0) s.ruin--;
  s.held = total >= need;
  if (!s.held && TOP?.stats) TOP.stats.slides++;
  const grows = s.held ? A.providence : A.mammon;
  for (let p = 0; p < s.n; p++) {
    const c = s.choir[p]; let pacts = 0;
    for (const u of c) { if (AB[u] === grows && s.mk[u] < MARKER_CAP) s.mk[u]++; else if (AB[u] === A.covenant) pacts++; }
    const l = sum(c);
    if (s.held ? l > 0 : l < 0) s.glory[p] += 1 + (c.length >= R.choirMax ? 1 : 0) + pacts;
  }
  if (s.ruin >= R.fall) return true;
  if (!s.held) for (let i = 0; i < s.n; i++) { const q = (s.first + i) % s.n, k = fire(s, q, A.leviathan); if (k) draw(s, q, 2 * k); }
  return false;
}

function refresh(s: S) {
  for (let i = 0; i < s.n; i++) draw(s, (s.first + i) % s.n, R.draw);
  for (let i = 0; i < s.n; i++) {
    const q = (s.first + i) % s.n, n = s.hand[q].length - R.handMax;
    if (n <= 0) continue;
    const out = TOP ? TOP.limit(s, q, n) : limitPolicy(s, q, n);
    s.hand[q] = s.hand[q].filter((u) => !out.includes(u));
    for (const u of out) { s.pub[u] = 0; s.disc.push(u); }
  }
}

function finish(s: S) {
  s.survived = s.ruin < R.fall;
  const want = s.survived ? 1 : 0;
  let best = -1, bestSide = -1;
  const side: number[] = [];
  for (let p = 0; p < s.n; p++) {
    let l = 0, d = 0, mine = 0, str = 0, bonus = 0, inHand = 0;
    for (const u of s.choir[p]) { if (LIGHT[u]) l += STR[u]; else d += STR[u]; if (LIGHT[u] === want) { mine++; str += STR[u]; bonus += s.mk[u]; } }
    for (const u of s.hand[p]) { if (LIGHT[u]) l += STR[u]; else d += STR[u]; if (LIGHT[u] === want) inHand++; }
    bonus += count(s, p, s.survived ? A['tree-of-life'] : A.legion) * Math.max(0, mine - 1);
    if (s.survived && s.held) bonus += count(s, p, A.jubilee) * mine;
    if (!s.survived) {
      let more = 0, less = 0; for (let q = 0; q < s.n; q++) { if (s.glory[q] > s.glory[p]) more++; else if (s.glory[q] < s.glory[p]) less++; }
      bonus += count(s, p, A.envyGlory) * more + count(s, p, A.hubrisGlory) * less;
    }
    const total = s.glory[p] + str + bonus + inHand * (1 + (s.survived ? count(s, p, A.knowledge) : 0));
    s.total[p] = total; side[p] = want ? l : d; s.elig[p] = want ? l > d : d > l;
    if (s.elig[p] && (total > best || (total === best && side[p] > bestSide))) { best = total; bestSide = side[p]; }
  }
  let k = 0;
  for (let p = 0; p < s.n; p++) { s.win[p] = s.elig[p] && s.total[p] === best && side[p] === bestSide ? 1 : 0; k += s.win[p]; }
  if (k > 1) for (let p = 0; p < s.n; p++) s.win[p] /= k;
}

/** Play from a point in the Day to the end: 0 the Morning, 1 a turn (lap a, place b), 2 the price of a dark Day (place a). */
export function runFrom(s: S, where: number, a: number, b: number, lightLost: number[]) {
  for (;;) {
    if (where === 0) { morning(s); where = 1; a = 1; b = 0; }
    if (where === 1) {
      for (let lap = a; lap <= R.laps; lap++) {
        s.lap = lap;
        for (let i = lap === a ? b : 0; i < s.n; i++) { mark(s, 1, lap, i, []); turn(s, (s.first + i) % s.n); }
      }
      if (evening(s)) break;
      where = s.held ? 3 : 2; a = 0; lightLost = new Array(s.n).fill(0);
    }
    if (where === 2) losses(s, a, lightLost);
    if (TOP?.stats && s.day === 3) { const d = s.glory; const t = d.map((g, p) => g + s.choir[p].reduce((x, u) => x + STR[u] + s.mk[u], 0)); TOP.stats.leader3 = t; }
    if (s.day >= R.days) break;
    refresh(s);
    s.used.fill(0); s.gift.fill(-1); s.takers = [];
    s.day++;
    s.first = (s.first + 1) % s.n;
    where = 0;
  }
  finish(s);
}

export function create(seed: number, n: number): S {
  const s: S = {
    n, day: 1, lap: 1, ruin: 0, first: 0, held: false, rng: seed | 0, hand: [], choir: [], glory: new Array(n).fill(0), gift: new Array(n).fill(-1),
    mk: new Uint8Array(DECK), used: new Uint8Array(DECK), pub: new Uint8Array(DECK), aU: [], aDown: [], aBy: [], aSeen: [], aKey: [], aLock: [], key: 0,
    takers: [], deck: [], disc: [], survived: false, total: [], elig: [], win: [],
  };
  s.deck = shuffle(s, Array.from({ length: DECK }, (_, u) => u));
  for (let p = 0; p < n; p++) { s.hand.push(s.deck.splice(-R.hand)); s.choir.push(s.deck.splice(-R.choir)); }
  s.first = Math.floor(rand(s) * n);
  return s;
}

// ---------------------------------------------------------------- the policy: the site bot (world/bot.ts), with the candidates added

export const B = { ability: 0.27, world: 17.5, light: 0.81, later: 0.41, gift: 0.36, offer: 1.3, full: 0.57, match: 0.26, keep: 0.4, own: 0.62, blind: 1.3, slide: 0.59 };
/** What the policy expects of the new cards. `glory`: worth of 1 Glory; `hidden`: signed strength of a facedown Offer. */
export const N = { glory: 1, hidden: -0.3, spare: 0.35, noise: 0.3 };
const logistic = (x: number) => 1 / (1 + Math.exp(-x));

let cQ = 0, cChoir = 0, cLean = 0, cKnow = 0, cLight = 0, cTree = 0, cJub = 0, cLeg = 0, cSize = 0, cLeft = 0;
const KNOW = 5, TREE = 10, JUB = 8, LEG = 17, COV = 2, BEEL = 20; // positions in NAMES
export const fallChance = (s: S) => logistic(1.1 * (s.ruin + B.slide * (R.days - s.day + 1) - R.fall));
// tanh of whole numbers from -64 to 64, at the two slopes the policy uses.
const TANH5 = Float64Array.from({ length: 129 }, (_, i) => Math.tanh(0.5 * (i - 64))), TANH35 = Float64Array.from({ length: 129 }, (_, i) => Math.tanh(0.35 * (i - 64)));
function context(s: S, seat: number) {
  const c = s.choir[seat];
  let t = 0;
  cKnow = cLight = cTree = cJub = cLeg = 0; cSize = c.length; cLeft = R.days - s.day;
  for (let i = 0; i < c.length; i++) {
    const v = c[i]; t += SGN[v]; cLight += LIGHT[v];
    switch (AB[v]) { case KNOW: cKnow++; break; case TREE: cTree++; break; case JUB: cJub++; break; case LEG: cLeg++; break; default: }
  }
  cQ = fallChance(s);
  cChoir = TANH5[t + 64];
  cLean = TANH35[t + sum(s.hand[seat]) + 64];
}
function extra(s: S, seat: number, u: number, q: number, there: boolean): number {
  const light = LIGHT[u], ch = light ? 1 - q : q, a = AB[u], c = s.choir[seat], leftDays = R.days - s.day;
  let same = there ? -1 : 0, tree = 0, jub = 0, leg = 0;
  for (let i = 0; i < c.length; i++) { const v = c[i], b = AB[v]; if (LIGHT[v] === light) same++; if (b === A['tree-of-life']) tree++; else if (b === A.jubilee) jub++; else if (b === A.legion) leg++; }
  let x = 0;
  if (a === A.covenant) x += 0.45 * leftDays;
  else if (a === A.beelzebub) x += 0.35 * leftDays;
  else if (a === A['tree-of-life'] || a === A.legion) x += ch * same;
  else if (a === A.jubilee) x += ch * 0.6 * (same + 1);
  else if (a === A.knowledge) x += ch * 1.2;
  else if (a === A.envyGlory || a === A.hubrisGlory) {
    const g = s.glory[seat]; let k = 0;
    for (let p = 0; p < s.n; p++) if (a === A.envyGlory ? s.glory[p] > g : s.glory[p] < g) k++;
    x += ch * k;
  }
  if (there) { if (a === A['tree-of-life']) tree--; else if (a === A.jubilee) jub--; else if (a === A.legion) leg--; }
  return x + ch * (light ? tree + 0.6 * jub : leg);
}
/** `extra` for the seat in `context`, from its counts. */
function extraHere(s: S, seat: number, u: number, there: boolean): number {
  const light = LIGHT[u], ch = light ? 1 - cQ : cQ, a = AB[u];
  const same = (light ? cLight : cSize - cLight) - (there ? 1 : 0);
  let x = ch * (light ? cTree + 0.6 * cJub : cLeg);
  switch (a) {
    case COV: x += 0.45 * cLeft; break;
    case BEEL: x += 0.35 * cLeft; break;
    case TREE: x += ch * (same - (there && light ? 1 : 0)); break;
    case LEG: x += ch * (same - (there && !light ? 1 : 0)); break;
    case JUB: x += ch * 0.6 * (same + 1 - (there && light ? 1 : 0)); break;
    case KNOW: x += ch * 1.2; break;
    default: if (a >= FIRST_NEW) return extra(s, seat, u, cQ, there);
  }
  return x;
}
/** Uses `context` of the same seat. */
function value(s: S, seat: number, u: number, inChoir: boolean): number {
  const light = LIGHT[u], ch = light ? 1 - cQ : cQ;
  let x: number;
  if (inChoir) {
    const there = s.choir[seat].includes(u);
    x = (STR[u] + s.mk[u]) * ch + B.ability * WORTH[AB[u]] * (cLeft / R.days) * 3 + extraHere(s, seat, u, there);
    x += B.match * cLeft * (light ? 1 : -1) * cChoir;
    if (!there && cSize === R.choirMax - 1) x += B.full * cLeft;
  } else x = ch * (light ? 1 + cKnow : 1);
  return x + B.own * cLean * SGN[u] * 0.6;
}
const threat = (s: S, seat: number, u: number) => STR[u] + s.mk[u] + extra(s, seat, u, LIGHT[u] ? 0 : 1, true) + 1.2 * WORTH[AB[u]] - (AB[u] === A.scapegoat ? 1.2 : 0);
/** How far ahead of the best rival this seat is if Light wins, less the same if Dark wins. Other hands are unknown. */
function edge(s: S, seat: number): number {
  let bl = -99, bd = -99, ml = 0, md = 0;
  for (let p = 0; p < s.n; p++) {
    let l = 0, d = 0; const c = s.choir[p];
    for (let i = 0; i < c.length; i++) { const u = c[i]; if (LIGHT[u]) l += STR[u] + s.mk[u]; else d += STR[u] + s.mk[u]; }
    if (p === seat) { ml = l; md = d; } else { if (l > bl) bl = l; if (d > bd) bd = d; }
  }
  const h = s.hand[seat]; for (let i = 0; i < h.length; i++) if (LIGHT[h[i]]) ml++; else md++;
  return ml - (bl + 1.2) - (md - (bd + 1.2)); // the site bot's rounding, so ties fall the same way
}
const expected = (s: S, seat: number, i: number) => (unseen(s, seat, i) ? (s.aBy[i] < 0 ? 0.45 : N.hidden) : SGN[s.aU[i]]);

const vHand = new Float64Array(DECK), vChoir = new Float64Array(DECK);
const pushes = new Float64Array(8), pushed = new Uint8Array(8);
export function scores(s: S, seat: number, opts: number[], gift: boolean, out: number[]): number[] {
  context(s, seat);
  const n = s.n, choir = s.choir[seat];
  const later = gift ? n * R.laps : (R.laps - s.lap) * n + (n - 1 - ((seat - s.first + n) % n));
  const cl = sum(choir);
  const pull = Math.tanh(0.35 * edge(s, seat) + B.light + 0.6 * cLean + (cl > 0 ? 0.3 : cl < 0 ? -0.3 : 0));
  let altar = 0;
  for (let i = 0; i < s.aU.length; i++) altar += expected(s, seat, i);
  for (let p = 0; p < n; p++) { const c = s.choir[p]; for (let i = 0; i < c.length; i++) { if (AB[c[i]] === A.hymn) altar++; else if (AB[c[i]] === A.abaddon) altar--; } }
  const gap = altar - (R.need[s.day - 1] - 0.5) + (gift ? (n - 1) * B.gift : 0) + later * B.later, width = 1.6 + 0.3 * later;
  const base = logistic(gap / width), scale = pull * B.world * (1 + 0.5 * s.ruin);
  pushed.fill(0);
  const push = (x: number) => {
    const k = x + 3;
    if (k !== (k | 0)) return scale * (logistic((gap + x) / width) - base);
    if (!pushed[k]) { pushed[k] = 1; pushes[k] = scale * (logistic((gap + x) / width) - base); }
    return pushes[k];
  };
  const r = (a: number) => ready(s, seat, a) >= 0;
  let offerBonus = B.offer, offercBonus = 0, seraph = 0, covet = 0, up = 0, room = 0, blind = 0;
  if (!gift) {
    for (const u of choir) {
      if (s.used[u]) continue;
      switch (AB[u]) {
        case A.wisdom: offerBonus += offerBonus < B.offer + 0.6 ? 0.6 : 0; break;
        case A.belial: break;
        case A.martyr: offercBonus += offercBonus ? 0 : 0.6; break;
        case A.seraphim: seraph = 0.6; break;
        case A.envy: covet = N.glory * AMT[A.envy]; break;
        case A.covetUp: up = N.glory * AMT[A.covetUp]; break;
        case A.envyGather: if (behind(s, seat)) { up += N.glory * AMT[A.envyGather]; blind += N.glory * AMT[A.envyGather]; } break;
        case A.lock: case A.reveal: case A.gabriel: case A.peek: offerBonus += 0.2; break;
        case A.charity: offerBonus += 0.35; break;
        case A.michael: case A.moloch: blind += 0.3; break;
        default:
      }
    }
    if (r(A.belial)) offerBonus += 0.3;
    if (choir.length >= cap(s, seat)) { let w = 1e9; for (const u of choir) { const v = value(s, seat, u, true); if (v < w) w = v; } room = w; }
  }
  const crowded = s.hand[seat].length > R.handMax - R.draw ? 0.3 : 0;
  // A hand card's two values serve its Offer and its Exalt.
  const hand = s.hand[seat];
  for (let i = 0; i < hand.length; i++) { vHand[hand[i]] = value(s, seat, hand[i], false); vChoir[hand[i]] = value(s, seat, hand[i], true); }
  for (let j = 0; j < opts.length; j++) {
    const id = opts[j], kind = gift ? -1 : (id / 1000) | 0, u = id % 1000;
    let v = 0;
    switch (kind) {
      case -1: v = push(SGN[u]) - vHand[u] - B.keep * vChoir[u]; break;
      case ACT.offer: v = push(SGN[u]) - vHand[u] - B.keep * vChoir[u] + offerBonus; break;
      // Hiding a card that hurts what the table wants keeps the others from answering it.
      case ACT.offerDown: v = push(SGN[u]) - vHand[u] - B.keep * vChoir[u] + offerBonus + (LIGHT[u] ? -0.1 : 0.3); break;
      case ACT.offerc: v = push(SGN[u]) - value(s, seat, u, true) + offerBonus + offercBonus + (choir.some((c) => AB[c] === A.burn && c !== u && !s.used[c]) ? N.glory * AMT[A.burn] : 0); break;
      case ACT.exalt: v = vChoir[u] - vHand[u] - room + crowded + (LIGHT[u] ? seraph : 0); break;
      case ACT.uHand: case ACT.uChoir: {
        const i = s.aKey.indexOf(u), gifted = s.aBy[i] < 0;
        v = push(-expected(s, seat, i)) + (kind === ACT.uHand ? B.blind : B.blind + 0.1 - room) + blind + (gifted ? 0 : covet);
        if (gifted && DUP > 1) v += N.noise * Math.log(DUP);
        break;
      }
      case ACT.gHand: case ACT.gChoir: case ACT.slay: {
        const i = s.aKey.indexOf(u), c = s.aU[i];
        v = push(-SGN[c]) + (kind === ACT.gHand ? value(s, seat, c, false) + 0.45 * value(s, seat, c, true) : kind === ACT.gChoir ? value(s, seat, c, true) - room : N.glory * AMT[LIGHT[c] ? A.moloch : A.michael]);
        if (covet && s.aBy[i] >= 0 && s.aBy[i] !== seat) v += covet;
        if (up && !s.aDown[i]) v += up;
        break;
      }
      case ACT.tempt: v = value(s, seat, u, true) - room + 0.3; break;
      default:
    }
    out[j] = v;
  }
  return out;
}

const buf: number[] = [];
/** Gumbel noise, read from a table: the logs cost more than the rest of a choice. */
const GUMBEL = Float64Array.from({ length: 8192 }, (_, i) => -Math.log(-Math.log((i + 0.5) / 8192)));
/** The policy's answer. `flat` leaves out the noise (tests). */
export function policy(s: S, seat: number, kind: number, opts: number[], aux: number, flat = false): number {
  let best = 0, bv = -1e18;
  if (kind === K.gift || kind === K.action) {
    if (kind === K.action && opts.length > 2) DUP = countDup(s, seat);
    scores(s, seat, opts, kind === K.gift, buf);
    for (let j = 0; j < opts.length; j++) {
      const v = buf[j] + (flat ? 0 : N.noise * GUMBEL[(rand(s) * 8192) | 0]);
      if (v > bv) { bv = v; best = j; }
    }
    return opts[best];
  }
  if (kind === K.look) { const fresh = opts.filter((k) => unseen(s, seat, s.aKey.indexOf(k))); if (fresh.length) opts = fresh; }
  if (kind === K.look || kind === K.peek) return flat ? opts[0] : opts[Math.floor(rand(s) * opts.length)];
  if (kind === K.spare) {
    let t = 0; for (const u of canLose(s, aux)) t = Math.max(t, threat(s, aux, u));
    return N.glory * AMT[A.mercy] > N.spare * t ? 1 : 0;
  }
  context(s, seat);
  if (kind === K.defy) {
    let t = -1, w = 0; for (const u of canLose(s, seat)) { const v = threat(s, seat, u); if (v > t) { t = v; w = u; } }
    return value(s, seat, w, true) > N.glory * AMT[A.hubris] ? 1 : 0;
  }
  // Show the table a card that hurts the side you lean to, so someone takes it.
  if (kind === K.tell) return SGN[aux] * (edge(s, seat) + B.light) < 0 ? 1 : 0;
  if (kind === K.slay) return N.glory * AMT[LIGHT[aux] ? A.moloch : A.michael] > Math.max(value(s, seat, aux, false), s.choir[seat].length < cap(s, seat) ? value(s, seat, aux, true) : 0) ? 1 : 0;
  const wants = kind === K.swap ? (edge(s, seat) >= 0 ? 1 : -1) : 0;
  for (let j = 0; j < opts.length; j++) {
    const u = opts[j];
    let v = 0;
    if (kind === K.room) v = -value(s, seat, u, true);
    else if (kind === K.lose) v = aux === seat ? -value(s, seat, u, true) : threat(s, aux, u);
    else if (kind === K.scape) { let o = 0; while (!s.choir[o].includes(u)) o++; v = threat(s, o, u); }
    else if (kind === K.swap) v = u < 0 ? 0.01 : wants * 0.5 * (SGN[u] - SGN[aux]) + value(s, seat, aux, true) - value(s, seat, u, true);
    else if (kind === K.pass) v = -SGN[aux] * sum(s.choir[u]);
    if (v > bv) { bv = v; best = j; }
  }
  return opts[best];
}
const countDup = (s: S, seat: number) => { let k = 0; for (let i = 0; i < s.aU.length; i++) if (s.aBy[i] < 0 && unseen(s, seat, i)) k++; return k; };
export function limitPolicy(s: S, seat: number, n: number): number[] {
  context(s, seat);
  const h = s.hand[seat];
  return h.map((u, i) => ({ u, i, v: Math.max(value(s, seat, u, true), value(s, seat, u, false)) })).sort((x, y) => x.v - y.v || x.i - y.i).slice(0, n).map((x) => x.u);
}

// ---------------------------------------------------------------- the Monte Carlo player

export interface Mc {
  /** Playouts for each option, on average. */
  playouts: number;
  /** Drop the worse half in rounds, so close options get more playouts. */
  halving: boolean;
  /** Weight of the points margin next to the win itself (0 to 1): less noise from few playouts. */
  margin: number;
  /** Pull toward the policy's own favourite when playouts are close. */
  prior: number;
  /** How much Lighter than chance an unseen Morning gift is taken to be, and how much Darker a facedown Offer. */
  giftTilt: number; hideTilt: number;
}
export const STUDY: Mc = { playouts: 20, halving: false, margin: 0, prior: 0, giftTilt: 0, hideTilt: 0 };

/** Deal every card this seat cannot see again, at random. */
function deal(s: S, seat: number, mc: Mc): S {
  const c = clone(s), bit = 1 << seat, pool = c.deck;
  const mine = c.gift[seat];
  let hidden = false;
  const spots: number[] = [];
  for (let p = 0; p < c.n; p++) if (p !== seat) {
    const h = c.hand[p];
    for (let i = 0; i < h.length; i++) if (!(c.pub[h[i]] & bit)) { if (h[i] === mine) hidden = true; else pool.push(h[i]); h[i] = -1; }
  }
  for (let i = 0; i < c.aU.length; i++) if (c.aDown[i] && !(c.aSeen[i] & bit)) { if (c.aU[i] === mine) hidden = true; else pool.push(c.aU[i]); c.aU[i] = -1; if (c.aBy[i] < 0) spots.push(i); }
  if (hidden) {
    // Your own gift is somewhere among the facedown gifts, or in the hand of someone who took one.
    const takers = c.takers.filter((q) => q !== seat && c.hand[q].includes(-1));
    const k = Math.floor(rand(c) * (spots.length + takers.length));
    if (!(spots.length + takers.length)) pool.push(mine); // a Belial swap took it: nobody else can tell
    else if (k < spots.length) c.aU[spots[k]] = mine; else { const h = c.hand[takers[k - spots.length]]; h[h.indexOf(-1)] = mine; }
  }
  const take = (tilt: number) => {
    let i = Math.floor(rand(c) * pool.length);
    if (tilt) for (let t = 0; t < 8 && rand(c) > Math.exp(tilt * SGN[pool[i]] - 3 * Math.abs(tilt)); t++) i = Math.floor(rand(c) * pool.length);
    const u = pool[i]; pool[i] = pool[pool.length - 1]; pool.pop(); return u;
  };
  for (let i = 0; i < c.aU.length; i++) if (c.aU[i] < 0) c.aU[i] = take(c.aBy[i] < 0 ? mc.giftTilt : mc.hideTilt);
  for (let p = 0; p < c.n; p++) { const h = c.hand[p]; for (let i = 0; i < h.length; i++) if (h[i] < 0) h[i] = take(0); }
  shuffle(c, pool);
  return c;
}

export function think(top: Top, seat: number, kind: number, opts: number[], mc: Mc, seed: number, priors: number[] | null): number {
  const snap = top.snap!, answers = top.answers.slice(), { where, a, b, lightLost } = top;
  const k = opts.length, v = new Float64Array(k), cnt = new Int32Array(k);
  let alive = opts.map((_, i) => i);
  const saved = TOP;
  TOP = null;
  const src = clone(snap);
  src.rng = seed;
  const play = (times: number) => {
    for (let t = 0; t < times; t++) {
      const world = deal(src, seat, mc);
      src.rng = (src.rng + 0x51ed270b) | 0;
      world.rng = src.rng ^ 0x2545f491;
      for (const i of alive) {
        const c = clone(world);
        if (kind === K.gift) { FGS = seat; FGC = opts[i]; FORCED = []; } else FORCED = answers.length ? [...answers, opts[i]] : [opts[i]];
        FI = 0;
        runFrom(c, where, a, b, lightLost.slice());
        let x = c.win[seat];
        if (mc.margin && c.elig[seat]) {
          let rival = 0; for (let p = 0; p < c.n; p++) if (p !== seat && c.elig[p] && c.total[p] > rival) rival = c.total[p];
          x = (1 - mc.margin) * x + mc.margin * logistic((c.total[seat] - rival) / 3);
        }
        v[i] += x; cnt[i]++;
      }
    }
  };
  const score = (i: number) => v[i] / cnt[i] + (priors ? mc.prior * priors[i] : 0);
  if (!mc.halving) play(mc.playouts);
  else {
    const rounds = Math.max(1, Math.ceil(Math.log2(k)));
    for (let r = 0; r < rounds; r++) {
      play(Math.max(2, Math.round((mc.playouts * k) / (alive.length * rounds))));
      if (r < rounds - 1) alive = alive.sort((x, y) => score(y) - score(x)).slice(0, Math.ceil(alive.length / 2));
    }
  }
  FORCED = []; FI = 0; FGS = -1;
  TOP = saved;
  let best = alive[0]; for (const i of alive) if (score(i) > score(best)) best = i;
  return opts[best];
}

export interface GameOut { s: S; stats: Stats; first: number }
/** Play one game. `brains` gives each seat its Monte Carlo settings, or null for the policy alone. */
export function playGame(seed: number, n: number, brains: (Mc | null)[], setup?: (s: S) => void): GameOut {
  const s = create(seed, n);
  setup?.(s);
  const stats: Stats = { acts: new Array(12).fill(0), ever: s.choir.map((c) => new Set(c)), leader3: null, fires: new Array(NAB).fill(0), chances: new Array(NAB).fill(0), giftSum: 0, giftN: 0, hideSum: 0, hideN: 0, slides: 0 };
  let tick = 0;
  // A stream of its own for the choices, so they never disturb the deal.
  const own = { rng: (seed * 7919 + 13) | 0 };
  const top: Top = {
    snap: null, answers: [], where: 0, a: 0, b: 0, lightLost: [], stats,
    decide(st, seat, kind, opts, aux) {
      const mc = brains[seat];
      const keep = st.rng;
      let r: number;
      if (!mc || kind === K.look || kind === K.swap || kind === K.peek) { st.rng = Math.floor(rand(own) * 4294967296) | 0; r = policy(st, seat, kind, opts, aux); }
      else {
        let priors: number[] | null = null;
        if (mc.prior && (kind === K.gift || kind === K.action)) { priors = scores(st, seat, opts, kind === K.gift, []).slice(0, opts.length); const m = Math.max(...priors); priors = priors.map((x) => Math.max(-4, x - m)); }
        r = think(top, seat, kind, opts, mc, (seed * 104729 + ++tick * 7907) | 0, priors);
      }
      st.rng = keep;
      return r;
    },
    limit: (st, seat, k) => limitPolicy(st, seat, k),
  };
  const first = s.first;
  TOP = top; FORCED = []; FI = 0; FGS = -1;
  runFrom(s, 0, 0, 0, []);
  TOP = null;
  return { s, stats, first };
}
