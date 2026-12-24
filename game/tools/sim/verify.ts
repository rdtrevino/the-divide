// Seeded end-to-end bot verification:
//   1) Plays >=1,000 full bot games per mode (3p/4p x basic/Advanced) directly in the engine.
//   2) Plays >=20 full bot games through the local game server (HTTP + WebSocket + local D1).
//
// Usage (from game/):
//   npm run verify:bots
//   npm run verify:bots -- --games 1000 --server-games 20 --seed 1
//   npm run verify:bots -- --replay 4p-advanced:300042
import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DAYS, type GameConfig, type GameResult, type GameView, type Input } from '@divide/engine';
import type { ClientMsg, GameDetail, ServerMsg, StateMsg, StatsResponse } from '@divide/protocol';
import { pmap } from '../par';
import { BOT } from './bot';
import {
  MODES,
  formatFailure,
  modeByKey,
  seedFor,
  verifyEngineGame,
  verifyReplayedGame,
  type ModeKey,
  type ModeSpec,
  type VerifyFailure,
  type VerifyResult,
} from './verify-lib';

// ---------------------------------------------------------------- CLI args (runs in workers too)

const rawArgs = process.argv.slice(2);
function getFlag(name: string): string | undefined {
  const i = rawArgs.indexOf('--' + name);
  return i >= 0 ? rawArgs[i + 1] : undefined;
}
const hasFlag = (name: string) => rawArgs.includes('--' + name);

const GAMES_PER_MODE = Number(getFlag('games') ?? 1000);
const SERVER_GAMES = hasFlag('skip-server') ? 0 : Number(getFlag('server-games') ?? 20);
const BASE_SEED = Number(getFlag('seed') ?? 1);
const SERVER_CONCURRENCY = Math.max(1, Number(getFlag('concurrency') ?? 20));
const REPLAY_ARG = getFlag('replay');
const ONLY_SERVER = hasFlag('only-server');

if (REPLAY_ARG) {
  const [modeKey, seedStr] = REPLAY_ARG.split(':');
  const mode = modeByKey(modeKey ?? '');
  const seed = Number(seedStr);
  if (!mode || !Number.isInteger(seed)) {
    console.error(`Invalid --replay value "${REPLAY_ARG}". Expected <mode>:<seed>, e.g. 4p-advanced:300001`);
    process.exit(2);
  }
  const res = verifyEngineGame(mode, seed, BOT);
  if (res.ok) {
    console.log(`[PASS] mode=${mode.key} seed=${seed} bot=${BOT} days=${res.days} steps=${res.steps}`);
    process.exit(0);
  } else {
    console.error(formatFailure(res.failure!));
    process.exit(1);
  }
}

const engineJobs: { modeIndex: number; seed: number }[] = [];
if (!ONLY_SERVER) {
  for (let m = 0; m < MODES.length; m++) {
    for (let i = 0; i < GAMES_PER_MODE; i++) {
      engineJobs.push({ modeIndex: m, seed: seedFor(BASE_SEED, m, i) });
    }
  }
}

// ---------------------------------------------------------------- engine phase (multi-core via par.ts)

const tEngineStart = Date.now();
const engineResults: VerifyResult[] = engineJobs.length
  ? await pmap(engineJobs.length, (idx) => {
      const job = engineJobs[idx];
      return verifyEngineGame(MODES[job.modeIndex], job.seed, BOT);
    })
  : [];
const engineSecs = (Date.now() - tEngineStart) / 1000;

// Everything below runs ONLY in the main thread (pmap never returns in worker threads).

const HERE = dirname(fileURLToPath(import.meta.url));
const GAME_DIR = resolve(HERE, '../..');
const SERVER_DIR = join(GAME_DIR, 'apps/server');
const WEB_DIST = join(GAME_DIR, 'apps/web/dist');
const WRANGLER_JS = join(GAME_DIR, 'node_modules/wrangler/bin/wrangler.js');

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function findFreePort(): Promise<number> {
  return new Promise((resolvePort, reject) => {
    const srv = createServer();
    srv.unref();
    srv.on('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const addr = srv.address();
      if (!addr || typeof addr === 'string') {
        srv.close(() => reject(new Error('Could not bind an ephemeral local port.')));
        return;
      }
      const { port } = addr;
      srv.close(() => resolvePort(port));
    });
  });
}

