// The eight abilities added on 2026-12-25 (issue #58), the five rulings that came with them, and what each player is sent.
import { describe, expect, it } from 'vitest';
import { WORLD_DECK, WORLD_DEFS, WorldGame, worldBotAnswer, worldViewFor, type WorldState } from '../src';
import type { GameConfig } from '../src/types';

const config = (n: number, seed = 1): GameConfig => ({ seed, mode: 'open', players: Array.from({ length: n }, (_, i) => ({ name: 'ABCD'[i], isBot: true })) });
const uid = (name: string, strength?: number) => WORLD_DECK.find((c) => c.def.name === name && (strength === undefined || c.strength === strength))!.uid;
const MERCY = uid('Mercy'), SANCTUARY = uid('Sanctuary'), GABRIEL = uid('Gabriel'), MICHAEL = uid('Michael');
const ENVY = uid('Envy'), HUBRIS = uid('Hubris'), AZAZEL = uid('Azazel'), MOLOCH = uid('Moloch');
const LIGHT = uid('Knowledge', 1), LIGHT2 = uid('Knowledge', 2), LIGHT3 = uid('Knowledge', 3), DARK = uid('Legion', 1), DARK2 = uid('Legion', 2), DARK3 = uid('Legion', 3);

interface Slot { uid: number; by?: number }
/**
 * A 3-player table on the first lap, A to act, with these Choirs, hands, Glory and Altar cards.
 * An Altar card with `by` was Offered face up by that seat; without, it is a facedown gift.
 */
function table(d: { choirs?: number[][]; hands?: number[][]; altar?: Slot[]; glory?: number[] }) {
  const g = new WorldGame(config(3), (s: WorldState) => {
    const altar = d.altar ?? [];
    // Three gifts have to be given first; they are swapped for the wanted Altar below.
    const gifts = [uid('Covenant', 1), uid('Covenant', 2), uid('Covenant', 3)];
    const used = new Set([...(d.choirs ?? []).flat(), ...(d.hands ?? []).flat(), ...altar.map((a) => a.uid), ...gifts]);
    s.players.forEach((p, i) => { p.choir = [...(d.choirs?.[i] ?? [])]; p.hand = [gifts[i], ...(d.hands?.[i] ?? [])]; p.glory = d.glory?.[i] ?? 0; });
    s.deck = WORLD_DECK.map((c) => c.uid).filter((u) => !used.has(u));
    s.first = 0;
  });
  for (const x of [...g.pending]) g.answer(x.seat, x.id, [x.options[0].id]);
  g.state.deck.unshift(...g.state.altar.map((a) => a.uid));
  g.state.altar = (d.altar ?? []).map((a) => ({ key: ++g.state.altarSeq, uid: a.uid, facedown: a.by === undefined, by: a.by ?? null, seen: [] }));
  // A's open question still lists the old Altar, so tests that Gather let B go (toB).
  return g;
}
function say(g: WorldGame, seat: number, ...choice: string[]) {
  const d = g.waitingOn(seat)[0];
  if (!d) throw new Error(`Nothing for ${seat}; open: ${g.pending.map((x) => `${x.seat}:${x.tag}`)}`);
  g.answer(seat, d.id, choice);
}
const keyOf = (g: WorldGame, u: number) => g.state.altar.find((a) => a.uid === u)!.key;
const ids = (g: WorldGame) => g.pending[0].options.map((o) => o.id);
const open = (g: WorldGame) => g.pending.map((d) => `${d.seat}:${d.tag}`);
/** B acts first on a table whose Altar was swapped in: A passes, so B's options are the real ones. */
const toB = (g: WorldGame) => { say(g, 0, 'pass'); return g; };
const passTurns = (g: WorldGame) => { while (g.pending[0]?.tag === 'action') say(g, g.pending[0].seat, 'pass'); };
/** A dark Day (a Choir that leans Dark matches it, for the usual 1 Glory): the turns pass with nothing on the Altar, so the world slides and the price is paid from A on. */
const darkDay = (choirs: number[][], glory = [3, 3, 3]) => { const g = table({ choirs, glory }); passTurns(g); return g; };
const publicLog = (g: WorldGame) => g.state.log.filter((e) => e.visibility === 'public').map((e) => e.text).join('\n');
const sees = (g: WorldGame, seat: number | null) => worldViewFor(g.state, seat, g.pending);
/** Everything a seat is sent, as one string, less the cards it may see anyway. */
const sent = (g: WorldGame, seat: number | null) => JSON.stringify({ altar: sees(g, seat).altar, log: sees(g, seat).log, decisions: sees(g, seat).decisions });

