// The Evening, shown on the Altar itself. The server resolves the reveal, the Tide and the Reaping in one
// step, so the Altar replays that Day's revealed cards and results from the log the engine wrote. It stays
// there, with no overlay and nothing to dismiss, until the next Day's First Fruits land on the Altar:
// the decision bar is the only thing that ever asks you something.
import type { GameView, LogEntry } from '@divide/engine';
import { Card } from '../components/Card';
import { SideMark, Token } from '../components/Marks';
import { nameOf } from '../lib/cards';
import { DIR_LABEL, altarNote, seatColor } from './bits';

interface TideData { tide: { dir: string; light: number; dark: number; margin: number; void?: boolean }; event: string | null; altar: { id: string; offeredBy: number | null; kind?: string }[]; tokens?: { light: number; dark: number } }

const QUIET = new Set(['evening', 'tide', 'reveal', 'activate']);

export interface EveningInfo {
  day: number;
  data: TideData;
  before: LogEntry[];
  after: LogEntry[];
  over: boolean;
}

/** That Day's Evening, read from the log; null when its Tide is not in the log. */
export function eveningInfo(day: number, log: LogEntry[], view: GameView): EveningInfo | null {
  const lines = log.filter((e) => e.day === day);
  const start = lines.findIndex((e) => e.kind === 'evening');
  const tideEntry = lines.find((e) => e.kind === 'tide');
  const data = tideEntry?.data as TideData | undefined;
  if (!tideEntry || !data) return null;
  const at = lines.indexOf(tideEntry);
  return {
    day,
    data,
    before: lines.slice(start + 1, at).filter((e) => !QUIET.has(e.kind)),
    after: lines.slice(at + 1).filter((e) => !QUIET.has(e.kind) && e.kind !== 'end' && e.kind !== 'bonus'),
    // The Day is over once the next Day dawns or the game ends.
    over: view.day > day || view.phase === 'ended',
  };
}

export function Verdict(p: { ev: EveningInfo }) {
  const { tide } = p.ev.data;
  return (
    <span class={`verdict ${tide.dir}`}>
      <SideMark side={tide.dir as 'light' | 'dark' | 'neutral'} />
      {tide.dir === 'neutral' ? `Day ${p.ev.day}: no one wins` : `${DIR_LABEL[tide.dir]} wins Day ${p.ev.day} by ${tide.margin}${tide.void ? ' (Purgatory: it counts for neither side)' : ''}`}
    </span>
  );
}

/** The revealed cards and tokens, as they lay on the Altar that Evening. */
export function EveningCards(p: { ev: EveningInfo; view: GameView }) {
  const { data } = p.ev;
  return (
    <>
      {data.altar.map((a) => <Card id={a.id} w="var(--cw-altar-fit, var(--cw-altar))" compact owner={a.offeredBy} tag={a.kind === 'seed' ? 'Creation' : a.kind === 'relic' ? 'Eternity' : undefined} note={altarNote(a.kind, a.offeredBy !== null ? p.view.players[a.offeredBy]?.name ?? null : null)} />)}
      {(['light', 'dark'] as const).flatMap((k) => Array.from({ length: data.tokens?.[k] ?? 0 }, () => <Token side={k} class="altar-tok" title={`A ${DIR_LABEL[k]} token: it counted 2`} />))}
      {!data.altar.length && !(data.tokens?.light || data.tokens?.dark) && <span class="muted altar-empty">The Altar was empty.</span>}
    </>
  );
}

/** The Glory standings after the Reaping, then what happened that Evening and in the Reaping, one line each. */
export function EveningStory(p: { ev: EveningInfo; view: GameView }) {
  const { before, after, over, data } = p.ev;
  return (
    <div class="altar-story" aria-live="polite">
      <div class="altar-story-in">
        <div class="ev-scores" aria-label="Glory after the Reaping" data-tip="Glory after the Reaping">
          {[...p.view.players].sort((a, b) => b.glory - a.glory).map((pl) => (
            <span class="ev-score"><span class="pp-dot" style={{ '--seat': seatColor(pl.seat) } as any} />{pl.name}<b class="num">{pl.glory}</b></span>
          ))}
        </div>
        {data.event && <div class="ev-head">{nameOf(data.event)}</div>}
        {before.length > 0 && <div class="ev-head">In the Evening</div>}
        {before.map((e) => <div class="ev-line">{e.text}</div>)}
        <div class="ev-head">The Reaping</div>
        {after.map((e) => <div class={`ev-line${/loses|lost|failed|wrong|broken/.test(e.text) ? ' loss' : /gain|came true|\+\d/.test(e.text) ? ' gain' : ''}`}>{e.text}</div>)}
        {!after.length && <div class="ev-line muted">{over ? 'No Glory changed hands.' : 'Players are choosing…'}</div>}
      </div>
    </div>
  );
}
