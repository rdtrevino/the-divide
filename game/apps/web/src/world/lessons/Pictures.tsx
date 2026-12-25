// Learn, direction B: six pictures with a sentence or two each. Swipe, tap Next, or use the arrow keys.
import { WORLD_DECK, WORLD_RULES } from '@divide/engine';
import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { SideMark } from '../../components/Marks';
import { WCard, WorldTrack } from '../bits';
import { Bar, Sided, StartATable, Tally, sumOf } from './parts';
import { uidOf } from './day';

const HELD = [uidOf('seraphim', 3), uidOf('snare', 2), uidOf('knowledge', 2), uidOf('legion', 1), uidOf('wisdom', 1)];
const ALTAR = [uidOf('martyr', 3), uidOf('mammon', 2), uidOf('hymn', 1)];
const NEED = WORLD_RULES.need[0];
const COUNTED = sumOf(ALTAR, 'light') - sumOf(ALTAR, 'dark');
const CHOIR = [uidOf('covenant', 3), uidOf('wisdom', 2), uidOf('snare', 1)];
const GLORY = 4;
const HAND = [uidOf('tree-of-life', 1), uidOf('seraphim', 1)];

const Cards = (p: { uids: (number | null)[]; children?: ComponentChildren }) => <div class="lp-cards" style={{ '--n': p.uids.length } as any}>{p.uids.map((u) => <WCard uid={u} compact />)}{p.children}</div>;
const Arrow = (p: { d: string; head: string }) => <svg class="lp-arrow" viewBox="0 0 60 60" aria-hidden="true"><path d={p.d} /><path d={p.head} /></svg>;

const PAGES: { title: string; words: ComponentChildren; plate: ComponentChildren; kind: string }[] = [
  {
    kind: 'art', title: 'One shared world',
    words: <><p>It has to last {WORLD_RULES.days} Days. If it survives, only a <span class="ln-sided light"><SideMark side="light" />Light</span> player can win. If it falls first, only a <span class="ln-sided dark"><SideMark side="dark" />Dark</span> player can win.</p></>,
    plate: <img src="/art/event/event-equilibrium.webp" alt="Light angels and Dark angels pull on the two ends of one rope" />,
  },
  {
    kind: 'fan', title: 'Your cards decide your side',
    words: <p>The number on a card is its strength. Add up your Light and your Dark. The bigger total is your side, and it can change when your cards do.</p>,
    plate: <><div class="lp-fan">{HELD.map((u, i) => <div style={{ '--i': i - 2 } as any}><WCard uid={u} compact /></div>)}</div><Tally uids={HELD} /><p class="lp-note">You are Light</p></>,
  },
  {
    kind: 'altar', title: 'Each Day, the world needs Light',
    words: <p>Everyone puts cards on the Altar, a shared pile. In the evening its Dark is taken from its Light. If too little is left, the world slides. After {WORLD_RULES.fall} steps it falls.</p>,
    plate: <><Cards uids={ALTAR} /><p class="lp-sum"><Sided side="light" n={sumOf(ALTAR, 'light')} /> minus <Sided side="dark" n={sumOf(ALTAR, 'dark')} /> is <b>{COUNTED}</b></p><p class="lp-note">Day 1 needs {NEED}, so the world holds</p><WorldTrack ruin={0} fall={WORLD_RULES.fall} /></>,
  },
  {
    kind: 'map', title: 'On your turn, move one card',
    words: <p>Each morning, everyone gives the Altar one card facedown. Then everyone takes two turns. A card's ability, its own special rule, works only in your Choir.</p>,
    plate: (
      <div class="lp-map">
        <div class="lp-place lp-altar"><h2>Altar</h2><Cards uids={[null, ALTAR[1], null]} /></div>
        <p class="lp-move lp-up"><Arrow d="M30 54V8" head="M18 20 30 7l12 13" /><span><b>Offer</b> and gain 1 point</span></p>
        <p class="lp-move lp-down"><Arrow d="M30 6v46" head="M18 40l12 13 12-13" /><span><b>Gather</b> to hand or Choir</span></p>
        <div class="lp-place lp-hand"><h2>Your hand <span>secret</span></h2><Cards uids={[HELD[2], HELD[1]]} /></div>
        <p class="lp-move lp-across"><Arrow d="M6 30h46" head="M40 18l13 12-13 12" /><span><b>Exalt</b></span></p>
        <div class="lp-place lp-choir"><h2>Your Choir <span>face up</span></h2><Cards uids={[HELD[4], HELD[3]]} /></div>
      </div>
    ),
  },
  {
    kind: 'pay', title: 'Each evening pays one side',
    words: <p>These points are called Glory. A full Choir of {WORLD_RULES.choirMax} gains 2. When the world slides, everyone also loses a Choir card.</p>,
    plate: (
      <div class="lp-pay">
        <div><h2><SideMark side="light" />The world holds</h2><Cards uids={[CHOIR[1], uidOf('hymn', 2)]} /><p>A Choir with more Light gains <b>1 point</b></p></div>
        <div><h2><SideMark side="dark" />The world slides</h2><Cards uids={[uidOf('legion', 2), uidOf('leviathan', 2)]} /><p>A Choir with more Dark gains <b>1 point</b></p></div>
      </div>
    ),
  },
  {
    kind: 'score', title: 'Most points on the winning side wins',
    words: <p>Say the world survives and you are Light. Your Glory, your Light Choir cards and your Light cards in hand all count.</p>,
    plate: (
      <div class="lp-score">
        <div><span>Glory you gained</span><b class="num">{GLORY}</b></div>
        <div><span>Light Choir cards, by strength</span><Cards uids={CHOIR.filter((u) => WORLD_DECK[u].def.color === 'light')} /><b class="num">{sumOf(CHOIR, 'light')}</b></div>
        <div><span>Light cards in hand, 1 each</span><Cards uids={HAND} /><b class="num">{HAND.length}</b></div>
        <div class="lp-total"><span>Your points</span><b class="num">{GLORY + sumOf(CHOIR, 'light') + HAND.length}</b></div>
      </div>
    ),
  },
];

