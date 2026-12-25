// Play many shared-world games and report the measures of design/shared-world.md.
//   npx tsx run.ts <players> <games> [key=value ...]
// deck=     today | a set from cards.ts | Card:ability[:amount],...   which plain cards get which ability
// brain=    policy | study | strong      who plays; seat0= sets a different player in one (rotating) seat
// plant=    Card        that card starts in one rotating seat's Choir, and `planted` is that seat's share of wins
// seed=, playouts=, out=file.jsonl, and worth.<ability>=x, N.<key>=x to change what the policy believes
import { appendFileSync } from 'node:fs';
import { pmap } from '../../par';
import { SETS, applyDeck } from './cards';
import { A, AB, B, DECK, FIRST_NEW, LIGHT, N, NAME, STR, STUDY, WORTH, playGame, type Ab, type Mc, type S } from './sim';

export const STRONG: Mc = { playouts: 20, halving: true, margin: 0.5, prior: 0.01, giftTilt: 0.12, hideTilt: -0.12 };
const [nArg, gArg, ...rest] = process.argv.slice(2);
const n = Number(nArg), games = Number(gArg);
const o: Record<string, string> = Object.fromEntries(rest.map((x) => { const i = x.indexOf('='); return [x.slice(0, i), x.slice(i + 1)]; }));
applyDeck(o.deck ?? 'today');
for (const [k, v] of Object.entries(o)) {
  if (k.startsWith('worth.')) WORTH[A[k.slice(6) as Ab]] = Number(v);
  if (k.startsWith('N.')) (N as Record<string, number>)[k.slice(2)] = Number(v);
  if (k.startsWith('B.')) (B as Record<string, number>)[k.slice(2)] = Number(v);
}
function brain(name: string): Mc | null {
  if (name === 'policy') return null;
  const [base, ...mods] = name.split('+');
  const m = { ...(base === 'study' ? STUDY : STRONG), ...(o.playouts ? { playouts: Number(o.playouts) } : {}) } as Record<string, unknown>;
  for (const x of mods) { const [k, v] = x.split(':'); m[k] = k === 'halving' ? v === '1' : Number(v); }
  return m as unknown as Mc;
}
const table = brain(o.brain ?? 'study'), odd = o.seat0 ? brain(o.seat0) : undefined;
const seed0 = Number(o.seed ?? 1);
const plant = o.plant ? NAME.indexOf(o.plant) : -1;
if (o.plant && plant < 0) throw new Error(`No card ${o.plant}`);

/** Put a card into a seat's starting Choir, trading places with the first card there. */
function planter(seat: number) {
  return (s: S) => {
    const mine = s.choir[seat][0];
    if (s.choir[seat].includes(plant)) return;
    for (const z of [s.deck, ...s.hand, ...s.choir]) { const i = z.indexOf(plant); if (i >= 0) { z[i] = mine; break; } }
    s.choir[seat][0] = plant;
  };
}

const t0 = Date.now();
const rows = await pmap(games, (g) => {
  const special = g % n;
  const { s, stats, first } = playGame(seed0 * 1000003 + Math.floor(g / n) * 7, n, Array.from({ length: n }, (_, p) => (p === special && odd !== undefined ? odd : table)), plant >= 0 ? planter(special) : undefined);
  const l3 = stats.leader3, lead = l3 ? l3.map((x, p) => (x === Math.max(...l3) ? p : -1)).filter((p) => p >= 0) : [];
  return {
    fell: s.survived ? 0 : 1, win: s.win, first, acts: stats.acts, days: s.day, slides: stats.slides,
    ever: stats.ever.map((e) => [...e]), end: s.choir,
    lead: lead.length ? lead.reduce((t, p) => t + s.win[p], 0) / lead.length : -1, l3,
    allLight: s.survived ? 0 : s.elig.some((e) => e) ? 0 : 1, special: s.win[special], fires: stats.fires, chances: stats.chances,
    gift: [stats.giftSum, stats.giftN, stats.hideSum, stats.hideN], glory: s.glory, total: s.total,
  };
});
const secs = (Date.now() - t0) / 1000;
const mean = (a: number[]) => a.reduce((t, x) => t + x, 0) / a.length;
const se = (a: number[]) => { const m = mean(a); return Math.sqrt(a.reduce((t, x) => t + (x - m) ** 2, 0) / Math.max(1, a.length - 1) / a.length); };
const r3 = (x: number) => Math.round(x * 1000) / 1000;

