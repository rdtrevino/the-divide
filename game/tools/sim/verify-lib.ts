// Rule-verification assertions for full bot games (both direct engine runs and server replays).
import {
  CELESTIALS,
  CHOIR_LIMIT,
  DAYS,
  E,
  EVENTS,
  Game,
  HOSTS,
  OPEN_SET_ASIDE_EVENTS,
  OPEN_SET_ASIDE_HOSTS,
  RuleError,
  TOKENS_EACH,
  botAnswer,
  daysWon,
  learnedAnswer,
  type Answer,
  type BaseBot,
  type Decision,
  type GameConfig,
  type GameState,
  type Input,
} from '@divide/engine';

export type ModeKey = '3p-basic' | '4p-basic' | '3p-advanced' | '4p-advanced';

export interface ModeSpec {
  key: ModeKey;
  label: string;
  players: 3 | 4;
  advanced: boolean;
}

export const MODES: readonly ModeSpec[] = [
  { key: '3p-basic', label: '3 players basic', players: 3, advanced: false },
  { key: '4p-basic', label: '4 players basic', players: 4, advanced: false },
  { key: '3p-advanced', label: '3 players Advanced', players: 3, advanced: true },
  { key: '4p-advanced', label: '4 players Advanced', players: 4, advanced: true },
];

export interface VerifyFailure {
  mode: ModeKey;
  seed: number;
  step: number;
  day: number;
  phase: string;
  message: string;
  source?: 'engine' | 'server';
  roomCode?: string;
  gameId?: string;
}

export interface VerifyResult {
  mode: ModeKey;
  seed: number;
  ok: boolean;
  steps: number;
  days: number;
  failure?: VerifyFailure;
}

const NAMES = ['Ada', 'Ben', 'Cy', 'Dee'];
const ACTIVE_HOSTS = new Set(HOSTS.filter((h) => !OPEN_SET_ASIDE_HOSTS.includes(h.id)).map((h) => h.id));
const ACTIVE_EVENTS = new Set(EVENTS.filter((e) => !OPEN_SET_ASIDE_EVENTS.includes(e.id)).map((e) => e.id));
const CELESTIAL_IDS = new Set(CELESTIALS.map((c) => c.id));
const BOT_FN: Record<BaseBot, (s: GameState, d: Decision) => Answer> = {
  heuristic: botAnswer,
  learned: learnedAnswer,
};

export function seedFor(baseSeed: number, modeIndex: number, gameIndex: number): number {
  return baseSeed + modeIndex * 100_000 + gameIndex;
}

export function modeByKey(key: string): ModeSpec | undefined {
  return MODES.find((m) => m.key === key);
}

export function buildConfig(mode: ModeSpec, seed: number): GameConfig {
  return {
    seed,
    mode: 'open',
    players: NAMES.slice(0, mode.players).map((name) => ({ name, isBot: true })),
    ...(mode.advanced ? { advanced: true } : {}),
  };
}

export function formatFailure(f: VerifyFailure): string {
  if (f.source === 'server') {
    const id = f.gameId ? ` gameId=${f.gameId}` : '';
    return `[FAIL] server room=${f.roomCode ?? '?'}${id} mode=${f.mode} step=${f.step} day=${f.day} phase=${f.phase}: ${f.message}`;
  }
  return `[FAIL] mode=${f.mode} seed=${f.seed} step=${f.step} day=${f.day} phase=${f.phase}: ${f.message} (replay: npm run verify:bots -- --replay ${f.mode}:${f.seed})`;
}

