// Drawn marks shared across the site: a sun for Light, a crescent for Dark, a lozenge for an allegiance token,
// and the three action icons. A side is never shown by colour alone.

type Side = 'light' | 'dark';

export function SideMark(p: { side: Side | 'neutral'; class?: string; title?: string }) {
  const cls = `side-mark ${p.side}${p.class ? ` ${p.class}` : ''}`;
  if (p.side === 'neutral')
    return <svg class={cls} viewBox="0 0 20 20" aria-hidden="true"><path d="M5 10h10" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" /></svg>;
  if (p.side === 'light')
    return (
      <svg class={cls} viewBox="0 0 20 20" role={p.title ? 'img' : undefined} aria-hidden={p.title ? undefined : 'true'} aria-label={p.title}>
        <circle cx="10" cy="10" r="4.2" fill="currentColor" />
        <g stroke="currentColor" stroke-width="1.6" stroke-linecap="round">
          {Array.from({ length: 8 }, (_, i) => {
            const a = (i * Math.PI) / 4;
            return <line x1={10 + Math.cos(a) * 6.6} y1={10 + Math.sin(a) * 6.6} x2={10 + Math.cos(a) * 8.8} y2={10 + Math.sin(a) * 8.8} />;
          })}
        </g>
      </svg>
    );
  return (
    <svg class={cls} viewBox="0 0 20 20" role={p.title ? 'img' : undefined} aria-hidden={p.title ? undefined : 'true'} aria-label={p.title}>
      <path d="M12.6 2.6a7.6 7.6 0 1 0 4.8 12.6A6.2 6.2 0 0 1 12.6 2.6Z" fill="currentColor" />
    </svg>
  );
}

/** An allegiance token: a lozenge carrying its side's mark, or blank when nobody may see which side it is. */
export function Token(p: { side: Side | null; class?: string; title?: string }) {
  return (
    <span class={`token ${p.side ?? 'hidden'}${p.class ? ` ${p.class}` : ''}`} data-tip={p.title} aria-label={p.title ?? (p.side ? `${p.side === 'light' ? 'Light' : 'Dark'} token` : 'Hidden token')} role="img">
      {p.side && <SideMark side={p.side} />}
    </span>
  );
}

/** Light, hidden and Dark as one shared measure (the Altar, the Evening). */
export function Measure(p: { light: number; dark: number; hidden?: number; total?: number; class?: string }) {
  const hidden = p.hidden ?? 0;
  const total = Math.max(p.total ?? 0, p.light + p.dark + hidden, 1);
  const pct = (n: number) => `${(n / total) * 100}%`;
  return (
    <div class={`measure${p.class ? ` ${p.class}` : ''}`} role="img" aria-label={`Light ${p.light}, Dark ${p.dark}${hidden ? `, ${hidden} hidden` : ''}`}>
      <div class="measure-bar">
        <i class="light" style={{ width: pct(p.light) }} />
        {hidden > 0 && <i class="hidden" style={{ width: pct(hidden) }} />}
        <i class="dark" style={{ width: pct(p.dark) }} />
      </div>
      <div class="measure-labels num">
        <span class="light"><SideMark side="light" /> Light {p.light}</span>
        {hidden > 0 && <span class="hid">{hidden} hidden</span>}
        <span class="dark">Dark {p.dark} <SideMark side="dark" /></span>
      </div>
    </div>
  );
}

export function ActionIcon(p: { action: string }) {
  const common = { class: 'action-icon', viewBox: '0 0 24 24', 'aria-hidden': 'true', fill: 'none', stroke: 'currentColor', 'stroke-width': 1.8, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' } as const;
  if (p.action === 'offer') return <svg {...common}><rect x="7" y="3" width="10" height="13" rx="1.5" /><path d="M4 20h16M12 16v4" /></svg>;
  if (p.action === 'gather') return <svg {...common}><path d="M4 9h16v10H4zM12 3v10M8.5 9.5 12 13l3.5-3.5" /></svg>;
  if (p.action === 'exalt') return <svg {...common}><rect x="7" y="8" width="10" height="13" rx="1.5" /><path d="M12 2v4M9 4.5 12 2l3 2.5" /></svg>;
  return null;
}
