// Learn to play: one practice Day at a small table. The engine runs it; the learner makes every choice of their own.
import { WORLD_DECK, WORLD_RULES, type Color, type WorldStanding, type WorldView } from '@divide/engine';
import type { ComponentChildren } from 'preact';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { ActionIcon, SideMark } from '../../components/Marks';
import { useFlip } from '../../lib/flip';
import { Link } from '../../lib/router';
import { SIDE, WCard, WorldTrack } from '../bits';
import { Bar, Named, Paths, Sided, Tally, sumOf } from './parts';
import { ANA, BEN, NAMES, YOU, practise, uidOf, type Beat, type Dusk } from './day';

const AIM = 0, SIDES = 1, GIFT = 2, TURN1 = 3, TURN2 = 4, COUNT = 5, PAY = 6, END = 7, SCREENS = 8;
/** How many choices the learner has made when a screen opens. */
const MADE = [0, 0, 0, 1, 2, 3, 3, 3];
const BEAT_MS = 1500;
const other = (c: Color): Color => (c === 'light' ? 'dark' : 'light');
const calm = () => !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

export function Practice() {
  const [at, setAt] = useState(AIM);
  const [choices, setChoices] = useState<string[]>([]);
  const [picked, setPicked] = useState<string | null>(null);
  const [shown, setShown] = useState(0);
  const root = useRef<HTMLDivElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const day = useMemo(() => practise(choices), [choices]);
  useFlip(root);

  const lap = at === TURN1 ? 0 : at === TURN2 ? 1 : null;
  const beats = lap === null ? [] : day.laps[lap];
  const acted = beats.length > 0;
  const playing = acted && shown < beats.length;

  // After your action the other two act one at a time, so each card is seen to move.
  useEffect(() => {
    if (!playing) return;
    const t = setTimeout(() => setShown(shown + 1), calm() ? 0 : BEAT_MS);
    return () => clearTimeout(t);
  }, [playing, shown]);

  const show = (n: number) => { setChoices(choices.slice(0, MADE[n])); setPicked(null); setShown(0); setAt(n); };
  const choose = (id: string) => { setChoices([...choices, id]); setPicked(null); if (at === GIFT) setAt(TURN1); else setShown(1); };
  const back = at === AIM ? undefined : acted ? () => show(at) : () => show(at - 1);

  // The button you pressed is gone on the next screen and after a move, so the keyboard starts again from the title.
  const first = useRef(true);
  useEffect(() => { window.scrollTo(0, 0); }, [at]);
  useEffect(() => { if (first.current) { first.current = false; return; } title.current?.focus({ preventScroll: true }); }, [at, acted]);

  const table: WorldView = acted ? beats[Math.max(0, Math.min(shown, beats.length) - 1)].view
    : at === TURN2 ? day.laps[0][2].view : at === TURN1 ? day.gifted! : at === END ? day.dusk!.after : day.deal;
  const me = table.players[YOU];
  const can = (id: string) => !acted && day.options.includes(id);
  const tap = (key: string) => (acted || (at !== GIFT && lap === null) ? undefined : () => setPicked(picked === key ? null : key));
  const pickedUid = picked?.startsWith('c') ? Number(picked.slice(1)) : null;
  const slot = picked?.startsWith('a') ? table.altar.find((a) => a.key === Number(picked.slice(1))) : undefined;

  // The moves the card you tapped can make, or the one you just made: their paths light up on the table.
  const moves = lap === null ? [] : acted ? (shown <= 1 ? [beats[0].kind === 'offerc' ? 'offer' : beats[0].kind] : []) : slot ? ['gather'] : pickedUid === null ? [] : me.hand!.includes(pickedUid) ? ['offer', 'exalt'] : ['offer'];

  const mine = (uids: number[], label: ComponentChildren, cls = '') => (
    <section class={`ln-zone ${cls}`}>
      <h2>{label}</h2>
      <div class="ln-row" style={{ '--n': uids.length } as any}>
        {uids.map((u) => <div key={u} data-flip={`c${u}`} data-flip-from=".ln-altar"><WCard uid={u} compact selected={picked === `c${u}`} onClick={tap(`c${u}`)} /></div>)}
        {!uids.length && <p class="ln-empty">Empty</p>}
      </div>
    </section>
  );
  const hand = mine(me.hand!, <>Your hand <span>only you see it</span></>, 'hand');
  const choir = mine(me.choir, <>Your Choir <span>face up, all see it</span></>, 'choir');
  const altar = (
    <section class="ln-zone ln-altar">
      <h2>The Altar <span>needs {table.need} Light tonight</span></h2>
      <div class="ln-row" style={{ '--n': table.altar.length } as any}>
        {table.altar.map((a) => {
          const key = `a${a.key}`;
          return (
            <div key={a.uid ?? key} data-flip={a.uid !== null ? `c${a.uid}` : key} data-flip-from={a.by ? `#ln-p${a.by}` : '.ln-row'}>
              <WCard uid={a.uid} compact selected={picked === key} onClick={tap(key)} />
            </div>
          );
        })}
        {!table.altar.length && NAMES.map(() => <i class="ln-slot" />)}
      </div>
    </section>
  );
  const others = (
    <div class="ln-others">
      {[ANA, BEN].map((q) => <span id={`ln-p${q}`} class={playing && beats[shown - 1]?.seat === q ? 'on' : ''}>{NAMES[q]} <b class="num">{table.players[q].glory} Glory</b></span>)}
      <span>You <b class="num">{me.glory} Glory</b></span>
    </div>
  );
  const world = <WorldTrack ruin={at >= COUNT ? day.dusk!.ruin : 0} fall={WORLD_RULES.fall} />;
  const next = (label: string) => <button class="btn primary big" onClick={() => show(at + 1)}>{label}</button>;

  let head: ComponentChildren, say: ComponentChildren, scene: ComponentChildren, dock: ComponentChildren;
  if (at === AIM) {
    head = 'Two ways to win';
    say = <p>Everyone shares one world, for up to {WORLD_RULES.days} Days. If it slides {WORLD_RULES.fall} steps in that time, it falls. If not, it survives.</p>;
    scene = <>
      <div class="ln-ways">
        <div class="light"><WCard uid={uidOf('knowledge', 2)} compact /><p><b>If the world survives,</b> only a <Side side="light" /> player can win.</p></div>
        <div class="dark"><WCard uid={uidOf('legion', 1)} compact /><p><b>If the world falls,</b> only a <Side side="dark" /> player can win.</p></div>
      </div>
      {world}
    </>;
    dock = next('Play a practice Day');
  } else if (at === SIDES) {
    const all = [...me.hand!, ...me.choir];
    head = 'Your cards decide your side';
    say = <p>The number on a card is its strength. Yours add up to more Light than Dark, so for now you are <Side side="light" />. When your cards change, your side can too.</p>;
    scene = <>{choir}{hand}<Tally uids={all} /></>;
    dock = next('Start the Day');
  } else if (at === GIFT) {
    head = 'Morning: give one card';
    say = <p>Everyone puts one card facedown on the Altar, the shared pile. By evening its Light minus its Dark must be {table.need} or more, or the world slides toward falling.</p>;
    scene = <>{altar}{hand}</>;
    dock = pickedUid === null
      ? <p class="ln-hint">Tap the card you want to give.</p>
      : <><p class="ln-pick" aria-live="polite">{WORLD_DECK[pickedUid].def.color === 'light' ? <>Adds {WORLD_DECK[pickedUid].strength} Light, and helps the world.</> : <>Takes away {WORLD_DECK[pickedUid].strength}, and hurts the world. Nobody will know it was you.</>}</p>
        <button class="btn primary big" onClick={() => choose(`card:${pickedUid}`)}>Give {WORLD_DECK[pickedUid].def.name}</button></>;
  } else if (lap !== null) {
    const seen = table.altar.filter((a) => a.uid !== null).map((a) => a.uid!), hidden = table.altar.length - seen.length;
    head = acted ? (playing ? 'Everyone takes a turn' : lap === 0 ? 'First round done' : 'Second round done') : lap === 0 ? 'Your turn' : 'Your second turn';
    say = acted ? null : lap === 0
      ? <p>Nobody knows who gave which card. Now make one move: tap a card to see where it can go.</p>
      : <p>Face up on the Altar: <Sided side="light" n={sumOf(seen, 'light')} />, <Sided side="dark" n={sumOf(seen, 'dark')} />. {hidden === 1 ? 'One card is' : `${hidden} cards are`} still facedown. Try a move you haven't made.</p>;
    scene = <>{others}{altar}<Paths moves={['offer', 'gather']} on={moves} />{choir}<Paths moves={['exalt']} on={moves} />{hand}</>;
    dock = acted ? (
      <>
        <ol class="ln-beats" aria-live="polite">{beats.slice(0, shown).map((b) => <li>{told(b)}</li>)}</ol>
        {playing ? <button class="btn big" onClick={() => setShown(beats.length)}>Skip ahead</button> : next(lap === 0 ? 'Take your second turn' : 'Go to the evening')}
      </>
    ) : pickedUid !== null && me.hand!.includes(pickedUid) ? (
      <Pick uid={pickedUid} ability>
        <Act kind="offer" name="Offer it" does="+1 Glory, face up" on={() => choose(`offer:${pickedUid}`)} ok={can(`offer:${pickedUid}`)} />
        <Act kind="exalt" name="Exalt it" does="Into your Choir" on={() => choose(`exalt:${pickedUid}`)} ok={can(`exalt:${pickedUid}`)} />
      </Pick>
    ) : pickedUid !== null ? (
      <Pick uid={pickedUid} ability working>
        <Act kind="offer" name="Offer it" does="+1 Glory, face up" on={() => choose(`offerc:${pickedUid}`)} ok={can(`offerc:${pickedUid}`)} />
      </Pick>
    ) : slot ? (
      <Pick uid={slot.uid}>
        <Act kind="gather" name="Gather to hand" does={slot.uid === null ? 'Only you see it' : 'Everyone saw it go'} on={() => choose(`gather:hand:${slot.key}`)} ok={can(`gather:hand:${slot.key}`)} />
        <Act kind="gather" name="Gather to Choir" does="Face up, all see it" on={() => choose(`gather:choir:${slot.key}`)} ok={can(`gather:choir:${slot.key}`)} />
      </Pick>
    ) : (
      <dl class="ln-moves">
        <div><ActionIcon action="offer" /><dt>Offer</dt><dd>To the Altar, for 1 Glory (a point)</dd></div>
        <div><ActionIcon action="exalt" /><dt>Exalt</dt><dd>To your Choir, where abilities work</dd></div>
        <div><ActionIcon action="gather" /><dt>Gather</dt><dd>From the Altar, to hand or Choir</dd></div>
      </dl>
    );
  } else if (at === COUNT) {
    const d = day.dusk!;
    head = d.held ? 'Evening: the world holds' : `Evening: the world slides ${d.steps === 2 ? 'two steps' : 'a step'}`;
    say = <p>All the cards are turned over. Light adds, Dark takes away.</p>;
    scene = <>
      <section class="ln-zone ln-altar"><h2>The Altar</h2><div class="ln-row" style={{ '--n': d.altar.length } as any}>{d.altar.map((a) => <div key={a.uid}><WCard uid={a.uid} compact /></div>)}</div></section>
      <Sum d={d} />
      {world}
    </>;
    dock = next('See what you gain');
  } else if (at === PAY) {
    const d = day.dusk!, paid: Color = d.held ? 'light' : 'dark';
    head = d.glory ? `You gain ${d.glory} Glory` : 'You gain no Glory tonight';
    say = <>
      <p>The world {d.held ? 'held' : 'slid'}, so each Choir with more {SIDE[paid]} than {SIDE[other(paid)]} gains 1 Glory{d.full && d.glory ? `, or 2 if it is full with ${WORLD_RULES.choirMax} cards` : ''}. {d.lean === paid ? 'Yours does.' : !d.choir.length ? 'Yours is empty.' : d.lean ? `Yours has more ${SIDE[d.lean]}.` : 'Yours is even.'}</p>
      {d.held
        ? <p>If it had slid, Choirs with more Dark would gain instead, and everyone would lose a Choir card.</p>
        : <p>A slide also costs everyone a Choir card. {d.lost !== null ? <>The player on your left picks yours, a Dark one if you have one: you lose {WORLD_DECK[d.lost].def.name}.</> : 'You had none to lose.'}</p>}
    </>;
    scene = <>
      <section class="ln-zone choir"><h2>Your Choir</h2>
        <div class="ln-row" style={{ '--n': d.choir.length } as any}>{d.choir.map((u) => <div key={u} class={u === d.lost ? 'ln-lost' : ''}><WCard uid={u} compact />{u === d.lost && <span>Lost</span>}</div>)}{!d.choir.length && <p class="ln-empty">Empty</p>}</div>
      </section>
      <Tally uids={d.choir} />
    </>;
    dock = next('See how you win');
  } else {
    const { survives, falls } = table.outlook!, side = survives.side;
    head = 'Most points on the right side wins';
    say = <p>The game ends after Day {WORLD_RULES.days}, or as soon as the world falls. {side ? <>Your cards now make you <Side side={side} />{side === 'light' ? '' : ', and you began the Day as Light'}.</> : <>Your Light and Dark are now even, so you are on no side.</>} If the game ended now:</p>;
    scene = <>
      <div class="ln-ends"><Ending world="survives" s={survives} side="light" /><Ending world="falls" s={falls} side="dark" /></div>
      {choir}{hand}
    </>;
    dock = <>
      <Link href="/" class="btn primary big">Start a table</Link>
      <p class="ln-quiet"><button class="ln-link" onClick={() => show(GIFT)}>Play again</button><Link href="/rules">Full rules</Link><Link href="/learn/classic">Classic game</Link></p>
    </>;
  }

  return (
    <div class={`ln at-${at}${acted ? '' : moves.map((m) => ` go-${m}`).join('')}`} ref={root}
      onKeyDown={(e) => { if (e.key === 'Escape') setPicked(null); }}>
      <Bar at={at} of={SCREENS} onBack={back} />
      <main class="ln-main">
        <div class="ln-say"><h1 tabIndex={-1} ref={title}>{head}</h1>{say}</div>
        <div class="ln-table">{scene}</div>
        <div class="ln-dock">{dock}</div>
      </main>
    </div>
  );
}