/** Verify the engine rejects illegal answers with RuleError without accepting or mutating inputs. */
export function probeIllegalMoves(g: Game, d: Decision, legalChoice: Answer): string | null {
  const n = g.state.players.length;
  const before = g.inputs.length;
  const probes: { label: string; seat: number; id: number; choice: Answer }[] = [
    { label: 'invalid option id', seat: d.seat, id: d.id, choice: ['__illegal_option__'] },
    { label: 'wrong seat', seat: (d.seat + 1) % n, id: d.id, choice: legalChoice },
    { label: 'unknown decision id', seat: d.seat, id: -1, choice: legalChoice },
  ];
  if (d.min > 0) probes.push({ label: 'empty choice when min > 0', seat: d.seat, id: d.id, choice: [] });
  if (d.options.length > 0) {
    probes.push({ label: 'duplicate option', seat: d.seat, id: d.id, choice: [d.options[0].id, d.options[0].id] });
  }
  if (d.options.length > d.max) {
    probes.push({
      label: 'too many options',
      seat: d.seat,
      id: d.id,
      choice: d.options.slice(0, d.max + 1).map((o) => o.id),
    });
  }

  for (const p of probes) {
    let threwRuleError = false;
    try {
      g.answer(p.seat, p.id, p.choice);
    } catch (e) {
      if (e instanceof RuleError) threwRuleError = true;
      else return `Illegal move (${p.label}) threw non-RuleError: ${e instanceof Error ? e.message : String(e)}`;
    }
    if (!threwRuleError) return `Illegal move was accepted: ${p.label}`;
    if (g.inputs.length !== before) return `Rejected illegal move (${p.label}) mutated inputs`;
  }
  return null;
}

export function checkDecisionLegal(g: Game, d: Decision, choice: Answer): string | null {
  const valid = new Set(d.options.map((o) => o.id));
  if (!Array.isArray(choice)) return `Bot returned non-array answer for decision ${d.tag}`;
  if (choice.length < d.min || choice.length > d.max) {
    return `Bot returned ${choice.length} choices for ${d.tag}, expected [${d.min}, ${d.max}]`;
  }
  if (new Set(choice).size !== choice.length) return `Bot returned duplicate option in ${d.tag}`;
  for (const id of choice) {
    if (!valid.has(id)) return `Bot chose illegal option "${id}" for ${d.tag}`;
  }
  if (!g.pending.some((x) => x.id === d.id)) return `Decision ${d.id} (${d.tag}) is not pending`;
  return null;
}

