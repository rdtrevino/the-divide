// The table of the shared-world game. Everything shown comes from the view the server sends this seat.
// Tap a card to read it; when it can answer the question in front of you, the bar offers what to do with it.
import { WORLD_DECK, cardLabel, type Decision, type WorldView } from '@divide/engine';
import type { ClientMsg } from '@divide/protocol';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { SideMark } from '../components/Marks';
import { Link } from '../lib/router';
import type { RoomSnap } from '../lib/room';
import { Countdown, listNames, seatColor } from '../table/bits';
import { Chat, LogList } from '../table/Side';
import { SIDE, WCard, WorldTrack, altarShown, signedText } from './bits';
import { Results } from './Results';

/** A thing on the table: a card you can see, or a place on the Altar. */
type Spot = { kind: 'card'; uid: number } | { kind: 'altar'; key: number };
const same = (a: Spot | null, b: Spot) => !!a && a.kind === b.kind && (a.kind === 'card' ? a.uid === (b as any).uid : a.key === (b as any).key);

/** The options of a decision that a spot stands for. */
function optionsAt(d: Decision | null, spot: Spot) {
  if (!d) return [];
  return d.options.filter((o) => {
    const [kind, a, b] = o.id.split(':');
    if (spot.kind === 'card') return ['card', 'offer', 'offerdown', 'offerc', 'exalt', 'tempt'].includes(kind) && Number(a) === spot.uid;
    return (kind === 'altar' && Number(a) === spot.key) || (kind === 'gather' && Number(b) === spot.key);
  });
}

const BUTTON: Record<string, [string, string]> = {
  offer: ['Offer it', '+1 Glory, face up'], offerdown: ['Offer facedown', '+1 Glory, with Azazel'], offerc: ['Offer it', '+1 Glory, leaves your Choir'], exalt: ['Exalt it', 'into your Choir'],
  hand: ['Gather to hand', 'secret'], choir: ['Gather to Choir', 'everyone sees it'], discard: ['Gather, discard', '+1 Glory'], tempt: ['Take it', 'with Temptation'],
};
const buttonFor = (id: string): [string, string] => { const [k, a] = id.split(':'); return BUTTON[k === 'gather' ? a : k] ?? ['Choose it', '']; };
const PHASE = { morning: 'Morning', turns: 'Turns', evening: 'Evening', ended: 'Game over' } as const;
const QUIET = new Set(['day', 'setup']);

