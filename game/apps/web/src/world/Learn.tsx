// Learn to play the shared-world game: short steps with things to try, drawn with the table's own cards.
import { WORLD_DECK, WORLD_RULES } from '@divide/engine';
import { useState } from 'preact/hooks';
import { SideMark } from '../components/Marks';
import { Link } from '../lib/router';
import { Lessons, type Step, type TryProps } from '../pages/Learn';
import { SIDE, WCard, WorldTrack, signedText } from './bits';

const uid = (id: string, strength?: number) => WORLD_DECK.find((c) => c.def.id === id && (strength === undefined || c.strength === strength))!.uid;
const signed = (u: number) => (WORLD_DECK[u].def.color === 'light' ? 1 : -1) * WORLD_DECK[u].strength;
const Row = (p: { cards: number[]; on?: (u: number) => void; off?: number[] }) => (
  <div class="w-row">{p.cards.map((u) => <WCard key={u} uid={p.off?.includes(u) ? null : u} compact onClick={p.on && (() => p.on!(u))} />)}</div>
);
const Demo = (p: { children: any }) => <div class="learn-demo panel wt-learn">{p.children}</div>;

const ACTIONS = {
  offer: ['Offer', 'Put a card from your hand or Choir on the Altar, face up. You gain 1 Glory at once. The next player can take it straight back off.'],
  gather: ['Gather', 'Take any card from the Altar into your hand, where only you see it, or into your Choir. Taking a Light card weakens the Altar.'],
  exalt: ['Exalt', 'Play a card from your hand into your Choir. It costs nothing but your turn.'],
} as const;
function Actions(p: TryProps) {
  const [k, setK] = useState<keyof typeof ACTIONS | null>(null);
  return (
    <Demo>
      <div class="chips">{(Object.keys(ACTIONS) as (keyof typeof ACTIONS)[]).map((a) => <button class={`chip${k === a ? ' on' : ''}`} onClick={() => { setK(a); p.onTry(); }}>{ACTIONS[a][0]}</button>)}</div>
      <p class="learn-note">{k ? ACTIONS[k][1] : 'Three actions. You get two turns a Day, and everyone acts once before anyone acts twice.'}</p>
      <Row cards={[uid('wisdom', 2), uid('snare', 1), uid('michael')]} />
    </Demo>
  );
}

const POOL = [uid('hymn', 2), uid('mercy'), uid('envy'), uid('gabriel'), uid('azazel'), uid('abaddon', 3)];
function Evening(p: TryProps) {
  const [on, setOn] = useState<number[]>([POOL[0], POOL[2], POOL[3]]);
  const total = on.reduce((t, u) => t + signed(u), 0);
  const need = WORLD_RULES.need[2];
  const over = total - need;
  const says = over >= WORLD_RULES.big ? 'The world holds and climbs back a step' : over >= 0 ? 'The world holds' : over <= -WORLD_RULES.big ? 'The world slides two steps' : 'The world slides one step';
  return (
    <Demo>
      <div class="zone-label">Tap cards to put them on the Altar or take them off</div>
      <div class="w-row">{POOL.map((u) => <WCard key={u} uid={u} compact selected={on.includes(u)} onClick={() => { setOn(on.includes(u) ? on.filter((x) => x !== u) : [...on, u]); p.onTry(); }} />)}</div>
      <p class={`learn-verdict ${over >= 0 ? 'light' : 'dark'}`} aria-live="polite"><SideMark side={over >= 0 ? 'light' : 'dark'} />{says}</p>
      <p class="learn-note">The Altar comes to <b>{signedText(total)}</b>. Day 3 needs <b>{need}</b>.</p>
    </Demo>
  );
}