/** Check invariants that must hold at every decision point during play. */
export function checkStepInvariants(g: Game, cfg: GameConfig): string | null {
  const s = g.state;
  const n = cfg.players.length;
  if (s.players.length !== n) return `Expected ${n} players, got ${s.players.length}`;
  if (s.day < 0 || s.day > DAYS) return `Day out of range: ${s.day}`;

  const seenCelestials = new Set<string>();
  for (const p of s.players) {
    if (!Number.isInteger(p.glory) || p.glory < 0) return `Player ${p.seat} has invalid Glory: ${p.glory}`;
    if (p.choir.length > CHOIR_LIMIT) return `Player ${p.seat} Choir exceeded limit: ${p.choir.length}`;
    if (!cfg.advanced) {
      if (p.celestial !== '') return `Base game player ${p.seat} unexpectedly has Celestial ${p.celestial}`;
    } else {
      if (!CELESTIAL_IDS.has(p.celestial)) return `Advanced player ${p.seat} has invalid Celestial "${p.celestial}"`;
      if (seenCelestials.has(p.celestial)) return `Duplicate Celestial "${p.celestial}"`;
      seenCelestials.add(p.celestial);
    }
  }

  if (!cfg.advanced) {
    if (s.currentEvent !== null) return `Base game unexpectedly has Event ${s.currentEvent}`;
    if (s.eventDeck.length !== 0) return `Base game unexpectedly has ${s.eventDeck.length} events in deck`;
  } else if (s.currentEvent !== null && !ACTIVE_EVENTS.has(s.currentEvent)) {
    return `Invalid or retired Event active: ${s.currentEvent}`;
  }

  // Visible Host cards: no retired cards, no duplicates, never more than 69.
  const cards = [
    ...s.hostDeck,
    ...s.discard,
    ...s.altar.map((a) => a.id),
    ...(s.relics ?? []).map((r) => r.id),
    ...s.players.flatMap((p) => [...p.hand, ...p.choir.map((c) => c.id)]),
  ];
  const seenCards = new Set<string>();
  for (const id of cards) {
    if (!ACTIVE_HOSTS.has(id)) return `Invalid or retired Host card in play: ${id}`;
    if (seenCards.has(id)) return `Duplicate Host card across zones: ${id}`;
    seenCards.add(id);
  }
  if (cards.length > ACTIVE_HOSTS.size) return `Host card count exceeded ${ACTIVE_HOSTS.size}: ${cards.length}`;

  // Allegiance token conservation holds at every yield point.
  const allTokens = [...s.players.flatMap((p) => p.tokens), ...s.altarTokens.map((t) => t.side)];
  const expectedTotal = TOKENS_EACH * n;
  const expectedEach = expectedTotal / 2;
  let light = 0;
  let dark = 0;
  for (const t of allTokens) {
    if (t === 'light') light++;
    else if (t === 'dark') dark++;
    else return `Invalid token color: ${String(t)}`;
  }
  if (allTokens.length !== expectedTotal || light !== expectedEach || dark !== expectedEach) {
    return `Token conservation failed: total=${allTokens.length} (light=${light}, dark=${dark}), expected ${expectedTotal} (${expectedEach}/${expectedEach})`;
  }

  // Event rule check: no Exalt actions during The Fast.
  if (s.currentEvent === E.fast && s.day_.actionsTaken.some((a) => a.action === 'exalt')) {
    return `Illegal Exalt action accepted during The Fast on Day ${s.day}`;
  }

  // Pending decisions structure.
  for (const d of g.pending) {
    if (d.seat < 0 || d.seat >= n) return `Pending decision ${d.id} has invalid seat ${d.seat}`;
    if (d.min < 0 || d.max < d.min || d.options.length < d.min) {
      return `Pending decision ${d.id} (${d.tag}) has invalid bounds min=${d.min} max=${d.max} opts=${d.options.length}`;
    }
    const ids = new Set(d.options.map((o) => o.id));
    if (ids.size !== d.options.length || ids.has('')) {
      return `Pending decision ${d.id} (${d.tag}) has duplicate or empty option ids`;
    }
  }

  return null;
}