describe('the approved texts', () => {
  it('are word for word what Robert approved, and no card is left without an ability', () => {
    const text = (id: string) => WORLD_DEFS.find((d) => d.id === id)!.text;
    expect(text('mercy')).toBe('On a dark Day, gain 1 Glory if you let the player on your right lose nothing.');
    expect(text('sanctuary')).toBe('On a dark Day, if your Choir is all Light, it loses nothing.');
    expect(text('gabriel')).toBe('When you Offer, look at a facedown Altar card, and you may turn it face up.');
    expect(text('michael')).toBe('When you Gather a Dark card, you may discard it and gain 1 Glory.');
    expect(text('envy')).toBe('When you Gather a card another player Offered, gain 1 Glory.');
    expect(text('hubris')).toBe('On a dark Day, you may pay 1 Glory to lose no card.');
    expect(text('azazel')).toBe('When you Offer from your hand, you may Offer facedown.');
    expect(text('moloch')).toBe('When you Gather a Light card, you may discard it and gain 1 Glory.');
    expect(WORLD_DEFS.filter((d) => !d.text || !d.ability)).toEqual([]);
  });
});

describe('Mercy', () => {
  it('may let the player on the right lose nothing, for 1 Glory', () => {
    const g = darkDay([[LIGHT, DARK], [MERCY], []]);
    expect(open(g)).toEqual(['1:mercy']);
    say(g, 1, 'yes');
    expect(g.state.players[0].choir).toEqual([LIGHT, DARK]);
    // B's own Mercy is still lost afterwards: a lone card needs no choice.
    expect(g.state.players[1]).toMatchObject({ glory: 4, choir: [] });
  });
  it('or not, and then a card is lost as usual', () => {
    const g = darkDay([[LIGHT, LIGHT2], [MERCY], []]);
    say(g, 1, 'none');
    expect(open(g)).toEqual(['1:lose']);
    say(g, 1, `card:${LIGHT}`);
    expect(g.state.players[0].choir).toEqual([LIGHT2]);
    expect(g.state.players[1].glory).toBe(3);
  });
  it('earns nothing from a player with no card to lose', () => {
    const g = darkDay([[], [MERCY, LIGHT], [DARK]]);
    expect(open(g)).toEqual(['2:lose']);
    expect(g.state.players[1].glory).toBe(3);
  });
  it('spares only the player on the right, even one whose Cherubim would choose', () => {
    const g = darkDay([[uid('Cherubim', 1), LIGHT], [], [MERCY, LIGHT2]]);
    expect(open(g)).toEqual(['0:lose']); // C is not on A's left
    const h = darkDay([[uid('Cherubim', 1), LIGHT], [MERCY], []]);
    expect(open(h)).toEqual(['1:mercy']);
  });
  it('ruling 1: decides before Hubris pays', () => {
    const g = darkDay([[HUBRIS, LIGHT], [MERCY], []]);
    expect(open(g)).toEqual(['1:mercy']);
    say(g, 1, 'none');
    expect(open(g)).toEqual(['0:hubris']);
    const h = darkDay([[HUBRIS, LIGHT], [MERCY], []]);
    say(h, 1, 'yes');
    expect(h.state.players[0]).toMatchObject({ glory: 4, choir: [HUBRIS, LIGHT] });
  });
  it('ruling 2: can be lost before it gets to spare anyone', () => {
    // The price starts with A, who holds Mercy and would spare C.
    const g = darkDay([[MERCY], [], [LIGHT, LIGHT2]]);
    expect(g.state.players[0].choir).toEqual([]);
    expect(open(g)).toEqual(['0:lose']);
  });
});

