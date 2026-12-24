// Learn to play: the game in short steps, drawn with the table's own pieces (cards, the Altar and its measure,
// allegiance tokens, the Tide track, the action buttons), with things to try. Card names and rules text come from
// the card data; nothing here restates a card's text.
import type { ComponentChildren } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { Card } from '../components/Card';
import { ActionIcon, Measure, SideMark, Token } from '../components/Marks';
import { Site } from '../components/Site';
import { HOST } from '../lib/cards';
import { Link } from '../lib/router';

// ---------------------------------------------------------------- helpers

type Side = 'light' | 'dark';
type Dir = Side | 'neutral';

const SIDE: Record<Dir, string> = { light: 'Light', dark: 'Dark', neutral: 'Neutral' };
const sideOf = (id: string): Dir => (HOST[id]?.alignment === 'light' ? 'light' : HOST[id]?.alignment === 'dark' ? 'dark' : 'neutral');
/** Light and Dark on a set of face-up cards, each card counting its Offering value for its side. */
const weigh = (ids: string[]) => {
  const w = { light: 0, dark: 0 };
  for (const id of ids) { const s = sideOf(id); if (s !== 'neutral') w[s] += HOST[id]?.value ?? 0; }
  return w;
};
const dirOf = (light: number, dark: number): Dir => (light > dark ? 'light' : dark > light ? 'dark' : 'neutral');

/** The Evening's verdict, with its side's mark. */
function Verdict(p: { light: number; dark: number; margin?: boolean }) {
  const dir = dirOf(p.light, p.dark);
  return (
    <p class={`learn-verdict ${dir}`} aria-live="polite">
      <SideMark side={dir} />
      {dir === 'neutral' ? 'Neutral: no one wins the Day' : `${SIDE[dir]} wins the Day${p.margin ? ` by ${Math.abs(p.light - p.dark)}` : ''}`}
    </p>
  );
}

/** The Altar as the table draws it: title, counts, the shared Light and Dark measure, then its row of cards. */
function Altar(p: { sub: string; light: number; dark: number; n: number; children: ComponentChildren }) {
  return (
    <div class="altar learn-altar">
      <div class="altar-head">
        <h3 class="altar-title">The Altar</h3>
        <span class="altar-sub muted">{p.sub}</span>
        <div class="altar-measure"><Measure light={p.light} dark={p.dark} /></div>
      </div>
      <div class="altar-row" style={{ '--n': p.n } as any}>{p.children}</div>
    </div>
  );
}

/** A Choir's colours, as the table shows them beside each player. */
const ChoirChip = (p: { light: number; dark: number }) => (
  <span class="choirchip" aria-label={`Choir: ${p.light} Light, ${p.dark} Dark`}>
    <b class="light"><SideMark side="light" />{p.light}</b><b class="dark"><SideMark side="dark" />{p.dark}</b>
  </span>
);

const Seat = (p: { n: number; name: string }) => <span class="learn-seat" style={{ '--seat': `var(--seat-${p.n})` } as any}><span class="pp-dot" />{p.name}</span>;

// ---------------------------------------------------------------- things to try

export interface TryProps { onTry: () => void }

const CHOIR_POOL = ['host-michael', 'host-mercy', 'host-gabriel', 'host-moloch', 'host-abaddon', 'host-envy'];

/** Demo 1: build a Choir and see what each side's Day pays it. */
function ChoirDemo(p: TryProps) {
  const [choir, setChoir] = useState<string[]>(['host-michael', 'host-moloch']);
  const add = (id: string) => { setChoir((c) => (c.length < 4 ? [...c, id] : [...c.slice(1), id])); p.onTry(); };
  const remove = (id: string) => { setChoir((c) => c.filter((x) => x !== id)); p.onTry(); };
  const light = choir.filter((id) => sideOf(id) === 'light').length;
  const dark = choir.filter((id) => sideOf(id) === 'dark').length;
  return (
    <div class="learn-demo panel learn-choir" data-no-zoom>
      <div class="learn-zone">
        <div class="zone-label">Your Choir <ChoirChip light={light} dark={dark} /></div>
        <div class="zone-row">
          {choir.map((id) => <Card key={id} id={id} w="var(--cw-me)" compact onClick={() => remove(id)} />)}
          {Array.from({ length: 4 - choir.length }, () => <div class="slot" style={{ '--w': 'var(--cw-me)' } as any} />)}
        </div>
      </div>
      <div class="learn-zone">
        <div class="zone-label">Cards you could add</div>
        <div class="zone-row pool">
          {CHOIR_POOL.map((id) => (choir.includes(id)
            ? <div class="slot" style={{ '--w': 'var(--cw-me)' } as any} />
            : <Card key={id} id={id} w="var(--cw-me)" compact selectable onClick={() => add(id)} />))}
        </div>
      </div>
      <div class="learn-pays num">
        <span class="light"><SideMark side="light" />A Light Day pays you <b>{2 * light}</b></span>
        <span class="dark"><SideMark side="dark" />A Dark Day pays you <b>{2 * dark}</b></span>
      </div>
      <p class="learn-note">
        {light && dark ? 'A mixed Choir scores whichever side wins, a little each time.'
          : light || dark ? `Every card is ${light ? 'Light' : 'Dark'}: big Days when ${light ? 'Light' : 'Dark'} wins, nothing when it loses.`
          : 'An empty Choir scores nothing. Add some cards.'}
        {' '}A full Choir holds 4: adding a fifth replaces your oldest.
      </p>
    </div>
  );
}