/** Check all end-of-game rulebook assertions: every Day resolved, end condition, conservation, and Glory totals. */
export function checkFinishedGame(g: Game, cfg: GameConfig): string | null {
  const stepErr = checkStepInvariants(g, cfg);
  if (stepErr) return stepErr;

  const s = g.state;
  const n = cfg.players.length;
  if (!g.over || s.phase !== 'ended') return `Game did not reach ended phase (over=${g.over}, phase=${s.phase})`;
  if (g.pending.length !== 0) return `Ended game still has ${g.pending.length} pending decisions`;
  if (!s.result) return `Ended game has null result`;

  // Exact card conservation at game end (no mid-action cards in flight).
  const cards = [
    ...s.hostDeck,
    ...s.discard,
    ...s.altar.map((a) => a.id),
    ...(s.relics ?? []).map((r) => r.id),
    ...s.players.flatMap((p) => [...p.hand, ...p.choir.map((c) => c.id)]),
  ];
  if (cards.length !== ACTIVE_HOSTS.size) {
    return `Card conservation failed at game end: found ${cards.length} cards, expected ${ACTIVE_HOSTS.size}`;
  }
  if (s.altarTokens.length !== 0) {
    return `Token redistribution failed: ${s.altarTokens.length} token(s) left on Altar at game end`;
  }

  // Every Day 1..DAYS resolved.
  if (s.day !== DAYS) return `Game ended on Day ${s.day}, expected Day ${DAYS}`;
  if (s.tides.length !== DAYS) return `Expected ${DAYS} resolved Day tides, got ${s.tides.length}`;

  for (let d = 1; d <= DAYS; d++) {
    const t = s.tides[d - 1];
    if (t.day !== d) return `Tide entry ${d - 1} has day=${t.day}, expected ${d}`;
    const expectedMargin = Math.abs(t.light - t.dark);
    const expectedDir = t.light > t.dark ? 'light' : t.dark > t.light ? 'dark' : 'neutral';
    if (t.margin !== expectedMargin || t.dir !== expectedDir) {
      return `Day ${d} Tide math mismatch: light=${t.light} dark=${t.dark} dir=${t.dir} margin=${t.margin}`;
    }
    for (const kind of ['day', 'fruits', 'evening', 'tide']) {
      if (!s.log.some((l) => l.day === d && l.kind === kind)) {
        return `Day ${d} missing "${kind}" log entry`;
      }
    }
    const tideStats = s.stats.filter((e) => e.type === 'tide' && e.day === d);
    if (tideStats.length !== 1) return `Day ${d} expected 1 tide stat, got ${tideStats.length}`;
    const reapStats = s.stats.filter((e) => e.type === 'reaping' && e.day === d);
    const reapSeats = new Set(reapStats.map((e) => e.seat));
    if (reapStats.length !== n || reapSeats.size !== n) {
      return `Day ${d} expected ${n} reaping stats (one per seat), got ${reapStats.length}`;
    }
  }

  if (!s.log.some((l) => l.day === DAYS && l.kind === 'judgment')) {
    return `Judgment Day (Day ${DAYS}) did not run`;
  }

  // Events check for Base vs Advanced.
  const eventStats = s.stats.filter((e) => e.type === 'event');
  if (!cfg.advanced) {
    if (eventStats.length !== 0 || s.log.some((l) => l.kind === 'event')) {
      return `Base game unexpectedly recorded ${eventStats.length} Event(s)`;
    }
  } else {
    if (eventStats.length !== DAYS) return `Advanced game expected ${DAYS} Events, got ${eventStats.length}`;
    const seenEvents = new Set<string>();
    for (let d = 1; d <= DAYS; d++) {
      const ev = eventStats.find((e) => e.day === d);
      if (!ev || !ev.card || !ACTIVE_EVENTS.has(ev.card)) return `Day ${d} missing valid Event stat`;
      if (seenEvents.has(ev.card)) return `Duplicate Event "${ev.card}" within 7-Day game`;
      seenEvents.add(ev.card);
    }
  }

  // Rulebook end condition: Tide track days won, token scoring, winners.
  const res = s.result;
  const wonLight = s.tides.filter((t) => t.dir === 'light' && !t.void).length;
  const wonDark = s.tides.filter((t) => t.dir === 'dark' && !t.void).length;
  const wonFn = daysWon(s);
  if (wonFn.light !== wonLight || wonFn.dark !== wonDark) {
    return `daysWon() mismatch: helper=(${wonFn.light},${wonFn.dark}) vs tides=(${wonLight},${wonDark})`;
  }
  if (res.daysWon.light !== wonLight || res.daysWon.dark !== wonDark) {
    return `result.daysWon mismatch: (${res.daysWon.light},${res.daysWon.dark}) vs (${wonLight},${wonDark})`;
  }
  if (res.finalTide !== s.tides[DAYS - 1].dir) {
    return `result.finalTide (${res.finalTide}) != Day ${DAYS} tide (${s.tides[DAYS - 1].dir})`;
  }
  if (res.standings.length !== n) return `Expected ${n} standings, got ${res.standings.length}`;
  if (!s.stats.some((e) => e.type === 'game_end')) return `Missing game_end stat event`;

  // Glory totals add up per seat.
  const seenSeats = new Set<number>();
  for (const st of res.standings) {
    if (st.seat < 0 || st.seat >= n || seenSeats.has(st.seat)) return `Invalid or duplicate seat in standings: ${st.seat}`;
    seenSeats.add(st.seat);
    const p = s.players[st.seat];
    const pLight = p.tokens.filter((t) => t === 'light').length;
    const pDark = p.tokens.filter((t) => t === 'dark').length;
    if (st.tokens.light !== pLight || st.tokens.dark !== pDark) {
      return `Seat ${st.seat} standing tokens (${st.tokens.light}L/${st.tokens.dark}D) != player tokens (${pLight}L/${pDark}D)`;
    }
    const expectedFromTokens = pLight * wonLight + pDark * wonDark;
    if (st.fromTokens !== expectedFromTokens) {
      return `Seat ${st.seat} token Glory mismatch: got ${st.fromTokens}, expected ${expectedFromTokens}`;
    }
    if (st.glory !== st.before + st.fromTokens) {
      return `Seat ${st.seat} Glory sum mismatch: glory=${st.glory} != before=${st.before} + fromTokens=${st.fromTokens}`;
    }
    if (st.glory !== p.glory) {
      return `Seat ${st.seat} Glory mismatch: standing=${st.glory} != player.glory=${p.glory}`;
    }

    // Reconcile every recorded Glory change in stats (running total never negative; sums match before, tokens, final).
    const gloryEvents = s.stats.filter((e) => e.type === 'glory' && e.seat === st.seat);
    let running = 0;
    let beforeSum = 0;
    let tokenSum = 0;
    for (const e of gloryEvents) {
      const amt = e.amount ?? 0;
      running += amt;
      if (running < 0) return `Seat ${st.seat} Glory dropped below 0 (${running}) at seq=${e.seq} source=${e.source}`;
      if (e.source === 'tokens') tokenSum += amt;
      else beforeSum += amt;
    }
    if (beforeSum !== st.before) {
      return `Seat ${st.seat} pre-reveal Glory stat sum (${beforeSum}) != standing.before (${st.before})`;
    }
    if (tokenSum !== st.fromTokens) {
      return `Seat ${st.seat} token Glory stat sum (${tokenSum}) != standing.fromTokens (${st.fromTokens})`;
    }
    if (running !== p.glory) {
      return `Seat ${st.seat} total Glory stat sum (${running}) != player.glory (${p.glory})`;
    }

    // Reconcile each Day's Reaping stat with reaping + positive arbiter Glory events.
    for (let d = 1; d <= DAYS; d++) {
      const reapStat = s.stats.find((e) => e.type === 'reaping' && e.day === d && e.seat === st.seat);
      const reapGlory = gloryEvents
        .filter((e) => e.day === d && (e.source === 'reaping' || (e.source === 'arbiter' && (e.amount ?? 0) > 0)))
        .reduce((sum, e) => sum + (e.amount ?? 0), 0);
      if ((reapStat?.amount ?? 0) !== reapGlory) {
        return `Seat ${st.seat} Day ${d} Reaping Glory mismatch: reaping stat=${reapStat?.amount ?? 0} != glory events=${reapGlory}`;
      }
    }
  }

  // Winners are exactly all seats tied for the highest Glory.
  const best = Math.max(...s.players.map((p) => p.glory));
  const expectedWinners = s.players.filter((p) => p.glory === best).map((p) => p.seat);
  if (
    res.winners.length === 0 ||
    res.winners.length !== expectedWinners.length ||
    !expectedWinners.every((w, i) => res.winners[i] === w)
  ) {
    return `Winners mismatch: got [${res.winners.join(',')}], expected [${expectedWinners.join(',')}] (best Glory=${best})`;
  }

  return null;
}