describe('Sanctuary', () => {
  it('an all-Light Choir loses nothing; one Dark card breaks it', () => {
    const g = darkDay([[SANCTUARY, LIGHT], [], []]);
    expect(g.state.players[0].choir).toEqual([SANCTUARY, LIGHT]);
    expect(publicLog(g)).toContain("A's Choir is all Light, so it loses nothing (Sanctuary)");
    const h = darkDay([[SANCTUARY, DARK], [], []]);
    expect(h.state.players[0].choir).toEqual([SANCTUARY]);
  });
  it('leaves Mercy nothing to spare', () => {
    const g = darkDay([[SANCTUARY, LIGHT], [MERCY], []]);
    expect(g.state.day).toBe(2);
    expect(g.state.players[1].glory).toBe(3);
  });
});

describe('Hubris', () => {
  it('may pay 1 Glory to lose no card', () => {
    const g = darkDay([[HUBRIS, LIGHT], [], []]);
    expect(open(g)).toEqual(['0:hubris']);
    say(g, 0, 'yes');
    expect(g.state.players[0]).toMatchObject({ glory: 3, choir: [HUBRIS, LIGHT] }); // 3, 1 for a Dark Choir on a dark Day, less 1
  });
  it('or not; and with no Glory there is no choice', () => {
    const g = darkDay([[HUBRIS, DARK], [], []]);
    say(g, 0, 'none');
    expect(open(g)).toEqual(['1:lose']);
    expect(g.state.players[0].glory).toBe(4);
    // Its one Dark card goes without asking.
    const h = darkDay([[HUBRIS, LIGHT3], [], [DARK, DARK2]], [0, 3, 3]);
    expect(open(h)).toEqual(['0:lose']);
    expect(h.state.players[0]).toMatchObject({ glory: 0, choir: [LIGHT3] });
  });
  it('may be paid with Glory the same Evening brought, with Covenant', () => {
    const g = darkDay([[HUBRIS, uid('Covenant', 1)], [], []], [0, 0, 0]);
    expect(g.state.players[0].glory).toBe(2);
    say(g, 0, 'yes');
    expect(g.state.players[0]).toMatchObject({ glory: 1, choir: [HUBRIS, uid('Covenant', 1)] });
  });
  it('with Cherubim: pay first, or choose the card yourself', () => {
    const g = darkDay([[HUBRIS, DARK, uid('Cherubim', 1)], [], []]);
    say(g, 0, 'none');
    expect(open(g)).toEqual(['0:lose']);
  });
});

