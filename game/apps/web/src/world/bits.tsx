// Pieces of the shared-world game: its cards and the world track.
import { WORLD_DECK, type WorldDef, type WorldView } from '@divide/engine';
import type { ComponentChildren } from 'preact';
import { Card } from '../components/Card';
import { SideMark } from '../components/Marks';

export const SIDE = { light: 'Light', dark: 'Dark' } as const;
export const signedText = (n: number) => (n > 0 ? `+${n}` : String(n));

/** One card, on the printed deck's face, with its strength where the number was. `uid` null is a facedown card. */
export function WCard(p: {
  uid: number | null;
  def?: WorldDef;
  w?: number | string;
  compact?: boolean;
  selectable?: boolean;
  selected?: boolean;
  markers?: number;
  owner?: number | null;
  onClick?: () => void;
  label?: string;
  children?: ComponentChildren;
}) {
  const c = p.uid === null ? null : WORLD_DECK[p.uid];
  const def = p.def ?? c?.def;
  const cls = `${p.compact ? ' compact' : ''}${p.selectable ? ' selectable' : ''}${p.selected ? ' selected' : ''}`;
  const common = {
    style: { '--w': typeof p.w === 'number' ? `${p.w}px` : p.w } as any,
    onClick: p.onClick,
    role: p.onClick ? ('button' as const) : undefined,
    'aria-pressed': p.onClick ? !!p.selected : undefined,
    tabIndex: p.onClick ? 0 : undefined,
    onKeyDown: p.onClick ? (e: KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); p.onClick!(); } } : undefined,
  };
  const owner = p.owner != null && <div class="card-owner" style={{ '--seat': `var(--seat-${p.owner})` } as any} />;
  if (!def) return <Card id={null} w={p.w} compact={p.compact} selectable={p.selectable} selected={p.selected} owner={p.owner} onClick={p.onClick}>{p.children}</Card>;
  const strength = c ? String(c.strength) : def.copies.join(' ');
  return (
    <div class={`card host wcard ${def.color}${cls}`} aria-label={p.label ?? `${def.name}, ${SIDE[def.color]} ${strength}${def.text ? `. ${def.text}` : ''}`} {...common}>
      <div class="card-in">
        <div class="c-head"><span class="c-num">{strength}</span><span class="c-kind"><SideMark side={def.color} /></span></div>
        <div class="c-art"><img src={`/art/host/host-${def.id}.webp`} alt="" loading="lazy" draggable={false} /></div>
        <div class={`c-name${def.name.length > 9 ? ' long' : ''}`}><span style={{ '--len': Math.max(...def.name.split(' ').map((w) => w.length)) } as any}>{def.name}</span></div>
        <div class={`c-text${def.text.length > 95 ? ' long' : ''}`}>{def.text}</div>
        <div class="c-foot"><span>{SIDE[def.color]}</span></div>
      </div>
      {p.compact && <span class="w-str num"><SideMark side={def.color} />{strength}</span>}
      {!!p.markers && <div class="w-markers" aria-label={`${p.markers} markers`}>{Array.from({ length: p.markers }, () => <i />)}</div>}
      {owner}
      {p.children}
    </div>
  );
}

/** The world track: the start space, then five steps to ruin. */
export function WorldTrack(p: { ruin: number; fall: number }) {
  const left = p.fall - p.ruin;
  return (
    <div class={`w-track${left <= 2 ? ' near' : ''}`} role="img" aria-label={`The world is ${p.ruin} of ${p.fall} steps toward ruin`}>
      <span class="w-track-label">The world</span>
      <span class="w-steps">
        {Array.from({ length: p.fall }, (_, i) => <i class={i < p.ruin ? 'gone' : ''}>{i === p.fall - 1 ? <SideMark side="dark" /> : null}</i>)}
      </span>
      <b>{left <= 0 ? 'Fallen' : `${left} step${left === 1 ? '' : 's'} left`}</b>
    </div>
  );
}

/** What everyone can add up on the Altar right now. */
export const altarShown = (v: WorldView) => ({
  total: v.altar.reduce((t, a) => t + (a.uid === null || a.facedown ? 0 : (WORLD_DECK[a.uid].def.color === 'light' ? 1 : -1) * WORLD_DECK[a.uid].strength), 0),
  hidden: v.altar.filter((a) => a.facedown).length,
});