const Side = (p: { side: Color }) => <b class={`ln-sided ${p.side}`}><SideMark side={p.side} />{SIDE[p.side]}</b>;

/** What one player just did, in a sentence. */
function told(b: Beat) {
  const you = b.seat === YOU, who = NAMES[b.seat], s = you ? '' : 's';
  const drew = b.drew.map((a) => <> Your {a} draws you a card.</>);
  if (b.kind === 'offer' || b.kind === 'offerc') return <>{who} Offer{s} <Named uid={b.uid!} /> and gain{s} 1 Glory.{drew}</>;
  if (b.kind === 'exalt') return <>{who} Exalt{s} <Named uid={b.uid!} />.{drew}</>;
  const into = b.to === 'choir' ? `into ${you ? 'your' : 'their'} Choir` : `into ${you ? 'your' : 'their'} hand`;
  if (b.uid === null) return <>{who} Gather{s} a facedown card {into}. Only {who} knows what it is.{drew}</>;
  return <>{who} Gather{s} {b.yours ? (you ? 'back ' : 'your ') : ''}<Named uid={b.uid} /> {into}.{drew}</>;
}

/** The card you tapped, and what you can do with it. */
function Pick(p: { uid: number | null; ability?: boolean; working?: boolean; children: ComponentChildren }) {
  const c = p.uid === null ? null : WORLD_DECK[p.uid];
  return (
    <div class="ln-picked">
      <p class="ln-pick" aria-live="polite">
        {!c ? 'A facedown card. It could be Light or Dark.' : p.ability ? <><b>{c.def.name}:</b> {c.def.text ? <>{c.def.text} <span class="muted">{p.working ? 'Works in your Choir, so it stops if you Offer it.' : 'Works only in your Choir.'}</span></> : 'This card has no ability.'}</>
          : <><b>{c.def.name}:</b> taking it removes {c.strength} {SIDE[c.def.color]} from the Altar.</>}
      </p>
      <div class="ln-acts">{p.children}</div>
    </div>
  );
}
const Act = (p: { kind: string; name: string; does: string; on: () => void; ok: boolean }) => (
  <button class="btn ln-act" disabled={!p.ok} onClick={p.on}><ActionIcon action={p.kind} /><span><b>{p.name}</b><small>{p.does}</small></span></button>
);