describe('ruling 3: Scapegoat still reaches a player who was let off', () => {
  const goat = uid('Scapegoat', 1);
  it('by Mercy, by Sanctuary and by Hubris', () => {
    const spared = darkDay([[LIGHT, LIGHT2], [MERCY, goat], []]);
    say(spared, 1, 'yes');
    expect(open(spared)).toEqual(['1:scapegoat']); // B's only Dark card, so the loss itself is forced
    say(spared, 1, `card:${LIGHT}`);
    expect(spared.state.players[0].choir).toEqual([LIGHT2]);
    const sheltered = darkDay([[SANCTUARY, LIGHT], [goat], []]);
    say(sheltered, 1, `card:${SANCTUARY}`);
    expect(sheltered.state.players[0].choir).toEqual([LIGHT]);
    const paid = darkDay([[HUBRIS, LIGHT], [goat], [LIGHT2]]);
    say(paid, 0, 'yes');
    expect(ids(paid)).toEqual([`card:${LIGHT2}`, `card:${HUBRIS}`]);
    say(paid, 1, `card:${HUBRIS}`);
    expect(paid.state.players[0]).toMatchObject({ glory: 3, choir: [LIGHT] });
  });
  it('and Beelzebub is paid only for Light cards that were lost', () => {
    const g = darkDay([[LIGHT], [MERCY, LIGHT2], [uid('Beelzebub', 1), DARK]], [0, 0, 0]);
    say(g, 1, 'yes');
    say(g, 2, `card:${LIGHT2}`);
    say(g, 0, `card:${DARK}`);
    // C: 1 for the match, 1 for B's Light card, none for A's, which was spared.
    expect(g.state.players[2].glory).toBe(2);
  });
  it('and a Sanctuary already taken shelters no one', () => {
    const g = darkDay([[goat], [SANCTUARY, LIGHT, LIGHT2], []]);
    say(g, 0, `card:${SANCTUARY}`);
    expect(open(g)).toEqual(['2:lose']);
  });
});

describe('Envy', () => {
  it("1 Glory for a card another player Offered, not for a gift or your own Offer, once a Day", () => {
    const g = toB(table({ choirs: [[], [ENVY], []], altar: [{ uid: LIGHT, by: 0 }, { uid: LIGHT2, by: 2 }, { uid: LIGHT3, by: 1 }, { uid: DARK }] }));
    say(g, 1, `gather:hand:${keyOf(g, LIGHT)}`);
    expect(g.state.players[1].glory).toBe(1);
    say(g, 2, 'pass'); say(g, 0, 'pass');
    say(g, 1, `gather:hand:${keyOf(g, LIGHT2)}`);
    expect(g.state.players[1].glory).toBe(1);
    for (const u of [LIGHT3, DARK]) {
      const h = toB(table({ choirs: [[], [ENVY], []], altar: [{ uid: LIGHT3, by: 1 }, { uid: DARK }] }));
      say(h, 1, `gather:choir:${keyOf(h, u)}`);
      expect(h.state.players[1].glory).toBe(0);
    }
  });
  it('ruling 4: a gift Gabriel turned face up is not an Offer', () => {
    const g = table({ choirs: [[GABRIEL], [ENVY], []], hands: [[LIGHT]], altar: [{ uid: DARK }] });
    say(g, 0, `offer:${LIGHT}`);
    say(g, 0, 'yes');
    expect(g.state.altar[0]).toMatchObject({ uid: DARK, facedown: false, by: null });
    say(g, 1, `gather:hand:${keyOf(g, DARK)}`);
    expect(g.state.players[1].glory).toBe(0);
  });
  it('works on a facedown Offer, and does not work on a card Temptation takes', () => {
    const g = table({ choirs: [[AZAZEL], [ENVY], []], hands: [[LIGHT]] });
    say(g, 0, `offerdown:${LIGHT}`);
    say(g, 1, `gather:hand:${keyOf(g, LIGHT)}`);
    expect(g.state.players[1].glory).toBe(1);
    const h = toB(table({ choirs: [[LIGHT], [ENVY, uid('Temptation', 2)], []] }));
    say(h, 1, `tempt:${LIGHT}`);
    expect(h.state.players[1].glory).toBe(0);
  });
  it('still pays when it is the card discarded to make room', () => {
    const g = toB(table({ choirs: [[], [ENVY, LIGHT2, LIGHT3, DARK], []], altar: [{ uid: LIGHT, by: 0 }] }));
    say(g, 1, `gather:choir:${keyOf(g, LIGHT)}`);
    say(g, 1, `card:${ENVY}`);
    expect(g.state.players[1].glory).toBe(1);
  });
});