/** Your secret tokens against the Tide track: tap a token to flip it, or a Day to change who won it. */
function TokenDemo(p: TryProps) {
  const [toks, setToks] = useState<Side[]>(['light', 'light', 'light', 'light', 'dark', 'dark']);
  const [days, setDays] = useState<Dir[]>(['light', 'dark', 'light', 'neutral', 'light', 'dark', 'light']);
  const L = toks.filter((t) => t === 'light').length;
  const D = toks.length - L;
  const lw = days.filter((d) => d === 'light').length;
  const dw = days.filter((d) => d === 'dark').length;
  const flip = (i: number) => { setToks((t) => t.map((x, k) => (k === i ? (x === 'light' ? 'dark' : 'light') : x))); p.onTry(); };
  const NEXT: Record<Dir, Dir> = { light: 'dark', dark: 'neutral', neutral: 'light' };
  const turn = (i: number) => { setDays((d) => d.map((x, k) => (k === i ? NEXT[x] : x))); p.onTry(); };
  return (
    <div class="learn-demo panel learn-tokens">
      <div class="learn-zone">
        <div class="zone-label">Your tokens, only you</div>
        <div class="learn-toks">
          {toks.map((t, i) => (
            <button class="learn-tok" aria-label={`Token ${i + 1}: ${SIDE[t]}. Flip it`} onClick={() => flip(i)}><Token side={t} /></button>
          ))}
        </div>
      </div>
      <div class="learn-zone">
        <div class="zone-label">The Tide track: who won each Day</div>
        <div class="tides learn-tides">
          {days.map((d, i) => (
            <button class={`tide-pip ${d}`} aria-label={`Day ${i + 1}: ${d === 'neutral' ? 'Neutral, no one won' : `${SIDE[d]} won`}. Change it`} onClick={() => turn(i)}>
              <SideMark side={d} />
            </button>
          ))}
        </div>
      </div>
      <div class="learn-sum num" aria-live="polite">
        <b>{L * lw + D * dw}</b>
        <span>Glory from your tokens at the end: <span class="t-light">{L} Light × {lw} Days</span> + <span class="t-dark">{D} Dark × {dw} Days</span></span>
      </div>
    </div>
  );
}

// This Evening's Altar, already revealed: Light 2 against Dark 3, so Gathering any Dark card makes the Day a tie.
const ALTAR = ['host-wisdom', 'host-free-will', 'host-serpent', 'host-silence', 'host-leviathan'];

/** Demo 2: take cards off a revealed Altar and watch the Day change. */
function AltarDemo(p: TryProps) {
  const [gone, setGone] = useState<string[]>([]);
  const on = ALTAR.filter((id) => !gone.includes(id));
  const { light, dark } = weigh(on);
  const take = (id: string) => { setGone((g) => [...g, id]); p.onTry(); };
  return (
    <div class="learn-demo learn-evening" data-no-zoom>
      <Altar sub={`${on.length} face up, revealed`} light={light} dark={dark} n={ALTAR.length}>
        {ALTAR.map((id) => (gone.includes(id)
          ? <div class="slot" style={{ '--w': 'var(--cw-altar-fit, var(--cw-altar))' } as any} />
          : <Card key={id} id={id} w="var(--cw-altar-fit, var(--cw-altar))" compact selectable onClick={() => take(id)} />))}
      </Altar>
      <Verdict light={light} dark={dark} margin />
      <p class="learn-note">
        {gone.length === 0
          ? 'Dark is ahead by one card. Tap a Dark card to Gather it.'
          : `You took ${gone.length === 1 ? 'one card' : `${gone.length} cards`} off the Altar. That is what a Gather does: one card can change who wins the Day.`}
      </p>
      {gone.length > 0 && <button class="btn learn-reset" onClick={() => setGone([])}>Put them back</button>}
    </div>
  );
}

