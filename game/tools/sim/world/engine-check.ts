// The same measure from the real engine and from the fast copy, both with the site's bots.
//   npx tsx engine-check.ts <players> <games>
import { WorldGame, worldBotAnswer } from '@divide/engine';
import { playGame } from './sim';
const n = Number(process.argv[2]), games = Number(process.argv[3]);
let fe = 0, fs = 0, ne = 0, ns = 0;
for (let i = 0; i < games; i++) {
  const g = new WorldGame({ seed: 77000 + i, mode: 'open', players: Array.from({ length: n }, (_, p) => ({ name: `P${p}`, isBot: true })) });
  while (!g.over) for (const d of [...g.pending]) g.answer(d.seat, d.id, worldBotAnswer(g.state, d));
  fe += +!g.state.result!.survived; ne += +!g.state.result!.winners.length;
  const { s } = playGame(77000 + i, n, new Array(n).fill(null));
  fs += +!s.survived; ns += +!s.win.some((w) => w > 0);
}
const pc = (x: number) => `${((100 * x) / games).toFixed(1)}%`;
console.log(`${n} players, ${games} games: the world falls ${pc(fe)} in the engine, ${pc(fs)} in the copy; no winner ${pc(ne)} and ${pc(ns)}`);