/** Play one full bot game in the engine with step-by-step assertions, illegal-move probes, and replay verification. */
export function verifyEngineGame(
  mode: ModeSpec,
  seed: number,
  bot: BaseBot = 'learned',
  maxSteps = 20000,
): VerifyResult {
  const cfg = buildConfig(mode, seed);
  const answerFn = BOT_FN[bot];
  let g: Game | null = null;
  let step = 0;

  const fail = (message: string): VerifyResult => ({
    mode: mode.key,
    seed,
    ok: false,
    steps: step,
    days: g?.state.day ?? 0,
    failure: {
      mode: mode.key,
      seed,
      step,
      day: g?.state.day ?? 0,
      phase: g?.state.phase ?? 'setup',
      message,
      source: 'engine',
    },
  });

  try {
    g = new Game(cfg);
    const initErr = checkStepInvariants(g, cfg);
    if (initErr) return fail(initErr);

    let probedInitial = false;
    let probedNoon = false;

    while (!g.over) {
      if (g.pending.length === 0) return fail('Game stalled with no pending decision');
      let moved = false;
      for (const d of [...g.pending]) {
        if (!g.pending.includes(d)) continue;
        const choice = answerFn(g.state, d);
        const legalErr = checkDecisionLegal(g, d, choice);
        if (legalErr) return fail(legalErr);

        if (!probedInitial || (!probedNoon && g.state.phase === 'noon')) {
          const probeErr = probeIllegalMoves(g, d, choice);
          if (probeErr) return fail(probeErr);
          if (!probedInitial) probedInitial = true;
          else probedNoon = true;
        }

        g.answer(d.seat, d.id, choice);
        step++;
        moved = true;

        const invErr = checkStepInvariants(g, cfg);
        if (invErr) return fail(invErr);
        if (step > maxSteps) return fail(`Game exceeded maxSteps (${maxSteps})`);
      }
      if (!moved) return fail('Game stalled without answering a pending decision');
    }

    const endErr = checkFinishedGame(g, cfg);
    if (endErr) return fail(endErr);

    // Determinism check: replaying recorded inputs must yield the identical result and Glory totals.
    const replayed = Game.replay(cfg, g.inputs);
    if (JSON.stringify(replayed.state.result) !== JSON.stringify(g.state.result)) {
      return fail('Replay result differed from live run');
    }
    if (JSON.stringify(replayed.state.tides) !== JSON.stringify(g.state.tides)) {
      return fail('Replay tides differed from live run');
    }

    return { mode: mode.key, seed, ok: true, steps: step, days: g.state.day };
  } catch (e) {
    return fail(`Thrown error: ${e instanceof Error ? e.message : String(e)}`);
  }
}

