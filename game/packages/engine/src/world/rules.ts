// The rules of the shared-world game, written as one generator that yields the decisions it needs.
import type { Decision, GameConfig, LogEntry, Option, Seat } from '../types';
import { MARKER_CAP, WORLD_DECK, type Ability, type Color } from './cards';
import { WORLD_RULES as R, type WorldAltarCard, type WorldGen, type WorldResult, type WorldStanding, type WorldState } from './types';

// ---------------------------------------------------------------- small helpers

export const card = (uid: number) => WORLD_DECK[uid];
export const colorOf = (uid: number): Color => WORLD_DECK[uid].def.color;
/** Strength with its sign: Light above zero, Dark below. */
export const signed = (uid: number) => (colorOf(uid) === 'light' ? 1 : -1) * WORLD_DECK[uid].strength;
export const cardLabel = (uid: number) => `${WORLD_DECK[uid].def.name} (${colorOf(uid) === 'light' ? 'Light' : 'Dark'} ${WORLD_DECK[uid].strength})`;
export const withAbility = (s: WorldState, seat: Seat, a: Ability) => s.players[seat].choir.filter((u) => WORLD_DECK[u].def.ability === a);
export const needOf = (day: number) => R.need[Math.min(day, R.days) - 1];
/** Seats in turn order, starting from one. */
export const around = (s: WorldState, from: Seat) => s.players.map((_, i) => (from + i) % s.players.length);
const sum = (cards: number[]) => cards.reduce((t, u) => t + signed(u), 0);
/** Which side a Choir leans to by strength, or null when tied (or empty). */
export const choirLean = (s: WorldState, seat: Seat): Color | null => { const t = sum(s.players[seat].choir); return t > 0 ? 'light' : t < 0 ? 'dark' : null; };
/** On a dark Day a Dark card is lost first. */
export const canLose = (s: WorldState, seat: Seat) => { const c = s.players[seat].choir; const dark = c.filter((u) => colorOf(u) === 'dark'); return dark.length ? dark : [...c]; };