const CHOIR = [uid('michael'), uid('hymn', 1), uid('legion', 2)];
const HAND = [uid('azazel'), uid('mercy'), uid('snare', 1)];
function End(p: TryProps) {
  const [survives, setSurvives] = useState(true);
  const [kept, setKept] = useState(false);
  const hand = kept ? [HAND[0], uid('moloch'), HAND[2]] : HAND;
  const all = [...CHOIR, ...hand];
  const light = all.filter((u) => signed(u) > 0).reduce((t, u) => t + signed(u), 0);
  const dark = -all.filter((u) => signed(u) < 0).reduce((t, u) => t + signed(u), 0);
  const side = light > dark ? 'light' : light < dark ? 'dark' : null;
  const want = survives ? 'light' : 'dark';
  const choir = CHOIR.filter((u) => WORLD_DECK[u].def.color === want).reduce((t, u) => t + WORLD_DECK[u].strength, 0);
  const inHand = hand.filter((u) => WORLD_DECK[u].def.color === want).length;
  return (
    <Demo>
      <div class="chips">
        <button class={`chip${survives ? ' on' : ''}`} onClick={() => { setSurvives(true); p.onTry(); }}>The world survives</button>
        <button class={`chip${survives ? '' : ' on'}`} onClick={() => { setSurvives(false); p.onTry(); }}>The world falls</button>
        <button class={`chip${kept ? ' on' : ''}`} onClick={() => { setKept(!kept); p.onTry(); }}>Hold Moloch, not Mercy</button>
      </div>
      <div class="zone-label">Choir</div><Row cards={CHOIR} />
      <div class="zone-label">Hand</div><Row cards={hand} />
      <p class="learn-note" aria-live="polite">Light <b>{light}</b>, Dark <b>{dark}</b>: you are {side ? <b>{SIDE[side]}</b> : <b>on no side</b>}. {side === want ? <>You can win, with <b>{choir}</b> from your Choir, <b>{inHand}</b> from your hand, and your Glory.</> : <b>You can't win.</b>}</p>
    </Demo>
  );
}

const STEPS: Step[] = [
  {
    title: 'One shared world', part: 'The idea',
    body: <>
      <p>Each Day everyone gives cards to a shared <b>Altar</b>. With enough Light, the world holds. Without it, the world slides toward ruin.</p>
      <p><b>If the world survives 7 Days, a Light player wins. If it falls, a Dark player wins.</b></p>
      <p>Nobody deals you a side. The cards you keep decide it, and you can change your mind.</p>
    </>,
    side: () => <Demo><WorldTrack ruin={2} fall={5} /><p class="learn-note">Five steps and it falls. This world has slid twice.</p><Row cards={[uid('providence', 2), uid('mammon', 2)]} /></Demo>,
  },
  {
    title: 'Cards, hand and Choir', part: 'The idea',
    body: <>
      <p>Every card is <b>Light</b> or <b>Dark</b>, with a strength from 1 to 3. Most have an ability.</p>
      <p>You start with 4 cards in hand and 2 face up in your <b>Choir</b>. Your hand is secret. Your Choir is public, holds up to 4 cards, and is where abilities work.</p>
    </>,
    side: () => <Demo><div class="w-row big"><WCard uid={uid('covenant', 2)} w={190} /><WCard uid={uid('leviathan', 3)} w={190} /></div><p class="learn-note">The number in the corner is the card's strength.</p></Demo>,
  },
  {
    title: 'Morning: a secret gift', part: 'A Day',
    body: <>
      <p>Everyone gives one card facedown, and the gifts are shuffled. No one can tell whose is whose.</p>
      <p>You can give your best Light card, or slip in a Dark one and say you didn't.</p>
    </>,
    side: () => <Demo><Row cards={[1, 2, 3]} off={[1, 2, 3]} /><p class="learn-note">Three gifts, and three players who all say they gave Light.</p></Demo>,
  },
  {
    title: 'Your turn: one action', part: 'A Day',
    body: <><p>The turn goes around the table <b>twice</b>. Each time, take one action: Offer, Gather or Exalt.</p><p>To add a fifth card to your Choir, discard one first.</p></>,
    side: (t) => <Actions {...t} />, ask: 'Tap an action to see what it does.',
  },
  {
    title: 'Evening: does the world hold?', part: 'A Day',
    body: <>
      <p>Reveal the Altar. Add the Light strengths and subtract the Dark. The Light needed grows through the week: 1, 1, 2, 2, 3, 3, 4.</p>
      <p>Enough, and the world <b>holds</b>. Short, and it <b>slides</b> a step. Miss or beat it by 5 and it moves further: two steps down, or one step back up.</p>
    </>,
    side: (t) => <Evening {...t} />, ask: 'Tap the cards and watch the world.',
  },
  {
    title: 'Glory, and the price of a dark Day', part: 'A Day',
    body: <>
      <p>Your Choir leans to whichever color has more strength in it. If the world held and you lean Light, or it slid and you lean Dark, gain <b>1 Glory</b>. A <b>full Choir of 4 gains 2</b>.</p>
      <p>If the world fell, the game ends here. If it only slid, everyone also loses a Choir card. The player on your <b>left</b> picks it, and must take a Dark one if you have one.</p>
      <p class="muted">After Day 7 the game ends. Otherwise draw 2 cards, keep up to 5, and the first player passes left.</p>
    </>,
    side: () => <Demo><div class="zone-label">A full Choir that leans Light</div><Row cards={[uid('michael'), uid('martyr', 2), uid('hymn', 1), uid('snare', 1)]} /><p class="learn-note">Light 6, Dark 1. When the world holds, it earns <b>2 Glory</b>. On a dark Day it earns nothing, and loses the Snare.</p></Demo>,
  },
  {
    title: 'The end: which side are you?', part: 'The end',
    body: <>
      <p>Everyone reveals their hand. Add up the strength of all your Light and all your Dark cards, Choir and hand. The bigger total is your side.</p>
      <p>Only players on the world's side can win. They score Glory, plus the strength of matching Choir cards, plus 1 for each matching hand card, plus abilities. <b>Most points wins.</b> If players tie, the one with more strength on that side wins. If they still tie, they share the win.</p>
      <p class="muted">If no one is on the right side, everyone loses.</p>
    </>,
    side: (t) => <End {...t} />, ask: 'Change how the world ends, or one card in this hand.',
  },
  {
    title: 'Playing well', part: 'The end',
    body: <ul class="learn-list">
      <li><b>Build early.</b> A full, matching Choir earns 2 Glory every Evening.</li>
      <li><b>Offers pay now</b>, and hold the world up if they are Light. But anyone can take the card.</li>
      <li><b>Hide a way out.</b> Dark cards in hand can carry you to the other side at the end.</li>
      <li><b>Watch the track, and talk.</b> Promises aren't binding.</li>
    </ul>,
    side: () => <Demo><Row cards={[uid('tree-of-life', 2), uid('jubilee', 2), uid('legion', 3), uid('beelzebub', 2)]} /><p class="learn-note">These four reward a Choir that commits. <Link href="/cards">See every card</Link>.</p></Demo>,
  },
  {
    title: 'Playing on this site', part: 'The end',
    body: <ul class="learn-list">
      <li><b>Tap a card</b> to read it. If you can use it now, the bar at the bottom shows what you can do with it.</li>
      <li><b>Under your cards</b> you always see your side, and your points if the world survives or falls.</li>
      <li><b>Each choice has a timer.</b> If it runs out, a computer player makes that one choice.</li>
      <li><b>Computer players</b> can fill empty seats. They play sensibly, but they can't talk or bluff.</li>
      <li><b>The classic game</b> is still here: choose it when you set up a table, and <Link href="/learn/classic">learn it here</Link>.</li>
    </ul>,
    side: () => <Demo><WorldTrack ruin={0} fall={5} /><p class="learn-note">These are playtest rules, and they can still change. Tell Robert what felt good and what didn't.</p></Demo>,
  },
];

export const WorldLearn = () => <Lessons steps={STEPS} />;