type ActionKey = 'offer' | 'gather' | 'exalt';

const ACTIONS: Record<ActionKey, { title: string; summary: string; helps: string; steps: string[]; why: string }> = {
  offer: {
    title: 'Offer', summary: 'Hand to the Altar, facedown', helps: 'Helps a side',
    steps: [
      'Put a card from your hand facedown on the Altar, or one of your tokens: a token counts 2 for its color.',
      'It earns you nothing directly. It pushes the Day toward a side, and everyone who holds that side gains.',
      'The table sees that you Offered, and whether it was a card or a token, but not what. Anyone who acts after you can still Gather it away.',
    ],
    why: 'It is also what lets your Choir score tonight: no offering, no harvest.',
  },
  gather: {
    title: 'Gather', summary: 'The Altar to your Choir', helps: 'Helps you',
    steps: [
      'Take one card from the Altar into your Choir, or a token into your secret tokens. A token needs no room.',
      'You can take a facedown card or token without knowing what it is.',
      'If your Choir already has 4 cards, discard one of them first.',
    ],
    why: 'Reshape your Choir, or pull a card off the Altar so it stops pushing its side.',
  },
  exalt: {
    title: 'Exalt', summary: 'Hand to your Choir', helps: 'Helps you',
    steps: [
      'Play a card from your hand straight into your Choir.',
      'If your Choir already has 4 cards, discard one of them first.',
      'The card never touches the Altar, so no one can take it.',
    ],
    why: 'Build exactly the Choir you want. It helps only you.',
  },
};

/** The three actions, drawn as the table's action buttons; choosing one opens what it does. */
function Actions(p: TryProps) {
  const [a, setA] = useState<ActionKey>('offer');
  const info = ACTIONS[a];
  return (
    <div class="learn-demo panel learn-actions">
      <div class="learn-acts" role="tablist" aria-label="The three actions">
        {(Object.keys(ACTIONS) as ActionKey[]).map((k) => (
          <button role="tab" aria-selected={a === k} class={`action-btn${a === k ? ' on' : ''}`} onClick={() => { setA(k); p.onTry(); }}>
            <ActionIcon action={k} />
            <span><b>{ACTIONS[k].title}</b><small>{ACTIONS[k].summary}</small></span>
          </button>
        ))}
      </div>
      <div class="learn-act" role="tabpanel" key={a}>
        <div class="learn-act-head"><b>{info.title}</b><span class="learn-helps">{info.helps}</span></div>
        <ol>{info.steps.map((t) => <li>{t}</li>)}</ol>
        <p class="muted">{info.why}</p>
      </div>
      <p class="learn-note">After your action, use each “On your turn” ability in your Choir, once each. In the Advanced game, your Celestial’s power never uses up your action.</p>
    </div>
  );
}

type TimingKey = 'morning' | 'turn' | 'evening' | 'reaping' | 'always';

const TIMINGS: Record<TimingKey, { title: string; cards: string[]; how: string; tip: string }> = {
  morning: {
    title: 'In the Morning',
    cards: ['host-prophecy'],
    how: 'Works at the start of each Day, before First Fruits, when no one has shown a card yet.',
    tip: 'A choice made before you know anything. Watch the other Choirs before you make it.',
  },
  turn: {
    title: 'On your turn',
    cards: ['host-wisdom', 'host-watchers'],
    how: 'After your action, use each “On your turn” card in your Choir once. They never use up your action.',
    tip: 'Each one is a free extra move every Day, so they are worth more the earlier you have them.',
  },
  evening: {
    title: 'In the Evening',
    cards: ['host-fig-leaves'],
    how: 'Works after every turn, just before the facedown cards on the Altar are turned over.',
    tip: 'You decide knowing every move but not every card. Read the Offers you saw go down.',
  },
  reaping: {
    title: 'At the end of the Day',
    cards: ['host-twilight', 'host-uriel'],
    how: 'Works in the Evening, after every Choir has scored. Most pay Glory on a condition; some store it on the card for later.',
    tip: 'These pay every Evening, on top of your Choir’s scoring. Over 7 Days they add up.',
  },
  always: {
    title: 'Always on',
    cards: ['host-cherubim', 'host-snare'],
    how: 'A card with no label works all the time. One that starts with “When…” works whenever that happens, even on someone else’s turn.',
    tip: 'Nothing to remember to use. Some protect you, some quietly pay you.',
  },
};