function killTree(child: ChildProcess): Promise<void> {
  return new Promise((resolveKill) => {
    if (child.exitCode !== null || !child.pid) {
      resolveKill();
      return;
    }
    const done = () => resolveKill();
    child.once('exit', done);
    if (process.platform === 'win32') {
      spawnSync('taskkill', ['/PID', String(child.pid), '/T', '/F'], { stdio: 'ignore' });
    } else {
      child.kill('SIGTERM');
    }
    setTimeout(done, 3000).unref();
  });
}

async function removeDirSafe(dir: string) {
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      rmSync(dir, { recursive: true, force: true });
      return;
    } catch {
      await sleep(300);
    }
  }
}

async function waitForHealth(baseUrl: string, child: ChildProcess, logs: string[], timeoutMs = 30_000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) {
      throw new Error(`Local server exited early with code ${child.exitCode}.\n${logs.slice(-30).join('')}`);
    }
    try {
      const res = await fetch(`${baseUrl}/api/health`);
      if (res.ok) {
        const body = (await res.json()) as { ok?: boolean };
        if (body.ok) return;
      }
    } catch {
      // Server still booting.
    }
    await sleep(250);
  }
  throw new Error(`Timed out waiting for local server at ${baseUrl}/api/health.\n${logs.slice(-30).join('')}`);
}

interface ServerTableResult extends VerifyResult {
  roomCode: string;
  gameId: string | null;
}

