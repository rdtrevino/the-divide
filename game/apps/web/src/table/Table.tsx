// The game table. Everything shown here comes from the view the server sends for your seat;
// the browser never sees another player's hand or a facedown card it should not.
import type { ClientMsg } from '@divide/protocol';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { useFit } from '../lib/fit';
import { useFlip } from '../lib/flip';
import { Link } from '../lib/router';
import type { RoomSnap } from '../lib/room';
import { TideTrack } from './bits';
import { Center } from './Center';
import { eveningInfo } from './Evening';
import { MyArea, PlayerPanel } from './Players';
import { PickCtx, isButton, mapOptions, type Pick } from './pick';
import { Prompt } from './Prompt';
import { Results } from './Results';
import { Chat, LogList } from './Side';

const PHASE: Record<string, string> = { setup: 'Setting up', morning: 'Morning', noon: 'Noon', evening: 'Evening', ended: 'Game over' };
/** Log lines too routine to announce in the middle of the table. */
const HERALD_SKIP = new Set(['turn', 'day', 'setup', 'evening', 'activate']);

export function Table(p: { snap: RoomSnap; send: (m: ClientMsg) => void }) {
  const { snap, send } = p;
  const state = snap.state!;
  const view = state.view!;
  const me = state.you.seat;
  const n = view.players.length;
  const root = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const boardRef = useRef<HTMLDivElement>(null);
  // Fit first, then animate moves, so animations measure the final sizes.
  useFit({ stage: stageRef, wrap: wrapRef, board: boardRef });
  useFlip(root);
  useEffect(() => {
    const el = root.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const measure = () => {
      const top = el.querySelector('.t-top')?.getBoundingClientRect().height ?? 52;
      const bar = el.querySelector('.prompt')?.getBoundingClientRect().height ?? 0;
      el.style.setProperty('--top-h', `${Math.round(top)}px`);
      el.style.setProperty('--prompt-h', `${Math.round(bar)}px`);
    };
    const ro = new ResizeObserver(measure);
    for (const sel of ['.t-top', '.prompt']) { const t = el.querySelector(sel); if (t) ro.observe(t); }
    measure();
    return () => ro.disconnect();
  });

  // ---------------------------------------------------------------- answering decisions
  const decision = view.decisions[0] ?? null;
  const [sel, setSel] = useState<string[]>([]);
  const [sent, setSent] = useState<number | null>(null);
  useEffect(() => { setSel([]); }, [decision?.id]);
  // A new error or a changed connection means the last answer may not have arrived: let the player answer again.
  useEffect(() => { setSent(null); }, [snap.error?.n, snap.conn]);
  const busy = decision !== null && sent === decision.id;
  const submit = (choice: string[]) => {
    if (!decision || busy) return;
    setSent(decision.id);
    send({ t: 'answer', id: decision.id, choice });
  };
  const maps = useMemo(() => mapOptions(decision), [decision?.id]);
  const pick: Pick = {
    ...maps,
    selected: new Set(sel),
    choose: (opt, confirm) => {
      if (!decision || busy) return;
      if (decision.min === 1 && decision.max === 1) {
        if (confirm || isButton(decision, opt)) submit([opt]);
        else setSel(sel[0] === opt ? [] : [opt]);
      } else setSel(sel.includes(opt) ? sel.filter((x) => x !== opt) : sel.length < decision.max ? [...sel, opt] : sel);
    },
  };

  // ---------------------------------------------------------------- what just happened
  // When a Tide is set, the Altar shows that Evening's revealed cards and results until the next Day's
  // First Fruits land on it. The bar shows the latest happenings while you wait.
  const [evening, setEvening] = useState<number | null>(null);
  useEffect(() => {
    const tide = snap.fresh.find((e) => e.kind === 'tide');
    if (tide) setEvening(tide.day);
  }, [snap.fresh]);
  // (A card kept on the Altar for another Day, like Eternity, does not end it: only the First Fruits do.)
  const nextDayBegun = evening !== null && snap.log.some((e) => e.kind === 'fruits' && e.day > evening);
  useEffect(() => { if (nextDayBegun) setEvening(null); }, [nextDayBegun]);
  const ev = evening !== null && !nextDayBegun ? eveningInfo(evening, snap.log, view) : null;
  // At the end, the last Evening shows on the Altar for a moment before the result opens.
  const [showResult, setShowResult] = useState(view.phase === 'ended');
  const [resultClosed, setResultClosed] = useState(false);
  useEffect(() => {
    if (view.phase !== 'ended') { setShowResult(false); setResultClosed(false); return; }
    const t = setTimeout(() => setShowResult(true), 3500);
    return () => clearTimeout(t);
  }, [view.phase]);
  const recent = useMemo(() => snap.log.filter((e) => !HERALD_SKIP.has(e.kind)).slice(-2), [snap.log]);

  const [copied, setCopied] = useState(false);
  const copyLink = async () => {
    try { await navigator.clipboard.writeText(`${location.origin}/r/${state.room.code}`); setCopied(true); setTimeout(() => setCopied(false), 1600); } catch { /* the code is on screen */ }
  };

  const [side, setSide] = useState(false);
  // Phones show opponents as one compact strip; their cards open on request, or by themselves when a choice needs them.
  const [oppOpen, setOppOpen] = useState(false);
  const [chatSeen, setChatSeen] = useState(snap.chat.length);
  useEffect(() => { if (side || window.innerWidth > 1080) setChatSeen(snap.chat.length); }, [snap.chat.length, side]);

  const order = me === null ? view.players.map((x) => x.seat) : Array.from({ length: n - 1 }, (_, i) => (me + 1 + i) % n);
  const waitingOf = (seat: number) => state.waiting.find((w) => w.seat === seat);
  const away = me !== null && state.room.seats[me]?.away;
  const ended = view.phase === 'ended';

  // While you are choosing, cards you can choose glow and the rest of the board dims.
  const choosing = !!decision && (maps.card.size > 0 || maps.altar.size > 0 || !!maps.deck || maps.seat.size > 0);
  const oppNeeded = order.some((s) => { const pl = view.players[s]; return (!!pl.celestial && maps.card.has(pl.celestial)) || pl.choir.some((c) => !!c.id && maps.card.has(c.id)); });

  return (
    <PickCtx.Provider value={pick}>
      <div class={`table${side ? ' side-open' : ''}`} ref={root}>
        <header class="t-top">
          <Link href="/" class="wordmark t-mark" title="Leave the table">The Divide</Link>
          <div class="t-day">
            <b>Day {view.day || 1} of {view.days}</b>
            <span>{view.day === view.days && view.phase !== 'ended' ? `Judgment Day · ${PHASE[view.phase]}` : PHASE[view.phase]}</span>
          </div>
          <TideTrack view={view} />
          <button class={`t-room${copied ? ' copied' : ''}`} data-tip="Click to copy the invite link for this table" onClick={copyLink}>
            <small>{copied ? 'Invite link' : 'Table code'}</small>
            <b>{copied ? 'Copied' : state.room.code}</b>
          </button>
          <a class="btn quiet small" href="/rules/classic" target="_blank" rel="noopener">Rules</a>
          <button class="btn quiet small side-toggle" onClick={() => setSide(!side)}>
            {side ? 'Table' : 'Log & chat'}{!side && snap.chat.length > chatSeen && <i class="unread" />}
          </button>
        </header>

        <main class="stage" ref={stageRef}>
          {snap.conn !== 'open' && <div class="banner warn">Connection lost. Reconnecting…</div>}
          {away && (
            <div class="banner">
              A bot is covering your seat because your time ran out.
              <button class="btn primary small" onClick={() => send({ t: 'back' })}>I'm back</button>
            </div>
          )}
          <div class="board-wrap" ref={wrapRef}>
            <div class={`board${choosing ? ' choosing' : ''}`} ref={boardRef} data-scale="1">
              <button class="btn quiet small opp-toggle" aria-expanded={oppOpen || oppNeeded} onClick={() => setOppOpen(!oppOpen)} disabled={oppNeeded}>{oppOpen || oppNeeded ? 'Hide their cards' : 'Show their cards'}</button>
              <div class={`opponents${oppOpen || oppNeeded ? ' open' : ''}`}>
                {order.map((seat) => (
                  <PlayerPanel key={seat} view={view} seat={seat} waiting={waitingOf(seat)} anyWaiting={state.waiting.length > 0} skew={snap.skew} connected={state.room.seats[seat]?.connected ?? true} away={state.room.seats[seat]?.away ?? false} />
                ))}
              </div>
              <Center view={view} evening={ev} />
              {me !== null && <MyArea view={view} seat={me} />}
            </div>
          </div>
          <Prompt
            view={view}
            decision={decision}
            more={Math.max(0, view.decisions.length - 1)}
            pick={pick}
            waiting={state.waiting}
            skew={snap.skew}
            busy={busy}
            spectator={me === null}
            recent={recent}
            onConfirm={() => submit(sel)}
          />
        </main>

        <aside class="t-side">
          <div class="side-head"><span class="eyebrow">Game log</span></div>
          <LogList log={snap.log} />
          <div class="side-head"><span class="eyebrow">Table talk</span></div>
          <Chat chat={snap.chat} onSend={(text) => send({ t: 'chat', text })} />
        </aside>

        {ended && showResult && <Results view={view} room={state.room} isHost={state.you.isHost} onAgain={() => send({ t: 'again' })} onClose={() => { setShowResult(false); setResultClosed(true); }} />}
        {ended && resultClosed && !showResult && <button class="btn primary result-reopen" onClick={() => setShowResult(true)}>Show the result</button>}
        {snap.error && <div class="toast" key={snap.error.n}>{snap.error.message}</div>}
      </div>
    </PickCtx.Provider>
  );
}