/** The four timing labels, and abilities that are always on, each with real cards. */
function Timings(p: TryProps) {
  const [t, setT] = useState<TimingKey>('turn');
  const info = TIMINGS[t];
  return (
    <div class="learn-demo panel learn-timings">
      <div class="learn-chips" role="tablist" aria-label="When abilities work">
        {(Object.keys(TIMINGS) as TimingKey[]).map((k) => (
          <button role="tab" aria-selected={t === k} class={`chip-opt${t === k ? ' on' : ''}`} onClick={() => { setT(k); p.onTry(); }}>{TIMINGS[k].title}</button>
        ))}
      </div>
      <div class="learn-timing" role="tabpanel" key={t}>
        <div class="learn-cards">{info.cards.map((id) => <Card id={id} w="var(--cw-read)" />)}</div>
        <div>
          <p>{info.how}</p>
          <p class="muted">{info.tip}</p>
        </div>
      </div>
      <p class="learn-note"><b>Spent cards</b>, like Free Will and Michael, end with “then discard this card”: they work once. Save them for the Day they decide.</p>
    </div>
  );
}

// ---------------------------------------------------------------- pictures for the other steps

const Fan = (p: { ids: string[] }) => <div class="learn-fan">{p.ids.map((id) => <Card id={id} w="var(--cw-fan)" />)}</div>;

/** End-of-game Glory: Choir during the game, tokens at the end. Ada 16 + 20, Ben 20 + 14, Cy 11 + 20. */
const GLORY: [string, number, number][] = [['Ada', 16, 20], ['Ben', 20, 14], ['Cy', 11, 20]];

function GloryRace() {
  return (
    <div class="learn-demo panel learn-race">
      {GLORY.map(([name, choir, toks], n) => (
        <div class="lr-row" style={{ '--seat': `var(--seat-${n})` } as any}>
          <Seat n={n} name={name} />
          <div class="lr-bar" aria-hidden="true"><i style={{ width: `${(choir / 40) * 100}%` }} /><i class="tok" style={{ width: `${(toks / 40) * 100}%` }} /></div>
          <b class="num">{choir + toks}</b>
        </div>
      ))}
      <div class="lr-key"><span><i /> Glory from the Choir, during the game</span><span><i class="tok" /> Tokens, at the end</span></div>
      <p class="learn-note">Ben led all game. Ada’s tokens win it.</p>
    </div>
  );
}

function YourPlace() {
  return (
    <div class="mine learn-you">
      <div class="mine-me">
        <div class="mine-name" style={{ '--seat': 'var(--seat-0)' } as any}><span class="pp-dot" />You</div>
        <div class="mine-glory"><b class="num">0</b><small>Glory</small></div>
        <span class="tokchip mine">
          <span class="tok-label">Your tokens, only you</span>
          <span class="tok-row">{(['light', 'light', 'light', 'light', 'dark', 'dark'] as Side[]).map((s) => <Token side={s} />)}</span>
        </span>
      </div>
      <div class="mine-zone choir">
        <div class="zone-label">Your Choir</div>
        <div class="zone-row">
          <Card id="host-michael" w="var(--cw-me)" compact />
          <Card id="host-gabriel" w="var(--cw-me)" compact />
          <div class="slot" style={{ '--w': 'var(--cw-me)' } as any} />
          <div class="slot" style={{ '--w': 'var(--cw-me)' } as any} />
        </div>
      </div>
      <div class="mine-zone hand">
        <div class="zone-label">Your hand</div>
        <div class="zone-row">
          <Card id="host-wisdom" w="var(--cw-me)" compact />
          <Card id="host-serpent" w="var(--cw-me)" compact />
          <Card id="host-covenant" w="var(--cw-me)" compact />
        </div>
      </div>
    </div>
  );
}

const SIDE_CARDS = ['host-michael', 'host-hymn', 'host-moloch'];

function Sides() {
  return (
    <div class="learn-cards learn-sides">
      {SIDE_CARDS.map((id) => {
        const s = sideOf(id) as Side;
        return (
          <figure>
            <Card id={id} w="var(--cw-read)" />
            <figcaption class={s}><SideMark side={s} />{SIDE[s]} +{HOST[id]?.value}</figcaption>
          </figure>
        );
      })}
    </div>
  );
}