export function Pictures() {
  const [at, setAt] = useState(() => Math.min(PAGES.length - 1, Math.max(0, (Number(location.hash.slice(1)) || 1) - 1)));
  const strip = useRef<HTMLElement>(null);
  const last = at === PAGES.length - 1;
  const show = (n: number, smooth = true) => {
    const el = strip.current!;
    const calm = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    el.scrollTo({ left: n * el.clientWidth, behavior: smooth && !calm ? 'smooth' : 'instant' });
  };
  useEffect(() => { show(at, false); }, []);
  // The scroll position is the one truth, so a swipe, a button and a key all land the same way.
  const settle = () => { const el = strip.current!; if (!el.clientWidth) return; const n = Math.round(el.scrollLeft / el.clientWidth); if (n !== at) { setAt(n); history.replaceState(null, '', `#${n + 1}`); } };
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight' && at < PAGES.length - 1) { e.preventDefault(); show(at + 1); }
      if (e.key === 'ArrowLeft' && at > 0) { e.preventDefault(); show(at - 1); }
    };
    const size = () => show(at, false);
    window.addEventListener('keydown', key); window.addEventListener('resize', size);
    return () => { window.removeEventListener('keydown', key); window.removeEventListener('resize', size); };
  }, [at]);
  return (
    <div class="ln ln-pics wt-learn">
      <Bar at={at} of={PAGES.length} onBack={at ? () => show(at - 1) : undefined} />
      <main class="lp-strip" ref={strip} onScroll={settle}>
        {PAGES.map((p, i) => (
          <section class={`lp-page lp-is-${p.kind}`} aria-hidden={i !== at} ref={(el) => { if (el) el.inert = i !== at; }}>
            <div class="lp-plate">{p.plate}</div>
            <div class="lp-words"><h1>{p.title}</h1>{p.words}</div>
          </section>
        ))}
      </main>
      <p class="ln-sr" aria-live="polite">{PAGES[at].title}</p>
      <div class="ln-dock">{last ? <StartATable /> : <button class="btn primary big" onClick={() => show(at + 1)}>Next</button>}</div>
    </div>
  );
}
