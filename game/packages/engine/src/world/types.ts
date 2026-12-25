// State of the shared-world game. Like the main engine, a game is fully described by its config (with the seed)
// and the ordered list of inputs.
import type { Decision, GameConfig, LogEntry, Seat } from '../types';
import type { Color } from './cards';

export const WORLD_RULES = {
  days: 7,
  /** The world falls when it reaches this step. */
  fall: 5,
  /** Light the Altar needs each Evening, Day 1 to Day 7. The same for 3 and 4 players. */
  need: [1, 1, 2, 2, 3, 3, 4],
  /** This far short slides two steps; this far over climbs back one. */
  big: 5,
  hand: 4, choir: 2, choirMax: 4, draw: 2, handMax: 5, laps: 2,
} as const;

export interface WorldAltarCard {
  /** Stable name for this place on the Altar, so a facedown card can be chosen without knowing what it is. */
  key: number;
  uid: number;
  facedown: boolean;
  /** Who Offered it, facedown (Azazel) or not; null for a Morning gift, even one Gabriel turned face up. */
  by: Seat | null;
  /** Players who know a facedown card (Belial, Gabriel, or Azazel's own Offer). */
  seen: Seat[];
}

export interface WorldPlayer {
  seat: Seat;
  name: string;
  isBot: boolean;
  hand: number[];
  choir: number[];
  glory: number;
  /** Today's Morning gift, for its owner's eyes. */
  gift: number | null;
}

export interface WorldDayRecord {
  day: number;
  total: number;
  need: number;
  /** Steps the world moved: 1 or 2 toward ruin, 0 held, -1 climbed back. */
  move: number;
  ruin: number;
}

export interface WorldStanding {
  seat: Seat;
  light: number;
  dark: number;
  side: Color | null;
  eligible: boolean;
  glory: number;
  /** Strength of the matching Choir cards. */
  strength: number;
  /** Markers and end-of-game abilities. */
  bonus: number;
  hand: number;
  total: number;
}

export interface WorldResult {
  survived: boolean;
  winners: Seat[];
  standings: WorldStanding[];
}

export interface WorldState {
  config: GameConfig;
  rng: number;
  day: number;
  phase: 'morning' | 'turns' | 'evening' | 'ended';
  lap: number;
  players: WorldPlayer[];
  deck: number[];
  discard: number[];
  altar: WorldAltarCard[];
  altarSeq: number;
  ruin: number;
  first: Seat;
  active: Seat | null;
  /** Markers on Providence and Mammon, by card. */
  markers: Record<number, number>;
  /** Cards whose ability has worked today. */
  used: number[];
  days: WorldDayRecord[];
  /** The Altar as it was revealed each Evening, for the last Day's panel. */
  lastAltar: { uid: number; by: Seat | null }[];
  heldLast: boolean;
  log: LogEntry[];
  seq: number;
  decisionSeq: number;
  result: WorldResult | null;
}

export type WorldGen<T> = Generator<Decision[], T, string[][]>;
