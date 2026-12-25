import { render } from 'preact';
import { Tip } from './components/Tip';
import { Zoom } from './components/Zoom';
import { usePath } from './lib/router';
import { Cards } from './pages/Cards';
import { Home } from './pages/Home';
import { Learn } from './pages/Learn';
import { Replay } from './pages/Replay';
import { Room } from './pages/Room';
import { Rules } from './pages/Rules';
import { Stats } from './pages/Stats';
import { WorldCards } from './world/Cards';
import { WorldLearn } from './world/Learn';
import { Pictures } from './world/lessons/Pictures';
import { Practice } from './world/lessons/Practice';
import './styles/base.css';
import './styles/card.css';
import './styles/pages.css';
import './styles/table.css';
import './styles/world.css';
import './styles/learn.css';

function App() {
  const path = usePath();
  const room = /^\/r\/([A-Za-z]{5})\/?$/.exec(path);
  const game = /^\/game\/([0-9a-f-]{36})\/?$/.exec(path);
  let page = <Home />;
  if (room) page = <Room code={room[1].toUpperCase()} />;
  // The playtest rules are the site's front pages; the classic game keeps its own under /classic.
  else if (path.startsWith('/cards/classic')) page = <Cards />;
  else if (path.startsWith('/cards')) page = <WorldCards />;
  else if (path.startsWith('/rules/classic')) page = <Rules key="classic" classic />;
  else if (path.startsWith('/rules')) page = <Rules key="world" />;
  else if (path.startsWith('/learn/classic')) page = <Learn />;
  // Two new directions for Learn, side by side until one is chosen (issue #57).
  else if (path.startsWith('/learn/a')) page = <Practice />;
  else if (path.startsWith('/learn/b')) page = <Pictures />;
  else if (path.startsWith('/learn')) page = <WorldLearn />;
  else if (path.startsWith('/stats')) page = <Stats />;
  else if (game) page = <Replay id={game[1]} />;
  return (
    <>
      {page}
      <Zoom />
      <Tip />
    </>
  );
}

render(<App />, document.getElementById('app')!);