async function runServerTable(
  baseUrl: string,
  wsBaseUrl: string,
  mode: ModeSpec,
  index: number,
  playerName: string,
  playerCode: string,
): Promise<ServerTableResult> {
  const clientId = `verify-client-${index}-${Date.now()}`;
  let roomCode = '?';
  let gameId: string | null = null;
  let step = 0;
  let lastDay = 0;
  let lastPhase = 'lobby';

  const fail = (message: string, seed = 0): ServerTableResult => ({
    mode: mode.key,
    seed,
    ok: false,
    steps: step,
    days: lastDay,
    roomCode,
    gameId,
    failure: {
      mode: mode.key,
      seed,
      step,
      day: lastDay,
      phase: lastPhase,
      message,
      source: 'server',
      roomCode,
      gameId: gameId ?? undefined,
    },
  });

  try {
    const createRes = await fetch(`${baseUrl}/api/rooms`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ clientId }),
    });
    if (!createRes.ok) return fail(`POST /api/rooms failed with HTTP ${createRes.status}`);
    const created = (await createRes.json()) as { code?: string };
    if (!created.code) return fail('POST /api/rooms returned no room code');
    roomCode = created.code;

    const infoRes = await fetch(`${baseUrl}/api/rooms/${roomCode}/info`);
    if (!infoRes.ok) return fail(`GET /api/rooms/${roomCode}/info failed with HTTP ${infoRes.status}`);

    const wsUrl = `${wsBaseUrl}/api/rooms/${roomCode}/ws?client=${encodeURIComponent(clientId)}&name=${encodeURIComponent(playerName)}&code=${encodeURIComponent(playerCode)}`;

    const wsResult = await new Promise<{ finalView: GameView; gameId: string; illegalRejected: boolean } | { error: string }>(
      (resolveWs) => {
        const ws = new WebSocket(wsUrl);
        let settled = false;
        let configured = false;
        let sentIllegalProbe = false;
        let illegalRejected = false;
        let finalView: GameView | null = null;

        const finish = (val: { finalView: GameView; gameId: string; illegalRejected: boolean } | { error: string }) => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          try {
            ws.close();
          } catch {
            // ignore
          }
          resolveWs(val);
        };

        const timer = setTimeout(() => {
          finish({ error: `Timed out waiting for room ${roomCode} to finish (day=${lastDay}, phase=${lastPhase}, updates=${step})` });
        }, 240_000);

        const send = (msg: ClientMsg) => ws.send(JSON.stringify(msg));

        ws.addEventListener('error', () => finish({ error: `WebSocket error on room ${roomCode}` }));
        ws.addEventListener('close', () => {
          if (!settled) finish({ error: `WebSocket closed unexpectedly on room ${roomCode}` });
        });
        ws.addEventListener('message', (ev) => {
          if (typeof ev.data !== 'string' || ev.data === 'pong') return;
          let msg: ServerMsg;
          try {
            msg = JSON.parse(ev.data) as ServerMsg;
          } catch {
            finish({ error: `Invalid JSON from server in room ${roomCode}` });
            return;
          }
          if (msg.t === 'error') {
            if (sentIllegalProbe && !illegalRejected) {
              illegalRejected = true;
              return;
            }
            finish({ error: `Unexpected server error in room ${roomCode}: ${msg.message}` });
            return;
          }
          if (msg.t !== 'state') return;
          const st: StateMsg = msg;
          step++;
          if (st.room.gameId) gameId = st.room.gameId;
          if (st.view) {
            lastDay = st.view.day;
            lastPhase = st.view.phase;
            if (st.view.phase !== 'ended') {
              for (const p of st.view.players) {
                if (p.tokens !== null) {
                  finish({ error: `Spectator view leaked player ${p.seat} tokens on Day ${st.view.day}` });
                  return;
                }
              }
            }
          }

          if (!configured && st.room.status === 'lobby') {
            configured = true;
            send({ t: 'stand' });
            send({ t: 'size', seats: mode.players });
            for (let seat = 0; seat < mode.players; seat++) send({ t: 'seat', seat, kind: 'bot' });
            send({ t: 'options', game: 'classic', advanced: mode.advanced });
            send({ t: 'start' });
            return;
          }

          if (st.room.status === 'playing' && !sentIllegalProbe) {
            sentIllegalProbe = true;
            send({ t: 'answer', id: 999999, choice: ['__illegal_choice__'] });
          }

          if (st.room.status === 'ended' && st.room.saved) {
            if (!st.view || !st.room.gameId) {
              finish({ error: `Room ${roomCode} ended without view or gameId` });
              return;
            }
            finalView = st.view;
            finish({ finalView, gameId: st.room.gameId, illegalRejected });
          }
        });
      },
    );

    if ('error' in wsResult) return fail(wsResult.error);
    if (!wsResult.illegalRejected) return fail('Server did not reject illegal WebSocket answer probe');

    gameId = wsResult.gameId;
    const detailRes = await fetch(`${baseUrl}/api/games/${gameId}`);
    if (!detailRes.ok) return fail(`GET /api/games/${gameId} failed with HTTP ${detailRes.status}`);
    const detail = (await detailRes.json()) as GameDetail;

    const cfg = detail.config as GameConfig;
    const inputs = detail.inputs as Input[];
    const replayed = verifyReplayedGame(mode, cfg, inputs, roomCode, gameId);
    if (!replayed.ok) {
      return { ...replayed, roomCode, gameId };
    }

    // Cross-check live WebSocket GameView and stored D1 GameDetail against rulebook end state.
    const viewRes: GameResult | null = wsResult.finalView.result;
    if (!viewRes) return fail('Server final WebSocket view missing result', cfg.seed);
    if (detail.days !== DAYS) return fail(`Stored game days=${detail.days}, expected ${DAYS}`, cfg.seed);
    if (detail.finalTide !== viewRes.finalTide) {
      return fail(`Stored finalTide=${detail.finalTide} != view.result.finalTide=${viewRes.finalTide}`, cfg.seed);
    }
    if (detail.players.length !== mode.players) {
      return fail(`Stored players count=${detail.players.length}, expected ${mode.players}`, cfg.seed);
    }
    for (const p of wsResult.finalView.players) {
      if (p.tokens === null) return fail(`Final view did not reveal seat ${p.seat} tokens`, cfg.seed);
      const st = viewRes.standings.find((x) => x.seat === p.seat);
      const dbP = detail.players.find((x) => x.seat === p.seat);
      if (!st || !dbP || dbP.glory !== st.glory) {
        return fail(`Seat ${p.seat} Glory mismatch between D1 (${dbP?.glory}) and WebSocket result (${st?.glory})`, cfg.seed);
      }
    }
    const shareSum = detail.players.reduce((t, p) => t + p.winShare, 0);
    if (Math.abs(shareSum - 1) > 1e-6) {
      return fail(`Stored win shares sum to ${shareSum}, expected 1`, cfg.seed);
    }

    return { mode: mode.key, seed: cfg.seed, ok: true, steps: inputs.length, days: detail.days, roomCode, gameId };
  } catch (e) {
    return fail(`Thrown error: ${e instanceof Error ? e.message : String(e)}`);
  }
}