const FIRST_FRUITS = ['host-wisdom', 'host-serpent', 'host-leviathan'];

function Morning() {
  const { light, dark } = weigh(FIRST_FRUITS);
  return (
    <div class="learn-demo">
      <Altar sub={`${FIRST_FRUITS.length} face up`} light={light} dark={dark} n={FIRST_FRUITS.length}>
        {FIRST_FRUITS.map((id) => <Card id={id} w="var(--cw-altar-fit, var(--cw-altar))" compact />)}
      </Altar>
      <p class="learn-note">The Altar after First Fruits in a 3-player game: one card from each player, and no one knows whose is whose.</p>
    </div>
  );
}

/** The rulebook's Reaping example: Light wins; Ada and Ben Offered, Cy built instead. */
function Reaping() {
  const rows: [number, string, number, number, string, number][] = [
    [0, 'Ada', 2, 1, 'Yes', 4],
    [1, 'Ben', 0, 3, 'Yes', 0],
    [2, 'Cy', 3, 0, 'No, she Exalted', 0],
  ];
  return (
    <div class="learn-demo panel learn-reaping">
      <Verdict light={3} dark={1} />
      <table class="result-table">
        <thead><tr><th>Player</th><th>Choir</th><th>Offered today</th><th class="r">Glory</th></tr></thead>
        <tbody>
          {rows.map(([n, name, l, d, offered, g]) => (
            <tr><td><Seat n={n} name={name} /></td><td><ChoirChip light={l} dark={d} /></td><td>{offered}</td><td class="r num"><b>{g ? `+${g}` : '0'}</b></td></tr>
          ))}
        </tbody>
      </table>
      <p class="learn-note">Ada’s two Light cards score 2 each. Ben’s Choir is all Dark, but he may hold mostly Light tokens, and Light just won a Day. Cy’s Choir is all Light, but she did not Offer: no harvest.</p>
    </div>
  );
}

const FINAL_TIDE: Dir[] = ['light', 'dark', 'light', 'neutral', 'light', 'dark', 'light'];

function TheEnd() {
  return (
    <div class="learn-demo panel learn-end">
      <div class="learn-zone">
        <div class="zone-label">The Tide track after Day 7</div>
        <div class="tides learn-tides static">{FINAL_TIDE.map((d) => <span class={`tide-pip ${d}`}><SideMark side={d} /></span>)}</div>
        <p class="learn-note">Light won 4 Days, Dark won 2, and one was Neutral.</p>
      </div>
      <div class="learn-zone">
        <div class="zone-label"><Seat n={0} name="Ada’s tokens" /></div>
        <div class="tok-row">{(['light', 'light', 'light', 'light', 'dark', 'dark'] as Side[]).map((s) => <Token side={s} />)}</div>
      </div>
      <div class="learn-sum num">
        <b>20</b>
        <span><span class="t-light">4 Light × 4 Days</span> + <span class="t-dark">2 Dark × 2 Days</span>, added to the Glory her Choir earned.</span>
      </div>
      <p class="learn-note">Ben led all game with a big Dark Choir, but Light won more Days and most of Ada’s tokens are Light. Ada wins, 36 to 34.</p>
    </div>
  );
}

const BAR_ACTIONS: [ActionKey, string][] = [
  ['offer', 'play a card or a token facedown onto the Altar'],
  ['gather', 'take a card from the Altar into your Choir'],
  ['exalt', 'play a card from your hand into your Choir'],
];

