// Candidate abilities for the eight plain cards, with the text a player would read. The switches are in sim.ts.
import { A, AB, AMT, BASE_AB, NAME, type Ab } from './sim';

export const TEXTS: Partial<Record<Ab, string>> = {
  spare: 'On a dark Day, you may let the player on your right lose nothing. If you do, gain 1 Glory.',
  lock: 'When you Offer a card, no one else may Gather it.',
  reveal: 'When you Offer, turn a facedown Altar card face up.',
  herald: 'When you Offer, look at a facedown Altar card, and you may turn it face up.',
  slayDark: 'When you Gather a Dark card, you may discard it and gain 1 Glory.',
  covet: 'When you Gather a card another player Offered, gain 1 Glory.',
  defy: 'On a dark Day, you may pay 1 Glory to lose no card.',
  hide: 'When you Offer from your hand, you may Offer facedown.',
  slayLight: 'When you Gather a Light card, you may discard it and gain 1 Glory.',
  charity: 'When another player Gathers a card you Offered, gain 1 Glory.',
  pure: 'On a dark Day, if your Choir is all Light, it loses nothing.',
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

/** Named decks: which plain card has which ability (`ability:amount` when it pays or costs more than 1). */
export const SETS: Record<string, string> = {
  today: '',
  first: 'Mercy:spare,Sanctuary:pure,Gabriel:reveal,Michael:slayDark,Envy:covetUp,Hubris:defy,Azazel:hide,Moloch:slayLight',
  third: 'Mercy:spare,Sanctuary:pure,Gabriel:herald,Michael:slayDark,Envy:covet,Hubris:defy,Azazel:hide,Moloch:slayLight',
  second: 'Mercy:charity,Sanctuary:lock,Gabriel:peek,Michael:guard,Envy:envyGather,Hubris:fifth,Azazel:passSin,Moloch:burn',
};
export function applyDeck(name: string) {
  AB.set(BASE_AB);
  AMT.fill(1);
  for (const x of (SETS[name] ?? name).split(',').filter(Boolean)) {
    const [card, ab, amount] = x.split(':');
    const u = NAME.indexOf(card);
    if (u < 0 || BASE_AB[u] || !(ab in A)) throw new Error(`Bad deck entry ${x}`);
    AB[u] = A[ab as Ab];
    if (amount) AMT[A[ab as Ab]] = Number(amount);
  }
}
