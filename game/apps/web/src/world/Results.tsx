// The end of a shared-world game: what happened to the world, who could win, and how the points came out.
import type { WorldView } from '@divide/engine';
import { SideMark } from '../components/Marks';
import { listNames, seatColor } from '../table/bits';
import { SIDE } from './bits';

export function Results(p: { view: WorldView; isHost: boolean; onAgain: () => void; onClose: () => void }) {
  const r = p.view.result!;
  const name = (s: number) => p.view.players[s].name;
  const rows = [...r.standings].sort((a, b) => Number(r.winners.includes(b.seat)) - Number(r.winners.includes(a.seat)) || Number(b.eligible) - Number(a.eligible) || b.total - a.total);
  const want = r.survived ? 'light' : 'dark';
  return (
    <div class="overlay results">
      <div class="modal panel w-results">
        <h2 class="result-title">{!r.winners.length ? 'Everyone loses' : r.winners.length === 1 ? `${name(r.winners[0])} wins` : `${listNames(r.winners.map(name))} share the win`}</h2>
        <p class="subhead">{r.survived ? 'The world survived, so only Light players could win' : `The world fell on Day ${p.view.day}, so only Dark players could win`}{r.winners.length ? '' : '. No one was on that side'}</p>
        <div class="w-scrollx">
          <table class="result-table">
            <thead><tr><th>Player</th><th>Side</th><th class="r">Points</th><th class="r">Glory</th><th class="r">Choir</th><th class="r">Bonus</th><th class="r">Hand</th></tr></thead>
            <tbody>
              {rows.map((x) => (
                <tr class={r.winners.includes(x.seat) ? 'won' : x.eligible ? '' : 'out'}>
                  <td class="w-name"><span class="pp-dot" style={{ '--seat': seatColor(x.seat) } as any} />{name(x.seat)}</td>
                  <td>{x.side ? <span class={x.side}><SideMark side={x.side} />{SIDE[x.side]} {Math.max(x.light, x.dark)} to {Math.min(x.light, x.dark)}</span> : `Tied at ${x.light}`}</td>
                  <td class="r num big">{x.total}</td>
                  <td class="r num">{x.glory}</td><td class="r num">{x.strength}</td><td class="r num">{x.bonus}</td><td class="r num">{x.hand}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p class="muted small">Choir, Bonus and Hand count {SIDE[want]} cards only. Players on the other side can't win, whatever their points. Playtest games aren't added to the stats.</p>
        <div class="result-actions">
          {p.isHost ? <button class="btn primary" onClick={p.onAgain}>Play again</button> : <span class="muted">The host can start another game.</span>}
          <button class="btn" onClick={p.onClose}>Look at the table</button>
        </div>
      </div>
    </div>
  );
}