function rand(s: WorldState): number {
  let t = (s.rng = (s.rng + 0x6d2b79f5) | 0);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
function shuffle<T>(s: WorldState, a: T[]): T[] {
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand(s) * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

function log(s: WorldState, kind: string, text: string, visibility: LogEntry['visibility'] = 'public') {
  s.log.push({ seq: ++s.seq, day: s.day, kind, text, visibility });
}
const nm = (s: WorldState, seat: Seat) => s.players[seat].name;
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

/** Ask one player one thing. A choice with a single forced answer is made for them, unless not being asked would tell the others something. */
function* ask(s: WorldState, seat: Seat, tag: string, prompt: string, options: Option[], reveal?: string[], always = false): WorldGen<string> {
  if (options.length === 1 && !always) return options[0].id;
  const d: Decision = { id: ++s.decisionSeq, seat, tag, prompt, options, min: 1, max: 1, ...(reveal ? { reveal } : {}) };
  const [[choice]] = yield [d];
  return choice;
}
const cardOption = (uid: number, prefix: string, seat?: Seat): Option => ({ id: `${prefix}:${uid}`, label: cardLabel(uid), card: String(uid), ...(seat !== undefined ? { seat } : {}) });
const uidIn = (choice: string) => Number(choice.split(':')[1]);
const yesNo = (yes: string, no: string): Option[] => [{ id: 'yes', label: yes }, { id: 'none', label: no }];

function draw(s: WorldState, seat: Seat, n: number, why: string) {
  const got: number[] = [];
  for (let i = 0; i < n; i++) {
    if (!s.deck.length) { if (!s.discard.length) break; s.deck = shuffle(s, s.discard); s.discard = []; log(s, 'deck', 'The discard pile is shuffled into a new deck'); }
    got.push(s.deck.pop()!);
  }
  if (!got.length) return;
  s.players[seat].hand.push(...got);
  log(s, 'draw', `${nm(s, seat)} draws ${plural(got.length, 'card')}${why ? ` (${why})` : ''}`);
  log(s, 'draw', `You drew ${got.map(cardLabel).join(' and ')}`, [seat]);
}

function gain(s: WorldState, seat: Seat, n: number, why: string) {
  if (!n) return;
  s.players[seat].glory += n;
  log(s, 'glory', `${nm(s, seat)} gains ${n} Glory (${why})`);
}

/** Copies of an ability in a Choir that have not worked yet today. */
export const readyCards = (s: WorldState, seat: Seat, a: Ability) => withAbility(s, seat, a).filter((u) => !s.used.includes(u));

/** Every copy of an ability in a Choir that has not worked yet today works now. Returns how many did. */
function fire(s: WorldState, seat: Seat, a: Ability): number {
  const ready = readyCards(s, seat, a);
  s.used.push(...ready);
  return ready.length;
}

// ---------------------------------------------------------------- cards moving in and out of Choirs

/** A card has just left a Choir (it is already out of the list). */
function left(s: WorldState, seat: Seat, uid: number, discarded: boolean) {
  delete s.markers[uid];
  const martyrs = fire(s, seat, 'martyr');
  if (martyrs) draw(s, seat, martyrs, 'Martyr');
  if (!discarded) return;
  for (const q of around(s, seat).slice(1)) {
    const [ready] = readyCards(s, q, 'lilith');
    if (ready === undefined) continue;
    s.used.push(ready);
    s.players[q].hand.push(uid);
    log(s, 'ability', `${nm(s, q)} takes ${cardLabel(uid)} into hand (Lilith)`);
    return;
  }
  s.discard.push(uid);
}

function removeFromChoir(s: WorldState, seat: Seat, uid: number, discarded: boolean) {
  const c = s.players[seat].choir;
  c.splice(c.indexOf(uid), 1);
  left(s, seat, uid, discarded);
}

function* enter(s: WorldState, seat: Seat, uid: number): WorldGen<void> {
  const p = s.players[seat];
  if (p.choir.length >= R.choirMax) {
    const pick = uidIn(yield* ask(s, seat, 'makeRoom', `Your Choir is full. Discard a card to make room for ${cardLabel(uid)}`, p.choir.map((u) => cardOption(u, 'card'))));
    log(s, 'lose', `${p.name} discards ${cardLabel(pick)} from their Choir`);
    removeFromChoir(s, seat, pick, true);
  }
  p.choir.push(uid);
}

// ---------------------------------------------------------------- the three actions

/** A Temptation that has not worked yet today: one that Lilith took can come back into a Choir the same Day. */
const readyTemptation = (s: WorldState, seat: Seat): number | undefined => readyCards(s, seat, 'temptation')[0];

/** The ability that may discard a Gathered card of this color: Michael a Dark one, Moloch a Light one. */
const slayerOf = (uid: number): Ability => (colorOf(uid) === 'dark' ? 'michael' : 'moloch');
/** A facedown card this player has not looked at. */
const unseen = (a: WorldAltarCard, seat: Seat) => a.facedown && !a.seen.includes(seat);

export function actionOptions(s: WorldState, seat: Seat): Option[] {
  const p = s.players[seat];
  const o: Option[] = [];
  for (const u of p.hand) o.push({ id: `offer:${u}`, label: `Offer ${cardLabel(u)} from your hand`, card: String(u) });
  for (const u of p.choir) o.push({ id: `offerc:${u}`, label: `Offer ${cardLabel(u)} from your Choir`, card: String(u) });
  if (readyCards(s, seat, 'azazel').length) for (const u of p.hand) o.push({ id: `offerdown:${u}`, label: `Azazel: Offer ${cardLabel(u)} from your hand facedown`, card: String(u) });
  for (const u of p.hand) o.push({ id: `exalt:${u}`, label: `Exalt ${cardLabel(u)}`, card: String(u) });
  for (const a of s.altar) {
    const known = !unseen(a, seat);
    const what = known ? cardLabel(a.uid) : a.by === null ? 'a facedown card' : `the facedown card ${nm(s, a.by)} Offered`;
    o.push({ id: `gather:hand:${a.key}`, label: `Gather ${what} into your hand` });
    o.push({ id: `gather:choir:${a.key}`, label: `Gather ${what} into your Choir` });
    if (known && readyCards(s, seat, slayerOf(a.uid)).length) o.push({ id: `gather:discard:${a.key}`, label: `Gather ${what} and discard it for 1 Glory (${colorOf(a.uid) === 'dark' ? 'Michael' : 'Moloch'})` });
  }
  if (readyTemptation(s, seat) !== undefined) {
    for (const q of s.players) if (q.seat !== seat) for (const u of q.choir) if (WORLD_DECK[u].strength === 1) o.push({ id: `tempt:${u}`, label: `Temptation: take ${cardLabel(u)} from ${q.name}'s Choir`, card: String(u), seat: q.seat });
  }
  o.push({ id: 'pass', label: 'Pass' });
  return o;
}

/** Look at a facedown Altar card of your choice. */
function* look(s: WorldState, seat: Seat, tag: string, name: string): WorldGen<WorldAltarCard> {
  const down = s.altar.filter((a) => a.facedown);
  const options = down.map((a, i) => ({ id: `altar:${a.key}`, label: `Facedown card ${i + 1}${a.by === null ? '' : a.by === seat ? ', your Offer' : `, Offered by ${nm(s, a.by)}`}` }));
  const key = uidIn(yield* ask(s, seat, tag, `${name}: choose a facedown Altar card to look at`, options));
  const slot = s.altar.find((a) => a.key === key)!;
  if (!slot.seen.includes(seat)) slot.seen.push(seat);
  log(s, 'ability', `${nm(s, seat)} looks at a facedown Altar card (${name})`);
  log(s, 'ability', `You see ${cardLabel(slot.uid)}`, [seat]);
  return slot;
}

function* offered(s: WorldState, seat: Seat, uid: number, from: 'hand' | 'Choir', facedown = false): WorldGen<void> {
  s.altar.push({ key: ++s.altarSeq, uid, facedown, by: seat, seen: facedown ? [seat] : [] });
  s.players[seat].glory += 1;
  if (facedown) {
    fire(s, seat, 'azazel');
    log(s, 'offer', `${nm(s, seat)} Offers a card facedown from their hand and gains 1 Glory (Azazel)`);
    log(s, 'offer', `You Offered ${cardLabel(uid)}`, [seat]);
  } else log(s, 'offer', `${nm(s, seat)} Offers ${cardLabel(uid)} from their ${from} and gains 1 Glory`);
  if (from === 'Choir') left(s, seat, uid, false);
  const wise = fire(s, seat, 'wisdom');
  if (wise) draw(s, seat, wise, 'Wisdom');
  if (s.altar.some((a) => a.facedown) && fire(s, seat, 'gabriel')) {
    const slot = yield* look(s, seat, 'gabrielLook', 'Gabriel');
    const turnUp = yield* ask(s, seat, 'gabrielTurn', `Gabriel: this is ${cardLabel(slot.uid)}. Turn it face up for everyone?`, yesNo('Turn it face up', 'Leave it facedown'), [String(slot.uid)]);
    if (turnUp === 'yes') slot.facedown = false;
    log(s, 'ability', turnUp === 'yes' ? `${nm(s, seat)} turns it face up: ${cardLabel(slot.uid)}` : `${nm(s, seat)} leaves it facedown`);
  }
  for (const b of readyCards(s, seat, 'belial')) {
    if (!s.altar.some((a) => a.facedown)) break;
    s.used.push(b);
    const slot = yield* look(s, seat, 'belialLook', 'Belial');
    const p = s.players[seat];
    if (!p.hand.length) continue;
    const pick = yield* ask(s, seat, 'belialSwap', `Belial: this is ${cardLabel(slot.uid)}. Swap it with a card from your hand?`, [...p.hand.map((u) => cardOption(u, 'card')), { id: 'none', label: 'Leave it' }], [String(slot.uid)]);
    // A line either way: the numbers on the log lines must not tell the others whether it was swapped.
    if (pick === 'none') { log(s, 'ability', 'You left it', [seat]); continue; }
    const give = uidIn(pick);
    p.hand[p.hand.indexOf(give)] = slot.uid;
    log(s, 'ability', `You swapped ${cardLabel(give)} for ${cardLabel(slot.uid)}`, [seat]);
    slot.uid = give;
    slot.seen = [seat];
  }
}

function snares(s: WorldState, seat: Seat) {
  for (const q of around(s, seat).slice(1)) { const k = fire(s, q, 'snare'); if (k) draw(s, q, k, 'Snare'); }
}

/** Gather an Altar card into hand or Choir, or discard it at once with Michael or Moloch. */
function* gather(s: WorldState, seat: Seat, slot: WorldAltarCard, to: string): WorldGen<void> {
  const p = s.players[seat];
  const { uid } = slot;
  const slayer = slayerOf(uid);
  const hidden = unseen(slot, seat);
  // Into a hand, the holder is asked whatever the card is, because not being asked would tell the others its color.
  // Into a Choir everyone sees the card anyway.
  const slayers = readyCards(s, seat, slayer).length;
  const asks = hidden && (slayers > 0 || (to === 'hand' && (readyCards(s, seat, 'michael').length > 0 || readyCards(s, seat, 'moloch').length > 0)));
  s.altar.splice(s.altar.indexOf(slot), 1);
  const from = slot.by === null || slot.by === seat ? '' : `, Offered by ${nm(s, slot.by)},`;
  const what = slot.facedown ? `a facedown card${from}` : `${cardLabel(uid)}${from}`;
  if (to === 'hand') {
    log(s, 'gather', `${p.name} Gathers ${what} into their hand`);
    if (slot.facedown) log(s, 'gather', `It is ${cardLabel(uid)}`, [seat]);
  } else if (to === 'discard' || asks) log(s, 'gather', `${p.name} Gathers ${what}`);
  else log(s, 'gather', `${p.name} Gathers ${what} into their Choir${slot.facedown ? `. It is ${cardLabel(uid)}` : ''}`);
  if (slot.by !== null && slot.by !== seat) gain(s, seat, fire(s, seat, 'envy'), 'Envy');

  let discards = to === 'discard';
  if (asks) {
    const name = slayers ? card(readyCards(s, seat, slayer)[0]).def.name : readyCards(s, seat, 'michael').length ? 'Michael' : 'Moloch';
    const keep = { id: 'none', label: to === 'hand' ? 'Keep it in your hand' : 'Put it in your Choir' };
    discards = 'yes' === (yield* ask(s, seat, 'slay',
      slayers ? `${name}: you Gathered ${cardLabel(uid)}. Discard it and gain 1 Glory?` : `You Gathered ${cardLabel(uid)}. ${name} only discards ${name === 'Michael' ? 'Dark' : 'Light'} cards, so you keep it`,
      slayers ? [{ id: 'yes', label: 'Discard it, +1 Glory' }, keep] : [keep], [String(uid)], true));
  }
  if (discards) {
    s.discard.push(uid);
    log(s, 'discard', `${p.name} discards ${cardLabel(uid)}`);
    gain(s, seat, fire(s, seat, slayer), slayer === 'michael' ? 'Michael' : 'Moloch');
  } else if (to === 'hand') p.hand.push(uid);
  else {
    if (asks) log(s, 'gather', `It is ${cardLabel(uid)}, and it goes into their Choir`);
    yield* enter(s, seat, uid);
  }
  snares(s, seat);
}

function* turn(s: WorldState, seat: Seat): WorldGen<void> {
  s.active = seat;
  const p = s.players[seat];
  const choice = yield* ask(s, seat, 'action', 'Your turn. Offer, Gather or Exalt one card', actionOptions(s, seat));
  const [kind, a, b] = choice.split(':');
  if (kind === 'offer' || kind === 'offerdown') {
    const uid = Number(a);
    p.hand.splice(p.hand.indexOf(uid), 1);
    yield* offered(s, seat, uid, 'hand', kind === 'offerdown');
  } else if (kind === 'offerc') {
    const uid = Number(a);
    p.choir.splice(p.choir.indexOf(uid), 1);
    yield* offered(s, seat, uid, 'Choir');
  } else if (kind === 'exalt') {
    const uid = Number(a);
    const seraphs = colorOf(uid) === 'light' ? fire(s, seat, 'seraphim') : 0;
    p.hand.splice(p.hand.indexOf(uid), 1);
    log(s, 'exalt', `${p.name} Exalts ${cardLabel(uid)}`);
    yield* enter(s, seat, uid);
    if (seraphs) draw(s, seat, seraphs, 'Seraphim');
  } else if (kind === 'gather') {
    yield* gather(s, seat, s.altar.find((x) => x.key === Number(b))!, a);
  } else if (kind === 'tempt') {
    const uid = Number(a);
    const from = s.players.find((q) => q.choir.includes(uid))!;
    const t = readyTemptation(s, seat)!;
    s.used.push(t);
    log(s, 'gather', `${p.name} takes ${cardLabel(uid)} from ${from.name}'s Choir and discards Temptation`);
    removeFromChoir(s, from.seat, uid, false);
    removeFromChoir(s, seat, t, true);
    yield* enter(s, seat, uid);
    snares(s, seat);
  } else log(s, 'pass', `${p.name} passes`);
}

// ---------------------------------------------------------------- the Day

function* morning(s: WorldState): WorldGen<void> {
  s.phase = 'morning';
  log(s, 'day', `Day ${s.day}. The Altar needs ${needOf(s.day)} Light`);
  const giving = around(s, s.first).filter((q) => s.players[q].hand.length);
  const ds: Decision[] = giving.map((q) => ({
    id: ++s.decisionSeq, seat: q, tag: 'gift', min: 1, max: 1,
    prompt: 'Morning: give one card facedown to the Altar. No one will know it was yours',
    options: s.players[q].hand.map((u) => cardOption(u, 'card')),
  }));
  const answers = ds.length ? yield ds : [];
  const gifts: number[] = [];
  giving.forEach((q, i) => {
    const uid = uidIn(answers[i][0]);
    const p = s.players[q];
    p.hand.splice(p.hand.indexOf(uid), 1);
    p.gift = uid;
    gifts.push(uid);
    log(s, 'gift', `You gave ${cardLabel(uid)}`, [q]);
  });
  for (const uid of shuffle(s, gifts)) s.altar.push({ key: ++s.altarSeq, uid, facedown: true, by: null, seen: [] });
  log(s, 'gift', `Everyone gives a card. ${plural(gifts.length, 'facedown card')} on the Altar`);
}

/** Whether this Choir loses nothing on a dark Day: Sanctuary first, then the left neighbour's Mercy, then the player's own Hubris. */
function* letOff(s: WorldState, seat: Seat): WorldGen<boolean> {
  const p = s.players[seat];
  if (p.choir.every((u) => colorOf(u) === 'light') && fire(s, seat, 'sanctuary')) {
    log(s, 'ability', `${p.name}'s Choir is all Light, so it loses nothing (Sanctuary)`);
    return true;
  }
  const kind = (seat + 1) % s.players.length;
  if (readyCards(s, kind, 'mercy').length && 'yes' === (yield* ask(s, kind, 'mercy', `Mercy: let ${p.name} lose nothing on this dark Day, and gain 1 Glory?`, yesNo(`Let ${p.name} lose nothing, +1 Glory`, `${p.name} loses a card`)))) {
    log(s, 'ability', `${nm(s, kind)} lets ${p.name} lose nothing`);
    gain(s, kind, fire(s, kind, 'mercy'), 'Mercy');
    return true;
  }
  if (p.glory > 0 && readyCards(s, seat, 'hubris').length && 'yes' === (yield* ask(s, seat, 'hubris', 'Hubris: pay 1 Glory so your Choir loses no card on this dark Day?', yesNo('Pay 1 Glory, lose no card', 'Lose a card')))) {
    fire(s, seat, 'hubris');
    p.glory -= 1;
    log(s, 'ability', `${p.name} pays 1 Glory to lose no card (Hubris)`);
    return true;
  }
  return false;
}

function* darkLosses(s: WorldState): WorldGen<void> {
  const lightLost = s.players.map(() => 0);
  for (const seat of around(s, s.first)) {
    const options = canLose(s, seat);
    if (!options.length || (yield* letOff(s, seat))) continue;
    const own = withAbility(s, seat, 'cherubim').length > 0;
    const picker = own ? seat : (seat + 1) % s.players.length;
    const who = own ? 'your' : `${nm(s, seat)}'s`;
    const uid = uidIn(yield* ask(s, picker, 'lose', `The world slid. Choose the card ${who} Choir loses${own ? ' (Cherubim)' : ''}`, options.map((u) => cardOption(u, 'card', seat))));
    if (colorOf(uid) === 'light') lightLost[seat]++;
    log(s, 'lose', `${nm(s, seat)} loses ${cardLabel(uid)}${own ? ' (their own choice, Cherubim)' : ` (${nm(s, picker)}'s choice)`}`);
    removeFromChoir(s, seat, uid, true);
    if (WORLD_DECK[uid].def.ability !== 'scapegoat') continue;
    const targets = around(s, seat).slice(1).flatMap((q) => canLose(s, q).map((u) => cardOption(u, 'card', q)));
    if (!targets.length) continue;
    const hit = uidIn(yield* ask(s, seat, 'scapegoat', 'Scapegoat: choose a card another player loses too', targets));
    const owner = s.players.find((q) => q.choir.includes(hit))!;
    if (colorOf(hit) === 'light') lightLost[owner.seat]++;
    log(s, 'lose', `${owner.name} loses ${cardLabel(hit)} (${nm(s, seat)}'s Scapegoat)`);
    removeFromChoir(s, owner.seat, hit, true);
  }
  const all = lightLost.reduce((a, b) => a + b, 0);
  for (const p of s.players) gain(s, p.seat, withAbility(s, p.seat, 'beelzebub').length * (all - lightLost[p.seat]), 'Beelzebub');
}

/** Runs one Evening. Returns true when the game is over. */
function* evening(s: WorldState): WorldGen<boolean> {
  s.phase = 'evening';
  s.active = null;
  s.lastAltar = s.altar.map((a) => ({ uid: a.uid, by: a.by }));
  let total = sum(s.altar.map((a) => a.uid));
  const down = s.altar.filter((a) => a.facedown);
  if (down.length) log(s, 'reveal', `The facedown cards are ${down.map((a) => cardLabel(a.uid)).join(', ')}`);
  for (const p of s.players) {
    const h = withAbility(s, p.seat, 'hymn').length;
    const a = withAbility(s, p.seat, 'abaddon').length;
    total += h - a;
    if (h) log(s, 'ability', `${p.name}'s Hymn adds ${h} Light`);
    if (a) log(s, 'ability', `${p.name}'s Abaddon adds ${a} Dark`);
  }
  s.discard.push(...s.altar.map((a) => a.uid));
  s.altar = [];

  const need = needOf(s.day);
  const before = s.ruin;
  if (total < need) s.ruin = Math.min(R.fall, s.ruin + (need - total >= R.big ? 2 : 1));
  else if (total - need >= R.big && s.ruin > 0) s.ruin--;
  const move = total < need ? Math.max(1, need - total >= R.big ? 2 : 1) : s.ruin - before;
  const held = total >= need;
  s.heldLast = held;
  s.days.push({ day: s.day, total, need, move, ruin: s.ruin });
  const sum2 = total >= 0 ? `${total} Light` : `${-total} Dark`;
  log(s, 'tide', held
    ? `The Altar comes to ${sum2}, and it needed ${need}. The world holds${move < 0 ? ' and climbs back a step' : ''}`
    : `The Altar comes to ${sum2}, but it needed ${need}. The world slides ${move === 2 ? 'two steps' : 'a step'} toward ruin`);

  const grows: Ability = held ? 'providence' : 'mammon';
  for (const p of s.players) for (const u of withAbility(s, p.seat, grows)) {
    if ((s.markers[u] ?? 0) < MARKER_CAP) { s.markers[u] = (s.markers[u] ?? 0) + 1; log(s, 'ability', `${p.name}'s ${card(u).def.name} grows to ${plural(s.markers[u], 'marker')}`); }
  }
  for (const p of s.players) {
    if (choirLean(s, p.seat) !== (held ? 'light' : 'dark')) continue;
    const full = p.choir.length >= R.choirMax;
    const pacts = withAbility(s, p.seat, 'covenant').length;
    gain(s, p.seat, 1 + (full ? 1 : 0) + pacts, `${full ? 'a full Choir that matches' : 'a Choir that matches'} the Day${pacts ? ', with Covenant' : ''}`);
  }
  if (s.ruin >= R.fall) return true;
  if (!held) {
    for (const seat of around(s, s.first)) { const k = fire(s, seat, 'leviathan'); if (k) draw(s, seat, 2 * k, 'Leviathan'); }
    yield* darkLosses(s);
  }
  return s.day >= R.days;
}

function* refresh(s: WorldState): WorldGen<void> {
  for (const seat of around(s, s.first)) draw(s, seat, R.draw, '');
  const over = around(s, s.first).filter((q) => s.players[q].hand.length > R.handMax);
  if (!over.length) return;
  const ds: Decision[] = over.map((q) => {
    const n = s.players[q].hand.length - R.handMax;
    return { id: ++s.decisionSeq, seat: q, tag: 'handLimit', min: n, max: n, prompt: `Discard down to ${R.handMax} cards: choose ${n}`, options: s.players[q].hand.map((u) => cardOption(u, 'card')) };
  });
  const answers = yield ds;
  over.forEach((q, i) => {
    const out = answers[i].map(uidIn);
    s.players[q].hand = s.players[q].hand.filter((u) => !out.includes(u));
    s.discard.push(...out);
    log(s, 'discard', `${nm(s, q)} discards ${plural(out.length, 'card')} from hand`);
  });
}

// ---------------------------------------------------------------- the end

/** What a player would score if the world ended now, surviving or fallen. */
export function scoreFor(s: WorldState, seat: Seat, survived: boolean, heldLast = s.heldLast): WorldStanding {
  const p = s.players[seat];
  const want: Color = survived ? 'light' : 'dark';
  const all = [...p.choir, ...p.hand];
  const light = all.filter((u) => colorOf(u) === 'light').reduce((t, u) => t + card(u).strength, 0);
  const dark = all.filter((u) => colorOf(u) === 'dark').reduce((t, u) => t + card(u).strength, 0);
  const side: Color | null = light > dark ? 'light' : dark > light ? 'dark' : null;
  const mine = p.choir.filter((u) => colorOf(u) === want);
  const strength = mine.reduce((t, u) => t + card(u).strength, 0);
  let bonus = mine.reduce((t, u) => t + (s.markers[u] ?? 0), 0);
  bonus += withAbility(s, seat, survived ? 'tree-of-life' : 'legion').length * Math.max(0, mine.length - 1);
  if (survived && heldLast) bonus += withAbility(s, seat, 'jubilee').length * mine.length;
  const inHand = p.hand.filter((u) => colorOf(u) === want).length;
  const hand = inHand * (1 + (survived ? withAbility(s, seat, 'knowledge').length : 0));
  return { seat, light, dark, side, eligible: side === want, glory: p.glory, strength, bonus, hand, total: p.glory + strength + bonus + hand };
}

function finish(s: WorldState) {
  const survived = s.ruin < R.fall;
  const standings = s.players.map((p) => scoreFor(s, p.seat, survived));
  const able = standings.filter((x) => x.eligible);
  let best = able.filter((x) => x.total === Math.max(...able.map((y) => y.total)));
  // A tie goes to the player with more total strength on the winning side.
  const side = (x: WorldStanding) => (survived ? x.light : x.dark);
  best = best.filter((x) => side(x) === Math.max(...best.map(side)));
  const result: WorldResult = { survived, winners: best.map((x) => x.seat), standings };
  s.result = result;
  s.phase = 'ended';
  s.active = null;
  log(s, 'end', survived ? 'The world survives. Only Light players can win' : 'The world falls. Only Dark players can win');
  for (const x of standings) log(s, 'end', `${nm(s, x.seat)}: Light ${x.light}, Dark ${x.dark}, so ${x.side ? (x.side === 'light' ? 'Light' : 'Dark') : 'tied'}. ${x.total} points`);
  log(s, 'end', best.length ? `${best.map((x) => nm(s, x.seat)).join(' and ')} ${best.length > 1 ? 'share the win' : 'wins'}` : 'No one is on the right side. Everyone loses');
}

export function createWorld(config: GameConfig): WorldState {
  const s: WorldState = {
    config, rng: config.seed | 0, day: 1, phase: 'morning', lap: 1, deck: [], discard: [], altar: [], altarSeq: 0, ruin: 0, first: 0, active: null,
    markers: {}, used: [], days: [], lastAltar: [], heldLast: false, log: [], seq: 0, decisionSeq: 0, result: null,
    players: config.players.map((p, seat) => ({ seat, name: p.name, isBot: p.isBot, hand: [], choir: [], glory: 0, gift: null })),
  };
  s.deck = shuffle(s, WORLD_DECK.map((c) => c.uid));
  for (const p of s.players) { p.hand = s.deck.splice(-R.hand); p.choir = s.deck.splice(-R.choir); }
  s.first = Math.floor(rand(s) * s.players.length);
  return s;
}

export function* runWorld(s: WorldState): WorldGen<void> {
  log(s, 'setup', `${nm(s, s.first)} goes first`);
  for (const p of s.players) log(s, 'setup', `${p.name} starts with ${p.choir.map(cardLabel).join(' and ')}`);
  for (;;) {
    yield* morning(s);
    s.phase = 'turns';
    for (s.lap = 1; s.lap <= R.laps; s.lap++) for (const seat of around(s, s.first)) yield* turn(s, seat);
    if (yield* evening(s)) break;
    yield* refresh(s);
    s.used = [];
    for (const p of s.players) p.gift = null;
    s.day++;
    s.first = (s.first + 1) % s.players.length;
  }
  finish(s);
}

export type { WorldAltarCard };