function Outlook(p: { v: WorldView }) {
  const o = p.v.outlook!;
  const line = (kind: 'survives' | 'falls') => {
    const x = o[kind];
    return (
      <span class={x.eligible ? 'can' : 'cannot'}>
        If it {kind}: {x.eligible ? <b>{x.total} points</b> : <b>you can't win</b>}
      </span>
    );
  };
  return (
    <div class="w-outlook">
      <span>You hold <b class="light"><SideMark side="light" />{o.survives.light}</b> <b class="dark"><SideMark side="dark" />{o.survives.dark}</b>, so you are {o.survives.side ? <b>{SIDE[o.survives.side]}</b> : <b>on no side</b>}</span>
      {line('survives')}
      {line('falls')}
    </div>
  );
}

export function WorldTable(p: { snap: RoomSnap; send: (m: ClientMsg) => void }) {
  const { snap, send } = p;
  const state = snap.state!;
  const v = state.world!;
  const me = v.you;
  const n = v.players.length;
  const d = v.decisions[0] ?? null;

  // The log slides over below the top bar on small screens, so it needs the bar's height.
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = root.current;
    const bar = el?.querySelector('.t-top');
    if (!el || !bar) return;
    const measure = () => el.style.setProperty('--top-h', `${Math.round(bar.getBoundingClientRect().height)}px`);
    const ro = new ResizeObserver(measure);
    ro.observe(bar);
    measure();
    return () => ro.disconnect();
  }, []);

  const [spot, setSpot] = useState<Spot | null>(null);
  const [many, setMany] = useState<number[]>([]);
  const [sent, setSent] = useState<number | null>(null);
  const [side, setSide] = useState(false);
  const [chatSeen, setChatSeen] = useState(snap.chat.length);
  const [closed, setClosed] = useState(false);
  const [copied, setCopied] = useState(false);
  useEffect(() => { setSpot(null); setMany([]); }, [d?.id, v.phase, v.day]);
  // On a small screen the cards to choose from may be scrolled away: bring the first one into view, or the Choir that Hubris would save. A turn can use any part of the table, so it stays put.
  useEffect(() => { if (d && d.tag !== 'action') root.current?.querySelector(d.tag === 'hubris' ? '.w-mine .w-zones > :last-child' : '.w-scroll .card.selectable')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }, [d?.id]);
  // A new error or a changed connection means the last answer may not have arrived: let the player answer again.
  useEffect(() => { setSent(null); }, [snap.error?.n, snap.conn]);
  useEffect(() => { if (v.phase !== 'ended') setClosed(false); }, [v.phase]);
  useEffect(() => { if (side || window.innerWidth > 1080) setChatSeen(snap.chat.length); }, [snap.chat.length, side]);

  const busy = !!d && sent === d.id;
  const answer = (choice: string[]) => { if (!d || busy) return; setSent(d.id); send({ t: 'answer', id: d.id, choice }); };
  const multi = !!d && d.max > 1;
  const tap = (s: Spot) => {
    if (multi && s.kind === 'card' && optionsAt(d, s).length) setMany(many.includes(s.uid) ? many.filter((u) => u !== s.uid) : many.length < d!.max ? [...many, s.uid] : [...many.slice(1), s.uid]);
    setSpot(same(spot, s) && !multi ? null : s);
  };
  const card = (uid: number | null, s: Spot, extra: Record<string, unknown> = {}) => (
    <WCard
      key={s.kind === 'card' ? `c${s.uid}` : `a${s.key}`} uid={uid} compact markers={uid === null ? 0 : v.markers[uid]}
      selectable={!busy && optionsAt(d, s).length > 0} selected={same(spot, s) || (s.kind === 'card' && many.includes(s.uid))} onClick={() => tap(s)} {...extra}
    />
  );

  const order = me === null ? v.players.map((x) => x.seat) : Array.from({ length: n - 1 }, (_, i) => (me + 1 + i) % n);
  const waiting = (seat: number) => state.waiting.some((w) => w.seat === seat);
  const shown = altarShown(v);
  const last = v.record[v.record.length - 1];
  // Between an Evening and the next gifts the Altar is empty: it shows how the Evening came out.
  const recap = last && !v.altar.length && (v.phase === 'morning' || v.phase === 'evening' || v.phase === 'ended');
  const recent = useMemo(() => snap.log.filter((e) => !QUIET.has(e.kind)).slice(-3), [snap.log]);
  const mine = me === null ? null : v.players[me];

  const spotCard = spot === null ? null : spot.kind === 'card' ? spot.uid : v.altar.find((a) => a.key === spot.key)?.uid ?? null;
  const spotOptions = spot === null || busy ? [] : optionsAt(d, spot);
  const others = d ? d.options.filter((o) => ['yes', 'none', 'pass'].includes(o.id)) : [];
  // A question the buttons answer on their own, with no card to choose.
  const plainAsk = !!d && others.length === d.options.length;
  const seen = d?.reveal?.map(Number) ?? [];
  const waitingNames = state.waiting.filter((w) => w.seat !== me).map((w) => v.players[w.seat].name);
  const spotSlot = spot?.kind === 'altar' ? v.altar.find((a) => a.key === spot.key) : undefined;
  const deadline = state.waiting.find((w) => (d ? w.seat === me : w.deadline))?.deadline ?? null;

  const copy = async () => {
    try { await navigator.clipboard.writeText(`${location.origin}/r/${state.room.code}`); setCopied(true); setTimeout(() => setCopied(false), 1600); } catch { /* the code is on screen */ }
  };
  const needLine = `Needs ${v.need} Light tonight`;

  return (
    <div class={`table wt${side ? ' side-open' : ''}`} ref={root}>
      <header class="t-top">
        <Link href="/" class="wordmark t-mark" title="Leave the table">The Divide</Link>
        <div class="t-day">
          <b>Day {v.day} of {v.days}</b>
          <span>{PHASE[v.phase]}{v.phase === 'turns' ? `, ${v.lap === 1 ? 'first' : 'second'} time around` : ''}</span>
        </div>
        <WorldTrack ruin={v.ruin} fall={v.fall} />
        <button class={`t-room${copied ? ' copied' : ''}`} onClick={copy}><small>{copied ? 'Invite link' : 'Table code'}</small><b>{copied ? 'Copied' : state.room.code}</b></button>
        <a class="btn quiet small w-rules" href="/rules" target="_blank" rel="noopener">Rules</a>
        <button class="btn quiet small side-toggle" onClick={() => setSide(!side)}>{side ? 'Table' : 'Log & chat'}{!side && snap.chat.length > chatSeen && <i class="unread" />}</button>
      </header>

      <main class="w-stage">
        {snap.conn !== 'open' && <div class="banner warn">Connection lost. Reconnecting…</div>}
        {me !== null && state.room.seats[me]?.away && (
          <div class="banner">A bot is covering your seat because your time ran out.<button class="btn primary small" onClick={() => send({ t: 'back' })}>I'm back</button></div>
        )}
        <div class="w-scroll">
          <section class="w-rivals" aria-label="Other players">
            {order.map((seat) => {
              const q = v.players[seat];
              const left = me !== null && seat === (me + 1) % n;
              return (
                <div class={`w-rival${waiting(seat) ? ' active' : ''}${v.result?.winners.includes(seat) ? ' winner' : ''}`} style={{ '--seat': seatColor(seat) } as any}>
                  <div class="w-who">
                    <span class="pp-dot" /><b class="pp-name">{q.name}</b>
                    {v.first === seat && v.phase !== 'ended' && <span class="pp-first">1st</span>}
                    {q.isBot && <span class="pp-badge w-bot">bot</span>}
                    {!q.isBot && !state.room.seats[seat]?.connected && <span class="pp-badge warn">away</span>}
                    <span class="w-glory"><b>{q.glory}</b> Glory</span>
                  </div>
                  <div class="w-facts">
                    <span class={q.lean ?? ''} data-tip="The side with more strength in this Choir">{q.lean ? <><SideMark side={q.lean} />{SIDE[q.lean]}</> : 'Even'}</span>
                    <span>{q.handCount} in hand</span>
                    {left && <span data-tip="On a dark Day this player picks the card you lose">your left</span>}
                  </div>
                  <div class="w-row">
                    {q.choir.map((u) => card(u, { kind: 'card', uid: u }))}
                    {Array.from({ length: Math.max(0, 4 - q.choir.length) }, () => <div class="slot" />)}
                  </div>
                </div>
              );
            })}
          </section>

          <section class="w-altar" aria-label="The Altar">
            {recap ? (
              <>
                <div class="w-altar-head">
                  <h2>{last.move > 0 ? `Day ${last.day}: the world slid${last.move === 2 ? ' two steps' : ''}` : `Day ${last.day}: the world held${last.move < 0 ? ' and climbed back' : ''}`}</h2>
                  <span>The Altar came to <b>{signedText(last.total)}</b> and needed <b>{last.need}</b></span>
                </div>
                <div class="w-row past">{v.lastAltar.map((a) => <WCard key={`p${a.uid}`} uid={a.uid} compact owner={a.by} onClick={() => setSpot({ kind: 'card', uid: a.uid })} />)}</div>
                {v.phase === 'morning' && <p class="w-next">Day {v.day}. {needLine}.</p>}
              </>
            ) : (
              <>
                <div class="w-altar-head">
                  <h2>The Altar</h2>
                  <span><b>{needLine}.</b> {v.altar.length ? <>Face up: <b>{signedText(shown.total)}</b>{shown.hidden ? `, plus ${shown.hidden} facedown` : ''}</> : v.phase === 'morning' ? 'Everyone is giving a card' : 'No cards on it now'}</span>
                </div>
                <div class="w-row">
                  {v.altar.map((a) => card(a.uid, { kind: 'altar', key: a.key }, { owner: a.by, label: a.uid === null ? 'Facedown Altar card' : undefined, children: a.facedown && a.uid !== null ? <span class="w-known">only you know</span> : undefined }))}
                  {!v.altar.length && v.phase === 'morning' && <p class="muted">The Morning gifts will land here facedown.</p>}
                </div>
              </>
            )}
          </section>

          {mine && (
            <section class={`w-mine${waiting(me!) ? ' active' : ''}`} style={{ '--seat': seatColor(me!) } as any} aria-label="Your cards">
              <div class="w-who">
                <span class="pp-dot" /><b class="pp-name">{mine.name}</b>
                {v.first === me && v.phase !== 'ended' && <span class="pp-first">1st</span>}
                {v.gift !== null && <span class="w-gift">You gave {cardLabel(v.gift)}</span>}
                <span class="w-glory"><b>{mine.glory}</b> Glory</span>
              </div>
              <div class="w-zones">
                <div>
                  <div class="zone-label">Your hand</div>
                  <div class="w-row">{mine.hand!.map((u) => card(u, { kind: 'card', uid: u }))}{!mine.hand!.length && <p class="muted">Empty</p>}</div>
                </div>
                <div>
                  <div class="zone-label">Your Choir {mine.lean && <span class={`align ${mine.lean}`}><SideMark side={mine.lean} />{SIDE[mine.lean]}</span>}</div>
                  <div class="w-row">
                    {mine.choir.map((u) => card(u, { kind: 'card', uid: u }))}
                    {Array.from({ length: Math.max(0, 4 - mine.choir.length) }, () => <div class="slot" />)}
                  </div>
                </div>
              </div>
              <Outlook v={v} />
            </section>
          )}
        </div>

        {v.phase !== 'ended' && (
          <div class={`w-bar${d ? ' yours' : ''}${busy ? ' busy' : ''}`}>
            <div class="w-bar-top">
              <span class="w-ask">{d ? d.prompt : waitingNames.length ? `Waiting for ${listNames(waitingNames)}` : 'One moment'}</span>
              {deadline && <Countdown deadline={deadline} skew={snap.skew} />}
            </div>
            {seen.length > 0 && <div class="w-row">{seen.map((u) => <WCard uid={u} compact onClick={() => setSpot({ kind: 'card', uid: u })} />)}</div>}
            <div class="w-answer">
            {spot && (
              <p class="w-read">
                {spotCard !== null
                  ? <><b><SideMark side={WORLD_DECK[spotCard].def.color} class={WORLD_DECK[spotCard].def.color} />{cardLabel(spotCard)}.</b> {WORLD_DECK[spotCard].def.text}</>
                  : spotSlot && spotSlot.by !== null
                    ? <><b>A facedown card.</b> {v.players[spotSlot.by].name} Offered it.</>
                    : <><b>A facedown Morning gift.</b> No one knows whose it is.</>}
              </p>
            )}
            {!d && !spot && <div class="prompt-recent" aria-live="polite">{recent.map((e, i) => <span key={e.seq} class={`k-${e.kind}${i === recent.length - 1 ? ' latest' : ''}`}>{e.text}</span>)}</div>}
            {d && !spot && !multi && !plainAsk && <p class="w-hint">{d.tag === 'action' ? 'Tap a card in your hand, your Choir or on the Altar.' : 'Tap one of the ringed cards.'}</p>}
            {d && (
              <div class="w-do">
                {multi
                  ? <button class="btn primary" disabled={busy || many.length !== d.min} onClick={() => answer(many.map((u) => `card:${u}`))}>Discard {many.length} of {d.min}</button>
                  : spotOptions.map((o) => { const [t, sub] = buttonFor(o.id); return <button class="btn primary" disabled={busy} onClick={() => answer([o.id])}>{t}{sub && <small>{sub}</small>}</button>; })}
                {others.map((o) => <button class={`btn ${o.id === 'yes' || d.options.length === 1 ? 'primary' : 'quiet'}`} disabled={busy} onClick={() => answer([o.id])}>{o.label}</button>)}
              </div>
            )}
            </div>
          </div>
        )}
      </main>

      <aside class="t-side">
        <div class="side-head"><span class="eyebrow">Game log</span></div>
        <LogList log={snap.log} />
        <div class="side-head"><span class="eyebrow">Table talk</span></div>
        <Chat chat={snap.chat} onSend={(text) => send({ t: 'chat', text })} />
      </aside>

      {v.result && !closed && <Results view={v} isHost={state.you.isHost} onAgain={() => send({ t: 'again' })} onClose={() => setClosed(true)} />}
      {v.result && closed && <button class="btn primary result-reopen" onClick={() => setClosed(false)}>Show the result</button>}
      {snap.error && <div class="toast" key={snap.error.n}>{snap.error.message}</div>}
    </div>
  );
}