describe('Michael and Moloch', () => {
  it('may discard a Gathered card of their prey color for 1 Glory, once a Day', () => {
    for (const [card, prey, prey2, other] of [[MICHAEL, DARK, DARK2, LIGHT], [MOLOCH, LIGHT, LIGHT2, DARK]]) {
      const g = toB(table({ choirs: [[], [card], []], altar: [{ uid: prey, by: 0 }, { uid: prey2, by: 0 }, { uid: other, by: 0 }] }));
      expect(ids(g).filter((x) => x.startsWith('gather:discard'))).toEqual([`gather:discard:${keyOf(g, prey)}`, `gather:discard:${keyOf(g, prey2)}`]);
      expect(ids(g)).toContain(`gather:hand:${keyOf(g, prey)}`); // "may"
      say(g, 1, `gather:discard:${keyOf(g, prey)}`);
      expect(g.state.players[1]).toMatchObject({ glory: 1, choir: [card] });
      expect(g.state.discard).toContain(prey);
      say(g, 2, 'pass'); say(g, 0, 'pass');
      expect(ids(g).some((x) => x.startsWith('gather:discard'))).toBe(false);
    }
  });
  it('ruling 5: Gather a facedown card, look at it, then decide', () => {
    for (const [zone, yes] of [['hand', true], ['hand', false], ['choir', true], ['choir', false]] as const) {
      const g = toB(table({ choirs: [[], [MICHAEL], []], altar: [{ uid: DARK }] }));
      say(g, 1, `gather:${zone}:${keyOf(g, DARK)}`);
      expect(g.pending[0]).toMatchObject({ seat: 1, tag: 'slay', reveal: [String(DARK)] });
      say(g, 1, yes ? 'yes' : 'none');
      expect(g.state.players[1].glory).toBe(yes ? 1 : 0);
      expect(g.state.discard.includes(DARK)).toBe(yes);
      expect(g.state.players[1][zone].includes(DARK)).toBe(!yes);
    }
  });
  it('asks before making room, and a discard needs no room', () => {
    const full = [MICHAEL, LIGHT, LIGHT2, LIGHT3];
    const g = toB(table({ choirs: [[], full, []], altar: [{ uid: DARK }] }));
    say(g, 1, `gather:choir:${keyOf(g, DARK)}`);
    expect(open(g)).toEqual(['1:slay']);
    say(g, 1, 'yes');
    expect(g.state.players[1].choir).toEqual(full);
  });
  it('stack with Envy, still let Snare draw, and give Lilith and Martyr nothing', () => {
    const g = toB(table({ choirs: [[uid('Snare', 1)], [MOLOCH, ENVY, uid('Martyr', 1)], [uid('Lilith', 1)]], altar: [{ uid: LIGHT, by: 0 }] }));
    say(g, 1, `gather:discard:${keyOf(g, LIGHT)}`);
    expect(g.state.players[1].glory).toBe(2);
    expect(g.state.players.map((p) => p.hand.length)).toEqual([1, 0, 0]);
    expect(g.state.discard).toContain(LIGHT);
  });
  it('do not discard what Temptation takes', () => {
    const g = toB(table({ choirs: [[LIGHT], [MOLOCH, uid('Temptation', 2)], []] }));
    say(g, 1, `tempt:${LIGHT}`);
    expect(g.state.players[1].choir).toEqual([MOLOCH, LIGHT]);
  });
});