async function runServerPhase(totalGames: number): Promise<{ results: ServerTableResult[]; secs: number; statsGames: number }> {
  const t0 = Date.now();
  if (!existsSync(WEB_DIST)) {
    const b =
      process.platform === 'win32'
        ? spawnSync('npm.cmd run build -w @divide/web', { cwd: GAME_DIR, encoding: 'utf8', shell: true })
        : spawnSync('npm', ['run', 'build', '-w', '@divide/web'], { cwd: GAME_DIR, encoding: 'utf8' });
    if (b.error || b.status !== 0) {
      const details = [b.error?.message, b.stdout, b.stderr].filter(Boolean).join('\n');
      throw new Error(`Failed to build @divide/web before local server run (exit ${b.status}):\n${details}`);
    }
  }

  const tmp = mkdtempSync(join(tmpdir(), 'divide-verify-'));
  const stateDir = join(tmp, 'state');
  const env = {
    ...process.env,
    XDG_CONFIG_HOME: join(tmp, 'xdg'),
    WRANGLER_SEND_METRICS: 'false',
  };

  let child: ChildProcess | null = null;
  try {
    // 1. Apply local D1 migrations (strictly --local, never production).
    const mig = spawnSync(
      process.execPath,
      [WRANGLER_JS, 'd1', 'migrations', 'apply', 'divide-stats', '--local', '--persist-to', stateDir],
      { cwd: SERVER_DIR, env, encoding: 'utf8' },
    );
    if (mig.error || mig.status !== 0) {
      const details = [mig.error?.message, mig.stdout, mig.stderr].filter(Boolean).join('\n');
      throw new Error(`Local D1 migrations failed (exit ${mig.status}):\n${details}`);
    }

    // 2. Start local Worker server on an ephemeral loopback port.
    const port = await findFreePort();
    const baseUrl = `http://127.0.0.1:${port}`;
    const wsBaseUrl = `ws://127.0.0.1:${port}`;
    const serverLogs: string[] = [];
    child = spawn(
      process.execPath,
      [
        WRANGLER_JS,
        'dev',
        '--local',
        '--ip',
        '127.0.0.1',
        '--port',
        String(port),
        '--persist-to',
        stateDir,
        '--show-interactive-dev-session=false',
      ],
      { cwd: SERVER_DIR, env, stdio: ['ignore', 'pipe', 'pipe'] },
    );
    child.stdout?.on('data', (d) => serverLogs.push(String(d)));
    child.stderr?.on('data', (d) => serverLogs.push(String(d)));

    await waitForHealth(baseUrl, child, serverLogs);

    // 3. Claim a verified player name (just as a browser does).
    const claimRes = await fetch(`${baseUrl}/api/names`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ name: 'Verifier' }),
    });
    if (!claimRes.ok) {
      throw new Error(`POST /api/names failed with HTTP ${claimRes.status}`);
    }
    const { name, code } = (await claimRes.json()) as { name: string; code: string };

    // 4. Play `totalGames` tables across all 4 modes with bounded concurrency.
    const results: ServerTableResult[] = new Array(totalGames);
    let next = 0;
    const workerCount = Math.min(SERVER_CONCURRENCY, totalGames);
    await Promise.all(
      Array.from({ length: workerCount }, async () => {
        while (true) {
          const idx = next++;
          if (idx >= totalGames) return;
          const mode = MODES[idx % MODES.length];
          results[idx] = await runServerTable(baseUrl, wsBaseUrl, mode, idx, name, code);
        }
      }),
    );

    // 5. Verify local stats API recorded the finished games.
    const statsRes = await fetch(`${baseUrl}/api/stats`);
    if (!statsRes.ok) {
      throw new Error(`GET /api/stats failed with HTTP ${statsRes.status}`);
    }
    const stats = (await statsRes.json()) as StatsResponse;
    if (typeof stats?.summary?.games !== 'number') {
      throw new Error('GET /api/stats returned unexpected payload (missing numeric summary.games)');
    }
    const statsGames = stats.summary.games;

    return { results, secs: (Date.now() - t0) / 1000, statsGames };
  } finally {
    if (child) await killTree(child);
    await removeDirSafe(tmp);
  }
}

