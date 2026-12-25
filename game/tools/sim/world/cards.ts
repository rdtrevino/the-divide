// Other abilities for the eight one-copy cards, tried in design/plain-card-abilities.md. The switches are in sim.ts; the built texts are in the engine.
import { A, AB, AMT, BASE_AB, FIRST_NEW, NAME, type Ab } from './sim';

export const TEXTS: Partial<Record<Ab, string>> = {
  lock: 'When you Offer a card, no one else may Gather it.',
  reveal: 'When you Offer, turn a facedown Altar card face up.',
  charity: 'When another player Gathers a card you Offered, gain 1 Glory.',
  peek: "When you Offer, look at a random card in another player's hand.",
  guard: 'On a dark Day, take the card your Choir loses into your hand.',
  envyGlory: 'If the world falls, worth 1 more for each player with more Glory than you.',
  fifth: 'Your Choir can hold 5 cards.',
  passSin: "On a dark Day, put the card your Choir loses into another player's hand.",
  burn: 'When you Offer a card from your Choir, gain 1 more Glory.',
  covetUp: 'When you Gather a face-up card, gain 1 Glory.',
  envyGather: 'When you Gather, if another player has more Glory than you, gain 1 Glory.',
  hubrisGlory: 'If the world falls, worth 1 more for each player with less Glory than you.',
};

/** Named decks: what differs from the engine's deck (`ability:amount` when it pays or costs more than 1). `plain`: the eight as they were before 2026-12-25. */
export const SETS: Record<string, string> = {
  built: '',
  plain: 'Mercy:,Sanctuary:,Gabriel:,Michael:,Envy:,Hubris:,Azazel:,Moloch:',
  draft: 'Gabriel:reveal,Envy:covetUp',
  runnersUp: 'Mercy:charity,Sanctuary:lock,Gabriel:peek,Michael:guard,Envy:envyGather,Hubris:fifth,Azazel:passSin,Moloch:burn',
};
export function applyDeck(name: string) {
  AB.set(BASE_AB);
  AMT.fill(1);
  for (const x of (SETS[name] ?? name).split(',').filter(Boolean)) {
    const [card, ab, amount] = x.split(':');
    const u = NAME.indexOf(card);
    if (u < 0 || BASE_AB[u] < FIRST_NEW || !(ab in A)) throw new Error(`Bad deck entry ${x}`);
    AB[u] = A[ab as Ab];
    if (amount) AMT[A[ab as Ab]] = Number(amount);
  }
}