describe('Gabriel', () => {
  const start = () => table({ choirs: [[GABRIEL], [], []], hands: [[LIGHT, LIGHT2]], altar: [{ uid: DARK }, { uid: DARK2 }] });
  it('looks at a facedown card of your choice and may turn it face up, once a Day', () => {
    const g = start();
    say(g, 0, `offer:${LIGHT}`);
    expect(g.pending[0]).toMatchObject({ seat: 0, tag: 'gabrielLook' });
    say(g, 0, `altar:${keyOf(g, DARK2)}`);
    expect(g.pending[0]).toMatchObject({ seat: 0, tag: 'gabrielTurn', reveal: [String(DARK2)] });
    say(g, 0, 'yes');
    expect(sees(g, 2).altar.map((a) => a.uid)).toEqual([null, DARK2, LIGHT]);
    say(g, 1, 'pass'); say(g, 2, 'pass');
    say(g, 0, `offer:${LIGHT2}`);
    expect(open(g)).toEqual(['1:action']);
  });
  it('left facedown, only its player ever learns what it was', () => {
    const g = start();
    say(g, 0, `offer:${LIGHT}`);
    const key = keyOf(g, DARK2);
    say(g, 0, `altar:${key}`);
    // While the choice is open, and after it.
    for (const step of ['choosing', 'after']) {
      if (step === 'after') say(g, 0, 'none');
      expect(sees(g, 0).altar.find((a) => a.key === key)!.uid).toBe(DARK2);
      for (const seat of [1, 2, null]) {
        expect(sees(g, seat).altar.filter((a) => a.facedown).map((a) => a.uid)).toEqual([null, null]);
        expect(sent(g, seat)).not.toContain('Legion');
      }
    }
    expect(publicLog(g)).toContain('A looks at a facedown Altar card (Gabriel)');
  });
  it('does nothing with no facedown card, or when Gabriel is the card you Offer', () => {
    const g = table({ choirs: [[GABRIEL], [], []], hands: [[LIGHT]] });
    say(g, 0, `offer:${LIGHT}`);
    expect(open(g)).toEqual(['1:action']);
    const h = start();
    say(h, 0, `offerc:${GABRIEL}`);
    expect(open(h)).toEqual(['1:action']);
  });
  it('works before Belial on the same Offer, so a card it turned up cannot be swapped', () => {
    const g = table({ choirs: [[uid('Belial', 1), GABRIEL], [], []], hands: [[LIGHT, LIGHT2]], altar: [{ uid: DARK }] });
    say(g, 0, `offer:${LIGHT}`);
    expect(open(g)).toEqual(['0:gabrielTurn']);
    say(g, 0, 'yes');
    expect(open(g)).toEqual(['1:action']);
    const h = table({ choirs: [[uid('Belial', 1), GABRIEL], [], []], hands: [[LIGHT, LIGHT2]], altar: [{ uid: DARK }] });
    say(h, 0, `offer:${LIGHT}`);
    say(h, 0, 'none');
    expect(open(h)).toEqual(['0:belialSwap']);
  });
});

describe('Azazel', () => {
  const start = () => table({ choirs: [[AZAZEL, LIGHT3], [], []], hands: [[DARK, DARK2]] });
  it('Offers a hand card facedown once a Day, for the usual Glory; Choir cards only face up', () => {
    const g = start();
    expect(ids(g).filter((x) => x.startsWith('offerdown'))).toEqual([`offerdown:${DARK}`, `offerdown:${DARK2}`]);
    say(g, 0, `offerdown:${DARK}`);
    expect(g.state.players[0].glory).toBe(1);
    expect(g.state.altar[0]).toMatchObject({ uid: DARK, facedown: true, by: 0 });
    say(g, 1, 'pass'); say(g, 2, 'pass');
    expect(ids(g).some((x) => x.startsWith('offerdown'))).toBe(false);
    expect(ids(g)).toContain(`offer:${DARK2}`);
  });
  it('who Offered is public, the card is not, until the Evening', () => {
    const g = start();
    say(g, 0, `offerdown:${DARK}`);
    expect(sees(g, 0).altar[0]).toMatchObject({ uid: DARK, facedown: true, by: 0 });
    for (const seat of [1, 2, null]) {
      expect(sees(g, seat).altar[0]).toMatchObject({ uid: null, facedown: true, by: 0 });
      expect(sent(g, seat)).not.toContain('Legion');
    }
    expect(publicLog(g)).toContain('A Offers a card facedown from their hand and gains 1 Glory (Azazel)');
    passTurns(g);
    expect(publicLog(g)).toContain('The facedown cards are Legion (Dark 1)');
  });
  it("the next player's question does not name it", () => {
    const g = start();
    say(g, 0, `offerdown:${DARK}`);
    expect(g.pending[0].options.find((o) => o.id === `gather:hand:${keyOf(g, DARK)}`)!.label).toBe('Gather the facedown card A Offered into your hand');
  });
  it('Gabriel and Belial may look at a facedown Offer, and a swap tells no one', () => {
    const g = table({ choirs: [[AZAZEL], [uid('Belial', 1)], []], hands: [[DARK], [LIGHT, LIGHT2]] });
    say(g, 0, `offerdown:${DARK}`);
    say(g, 1, `offer:${LIGHT}`);
    const before = g.state.seq;
    say(g, 1, `card:${LIGHT2}`);
    expect(g.state.altar[0]).toMatchObject({ uid: LIGHT2, facedown: true, by: 0, seen: [1] });
    expect(sees(g, 0).altar[0].uid).toBe(null);
    // The numbers of the log lines give nothing away either: leaving the card uses as many.
    const h = table({ choirs: [[AZAZEL], [uid('Belial', 1)], []], hands: [[DARK], [LIGHT, LIGHT2]] });
    say(h, 0, `offerdown:${DARK}`);
    say(h, 1, `offer:${LIGHT}`);
    say(h, 1, 'none');
    expect(h.state.seq).toBe(g.state.seq);
    expect(h.state.seq).toBe(before + 1);
  });
});

