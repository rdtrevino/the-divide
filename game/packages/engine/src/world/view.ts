// What one player may see of a shared-world game. The server sends only this, never the raw state.
import type { Decision, LogEntry, Seat } from '../types';
import type { Color } from './cards';
import { choirLean, needOf, scoreFor } from './rules';
import { WORLD_RULES, type WorldDayRecord, type WorldResult, type WorldStanding, type WorldState } from './types';

export interface WorldPlayerView {
  seat: Seat;
  name: string;
  isBot: boolean;
  glory: number;
  handCount: number;
  /** Your own hand; everyone's once the game is over. */
  hand: number[] | null;
  choir: number[];
  /** The side their Choir leans to, by strength. */
  lean: Color | null;
}

export interface WorldView {
  you: Seat | null;
  day: number;
  days: number;
  phase: WorldState['phase'];
  lap: number;
  need: number;
  needs: readonly number[];
  ruin: number;
  fall: number;
  first: Seat;
  active: Seat | null;
  players: WorldPlayerView[];
  /** `uid` is null for a facedown card you have not seen. */
  altar: { key: number; uid: number | null; facedown: boolean; by: Seat | null }[];
  markers: Record<number, number>;
  record: WorldDayRecord[];
  lastAltar: { uid: number; by: Seat | null }[];
  deckCount: number;
  discard: number[];
  /** Your Morning gift today. */
  gift: number | null;
  /** What you would score if the world ended now, surviving or fallen. */
  outlook: { survives: WorldStanding; falls: WorldStanding } | null;
  log: LogEntry[];
  decisions: Decision[];
  result: WorldResult | null;
}

export function worldViewFor(s: WorldState, seat: Seat | null, pending: Decision[] = []): WorldView {
  const ended = s.phase === 'ended';
  return {
    you: seat, day: s.day, days: WORLD_RULES.days, phase: s.phase, lap: Math.min(s.lap, WORLD_RULES.laps), need: needOf(s.day), needs: WORLD_RULES.need,
    ruin: s.ruin, fall: WORLD_RULES.fall, first: s.first, active: s.active,
    players: s.players.map((p) => ({
      seat: p.seat, name: p.name, isBot: p.isBot, glory: p.glory, handCount: p.hand.length,
      hand: p.seat === seat || ended ? [...p.hand] : null, choir: [...p.choir], lean: choirLean(s, p.seat),
    })),
    altar: s.altar.map((a) => ({ key: a.key, uid: !a.facedown || (seat !== null && a.seen.includes(seat)) ? a.uid : null, facedown: a.facedown, by: a.by })),
    markers: { ...s.markers }, record: [...s.days], lastAltar: [...s.lastAltar], deckCount: s.deck.length, discard: [...s.discard],
    gift: seat === null ? null : s.players[seat].gift,
    // Before the last Day is decided, Jubilee is shown as if that Day holds.
    outlook: seat === null ? null : { survives: scoreFor(s, seat, true, ended ? s.heldLast : true), falls: scoreFor(s, seat, false) },
    log: s.log.filter((e) => e.visibility === 'public' || (seat !== null && e.visibility.includes(seat))),
    decisions: seat === null ? [] : pending.filter((d) => d.seat === seat),
    result: s.result,
  };
}