// ---------------------------------------------------------------- run server phase & report

let serverResults: ServerTableResult[] = [];
let serverSecs = 0;
let statsGames: number | null = null;
let serverFatal: string | null = null;

if (SERVER_GAMES > 0) {
  try {
    const out = await runServerPhase(SERVER_GAMES);
    serverResults = out.results;
    serverSecs = out.secs;
    statsGames = out.statsGames;
  } catch (e) {
    serverFatal = e instanceof Error ? e.message : String(e);
  }
}

const byMode = (list: VerifyResult[], key: ModeKey) => {
  const items = list.filter((r) => r.mode === key);
  const failed = items.filter((r) => !r.ok);
  return { total: items.length, passed: items.length - failed.length, failed: failed.length };
};

const allFailures: VerifyFailure[] = [
  ...engineResults.filter((r) => !r.ok && r.failure).map((r) => r.failure!),
  ...serverResults.filter((r) => !r.ok && r.failure).map((r) => r.failure!),
];

console.log(`\nBot game verification (bot=${BOT}, baseSeed=${BASE_SEED})`);
console.log('='.repeat(72));
console.log('| Mode | Engine played | Engine failed | Server played | Server failed |');
console.log('| --- | ---: | ---: | ---: | ---: |');
for (const m of MODES) {
  const e = byMode(engineResults, m.key);
  const s = byMode(serverResults, m.key);
  console.log(`| ${m.label} | ${e.total} | ${e.failed} | ${s.total} | ${s.failed} |`);
}
const engTotal = engineResults.length;
const engFail = engineResults.filter((r) => !r.ok).length;
const srvTotal = serverResults.length;
const srvFail = serverResults.filter((r) => !r.ok).length;
console.log(`| **Total** | **${engTotal}** | **${engFail}** | **${srvTotal}** | **${srvFail}** |`);
console.log('');
if (engTotal > 0) console.log(`Engine: ${engTotal - engFail}/${engTotal} passed in ${engineSecs.toFixed(1)}s.`);
if (SERVER_GAMES > 0 && !serverFatal) {
  console.log(`Local server: ${srvTotal - srvFail}/${srvTotal} passed in ${serverSecs.toFixed(1)}s (local D1 stats recorded ${statsGames ?? '?'} games).`);
}

let exitCode = 0;
if (serverFatal) {
  console.error(`\n[FAIL] Local server phase error: ${serverFatal}`);
  exitCode = 1;
}
if (SERVER_GAMES > 0 && !serverFatal && srvFail === 0 && (statsGames === null || statsGames < SERVER_GAMES)) {
  console.error(`\n[FAIL] Local D1 /api/stats recorded ${statsGames ?? 'no'} games, expected at least ${SERVER_GAMES}.`);
  exitCode = 1;
}
if (allFailures.length > 0) {
  console.error(`\nFailures (${allFailures.length}):`);
  for (const f of allFailures.slice(0, 50)) console.error('  ' + formatFailure(f));
  if (allFailures.length > 50) console.error(`  ... and ${allFailures.length - 50} more.`);
  exitCode = 1;
}

process.exit(exitCode);
