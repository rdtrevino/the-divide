// Every card of the shared-world game, from the engine's card data.
import { WORLD_DEFS, type Color } from '@divide/engine';
import { useState } from 'preact/hooks';
import { Site } from '../components/Site';
import { Link } from '../lib/router';
import { WCard } from './bits';

export function WorldCards() {
  const [only, setOnly] = useState<Color | 'all'>('all');
  return (
    <Site wide>
      <div class="page-head">
        <div>
          <h1>The Cards</h1>
          <p class="subhead">The 68-card playtest deck. The number in the corner is the strength of each copy. <Link href="/cards/classic">See the classic deck</Link></p>
        </div>
        <div class="chips">{([['all', 'All'], ['light', 'Light'], ['dark', 'Dark']] as const).map(([k, label]) => <button class={`chip${only === k ? ' on' : ''}`} onClick={() => setOnly(k)}>{label}</button>)}</div>
      </div>
      <div class="gallery w-gallery">{WORLD_DEFS.filter((d) => only === 'all' || d.color === only).map((d) => <WCard uid={null} def={d} w={236} />)}</div>
    </Site>
  );
}
