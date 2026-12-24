// The front door: start a table or join one by its code.
import { WORLD_DECK } from '@divide/engine';
import { useState } from 'preact/hooks';
import { Site } from '../components/Site';
import { NameForm, PlayerCode } from '../components/NameField';
import { clientId, getName } from '../lib/identity';
import { Link, go } from '../lib/router';
import { WCard } from '../world/bits';

/** Three cards for the front page. */
const FAN = ['tree-of-life', 'covenant', 'leviathan'].map((id) => WORLD_DECK.find((c) => c.def.id === id && c.strength > 1)!.uid);

export function Home() {
  const [name, setName] = useState(getName());
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [joining, setJoining] = useState(false);
  const clean = code.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 5);
  const create = async (who: string) => {
    setName(who);
    setBusy(true);
    setError('');
    try {
      const res = await fetch('/api/rooms', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ clientId: clientId() }) });
      const body = (await res.json()) as { code?: string; error?: string };
      if (!res.ok || !body.code) throw new Error(body.error ?? 'Could not create a table.');
      go(`/r/${body.code}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not create a table.');
      setBusy(false);
    }
  };
  return (
    <Site>
      <div class="home">
        <div class="home-hero">
          <h1 class="wordmark home-mark">The Divide</h1>
          <p class="home-lede">A strategy card game about one shared world, played online with friends</p>
          <p class="home-how">Everyone gives cards to keep one world alive, and every card you give is one you could have kept. If the world survives, a Light player wins. If it falls, a Dark player wins. Your side is whichever color you hold more of at the end.</p>
          <p class="home-sub">3 or 4 players · Playtest rules · Free in your browser</p>
          <div class="home-fan" aria-hidden="true">
            {FAN.map((uid, i) => <WCard uid={uid} w={i === 1 ? 206 : 190} />)}
          </div>
        </div>
        <div class="home-play panel pad">
          <NameForm
            id="home-name"
            action={busy ? 'Setting the table…' : joining ? 'Join the table' : 'Start a new table'}
            busy={busy || (joining && clean.length !== 5)}
            initial={name || undefined}
            onDone={(who) => (joining ? (setName(who), go(`/r/${clean}`)) : void create(who))}
            before={joining && (
              <>
                <label class="eyebrow" for="table-code">Table code</label>
                <input id="table-code" class="field code" value={clean} placeholder="CODE" autoComplete="off" onInput={(e) => setCode((e.target as HTMLInputElement).value)} />
              </>
            )}
          >
            <p class="muted small">{joining ? 'The 5 letters at the end of the link your friend sent.' : 'You get a link to send to friends. Computer players can fill any empty seat.'}</p>
          </NameForm>
          {joining ? (
            <button class="btn quiet" onClick={() => setJoining(false)}>Start a new table instead</button>
          ) : (
            <>
              <div class="rule"><span class="eyebrow">or</span></div>
              <button class="btn" onClick={() => setJoining(true)}>Join a friend's table</button>
            </>
          )}
          {error && <p class="error">{error}</p>}
          {name && <PlayerCode name={name} />}
          <Link href="/learn" class="learn-cta">New to The Divide? <b>Learn to play in 5 minutes</b></Link>
        </div>
        <div class="home-links">
          <Link href="/cards" class="home-link"><b>Cards</b><span>Every card in the playtest deck.</span></Link>
          <Link href="/rules" class="home-link"><b>Rules</b><span>The full playtest rules.</span></Link>
          <Link href="/stats" class="home-link"><b>Stats</b><span>Classic games only, for now.</span></Link>
        </div>
      </div>
    </Site>
  );
}