function Sum(p: { d: Dusk }) {
  const { d } = p;
  return (
    <div class={`ln-sum ${d.held ? 'light' : 'dark'}`}>
      <p><Sided side="light" n={d.light} /> <i>minus</i> <Sided side="dark" n={d.dark} />{d.abaddon > 0 && <> <i>minus</i> <span class="ln-sided dark">{d.abaddon} for your Abaddon</span></>} <i>is</i> <b class="num">{d.total}</b></p>
      <p class="ln-verdict"><SideMark side={d.held ? 'light' : 'dark'} />{d.held ? `It needed ${d.need}, so the world holds.` : `It needed ${d.need}, so the world slides${d.steps === 2 ? ` two steps, because it was short by ${WORLD_RULES.big} or more` : ' one step'}.`}</p>
    </div>
  );
}

function Ending(p: { world: 'survives' | 'falls'; s: WorldStanding; side: Color }) {
  const { s } = p;
  return (
    <div class={`ln-end ${p.side}${s.eligible ? ' yes' : ''}`}>
      <h2><SideMark side={p.side} />The world {p.world}</h2>
      {s.eligible
        ? <><p class="ln-points"><b class="num">{s.total}</b> points</p><p>{s.glory} Glory, {s.strength} from {SIDE[p.side]} Choir cards, {s.hand} from {SIDE[p.side]} cards in hand{s.bonus ? `, ${s.bonus} from abilities` : ''}</p></>
        : <p class="ln-points">You can't win</p>}
    </div>
  );
}
