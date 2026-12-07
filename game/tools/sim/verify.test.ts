import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { Game, RuleError, playBotGame } from '@divide/engine';
import {
  MODES,
  buildConfig,
  checkDecisionLegal,
  checkFinishedGame,
  formatFailure,
  probeIllegalMoves,
  seedFor,
  verifyEngineGame,
  verifyReplayedGame,
} from './verify-lib';

describe('verify-lib', () => {
  it('verifies clean games across all 4 modes (basic and Advanced, 3 and 4 players)', () => {
    for (let m = 0; m < MODES.length; m++) {
      const mode = MODES[m];
      const seed = seedFor(100, m, 0);
      const res = verifyEngineGame(mode, seed, 'heuristic');
      assert.equal(res.ok, true, res.failure?.message);
      assert.equal(res.days, 7);
      assert.ok(res.steps > 0);
    }
    // Also check the learned bot (used on the online site).
    const learnedRes = verifyEngineGame(MODES[3], seedFor(100, 3, 1), 'learned');
    assert.equal(learnedRes.ok, true, learnedRes.failure?.message);
  });

  it('proves illegal moves are rejected without mutating game inputs and catches permissive games', () => {
    const cfg = buildConfig(MODES[0], 42);
    const g = new Game(cfg);
    const d = g.pending[0];
    const choice = d.options.slice(0, d.min).map((o) => o.id);
    const before = g.inputs.length;
    assert.equal(probeIllegalMoves(g, d, choice), null);
    assert.equal(g.inputs.length, before);

    // Negative: a Game whose answer() does not throw must be reported.
    const permissive = new Game(cfg);
    permissive.answer = () => {};
    const acceptedErr = probeIllegalMoves(permissive, d, choice);
    assert.notEqual(acceptedErr, null);
    assert.match(acceptedErr!, /illegal move was accepted/i);

    // Negative: throwing a non-RuleError must be reported.
    const wrongErrGame = new Game(cfg);
    wrongErrGame.answer = () => {
      throw new Error('unexpected crash');
    };
    const nonRuleErr = probeIllegalMoves(wrongErrGame, d, choice);
    assert.notEqual(nonRuleErr, null);
    assert.match(nonRuleErr!, /non-RuleError/i);

    // Negative: throwing RuleError after mutating inputs must be reported.
    const mutatingGame = new Game(cfg);
    mutatingGame.answer = () => {
      mutatingGame.inputs.push({ t: 'answer', seat: d.seat, id: d.id, choice });
      throw new RuleError('rejected too late');
    };
    const mutateErr = probeIllegalMoves(mutatingGame, d, choice);
    assert.notEqual(mutateErr, null);
    assert.match(mutateErr!, /mutated inputs/i);
  });

  it('catches illegal bot decisions in checkDecisionLegal', () => {
    const cfg = buildConfig(MODES[0], 42);
    const g = new Game(cfg);
    const d = g.pending[0];
    const validChoice = d.options.slice(0, d.min).map((o) => o.id);
    assert.equal(checkDecisionLegal(g, d, validChoice), null);

    // Invalid option id.
    const badOpt = checkDecisionLegal(g, { ...d, min: 1, max: 1 }, ['__not_an_option__']);
    assert.match(badOpt ?? '', /illegal option/i);

    // Wrong choice count (below min and above max).
    const tooFew = checkDecisionLegal(g, { ...d, min: 1, max: 1 }, []);
    assert.match(tooFew ?? '', /expected \[1, 1\]/i);
    if (d.options.length >= 2) {
      const tooMany = checkDecisionLegal(g, { ...d, min: 1, max: 1 }, [d.options[0].id, d.options[1].id]);
      assert.match(tooMany ?? '', /expected \[1, 1\]/i);
    }

    // Duplicate option id.
    const dup = checkDecisionLegal(g, { ...d, min: 1, max: 2 }, [d.options[0].id, d.options[0].id]);
    assert.match(dup ?? '', /duplicate option/i);

    // Non-pending decision id.
    const notPending = checkDecisionLegal(g, { ...d, id: -999 }, validChoice);
    assert.match(notPending ?? '', /not pending/i);
  });

  it('catches Glory total, fromTokens, and Reaping reconcile mismatches at game end', () => {
    const cfg = buildConfig(MODES[1], 77);
    const g = playBotGame(cfg, 20000, [], 'heuristic');
    assert.equal(checkFinishedGame(g, cfg), null);

    // Direct player Glory mismatch.
    g.state.players[0].glory += 1;
    const gloryErr = checkFinishedGame(g, cfg);
    assert.notEqual(gloryErr, null);
    assert.match(gloryErr!, /glory/i);
    g.state.players[0].glory -= 1;

    // Isolated fromTokens mismatch: keep glory = before + fromTokens and stat sums consistent
    // so only the fromTokens === expectedFromTokens check catches it.
    const st = g.state.result!.standings[0];
    const origBefore = st.before;
    const origFromTokens = st.fromTokens;
    const origStatsLen = g.state.stats.length;
    const nextSeq = (g.state.stats[g.state.stats.length - 1]?.seq ?? 0) + 1;
    st.fromTokens += 1;
    st.before -= 1;
    g.state.stats.push(
      { seq: nextSeq, day: 7, type: 'glory', seat: st.seat, amount: 1, source: 'tokens' },
      { seq: nextSeq + 1, day: 7, type: 'glory', seat: st.seat, amount: -1, source: 'bonus' },
    );
    const fromTokensErr = checkFinishedGame(g, cfg);
    assert.notEqual(fromTokensErr, null);
    assert.match(fromTokensErr!, /token glory mismatch/i);
    st.before = origBefore;
    st.fromTokens = origFromTokens;
    g.state.stats.length = origStatsLen;

    // Isolated Reaping reconcile mismatch: keep all reaping stats present, change amount by 1.
    const reapStat = g.state.stats.find((e) => e.type === 'reaping')!;
    const origReapAmt = reapStat.amount;
    reapStat.amount = (origReapAmt ?? 0) + 1;
    const reapErr = checkFinishedGame(g, cfg);
    assert.notEqual(reapErr, null);
    assert.match(reapErr!, /reaping glory mismatch/i);
    reapStat.amount = origReapAmt;

    assert.equal(checkFinishedGame(g, cfg), null);
  });

  it('catches missing Days, Tide math, per-Day logs, Judgment Day, Events, and Reaping stats', () => {
    const cfg = buildConfig(MODES[2], 88);
    const g = playBotGame(cfg, 20000, [], 'heuristic');
    assert.equal(checkFinishedGame(g, cfg), null);

    // Missing resolved Day tide.
    const poppedTide = g.state.tides.pop()!;
    const dayErr = checkFinishedGame(g, cfg);
    assert.notEqual(dayErr, null);
    assert.match(dayErr!, /day|tide/i);
    g.state.tides.push(poppedTide);

    // Tide math mismatch (only margin altered so daysWon remains consistent).
    g.state.tides[0].margin += 1;
    const tideMathErr = checkFinishedGame(g, cfg);
    assert.notEqual(tideMathErr, null);
    assert.match(tideMathErr!, /tide math/i);
    g.state.tides[0].margin -= 1;

    // Per-Day log entries (including fruits).
    const origLog = g.state.log;
    for (const kind of ['day', 'fruits', 'evening', 'tide'] as const) {
      g.state.log = origLog.filter((l) => !(l.day === 3 && l.kind === kind));
      const logErr = checkFinishedGame(g, cfg);
      assert.notEqual(logErr, null, `expected missing "${kind}" log entry to be caught`);
      assert.match(logErr!, new RegExp(`Day 3 missing "${kind}" log entry`));
    }

    // Judgment Day log entry.
    g.state.log = origLog.filter((l) => !(l.day === 7 && l.kind === 'judgment'));
    const judgmentErr = checkFinishedGame(g, cfg);
    assert.notEqual(judgmentErr, null);
    assert.match(judgmentErr!, /judgment day/i);
    g.state.log = origLog;

    // Missing Advanced Event stat.
    const origStats = g.state.stats;
    const eventIdx = origStats.findIndex((e) => e.type === 'event');
    assert.ok(eventIdx >= 0, 'expected Advanced game to have event stats');
    g.state.stats = origStats.filter((_, i) => i !== eventIdx);
    const eventErr = checkFinishedGame(g, cfg);
    assert.notEqual(eventErr, null);
    assert.match(eventErr!, /event/i);

    // Missing Reaping stat (pick a zero-amount entry so only the per-Day reaping count check catches it).
    const zeroReapIdx = origStats.findIndex((e) => e.type === 'reaping' && (e.amount ?? 0) === 0);
    assert.ok(zeroReapIdx >= 0, 'expected at least one 0-Glory reaping stat');
    g.state.stats = origStats.filter((_, i) => i !== zeroReapIdx);
    const missingReapErr = checkFinishedGame(g, cfg);
    assert.notEqual(missingReapErr, null);
    assert.match(missingReapErr!, /reaping stats/i);
    g.state.stats = origStats;

    assert.equal(checkFinishedGame(g, cfg), null);
  });

  it('catches wrong winners and token/card conservation errors', () => {
    const cfg = buildConfig(MODES[0], 99);
    const g = playBotGame(cfg, 20000, [], 'heuristic');
    const saved = g.state.result!.winners;
    g.state.result!.winners = [];
    assert.match(checkFinishedGame(g, cfg) ?? '', /winner/i);
    g.state.result!.winners = saved;

    const card = g.state.discard.pop() ?? g.state.hostDeck.pop()!;
    assert.match(checkFinishedGame(g, cfg) ?? '', /card/i);
    g.state.discard.push(card);

    g.state.altarTokens.push({ side: 'light', by: 0 });
    assert.match(checkFinishedGame(g, cfg) ?? '', /token/i);
  });

  it('catches non-deterministic replay in verifyEngineGame', () => {
    const origReplay = Game.replay;
    try {
      Game.replay = ((c, inputs) => {
        const rep = origReplay.call(Game, c, inputs);
        rep.state.result = { ...rep.state.result!, winners: [] };
        return rep;
      }) as typeof Game.replay;
      const badResult = verifyEngineGame(MODES[0], 123, 'heuristic');
      assert.equal(badResult.ok, false);
      assert.match(badResult.failure?.message ?? '', /replay result/i);

      Game.replay = ((c, inputs) => {
        const rep = origReplay.call(Game, c, inputs);
        rep.state.tides = rep.state.tides.map((t, i) => (i === 0 ? { ...t, margin: t.margin + 1 } : t));
        return rep;
      }) as typeof Game.replay;
      const badTides = verifyEngineGame(MODES[0], 123, 'heuristic');
      assert.equal(badTides.ok, false);
      assert.match(badTides.failure?.message ?? '', /replay tides/i);
    } finally {
      Game.replay = origReplay;
    }
  });

  it('reports seed and exact step when replaying an illegal move', () => {
    const mode = MODES[0];
    const seed = 555;
    const cfg = buildConfig(mode, seed);
    const g = playBotGame(cfg, 20000, [], 'heuristic');

    const okRes = verifyReplayedGame(mode, cfg, g.inputs);
    assert.equal(okRes.ok, true, okRes.failure?.message);

    const broken = g.inputs.map((inp, idx) =>
      idx === 3 ? { ...inp, choice: ['__illegal_choice__'] } : inp,
    );
    const badRes = verifyReplayedGame(mode, cfg, broken);
    assert.equal(badRes.ok, false);
    assert.ok(badRes.failure);
    assert.equal(badRes.failure.seed, seed);
    assert.equal(badRes.failure.step, 3);

    const formatted = formatFailure(badRes.failure);
    assert.ok(formatted.includes(`seed=${seed}`));
    assert.ok(formatted.includes('step=3'));
    assert.ok(formatted.includes('--replay 3p-basic:555'));
  });

  it('formats server failures with room code and gameId instead of a replay seed', () => {
    const formatted = formatFailure({
      mode: '4p-advanced',
      seed: 0,
      step: 12,
      day: 3,
      phase: 'noon',
      message: 'Stored finalTide mismatch',
      source: 'server',
      roomCode: 'ABCD',
      gameId: 'game-xyz',
    });
    assert.ok(formatted.includes('server room=ABCD'));
    assert.ok(formatted.includes('gameId=game-xyz'));
    assert.ok(!formatted.includes('seed='));
    assert.ok(!formatted.includes('--replay'));
  });
});