/** Replay a recorded input log step-by-step and run all rulebook assertions (used for local server games). */
export function verifyReplayedGame(
  mode: ModeSpec,
  cfg: GameConfig,
  inputs: Input[],
  roomCode?: string,
  gameId?: string,
): VerifyResult {
  let g: Game | null = null;
  let step = 0;

  const fail = (message: string): VerifyResult => ({
    mode: mode.key,
    seed: cfg.seed,
    ok: false,
    steps: step,
    days: g?.state.day ?? 0,
    failure: {
      mode: mode.key,
      seed: cfg.seed,
      step,
      day: g?.state.day ?? 0,
      phase: g?.state.phase ?? 'setup',
      message,
      source: roomCode ? 'server' : 'engine',
      roomCode,
      gameId,
    },
  });

  try {
    g = new Game(cfg);
    const initErr = checkStepInvariants(g, cfg);
    if (initErr) return fail(initErr);

    let probed = false;
    for (let i = 0; i < inputs.length; i++) {
      step = i;
      const inp = inputs[i];
      if (!probed && g.pending.length > 0 && inp.t === 'answer') {
        const d = g.pending.find((x) => x.id === inp.id);
        if (d) {
          const probeErr = probeIllegalMoves(g, d, inp.choice);
          if (probeErr) return fail(probeErr);
          probed = true;
        }
      }
      g.apply(inp);
      const invErr = checkStepInvariants(g, cfg);
      if (invErr) return fail(invErr);
    }

    step = inputs.length;
    const endErr = checkFinishedGame(g, cfg);
    if (endErr) return fail(endErr);

    return { mode: mode.key, seed: cfg.seed, ok: true, steps: step, days: g.state.day };
  } catch (e) {
    return fail(`Thrown error: ${e instanceof Error ? e.message : String(e)}`);
  }
}