describe('what the others can tell from a facedown Gather with Michael or Moloch', () => {
  const gather = (u: number, card: number) => {
    const g = toB(table({ choirs: [[], [card], []], altar: [{ uid: u }] }));
    say(g, 1, `gather:hand:${keyOf(g, u)}`);
    return g;
  };
  it('the holder is asked whatever the card is, so being asked gives nothing away', () => {
    for (const card of [MICHAEL, MOLOCH]) for (const u of [DARK, LIGHT]) expect(open(gather(u, card))).toEqual(['1:slay']);
    const g = gather(LIGHT, MICHAEL);
    expect(ids(g)).toEqual(['none']); // Michael only discards Dark cards
    say(g, 1, 'none');
    expect(g.state.players[1].hand).toContain(LIGHT);
  });
  it('a card kept in hand reads the same to the others, Dark or Light, down to the numbers on the log lines', () => {
    const [a, b] = [DARK, LIGHT].map((u) => {
      const g = gather(u, MICHAEL);
      const asking = [0, 2, null].map((seat) => { const v = sees(g, seat); return { altar: v.altar, log: v.log, decisions: v.decisions, players: v.players }; });
      say(g, 1, 'none');
      return { asking, after: [0, 2, null].map((seat) => { const v = sees(g, seat); return { altar: v.altar, log: v.log, discard: v.discard, players: v.players }; }), next: g.pending[0].id };
    });
    expect(a).toEqual(b);
  });
});

describe('whole games with the site bots', () => {
  it('every seat is only ever sent what it may see', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const g = new WorldGame(config(3 + (seed % 2), seed * 77));
      let q = seed;
      const random = () => (q = (q * 48271) % 2147483647) / 2147483647;
      while (!g.over) {
        const d = g.pending.find((x) => g.waitingOn(x.seat).includes(x))!;
        for (const p of g.state.players) {
          const v = sees(g, p.seat);
          expect(v.decisions.every((x) => x.seat === p.seat)).toBe(true);
          expect(v.log.every((e) => e.visibility === 'public' || e.visibility.includes(p.seat))).toBe(true);
          v.altar.forEach((a, i) => {
            const real = g.state.altar[i];
            expect(a.uid).toBe(!real.facedown || real.seen.includes(p.seat) ? real.uid : null);
          });
        }
        g.answer(d.seat, d.id, worldBotAnswer(g.state, d, random));
      }
    }
  });
});
