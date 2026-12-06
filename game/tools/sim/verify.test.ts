import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { Game, playBotGame } from '@divide/engine';
import {
  MODES,
  buildConfig,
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

  it('proves illegal moves are rejected without mutating game inputs', () => {
    const cfg = buildConfig(MODES[0], 42);
    const g = new Game(cfg);
    const d = g.pending[0];
    const choice = d.options.slice(0, d.min).map((o) => o.id);
    const before = g.inputs.length;
    assert.equal(probeIllegalMoves(g, d, choice), null);
    assert.equal(g.inputs.length, before);
  });

  it('catches Glory total mismatches at game end', () => {
    const cfg = buildConfig(MODES[1], 77);
    const g = playBotGame(cfg, 20000, [], 'heuristic');
    assert.equal(checkFinishedGame(g, cfg), null);

    g.state.players[0].glory += 1;
    const err = checkFinishedGame(g, cfg);
    assert.notEqual(err, null);
    assert.match(err!, /glory/i);
  });

  it('catches missing resolved Days and wrong end condition', () => {
    const cfg = buildConfig(MODES[2], 88);
    const g = playBotGame(cfg, 20000, [], 'heuristic');
    g.state.tides.pop();
    const err = checkFinishedGame(g, cfg);
    assert.notEqual(err, null);
    assert.match(err!, /day|tide/i);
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
});
