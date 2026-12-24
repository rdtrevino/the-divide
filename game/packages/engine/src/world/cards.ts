// The cards of the shared-world game (playtest rules, December 2026): 20 abilities, three copies each, and 8 plain cards.
// Strengths and texts are the ones measured in design/shared-world.md. Art is reused from the printed deck.

export type Color = 'light' | 'dark';
export type Ability =
  | 'providence' | 'covenant' | 'martyr' | 'wisdom' | 'knowledge' | 'seraphim' | 'hymn' | 'jubilee' | 'cherubim' | 'tree-of-life'
  | 'mammon' | 'scapegoat' | 'leviathan' | 'belial' | 'lilith' | 'snare' | 'legion' | 'abaddon' | 'temptation' | 'beelzebub';

export interface WorldDef {
  id: string;
  name: string;
  color: Color;
  /** Rules text, or empty for a plain card. */
  text: string;
  ability: Ability | null;
  /** The strength of each copy in the deck. */
  copies: number[];
}

const def = (color: Color, id: Ability, name: string, copies: number[], text: string): WorldDef => ({ id, name, color, text, ability: id, copies });
const plain = (color: Color, id: string, name: string, strength: number): WorldDef => ({ id, name, color, text: '', ability: null, copies: [strength] });

export const WORLD_DEFS: WorldDef[] = [
  def('light', 'providence', 'Providence', [1, 1, 2], 'Each Evening the world holds, put a marker on this card, up to 3. If the world survives, each marker is worth 1.'),
  def('light', 'covenant', 'Covenant', [1, 2, 3], 'Each Evening your Choir matches the Day, gain 1 more Glory.'),
  def('light', 'martyr', 'Martyr', [1, 2, 3], 'When another card leaves your Choir, draw a card.'),
  def('light', 'wisdom', 'Wisdom', [1, 2, 3], 'When you Offer, draw a card.'),
  def('light', 'knowledge', 'Knowledge', [1, 2, 3], 'If the world survives, each Light card in your hand is worth 1 more.'),
  def('light', 'seraphim', 'Seraphim', [1, 2, 3], 'When you Exalt a Light card, draw a card.'),
  def('light', 'hymn', 'Hymn', [1, 2, 3], 'Each Evening, adds 1 Light to the Altar.'),
  def('light', 'jubilee', 'Jubilee', [1, 2, 3], 'If the world survives and held on Day 7, each Light card in your Choir is worth 1 more, including this one.'),
  def('light', 'cherubim', 'Cherubim', [1, 2, 3], 'On a dark Day, you choose which card your Choir loses (still a Dark card if you have one).'),
  def('light', 'tree-of-life', 'Tree of Life', [1, 1, 2], 'If the world survives, worth 1 more for each other Light card in your Choir.'),
  def('dark', 'mammon', 'Mammon', [1, 1, 2], 'Each Evening the world slides, put a marker on this card, up to 3. If the world falls, each marker is worth 1.'),
  def('dark', 'scapegoat', 'Scapegoat', [1, 2, 3], 'When you lose this card on a dark Day, choose a card another player loses too (a Dark one if they have one).'),
  def('dark', 'leviathan', 'Leviathan', [1, 2, 3], 'When the world slides, draw 2 cards.'),
  def('dark', 'belial', 'Belial', [1, 2, 3], 'When you Offer, look at a facedown Altar card. You may swap it with a card from your hand.'),
  def('dark', 'lilith', 'Lilith', [1, 2, 3], "When a card is discarded from another player's Choir, take it into your hand."),
  def('dark', 'snare', 'Snare', [1, 2, 3], 'When another player Gathers, draw a card.'),
  def('dark', 'legion', 'Legion', [1, 2, 3], 'If the world falls, worth 1 more for each other Dark card in your Choir.'),
  def('dark', 'abaddon', 'Abaddon', [1, 2, 3], 'Each Evening, adds 1 Dark to the Altar.'),
  def('dark', 'temptation', 'Temptation', [1, 2, 3], "When you Gather, you may take a strength 1 card from another player's Choir into yours instead. Then discard Temptation."),
  def('dark', 'beelzebub', 'Beelzebub', [1, 1, 2], 'On a dark Day, gain 1 Glory for each Light card other players lose from their Choirs.'),
  plain('light', 'mercy', 'Mercy', 2), plain('light', 'sanctuary', 'Sanctuary', 2), plain('light', 'gabriel', 'Gabriel', 3), plain('light', 'michael', 'Michael', 3),
  plain('dark', 'envy', 'Envy', 2), plain('dark', 'hubris', 'Hubris', 2), plain('dark', 'azazel', 'Azazel', 3), plain('dark', 'moloch', 'Moloch', 3),
];

/** One physical card. Its number (`uid`) is its place in WORLD_DECK. */
export interface WorldCard { uid: number; def: WorldDef; strength: number }

export const WORLD_DECK: WorldCard[] = WORLD_DEFS.flatMap((d) => d.copies.map((strength) => ({ def: d, strength }))).map((c, uid) => ({ uid, ...c }));
/** The most markers Providence and Mammon hold. */
export const MARKER_CAP = 3;