/** A picture of the table's decision bar, then where to read more. */
function Ready() {
  return (
    <div class="learn-demo learn-ready">
      <figure>
        <div class="prompt learn-prompt" aria-hidden="true">
          <div class="prompt-top"><span class="prompt-text">Choose your action.</span><span class="countdown">1:29</span></div>
          <div class="prompt-opts">
            {BAR_ACTIONS.map(([k, what]) => (
              <div class="action-btn"><ActionIcon action={k} /><span><b>{ACTIONS[k].title}</b><small>{what}</small></span></div>
            ))}
          </div>
        </div>
        <figcaption class="learn-note">The bar at the bottom of the table. When the choice is yours, it turns gold and the clock runs.</figcaption>
      </figure>
      <div class="learn-ready-links">
        <Link href="/rules" class="btn">Full rules</Link>
        <Link href="/cards" class="btn">All cards</Link>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- the steps

export interface Step {
  title: string;
  /** Where the step sits in the game, shown under the step count. */
  part: string;
  body: ComponentChildren;
  side: (t: TryProps) => ComponentChildren;
  /** What to try on this step; until you do, it is the one thing asked of you. */
  ask?: string;
}

const STEPS: Step[] = [
  {
    title: 'The Divide in 5 minutes',
    part: 'The idea',
    body: (
      <>
        <p>The Divide is a card game for 3 or 4 players. Each Day, everyone adds cards to one shared <b>Altar</b>, most of them facedown, and the heavier side, <b>Light</b> or <b>Dark</b>, wins the Day.</p>
        <p>You hold a secret mix of Light and Dark <b>tokens</b>, and so does everyone else, so you never quite know who is on your side. Every card you play is a choice between helping yourself and helping a side.</p>
        <p class="muted">Use Next, or the arrow keys.</p>
      </>
    ),
    side: () => <Fan ids={['host-michael', 'host-leviathan', 'host-wisdom']} />,
  },
  {
    title: 'The goal: the most Glory',
    part: 'The idea',
    body: (
      <>
        <p><b>Glory</b> is your score. Your <b>Choir</b>, the cards face up in front of you, earns it during the game. Your secret <b>tokens</b> earn it all at once at the end.</p>
        <p>Every game lasts <b>7 Days</b>. On the seventh, <b>Judgment Day</b>, everyone chooses their action in secret before anyone acts. Then the tokens are revealed, and <b>the most Glory wins</b>.</p>
      </>
    ),
    side: () => <GloryRace />,
  },
  {
    title: 'What you have',
    part: 'What you hold',
    body: (
      <ul class="learn-list">
        <li><b>A Choir</b> of up to 4 cards, face up in front of you. You start with 2, dealt at random. Their abilities are yours to use.</li>
        <li><b>A hand</b> of 3 cards only you can see. You draw back up to 3 every Evening.</li>
        <li><b>Six secret tokens</b>, some Light and some Dark, dealt from a shuffled pile. Everyone sees how many you hold, never which.</li>
        <li class="muted">In the <b>Advanced game</b>, everyone also has a <b>Celestial</b> (a public power), and an <b>Event</b> adds a new rule each Day.</li>
      </ul>
    ),
    side: () => <YourPlace />,
  },
  {
    title: 'Light and Dark',
    part: 'What you hold',
    body: (
      <>
        <p>Every card is <b>Light</b> or <b>Dark</b>, worth +1 to its side. Hymn and Lamentation are worth +2.</p>
        <p>On the <b>Altar</b>, a card pushes the Day toward its side. In your <b>Choir</b>, it scores on the Days its side wins, and its ability is yours to use.</p>
        <p class="muted">Hover over any card, or press and hold on a phone, to read it full size.</p>
      </>
    ),
    side: () => <Sides />,
  },
  {
    title: 'Your Choir scores',
    part: 'What you hold',
    body: (
      <>
        <p>Each Evening, <b>every card in your Choir of the winning color scores 2 Glory</b>, on any Day you Offered (more on that at Noon). Nothing is ever lost.</p>
        <p>Everyone can see your Choir, so everyone can see what each side’s win is worth to you. That is a clue to your side, not a proof.</p>
      </>
    ),
    side: (t) => <ChoirDemo {...t} />,
    ask: 'Tap a card to add it to your Choir, or a Choir card to take it out.',
  },
  {
    title: 'Your secret tokens',
    part: 'What you hold',
    body: (
      <>
        <p>Every Day is marked on the <b>Tide track</b> for the side that won it. At the end, <b>each of your tokens scores 1 Glory for every Day its color won</b>.</p>
        <p>Mixes are uneven and secret. A Light Day pays every Light token at the table, yours and your rivals’. Winning a Day helps whoever holds that color, whether or not they helped win it.</p>
      </>
    ),
    side: (t) => <TokenDemo {...t} />,
    ask: 'Tap a token to flip it, or a Day to change who won it.',
  },
  {
    title: 'Morning: the Day begins',
    part: 'A Day',
    body: (
      <>
        <p>Every Day has three parts. In the <b>Morning</b> the first cards reach the Altar, at <b>Noon</b> everyone takes one turn, and in the <b>Evening</b> the Altar is revealed and the heavier side wins the Day.</p>
        <ol class="learn-list">
          <li><b>Predictions:</b> abilities marked “In the Morning” are used now. <span class="muted">(In the Advanced game, the Day’s Event is revealed first.)</span></li>
          <li><b>First Fruits:</b> everyone secretly gives one card from their hand. They are shuffled and turned face up onto the Altar, so no one knows whose is whose. Then everyone draws one.</li>
        </ol>
      </>
    ),
    side: () => <Morning />,
  },
  {
    title: 'Noon: one action each',
    part: 'A Day',
    body: (
      <>
        <p>In turn order, each player takes <b>one turn</b> and picks <b>one of three actions</b>:</p>
        <ul class="learn-list">
          <li><b>Offer</b> a card from your hand, or one of your tokens, facedown onto the Altar: it helps a side.</li>
          <li><b>Gather</b> a card from the Altar into your Choir, or a token into your secret tokens: it helps you.</li>
          <li><b>Exalt</b> a card from your hand into your Choir: it helps you.</li>
        </ul>
        <p class="muted">An Offer helps everyone who holds that side, and your Choir scores tonight only if you Offered today: <b>no offering, no harvest</b>. Building helps only you. Most turns come down to choosing between the two.</p>
      </>
    ),
    side: (t) => <Actions {...t} />,
    ask: 'Tap an action to see what it does.',
  },
  {
    title: 'Evening: who wins the Day',
    part: 'A Day',
    body: (
      <>
        <p>When everyone has had a turn, abilities marked “In the Evening” are used. Then the facedown Offers are shuffled and turned face up, so the table sees what was given but not by whom.</p>
        <p>Add up the Light and the Dark (a token counts 2). The heavier side <b>wins the Day</b>: mark it on the Tide track. A tie, or an empty Altar, is Neutral, and no one wins the Day.</p>
      </>
    ),
    side: (t) => <AltarDemo {...t} />,
    ask: 'Tap a card on the Altar to Gather it, and watch who wins the Day.',
  },
  {
    title: 'The Reaping',
    part: 'A Day',
    body: (
      <>
        <p>Every Choir card of the winning color scores <b>2 Glory</b>, <b>if its owner Offered today</b>: no offering, no harvest. On a Neutral Day, no Choir scores. Then abilities marked “At the end of the Day” are used.</p>
        <p>Any tokens left on the Altar are handed out, one at a time, to whoever holds the fewest. The Altar is cleared, everyone draws back up to 3, the first player passes left, and a new Day begins.</p>
        <p class="muted">An Offered token is gone from you, and may end up with a rival.</p>
      </>
    ),
    side: () => <Reaping />,
  },
  {
    title: 'Building your Choir',
    part: 'The whole game',
    body: (
      <>
        <p>Your Choir is your side, and it is also your engine. Its cards’ abilities are yours to use.</p>
        <ul class="learn-list">
          <li><b>Grow it</b> with a Gather from the Altar or an Exalt from your hand. It holds 4 cards; when it is full, discard one of yours to make room.</li>
          <li><b>Every card does two jobs.</b> Its color scores on the Days that color wins; its ability earns you Glory or gets in someone’s way.</li>
          <li><b>Mix or commit.</b> A Choir of one color scores big on its Days and nothing on the others; a mixed Choir scores a little every Day, and tells the table less.</li>
        </ul>
        <p class="muted">A card scores every Day it is in your Choir, so cards added early earn the most. But your Choir scores only on Days you Offer, so you cannot build every turn.</p>
      </>
    ),
    side: (t) => <Timings {...t} />,
    ask: 'Every ability starts with when it works. Tap a label to see cards that use it.',
  },
  {
    title: 'Judgment Day, and the end',
    part: 'The whole game',
    body: (
      <>
        <p><b>Day 7 is Judgment Day.</b> After First Fruits, everyone chooses their whole action in secret: which action, and exactly which card or token. Then the turns go in order and each player carries out their choice. If it can no longer be done, because someone took that card first, that player does nothing.</p>
        <p>After the last Evening, everyone <b>reveals their tokens</b>. Each scores 1 Glory for every Day its color won. Then <b>the most Glory wins</b>; a tie is shared.</p>
      </>
    ),
    side: () => <TheEnd />,
  },
  {
    title: 'Playing well',
    part: 'The whole game',
    body: (
      <ul class="learn-list">
        <li><b>No offering, no harvest.</b> A Day you build instead of Offering, your Choir earns nothing. Choose those Days when your Choir’s color looks likely to lose anyway.</li>
        <li><b>A token is your strongest push and your dearest.</b> Offered, it counts 2, but it is gone, and it may end up with a rival. Spend one when a Day truly hangs on it.</li>
        <li><b>Read the table.</b> Choirs are public, Offers are anonymous, and a Choir full of Light cards may hide mostly Dark tokens.</li>
        <li><b>Make deals.</b> The Tide track gives everyone the same numbers to argue over. Promises are never binding, so trust carefully.</li>
      </ul>
    ),
    side: () => <Fan ids={['host-mirage', 'host-covenant', 'host-snare']} />,
  },
  {
    title: 'Playing on this site',
    part: 'The whole game',
    body: (
      <ul class="learn-list">
        <li><b>The bar at the bottom of the table</b> always says what you are being asked. The cards you can choose are ringed in gold: click one, then confirm. A double-click chooses at once.</li>
        <li><b>Hover, or press and hold,</b> any card to read it.</li>
        <li><b>Each choice has a timer.</b> If it runs out, a computer player makes that one choice for you.</li>
        <li><b>The log</b> at the right (on a phone, behind Log &amp; chat) shows everything you are allowed to see, including what only you saw.</li>
        <li><b>Empty seats</b> can be filled with computer players.</li>
      </ul>
    ),
    side: () => <Ready />,
  },
];

/** The classic game's lessons. */
export const Learn = () => <Lessons steps={STEPS} />;

/** Lessons, one step at a time. */
export function Lessons({ steps: STEPS }: { steps: Step[] }) {
  const fromHash = () => Math.min(STEPS.length - 1, Math.max(0, Number(location.hash.replace('#', '')) - 1 || 0));
  const [i, setI] = useState(fromHash);
  const [tried, setTried] = useState<Record<number, boolean>>({});
  const go = (n: number) => {
    const next = Math.min(STEPS.length - 1, Math.max(0, n));
    if (next === i) return;
    setI(next);
    history.replaceState(null, '', `#${next + 1}`);
    // On a phone the step is taller than the screen: start the new one at its top.
    const top = document.querySelector('.learn')?.getBoundingClientRect().top ?? 0;
    if (top < 0) window.scrollBy({ top: top - 12 });
  };
  // A link to another step (such as /learn#5) while already on this page changes only the hash.
  useEffect(() => {
    const onHash = () => setI(fromHash());
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.closest?.('input, textarea, select, [role="tab"]')) return;
      if (e.key === 'ArrowRight') go(i + 1);
      if (e.key === 'ArrowLeft') go(i - 1);
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [i]);
  const s = STEPS[i];
  const last = i === STEPS.length - 1;
  // One gold at a time: while a step asks you to try something, that is the thing to do; Next turns gold once you have.
  const asking = !!s.ask && !tried[i];
  const onTry = () => setTried((t) => (t[i] ? t : { ...t, [i]: true }));
  return (
    <Site wide>
      <div class="learn">
        <header class="learn-head">
          <div class="learn-where">
            <h1>Learn to play</h1>
            <span class="num">Step {i + 1} of {STEPS.length} · {s.part}</span>
          </div>
          <nav class="learn-steps" aria-label="Steps">
            {STEPS.map((st, k) => (
              <button
                class={`learn-pip${k === i ? ' on' : k < i ? ' done' : ''}${k > 0 && STEPS[k - 1].part !== st.part ? ' part' : ''}`}
                aria-label={`Step ${k + 1}: ${st.title}`}
                aria-current={k === i ? 'step' : undefined}
                data-tip={st.title}
                onClick={() => go(k)}
              >
                <span class="num">{k + 1}</span>
              </button>
            ))}
          </nav>
        </header>
        <section class="learn-step" key={i} aria-labelledby="learn-title">
          <div class="learn-text">
            <h2 id="learn-title">{s.title}</h2>
            <div class="learn-body">{s.body}</div>
          </div>
          <div class="learn-side">{s.side({ onTry })}</div>
        </section>
        <div class={`learn-bar${asking ? ' asking' : ''}`}>
          <p class="learn-ask" aria-live="polite">
            {asking ? s.ask : last ? 'You are ready. Start a table and send the link to your friends.' : <><span class="muted">Next:</span> {STEPS[i + 1].title}</>}
          </p>
          <div class="learn-nav">
            <button class="btn quiet" disabled={i === 0} onClick={() => go(i - 1)}>Back</button>
            {last
              ? <Link href="/" class="btn primary">Start a table</Link>
              : <button class={`btn${asking ? '' : ' primary'}`} onClick={() => go(i + 1)}>Next</button>}
          </div>
        </div>
      </div>
    </Site>
  );
}
