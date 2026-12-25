// Small pieces of the Learn page.
import { WORLD_DECK, type Color } from '@divide/engine';
import { SideMark } from '../../components/Marks';
import { Link } from '../../lib/router';
import { SIDE } from '../bits';

/** A side's strength: its mark, its name and the number. */
export const Sided = (p: { side: Color; n: number }) => <span class={`ln-sided ${p.side}`}><SideMark side={p.side} />{SIDE[p.side]} {p.n}</span>;
/** A card named in a sentence. */
export const Named = (p: { uid: number }) => { const c = WORLD_DECK[p.uid]; return <span class={`ln-named ${c.def.color}`}>{c.def.name} (<SideMark side={c.def.color} />{SIDE[c.def.color]} {c.strength})</span>; };
export const sumOf = (uids: number[], side: Color) => uids.filter((u) => WORLD_DECK[u].def.color === side).reduce((t, u) => t + WORLD_DECK[u].strength, 0);
/** Light against Dark, as one line. */
export function Tally(p: { uids: number[] }) {
  return <p class="ln-tally"><Sided side="light" n={sumOf(p.uids, 'light')} /><Sided side="dark" n={sumOf(p.uids, 'dark')} /></p>;
}

const line = { viewBox: '0 0 24 24', 'aria-hidden': 'true', fill: 'none', stroke: 'currentColor', 'stroke-width': 1.8, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' } as const;
export const BackIcon = () => <svg {...line}><path d="M15 5l-7 7 7 7" /></svg>;
export const CloseIcon = () => <svg {...line}><path d="M6 6l12 12M18 6L6 18" /></svg>;

/** The strip on top: back, how far along, and a way out. */
export function Bar(p: { at: number; of: number; onBack?: () => void }) {
  return (
    <header class="ln-bar">
      <button class="ln-icon" aria-label="Back" onClick={p.onBack} disabled={!p.onBack}><BackIcon /></button>
      <div class="ln-progress" role="img" aria-label={`Screen ${p.at + 1} of ${p.of}`}>{Array.from({ length: p.of }, (_, i) => <i class={i <= p.at ? 'on' : ''} />)}</div>
      <Link href="/" class="ln-icon" title="Leave"><CloseIcon /><span class="ln-sr">Leave</span></Link>
    </header>
  );
}

/** The three moves, written between the places they join: the Altar above, your Choir and hand below. */
export function Paths(p: { moves: string[]; on: string[] }) {
  return (
    <p class="ln-paths" aria-hidden="true">
      {p.moves.map((m) => <span class={p.on.includes(m) ? 'on' : ''}><svg {...line}><path d={m === 'gather' ? 'M12 4v16M6 14l6 6 6-6' : 'M12 20V4M6 10l6-6 6 6'} /></svg>{m[0].toUpperCase() + m.slice(1)}</span>)}
    </p>
  );
}