const acts = new Array(12).fill(0); for (const r of rows) r.acts.forEach((x, i) => { acts[i] += x; });
const all = acts.reduce((a, b) => a + b, 0);
const seatWin = Array.from({ length: n }, (_, k) => r3(n * mean(rows.map((r) => r.win[(r.first + k) % n]))));
// Holders: the win share of players who had the card in their Choir at any time (1.00 is fair).
const cards: Record<string, { share: number; se: number; held: number; end: number; ends: number }> = {};
const names = [...new Set(NAME)];
for (const name of names) {
  const us = new Set(NAME.flatMap((x, u) => (x === name ? [u] : [])));
  const ever: number[] = [], end: number[] = [];
  for (const r of rows) for (let p = 0; p < n; p++) {
    if (r.ever[p].some((u) => us.has(u))) ever.push(n * r.win[p]);
    if (r.end[p].some((u) => us.has(u))) end.push(n * r.win[p]);
  }
  cards[name] = { share: r3(mean(ever)), se: r3(se(ever)), held: ever.length, end: r3(mean(end)), ends: end.length };
}
const won = rows.filter((r) => r.win.some((w) => w > 0));
const range = Object.values(cards).map((c) => c.share);
const fires: Record<string, string> = {};
for (const [k, a] of Object.entries(A)) if (a >= FIRST_NEW && AB.includes(a)) fires[k] = `${r3(mean(rows.map((r) => r.fires[a])))} a game`;
const gs = rows.reduce((t, r) => t.map((x, i) => x + r.gift[i]), [0, 0, 0, 0]);
const out = {
  n, games, deck: o.deck ?? 'today', args: rest.join(' '), secs: r3(secs),
  falls: r3(mean(rows.map((r) => r.fell))),
  offer: r3((acts[0] + acts[1] + acts[7]) / all), gather: r3((acts[3] + acts[4] + acts[5] + acts[9] + acts[10] + acts[11]) / all), exalt: r3(acts[2] / all), pass: r3(acts[6] / all),
  noWinner: r3(1 - won.length / rows.length), slides: r3(mean(rows.map((r) => r.slides))), days: r3(mean(rows.map((r) => r.days))),
  leader3: r3(mean(rows.filter((r) => r.lead >= 0).map((r) => r.lead))), seats: seatWin,
  low: Math.min(...range), high: Math.max(...range),
  special: [r3(n * mean(rows.map((r) => r.special))), r3(n * se(rows.map((r) => r.special)))],
  winGlory: r3(mean(won.map((r) => { const w = r.win.indexOf(Math.max(...r.win)); return r.glory[w] / r.total[w]; }))), winTotal: r3(mean(won.map((r) => r.total[r.win.indexOf(Math.max(...r.win))]))),
  giftMean: r3(gs[0] / gs[1]), hideMean: gs[3] ? r3(gs[2] / gs[3]) : null, fires, cards,
};
if (o.out) appendFileSync(o.out, JSON.stringify(out) + '\n');
const { cards: cs, ...head } = out;
console.log(JSON.stringify(head));
if (!o.quiet) for (const u of [...Array(DECK).keys()].filter((u) => u === NAME.indexOf(NAME[u]))) console.log(`${LIGHT[u] ? 'L' : 'D'} ${NAME[u].padEnd(13)} ${NAME.filter((x) => x === NAME[u]).length === 1 ? STR[u] : ' '} ever ${cs[NAME[u]].share.toFixed(2)} ±${cs[NAME[u]].se.toFixed(2)} (${cs[NAME[u]].held})  end ${cs[NAME[u]].end.toFixed(2)} (${cs[NAME[u]].ends})`);
void SETS;
