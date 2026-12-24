// Owns a shared-world game: the state, the running rules, and the input log. Shaped like the main engine's Game,
// so a room can run either one.
import { RuleError, type Input } from '../game';
import type { Decision, GameConfig, Seat } from '../types';
import { createWorld, runWorld } from './rules';
import type { WorldGen, WorldState } from './types';

export class WorldGame {
  readonly kind = 'world' as const;
  readonly state: WorldState;
  readonly inputs: Input[] = [];
  pending: Decision[] = [];
  private answers = new Map<number, string[]>();
  private gen: WorldGen<void>;

  /** `setup` changes the dealt state before play (tests). */
  constructor(readonly config: GameConfig, setup?: (s: WorldState) => void) {
    this.state = createWorld(config);
    setup?.(this.state);
    this.gen = runWorld(this.state);
    this.advance([]);
  }

  static replay(config: GameConfig, inputs: Input[], setup?: (s: WorldState) => void): WorldGame {
    const g = new WorldGame(config, setup);
    for (const i of inputs) g.answer(i.seat, i.id, i.choice);
    return g;
  }

  get over() { return this.state.phase === 'ended'; }

  waitingOn(seat: Seat): Decision[] {
    return this.pending.filter((d) => d.seat === seat && !this.answers.has(d.id));
  }

  answer(seat: Seat, id: number, choice: string[]) {
    const d = this.pending.find((x) => x.id === id);
    if (!d) throw new RuleError('That decision is not open.');
    if (d.seat !== seat) throw new RuleError('That decision belongs to another player.');
    if (this.answers.has(id)) throw new RuleError('Already answered.');
    const valid = new Set(d.options.map((o) => o.id));
    if (new Set(choice).size !== choice.length || choice.some((c) => !valid.has(c))) throw new RuleError('Invalid choice.');
    if (choice.length < d.min || choice.length > d.max) throw new RuleError(d.min === d.max ? `Choose ${d.min}.` : `Choose between ${d.min} and ${d.max}.`);
    this.inputs.push({ t: 'answer', id, seat, choice: [...choice] });
    this.answers.set(id, [...choice]);
    if (this.pending.every((x) => this.answers.has(x.id))) this.advance(this.pending.map((x) => this.answers.get(x.id)!));
  }

  private advance(ans: string[][]) {
    const r = this.gen.next(ans);
    this.answers.clear();
    this.pending = r.done ? [] : r.value;
  }
}
