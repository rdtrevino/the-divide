import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  CHOIR_LIMIT,
  CHOIR_PAY,
  DAYS,
  DEFAULT_RULES,
  OPEN_SET_ASIDE_EVENTS,
  OPEN_SET_ASIDE_HOSTS,
  STARTING_CHOIR,
  TOKENS_EACH,
  TOKEN_WEIGHT,
} from '../packages/engine/src';

export interface TextFile {
  file: string;
  content: string;
}

export interface Location {
  file: string;
  line: number;
  detail: string;
}

export interface Mismatch {
  category:
    | 'card-sync'
    | 'counts'
    | 'card-colors'
    | 'card-existence'
    | 'timing'
    | 'engine-rule'
    | 'rulebook-consistency';
  subject: string;
  message: string;
  left: Location;
  right: Location;
}

export interface EngineFacts {
  days: number;
  tokensEach: number;
  choirLimit: number;
  startingChoir: number;
  choirPay: number;
  tokenWeight: number;
  openSetAsideHosts: readonly string[];
  openSetAsideEvents: readonly string[];
  minPlayers: number | null;
  maxPlayers: number | null;
  baseHandLimit: number | null;
  dominionHandLimit: number | null;
}

export interface CheckRulesInput {
  rulebook: TextFile;
  cardsJson: TextFile;
  engineCardsJson: TextFile;
  engineTs: TextFile;
  abilitiesTs: TextFile;
  triggersTs: TextFile;
  coreTs: TextFile;
  rulesTs: TextFile;
  engineFacts: EngineFacts;
}

interface CardRecord {
  id: string;
  name: string;
  text: string;
  openGame: boolean;
  alignment?: string;
  value?: number | null;
  cadence?: string;
  oncePerGame?: boolean;
  number?: number;
  numeral?: string;
}

interface CardsFileData {
  version: string;
  date: string;
  hosts: CardRecord[];
  celestials: CardRecord[];
  events: CardRecord[];
  fates?: CardRecord[];
}

interface CardLineEntry {
  cardLine: number;
  fields: Record<string, number>;
}

interface JsonLineIndex {
  topFields: Record<string, number>;
  sections: Record<string, number>;
  cards: Map<string, CardLineEntry>;
}

const TIMING_LABELS = [
  'In the Morning',
  'On your turn',
  'In the Evening',
  'At the Reaping',
  'At the end of the Day',
] as const;

type TimingLabel = (typeof TIMING_LABELS)[number];

const NON_CARD_RULING_TOPICS = new Set([
  'tokens are not cards',
  'no offering, no harvest',
  'scored',
  'activating',
  'the most or least glory',
  'spent cards',
  'exalt',
  'facedown offerings',
  'the anonymous reveal',
  'judgment day',
  'targeting',
  'protection',
]);

function splitLines(content: string): string[] {
  return content.split(/\r?\n/);
}

function findLine(lines: string[], pattern: RegExp, startLine = 1, endLine = lines.length): number | null {
  const from = Math.max(1, startLine);
  const to = Math.min(lines.length, endLine);
  for (let i = from; i <= to; i++) {
    if (pattern.test(lines[i - 1])) return i;
  }
  return null;
}

function lineLoc(file: string, lines: string[], line: number | null, fallbackDetail: string): Location {
  if (line === null) {
    return { file, line: 0, detail: `${fallbackDetail} (not found)` };
  }
  return { file, line, detail: lines[line - 1]?.trim() ?? fallbackDetail };
}

function indexCardJsonLines(content: string): JsonLineIndex {
  const lines = splitLines(content);
  const topFields: Record<string, number> = {};
  const sections: Record<string, number> = {};
  const cards = new Map<string, CardLineEntry>();

  let currentFields: Record<string, number> = {};
  let currentId: string | null = null;
  let currentCardLine = 1;
  let inCardObject = false;

  for (let i = 0; i < lines.length; i++) {
    const lineNo = i + 1;
    const line = lines[i];

    const topMatch = line.match(/^  "(version|date)":/);
    if (topMatch) topFields[topMatch[1]] = lineNo;

    const secMatch = line.match(/^  "(hosts|celestials|events|fates)":\s*\[/);
    if (secMatch) sections[secMatch[1]] = lineNo;

    if (/^    \{\s*$/.test(line)) {
      inCardObject = true;
      currentCardLine = lineNo;
      currentId = null;
      currentFields = {};
      continue;
    }

    if (inCardObject) {
      const fieldMatch = line.match(/^      "([A-Za-z0-9_]+)":\s*(.*)$/);
      if (fieldMatch) {
        const [, key, rawVal] = fieldMatch;
        currentFields[key] = lineNo;
        if (key === 'id') {
          const idMatch = rawVal.match(/^"([^"]+)"/);
          if (idMatch) currentId = idMatch[1];
        }
      }
      if (/^    \},?\s*$/.test(line)) {
        if (currentId) {
          cards.set(currentId, { cardLine: currentCardLine, fields: currentFields });
        }
        inCardObject = false;
        currentId = null;
        currentFields = {};
      }
    }
  }

  return { topFields, sections, cards };
}

function normalizeName(name: string): string {
  return name.trim().toLowerCase().replace(/^the\s+/, '');
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function extractPrimaryTiming(text: string): TimingLabel | null {
  const t = text.trim();
  if (/^In the Morning\b/i.test(t)) return 'In the Morning';
  if (/^On your turn\b/i.test(t)) return 'On your turn';
  if (/^In the Evening\b/i.test(t)) return 'In the Evening';
  if (/^At the end of (?:the|each) Day\b/i.test(t)) return 'At the end of the Day';
  if (/^When another player's Choir would score at the Reaping\b/i.test(t)) return 'At the Reaping';
  return null;
}

function extractCanonicalTiming(phrase: string): TimingLabel | null {
  const p = phrase.trim().toLowerCase();
  for (const label of TIMING_LABELS) {
    if (label.toLowerCase() === p) return label;
  }
  return null;
}

function idToEngineKey(id: string): { prefix: 'H' | 'C' | 'E'; key: string } | null {
  let prefix: 'H' | 'C' | 'E';
  let slug: string;
  if (id.startsWith('host-')) {
    prefix = 'H';
    slug = id.slice(5);
  } else if (id.startsWith('celestial-')) {
    prefix = 'C';
    slug = id.slice(10).replace(/^the-/, '');
  } else if (id.startsWith('event-')) {
    prefix = 'E';
    slug = id.slice(6).replace(/^the-/, '');
  } else {
    return null;
  }
  const key = slug.replace(/-([a-z])/g, (_, ch: string) => ch.toUpperCase());
  return { prefix, key };
}

function extractBlockRange(lines: string[], headerPattern: RegExp): { start: number; end: number } | null {
  const start = findLine(lines, headerPattern);
  if (start === null) return null;
  let depth = 0;
  let sawOpen = false;
  for (let i = start; i <= lines.length; i++) {
    const line = lines[i - 1];
    for (const ch of line) {
      if (ch === '{') {
        depth++;
        sawOpen = true;
      } else if (ch === '}') {
        depth--;
        if (sawOpen && depth === 0) return { start, end: i };
      }
    }
  }
  return { start, end: lines.length };
}

function checkCardSync(
  cardsJson: TextFile,
  engineCardsJson: TextFile,
  cardsData: CardsFileData,
  engineCardsData: CardsFileData,
  cardsIdx: JsonLineIndex,
  engineIdx: JsonLineIndex,
  out: Mismatch[],
): void {
  for (const key of ['version', 'date'] as const) {
    if (cardsData[key] !== engineCardsData[key]) {
      out.push({
        category: 'card-sync',
        subject: `Card data ${key}`,
        message: `Card data ${key} differs between ${cardsJson.file} ("${cardsData[key]}") and ${engineCardsJson.file} ("${engineCardsData[key]}").`,
        left: {
          file: cardsJson.file,
          line: cardsIdx.topFields[key] ?? 1,
          detail: `"${key}": "${cardsData[key]}"`,
        },
        right: {
          file: engineCardsJson.file,
          line: engineIdx.topFields[key] ?? 1,
          detail: `"${key}": "${engineCardsData[key]}"`,
        },
      });
    }
  }

  const decks: Array<'hosts' | 'celestials' | 'events' | 'fates'> = ['hosts', 'celestials', 'events', 'fates'];
  const compareFields: Array<keyof CardRecord> = [
    'name',
    'text',
    'alignment',
    'value',
    'cadence',
    'openGame',
    'oncePerGame',
    'number',
    'numeral',
  ];

  for (const deck of decks) {
    const leftList = cardsData[deck] ?? [];
    const rightList = engineCardsData[deck] ?? [];
    const leftMap = new Map(leftList.map((c) => [c.id, c]));
    const rightMap = new Map(rightList.map((c) => [c.id, c]));

    for (const [id, leftCard] of leftMap) {
      const rightCard = rightMap.get(id);
      if (!rightCard) {
        out.push({
          category: 'card-sync',
          subject: leftCard.name,
          message: `Card "${leftCard.name}" (${id}) is in ${cardsJson.file} but missing from ${engineCardsJson.file}.`,
          left: {
            file: cardsJson.file,
            line: cardsIdx.cards.get(id)?.cardLine ?? cardsIdx.sections[deck] ?? 1,
            detail: `${deck}: ${leftCard.name} (${id})`,
          },
          right: {
            file: engineCardsJson.file,
            line: engineIdx.sections[deck] ?? 1,
            detail: `missing ${id}`,
          },
        });
        continue;
      }

      for (const field of compareFields) {
        if (leftCard[field] !== rightCard[field]) {
          out.push({
            category: 'card-sync',
            subject: leftCard.name,
            message: `Card "${leftCard.name}" field "${field}" differs between ${cardsJson.file} and ${engineCardsJson.file}.`,
            left: {
              file: cardsJson.file,
              line: cardsIdx.cards.get(id)?.fields[field] ?? cardsIdx.cards.get(id)?.cardLine ?? 1,
              detail: `${field}: ${JSON.stringify(leftCard[field])}`,
            },
            right: {
              file: engineCardsJson.file,
              line: engineIdx.cards.get(id)?.fields[field] ?? engineIdx.cards.get(id)?.cardLine ?? 1,
              detail: `${field}: ${JSON.stringify(rightCard[field])}`,
            },
          });
        }
      }
    }

    for (const [id, rightCard] of rightMap) {
      if (!leftMap.has(id)) {
        out.push({
          category: 'card-sync',
          subject: rightCard.name,
          message: `Card "${rightCard.name}" (${id}) is in ${engineCardsJson.file} but missing from ${cardsJson.file}.`,
          left: {
            file: cardsJson.file,
            line: cardsIdx.sections[deck] ?? 1,
            detail: `missing ${id}`,
          },
          right: {
            file: engineCardsJson.file,
            line: engineIdx.cards.get(id)?.cardLine ?? engineIdx.sections[deck] ?? 1,
            detail: `${deck}: ${rightCard.name} (${id})`,
          },
        });
      }
    }
  }
}

function checkDeckAndCounts(
  input: CheckRulesInput,
  cardsData: CardsFileData,
  cardsIdx: JsonLineIndex,
  out: Mismatch[],
): void {
  const rbLines = splitLines(input.rulebook.content);
  const engLines = splitLines(input.engineTs.content);
  const coreLines = splitLines(input.coreTs.content);
  const rulesLines = splitLines(input.rulesTs.content);
  const facts = input.engineFacts;

  const activeHosts = cardsData.hosts.filter((h) => h.openGame);
  const activeCelestials = cardsData.celestials.filter((c) => c.openGame);
  const activeEvents = cardsData.events.filter((e) => e.openGame);

  const engineActiveHosts = cardsData.hosts.filter((h) => !facts.openSetAsideHosts.includes(h.id));
  const engineActiveEvents = cardsData.events.filter((e) => !facts.openSetAsideEvents.includes(e.id));

  const setAsideHostLine = findLine(engLines, /OPEN_SET_ASIDE_HOSTS/);
  const setAsideEventLine = findLine(engLines, /OPEN_SET_ASIDE_EVENTS/);
  const playerBoundsLine = findLine(engLines, /cfg\.players\.length/);
  const daysLine = findLine(engLines, /export const DAYS\b/);
  const tokensEachLine = findLine(rulesLines, /tokensEach\s*:/);
  const startingChoirLine = findLine(engLines, /export const STARTING_CHOIR\b/);
  const choirLimitLine = findLine(coreLines, /export const CHOIR_LIMIT\b/);
  const handLimitLine = findLine(coreLines, /export const baseHandLimit\b/);
  const choirPayLine = findLine(engLines, /export const CHOIR_PAY\b/);
  const tokenWeightLine = findLine(engLines, /export const TOKEN_WEIGHT\b/);

  // 1. Check cards.json openGame matches engine OPEN_SET_ASIDE lists
  for (const h of cardsData.hosts) {
    const inEngine = !facts.openSetAsideHosts.includes(h.id);
    if (h.openGame !== inEngine) {
      out.push({
        category: 'counts',
        subject: `Host deck membership (${h.name})`,
        message: `Host card "${h.name}" has openGame=${h.openGame} in ${input.cardsJson.file}, but engine OPEN_SET_ASIDE_HOSTS ${inEngine ? 'includes' : 'excludes'} it.`,
        left: {
          file: input.cardsJson.file,
          line: cardsIdx.cards.get(h.id)?.fields.openGame ?? cardsIdx.cards.get(h.id)?.cardLine ?? 1,
          detail: `"openGame": ${h.openGame}`,
        },
        right: lineLoc(input.engineTs.file, engLines, setAsideHostLine, 'OPEN_SET_ASIDE_HOSTS'),
      });
    }
  }
  for (const e of cardsData.events) {
    const inEngine = !facts.openSetAsideEvents.includes(e.id);
    if (e.openGame !== inEngine) {
      out.push({
        category: 'counts',
        subject: `Event deck membership (${e.name})`,
        message: `Event card "${e.name}" has openGame=${e.openGame} in ${input.cardsJson.file}, but engine OPEN_SET_ASIDE_EVENTS ${inEngine ? 'includes' : 'excludes'} it.`,
        left: {
          file: input.cardsJson.file,
          line: cardsIdx.cards.get(e.id)?.fields.openGame ?? cardsIdx.cards.get(e.id)?.cardLine ?? 1,
          detail: `"openGame": ${e.openGame}`,
        },
        right: lineLoc(input.engineTs.file, engLines, setAsideEventLine, 'OPEN_SET_ASIDE_EVENTS'),
      });
    }
  }

  if (facts.minPlayers === null || facts.maxPlayers === null) {
    out.push({
      category: 'counts',
      subject: 'Player count',
      message: `Expected player-count check was not found in ${input.engineTs.file}; cannot verify rulebook player count.`,
      left: { file: input.rulebook.file, line: 0, detail: 'player count check skipped (engine bounds missing)' },
      right: lineLoc(input.engineTs.file, engLines, playerBoundsLine, 'cfg.players.length check'),
    });
  }
  if (facts.baseHandLimit === null || facts.dominionHandLimit === null) {
    out.push({
      category: 'counts',
      subject: 'Hand limit',
      message: `Expected baseHandLimit definition was not found in ${input.coreTs.file}; cannot verify rulebook hand limits.`,
      left: { file: input.rulebook.file, line: 0, detail: 'hand limit check skipped (engine limits missing)' },
      right: lineLoc(input.coreTs.file, coreLines, handLimitLine, 'baseHandLimit'),
    });
  }

  const seen = {
    playerHeader: false,
    hostDeckCount: false,
    hostColorBreakdown: false,
    offeringValues: false,
    celestialCount: false,
    eventCount: false,
    days: false,
    tokensEach: false,
    tokenPool: false,
    choirLimits: false,
    handLimit: false,
    dominionHandLimit: false,
    choirPay: false,
    tokenWeight: false,
  };

  // 2. Scan rulebook for player count, deck counts, and numeric rules
  for (let i = 0; i < rbLines.length; i++) {
    const lineNo = i + 1;
    const line = rbLines[i];

    // Player count: "**Players:** 3 or 4" or "| **Base game** | 3 or 4 |"
    const playerHeader = line.match(/\*\*Players:\*\*\s*(\d+)\s*(?:or|to|–|-)\s*(\d+)/i);
    if (playerHeader) {
      seen.playerHeader = true;
      const min = Number(playerHeader[1]);
      const max = Number(playerHeader[2]);
      if (facts.minPlayers !== null && facts.maxPlayers !== null && (min !== facts.minPlayers || max !== facts.maxPlayers)) {
        out.push({
          category: 'counts',
          subject: 'Player count',
          message: `Rulebook states ${min}–${max} players, but engine allows ${facts.minPlayers}–${facts.maxPlayers}.`,
          left: { file: input.rulebook.file, line: lineNo, detail: line.trim() },
          right: lineLoc(input.engineTs.file, engLines, playerBoundsLine, `${facts.minPlayers}..${facts.maxPlayers}`),
        });
      }
    }
    const modeRow = line.match(/^\|\s*\*\*(Base game|Advanced game)\*\*\s*\|\s*(\d+)\s*(?:or|to|–|-)\s*(\d+)\s*\|/i);
    if (modeRow) {
      const min = Number(modeRow[2]);
      const max = Number(modeRow[3]);
      if (facts.minPlayers !== null && facts.maxPlayers !== null && (min !== facts.minPlayers || max !== facts.maxPlayers)) {
        out.push({
          category: 'counts',
          subject: `Player count (${modeRow[1]})`,
          message: `Rulebook ${modeRow[1]} states ${min}–${max} players, but engine allows ${facts.minPlayers}–${facts.maxPlayers}.`,
          left: { file: input.rulebook.file, line: lineNo, detail: line.trim() },
          right: lineLoc(input.engineTs.file, engLines, playerBoundsLine, `${facts.minPlayers}..${facts.maxPlayers}`),
        });
      }
    }

    // Host deck count (only deck-size statements, not card-effect text like "reveal 3 Host cards")
    const hostCountMatch =
      line.match(/deck of (\d+)\s+Host cards\b/i) ??
      line.match(/^\*\s*\*\*(\d+)\s+Host cards:\*\*/i) ??
      line.match(/Shuffle the Host deck\*\*\s*\((\d+)\s+cards\)/i);
    if (hostCountMatch) {
      seen.hostDeckCount = true;
      const stated = Number(hostCountMatch[1]);
      if (stated !== activeHosts.length) {
        out.push({
          category: 'counts',
          subject: 'Host deck count',
          message: `Rulebook states ${stated} Host cards, but ${input.cardsJson.file} has ${activeHosts.length} active Host cards.`,
          left: { file: input.rulebook.file, line: lineNo, detail: line.trim() },
          right: {
            file: input.cardsJson.file,
            line: cardsIdx.sections.hosts ?? 1,
            detail: `${activeHosts.length} active Host cards (openGame: true)`,
          },
        });
      }
      if (stated !== engineActiveHosts.length) {
        out.push({
          category: 'counts',
          subject: 'Host deck count (engine)',
          message: `Rulebook states ${stated} Host cards, but engine deals ${engineActiveHosts.length} Host cards.`,
          left: { file: input.rulebook.file, line: lineNo, detail: line.trim() },
          right: {
            file: input.engineTs.file,
            line: setAsideHostLine ?? 0,
            detail: `${engineActiveHosts.length} active Host cards`,
          },
        });
      }
    }

    // Host color breakdown: "34 Light, 34 Dark, and Acolyte"
    const breakdownMatch = line.match(/(\d+)\s+Light,\s+(\d+)\s+Dark,\s+and\s+([A-Z][a-z]+)/);
    if (breakdownMatch) {
      seen.hostColorBreakdown = true;
      const statedLight = Number(breakdownMatch[1]);
      const statedDark = Number(breakdownMatch[2]);
      const varCardName = breakdownMatch[3];
      const actualLight = activeHosts.filter((h) => h.alignment === 'light').length;
      const actualDark = activeHosts.filter((h) => h.alignment === 'dark').length;
      const actualVar = activeHosts.filter((h) => h.alignment === 'variable');
      if (
        statedLight !== actualLight ||
        statedDark !== actualDark ||
        actualVar.length !== 1 ||
        actualVar[0].name.toLowerCase() !== varCardName.toLowerCase()
      ) {
        out.push({
          category: 'counts',
          subject: 'Host color breakdown',
          message: `Rulebook states ${statedLight} Light, ${statedDark} Dark, and ${varCardName}; ${input.cardsJson.file} has ${actualLight} Light, ${actualDark} Dark, and ${actualVar.length} variable (${actualVar.map((c) => c.name).join(', ') || 'none'}).`,
          left: { file: input.rulebook.file, line: lineNo, detail: line.trim() },
          right: {
            file: input.cardsJson.file,
            line: cardsIdx.sections.hosts ?? 1,
            detail: `${actualLight} light, ${actualDark} dark, ${actualVar.length} variable`,
          },
        });
      }
    }

    // Offering values: "Light +1 or Dark +1; Hymn and Lamentation are +2."
    const valMatch = line.match(/Light \+(\d+) or Dark \+(\d+);\s*([A-Z][a-z]+)\s+and\s+([A-Z][a-z]+)\s+are\s+\+(\d+)/);
    if (valMatch) {
      seen.offeringValues = true;
      const baseVal = Number(valMatch[1]);
      const highCards = new Set([valMatch[3].toLowerCase(), valMatch[4].toLowerCase()]);
      const highVal = Number(valMatch[5]);
      for (const h of activeHosts) {
        const expected = highCards.has(h.name.toLowerCase()) ? highVal : baseVal;
        if (h.value !== expected) {
          out.push({
            category: 'counts',
            subject: `Offering value (${h.name})`,
            message: `Rulebook implies Offering value +${expected} for "${h.name}", but ${input.cardsJson.file} has value ${h.value}.`,
            left: { file: input.rulebook.file, line: lineNo, detail: line.trim() },
            right: {
              file: input.cardsJson.file,
              line: cardsIdx.cards.get(h.id)?.fields.value ?? cardsIdx.cards.get(h.id)?.cardLine ?? 1,
              detail: `"value": ${h.value}`,
            },
          });
        }
      }
    }

    // Celestial count (only deck-size statements)
    const celCountMatch = line.match(/\*\*(\d+)\s+Celestial cards?\*\*/i);
    if (celCountMatch) {
      seen.celestialCount = true;
      const stated = Number(celCountMatch[1]);
      if (stated !== activeCelestials.length) {
        out.push({
          category: 'counts',
          subject: 'Celestial deck count',
          message: `Rulebook states ${stated} Celestial cards, but ${input.cardsJson.file} has ${activeCelestials.length} active Celestials.`,
          left: { file: input.rulebook.file, line: lineNo, detail: line.trim() },
          right: {
            file: input.cardsJson.file,
            line: cardsIdx.sections.celestials ?? 1,
            detail: `${activeCelestials.length} active Celestials`,
          },
        });
      }
    }

    // Event count (only deck-size statements, not card-effect text like "top 2 Event cards")
    const evCountMatch =
      line.match(/\*\*(\d+)\s+Event cards?\*\*/i) ?? line.match(/shuffle the (\d+)\s+Events\b/i);
    if (evCountMatch) {
      seen.eventCount = true;
      const stated = Number(evCountMatch[1]);
      if (stated !== activeEvents.length || stated !== engineActiveEvents.length) {
        out.push({
          category: 'counts',
          subject: 'Event deck count',
          message: `Rulebook states ${stated} Event cards, but card data has ${activeEvents.length} and engine has ${engineActiveEvents.length}.`,
          left: { file: input.rulebook.file, line: lineNo, detail: line.trim() },
          right: {
            file: input.engineTs.file,
            line: setAsideEventLine ?? 0,
            detail: `${engineActiveEvents.length} active Events`,
          },
        });
      }
    }

    // Days per game
    const daysMatch =
      line.match(/lasts\s+\*\*(\d+)\s+Days\*\*/i) ??
      line.match(/lasts\s+(\d+)\s+Days\b/i) ??
      line.match(/The Tide track:\*\*\s*(\d+)\s+spaces/i);
    if (daysMatch) {
      seen.days = true;
      const stated = Number(daysMatch[1]);
      if (stated !== facts.days) {
        out.push({
          category: 'counts',
          subject: 'Days per game',
          message: `Rulebook states ${stated} Days, but engine DAYS is ${facts.days}.`,
          left: { file: input.rulebook.file, line: lineNo, detail: line.trim() },
          right: lineLoc(input.engineTs.file, engLines, daysLine, `DAYS = ${facts.days}`),
        });
      }
    }

    // Tokens dealt per player
    const tokensDealMatch = line.match(/deal\s+\*\*(\d+)\s+to each player\*\*/i);
    if (tokensDealMatch) {
      seen.tokensEach = true;
      const stated = Number(tokensDealMatch[1]);
      if (stated !== facts.tokensEach) {
        out.push({
          category: 'counts',
          subject: 'Allegiance tokens per player',
          message: `Rulebook states ${stated} tokens per player, but engine tokensEach is ${facts.tokensEach}.`,
          left: { file: input.rulebook.file, line: lineNo, detail: line.trim() },
          right: lineLoc(input.rulesTs.file, rulesLines, tokensEachLine, `tokensEach: ${facts.tokensEach}`),
        });
      }
    }

    // Token pool counts
    const poolMatch = line.match(/(\d+)\s+allegiance tokens:\*\*\s*(\d+)\s+Light and (\d+)\s+Dark \(use (\d+) of each with 3 players\)/i);
    if (poolMatch) {
      seen.tokenPool = true;
      const total4 = Number(poolMatch[1]);
      const half4L = Number(poolMatch[2]);
      const half4D = Number(poolMatch[3]);
      const half3 = Number(poolMatch[4]);
      const expTotal4 = facts.tokensEach * 4;
      const expHalf4 = expTotal4 / 2;
      const expHalf3 = (facts.tokensEach * 3) / 2;
      if (total4 !== expTotal4 || half4L !== expHalf4 || half4D !== expHalf4 || half3 !== expHalf3) {
        out.push({
          category: 'counts',
          subject: 'Allegiance token pool size',
          message: `Rulebook token pool (${total4} total: ${half4L}/${half4D} for 4p, ${half3} each for 3p) disagrees with engine tokensEach=${facts.tokensEach}.`,
          left: { file: input.rulebook.file, line: lineNo, detail: line.trim() },
          right: lineLoc(input.rulesTs.file, rulesLines, tokensEachLine, `tokensEach: ${facts.tokensEach}`),
        });
      }
    }

    // Choir limit and starting Choir
    const choirMatch = line.match(/up to (\d+) face-up (?:Host )?cards;\s*you start with (\d+)/i);
    if (choirMatch) {
      seen.choirLimits = true;
      const limit = Number(choirMatch[1]);
      const start = Number(choirMatch[2]);
      if (limit !== facts.choirLimit) {
        out.push({
          category: 'counts',
          subject: 'Choir limit',
          message: `Rulebook states Choir limit ${limit}, but engine CHOIR_LIMIT is ${facts.choirLimit}.`,
          left: { file: input.rulebook.file, line: lineNo, detail: line.trim() },
          right: lineLoc(input.coreTs.file, coreLines, choirLimitLine, `CHOIR_LIMIT = ${facts.choirLimit}`),
        });
      }
      if (start !== facts.startingChoir) {
        out.push({
          category: 'counts',
          subject: 'Starting Choir size',
          message: `Rulebook states starting Choir of ${start}, but engine STARTING_CHOIR is ${facts.startingChoir}.`,
          left: { file: input.rulebook.file, line: lineNo, detail: line.trim() },
          right: lineLoc(input.engineTs.file, engLines, startingChoirLine, `STARTING_CHOIR = ${facts.startingChoir}`),
        });
      }
    }

    // Hand limits
    const baseHandMatch = line.match(/(?:hand limit of|normally)\s+(\d+)/i);
    if (baseHandMatch) {
      seen.handLimit = true;
      const stated = Number(baseHandMatch[1]);
      if (facts.baseHandLimit !== null && stated !== facts.baseHandLimit) {
        out.push({
          category: 'counts',
          subject: 'Hand limit',
          message: `Rulebook states hand limit ${stated}, but engine baseHandLimit is ${facts.baseHandLimit}.`,
          left: { file: input.rulebook.file, line: lineNo, detail: line.trim() },
          right: lineLoc(input.coreTs.file, coreLines, handLimitLine, `baseHandLimit = ${facts.baseHandLimit}`),
        });
      }
    }
    const domHandMatch = line.match(/The Dominion takes a hand of (\d+)/i);
    if (domHandMatch) {
      seen.dominionHandLimit = true;
      const stated = Number(domHandMatch[1]);
      if (facts.dominionHandLimit !== null && stated !== facts.dominionHandLimit) {
        out.push({
          category: 'counts',
          subject: 'The Dominion hand limit',
          message: `Rulebook states The Dominion hand of ${stated}, but engine baseHandLimit gives ${facts.dominionHandLimit}.`,
          left: { file: input.rulebook.file, line: lineNo, detail: line.trim() },
          right: lineLoc(input.coreTs.file, coreLines, handLimitLine, `dominion = ${facts.dominionHandLimit}`),
        });
      }
    }

    // Choir scoring per winning card
    const payMatch = line.match(/scores (\d+) Glory\b/i);
    if (payMatch && /Choir|Reaping/i.test(line)) {
      seen.choirPay = true;
      const stated = Number(payMatch[1]);
      if (stated !== facts.choirPay) {
        out.push({
          category: 'counts',
          subject: 'Choir Reaping payout',
          message: `Rulebook states Choir cards score ${stated} Glory, but engine CHOIR_PAY is ${facts.choirPay}.`,
          left: { file: input.rulebook.file, line: lineNo, detail: line.trim() },
          right: lineLoc(input.engineTs.file, engLines, choirPayLine, `CHOIR_PAY = ${facts.choirPay}`),
        });
      }
    }

    // Token Offer weight
    const weightMatch = line.match(/token counts (?:\*\*)?(\d+)(?:\*\*)? for its color/i);
    if (weightMatch) {
      seen.tokenWeight = true;
      const stated = Number(weightMatch[1]);
      if (stated !== facts.tokenWeight) {
        out.push({
          category: 'counts',
          subject: 'Offered token weight',
          message: `Rulebook states Offered token counts ${stated}, but engine TOKEN_WEIGHT is ${facts.tokenWeight}.`,
          left: { file: input.rulebook.file, line: lineNo, detail: line.trim() },
          right: lineLoc(input.engineTs.file, engLines, tokenWeightLine, `TOKEN_WEIGHT = ${facts.tokenWeight}`),
        });
      }
    }
  }

  const requiredRulebookStatements: Array<[keyof typeof seen, string, Location]> = [
    ['playerHeader', 'Player count', lineLoc(input.engineTs.file, engLines, playerBoundsLine, 'player count bounds')],
    ['hostDeckCount', 'Host deck count', { file: input.cardsJson.file, line: cardsIdx.sections.hosts ?? 1, detail: `${activeHosts.length} active Host cards` }],
    ['hostColorBreakdown', 'Host color breakdown', { file: input.cardsJson.file, line: cardsIdx.sections.hosts ?? 1, detail: 'Host alignment breakdown' }],
    ['offeringValues', 'Offering values', { file: input.cardsJson.file, line: cardsIdx.sections.hosts ?? 1, detail: 'Host Offering values' }],
    ['celestialCount', 'Celestial deck count', { file: input.cardsJson.file, line: cardsIdx.sections.celestials ?? 1, detail: `${activeCelestials.length} active Celestials` }],
    ['eventCount', 'Event deck count', lineLoc(input.engineTs.file, engLines, setAsideEventLine, `${engineActiveEvents.length} active Events`)],
    ['days', 'Days per game', lineLoc(input.engineTs.file, engLines, daysLine, `DAYS = ${facts.days}`)],
    ['tokensEach', 'Allegiance tokens per player', lineLoc(input.rulesTs.file, rulesLines, tokensEachLine, `tokensEach: ${facts.tokensEach}`)],
    ['tokenPool', 'Allegiance token pool size', lineLoc(input.rulesTs.file, rulesLines, tokensEachLine, `tokensEach: ${facts.tokensEach}`)],
    ['choirLimits', 'Choir size and limit', lineLoc(input.coreTs.file, coreLines, choirLimitLine, `CHOIR_LIMIT = ${facts.choirLimit}`)],
    ['handLimit', 'Hand limit', lineLoc(input.coreTs.file, coreLines, handLimitLine, 'baseHandLimit')],
    ['dominionHandLimit', 'The Dominion hand limit', lineLoc(input.coreTs.file, coreLines, handLimitLine, 'The Dominion hand limit')],
    ['choirPay', 'Choir Reaping payout', lineLoc(input.engineTs.file, engLines, choirPayLine, `CHOIR_PAY = ${facts.choirPay}`)],
    ['tokenWeight', 'Offered token weight', lineLoc(input.engineTs.file, engLines, tokenWeightLine, `TOKEN_WEIGHT = ${facts.tokenWeight}`)],
  ];
  for (const [key, subject, right] of requiredRulebookStatements) {
    if (!seen[key]) {
      out.push({
        category: 'counts',
        subject,
        message: `Expected statement not found in ${input.rulebook.file} for ${subject}; could not verify against cards/engine.`,
        left: { file: input.rulebook.file, line: 0, detail: `expected statement for ${subject} not found` },
        right,
      });
    }
  }
}

function checkCardColors(
  input: CheckRulesInput,
  cardsData: CardsFileData,
  cardsIdx: JsonLineIndex,
  out: Mismatch[],
): void {
  const activeHosts = cardsData.hosts.filter((h) => h.openGame);
  const neutralActiveHosts = activeHosts.filter((h) => h.alignment === 'neutral');
  if (neutralActiveHosts.length > 0) return;

  const rbLines = splitLines(input.rulebook.content);
  const everyLightOrDarkLine = findLine(rbLines, /Every card is Light or Dark/i);
  const neutralCardPattern = /\bNeutral\s+(?:Host\s+)?cards?\b/i;

  for (let i = 0; i < rbLines.length; i++) {
    const lineNo = i + 1;
    const line = rbLines[i];
    if (!neutralCardPattern.test(line)) continue;
    const rowNameMatch = line.match(/^\|\s*\*\*([^*]+)\*\*\s*\|/);
    const subject = rowNameMatch ? rowNameMatch[1].trim() : `Rulebook line ${lineNo}`;
    out.push({
      category: 'card-colors',
      subject,
      message: `${input.rulebook.file}:${lineNo} mentions "Neutral cards", but 0 active Host cards in ${input.cardsJson.file} are Neutral (every active card is Light or Dark).`,
      left: { file: input.rulebook.file, line: lineNo, detail: line.trim() },
      right: {
        file: input.cardsJson.file,
        line: cardsIdx.sections.hosts ?? 1,
        detail: everyLightOrDarkLine !== null
          ? `0 active Host cards have alignment "neutral" (rulebook:${everyLightOrDarkLine} says "Every card is Light or Dark")`
          : '0 active Host cards have alignment "neutral"',
      },
    });
  }

  const allActive = [
    ...cardsData.hosts.filter((c) => c.openGame),
    ...cardsData.celestials.filter((c) => c.openGame),
    ...cardsData.events.filter((c) => c.openGame),
  ];
  for (const card of allActive) {
    if (!neutralCardPattern.test(card.text)) continue;
    const textLine = cardsIdx.cards.get(card.id)?.fields.text ?? cardsIdx.cards.get(card.id)?.cardLine ?? 1;
    out.push({
      category: 'card-colors',
      subject: card.name,
      message: `Active card "${card.name}" in ${input.cardsJson.file}:${textLine} mentions "Neutral cards", but 0 active Host cards are Neutral.`,
      left: { file: input.cardsJson.file, line: textLine, detail: `"text": ${JSON.stringify(card.text)}` },
      right: everyLightOrDarkLine !== null
        ? lineLoc(input.rulebook.file, rbLines, everyLightOrDarkLine, 'Every card is Light or Dark.')
        : { file: input.cardsJson.file, line: cardsIdx.sections.hosts ?? 1, detail: '0 active Host cards have alignment "neutral"' },
    });
  }
}

function checkTablesAndExistence(
  input: CheckRulesInput,
  cardsData: CardsFileData,
  cardsIdx: JsonLineIndex,
  out: Mismatch[],
): void {
  const rbLines = splitLines(input.rulebook.content);
  const activeHosts = cardsData.hosts.filter((h) => h.openGame);
  const activeCelestials = cardsData.celestials.filter((c) => c.openGame);
  const activeEvents = cardsData.events.filter((e) => e.openGame);

  const activeByNorm = new Map<string, CardRecord>();
  for (const c of [...activeHosts, ...activeCelestials, ...activeEvents]) {
    activeByNorm.set(normalizeName(c.name), c);
  }
  const retiredByNorm = new Map<string, CardRecord>();
  for (const c of [...cardsData.hosts, ...cardsData.celestials, ...cardsData.events].filter((x) => !x.openGame)) {
    retiredByNorm.set(normalizeName(c.name), c);
  }

  // 1. Celestials table
  const celSectionStart = findLine(rbLines, /^##\s+\*\*Advanced:.*Celestials\*\*/i);
  const seenCelestials = new Set<string>();
  if (celSectionStart === null) {
    out.push({
      category: 'card-existence',
      subject: 'Celestials table',
      message: `Expected Celestials table section not found in ${input.rulebook.file}.`,
      left: { file: input.rulebook.file, line: 0, detail: 'expected Celestials section heading not found' },
      right: { file: input.cardsJson.file, line: cardsIdx.sections.celestials ?? 1, detail: `${activeCelestials.length} active Celestials` },
    });
  } else {
    for (let i = celSectionStart; i < rbLines.length; i++) {
      const lineNo = i + 1;
      const line = rbLines[i];
      if (/^##\s+/.test(line)) break;
      const m = line.match(/^\|\s*\*\*([IVX]+)\.\s+([^*]+)\*\*\s*\|\s*(.+?)\s*\|$/);
      if (!m) continue;
      const [, numeral, rawName, power] = m;
      const name = rawName.trim();
      const card = activeCelestials.find((c) => normalizeName(c.name) === normalizeName(name));
      if (!card) {
        out.push({
          category: 'card-existence',
          subject: name,
          message: `Rulebook Celestials table lists "${name}", which is not an active Celestial in ${input.cardsJson.file}.`,
          left: { file: input.rulebook.file, line: lineNo, detail: line.trim() },
          right: { file: input.cardsJson.file, line: cardsIdx.sections.celestials ?? 1, detail: 'not in active celestials' },
        });
        continue;
      }
      seenCelestials.add(card.id);
      if (card.numeral && card.numeral !== numeral) {
        out.push({
          category: 'card-existence',
          subject: card.name,
          message: `Celestial "${card.name}" numeral is ${numeral} in rulebook vs ${card.numeral} in ${input.cardsJson.file}.`,
          left: { file: input.rulebook.file, line: lineNo, detail: `${numeral}. ${name}` },
          right: {
            file: input.cardsJson.file,
            line: cardsIdx.cards.get(card.id)?.fields.numeral ?? cardsIdx.cards.get(card.id)?.cardLine ?? 1,
            detail: `"numeral": "${card.numeral}"`,
          },
        });
      }
      if (card.text.trim() !== power.trim()) {
        out.push({
          category: 'card-sync',
          subject: card.name,
          message: `Celestial "${card.name}" text in rulebook table differs from ${input.cardsJson.file}.`,
          left: { file: input.rulebook.file, line: lineNo, detail: power.trim() },
          right: {
            file: input.cardsJson.file,
            line: cardsIdx.cards.get(card.id)?.fields.text ?? cardsIdx.cards.get(card.id)?.cardLine ?? 1,
            detail: card.text,
          },
        });
      }
    }
    for (const card of activeCelestials) {
      if (!seenCelestials.has(card.id)) {
        out.push({
          category: 'card-existence',
          subject: card.name,
          message: `Active Celestial "${card.name}" in ${input.cardsJson.file} is missing from the rulebook Celestials table.`,
          left: { file: input.rulebook.file, line: celSectionStart, detail: 'missing from Celestials table' },
          right: {
            file: input.cardsJson.file,
            line: cardsIdx.cards.get(card.id)?.cardLine ?? 1,
            detail: card.name,
          },
        });
      }
    }
  }

  // 2. Events table
  const evSectionStart = findLine(rbLines, /^##\s+\*\*Advanced:\s*Event Cards\*\*/i);
  const seenEvents = new Set<string>();
  if (evSectionStart === null) {
    out.push({
      category: 'card-existence',
      subject: 'Events table',
      message: `Expected Events table section not found in ${input.rulebook.file}.`,
      left: { file: input.rulebook.file, line: 0, detail: 'expected Events section heading not found' },
      right: { file: input.cardsJson.file, line: cardsIdx.sections.events ?? 1, detail: `${activeEvents.length} active Events` },
    });
  } else {
    for (let i = evSectionStart; i < rbLines.length; i++) {
      const lineNo = i + 1;
      const line = rbLines[i];
      if (/^##\s+/.test(line)) break;
      const m = line.match(/^\|\s*\*\*([^*]+)\*\*\s*\|\s*(.+?)\s*\|$/);
      if (!m) continue;
      const [, rawName, effect] = m;
      const name = rawName.trim();
      const card = activeEvents.find((e) => normalizeName(e.name) === normalizeName(name));
      if (!card) {
        out.push({
          category: 'card-existence',
          subject: name,
          message: `Rulebook Events table lists "${name}", which is not an active Event in ${input.cardsJson.file}.`,
          left: { file: input.rulebook.file, line: lineNo, detail: line.trim() },
          right: { file: input.cardsJson.file, line: cardsIdx.sections.events ?? 1, detail: 'not in active events' },
        });
        continue;
      }
      seenEvents.add(card.id);
      if (card.text.trim() !== effect.trim()) {
        out.push({
          category: 'card-sync',
          subject: card.name,
          message: `Event "${card.name}" text in rulebook table differs from ${input.cardsJson.file}.`,
          left: { file: input.rulebook.file, line: lineNo, detail: effect.trim() },
          right: {
            file: input.cardsJson.file,
            line: cardsIdx.cards.get(card.id)?.fields.text ?? cardsIdx.cards.get(card.id)?.cardLine ?? 1,
            detail: card.text,
          },
        });
      }
    }
    for (const card of activeEvents) {
      if (!seenEvents.has(card.id)) {
        out.push({
          category: 'card-existence',
          subject: card.name,
          message: `Active Event "${card.name}" in ${input.cardsJson.file} is missing from the rulebook Events table.`,
          left: { file: input.rulebook.file, line: evSectionStart, detail: 'missing from Events table' },
          right: {
            file: input.cardsJson.file,
            line: cardsIdx.cards.get(card.id)?.cardLine ?? 1,
            detail: card.name,
          },
        });
      }
    }
  }

  // 3. Rulings headings: every named card must exist and be active
  const rulingsStart = findLine(rbLines, /^##\s+\*\*Rulings\*\*/i);
  if (rulingsStart === null) {
    out.push({
      category: 'card-existence',
      subject: 'Rulings section',
      message: `Expected Rulings section not found in ${input.rulebook.file}.`,
      left: { file: input.rulebook.file, line: 0, detail: 'expected Rulings section heading not found' },
      right: { file: input.cardsJson.file, line: cardsIdx.sections.hosts ?? 1, detail: 'active cards' },
    });
  } else {
    for (let i = rulingsStart; i < rbLines.length; i++) {
      const lineNo = i + 1;
      const line = rbLines[i];
      if (/^##\s+/.test(line)) break;
      const m = line.match(/^\*\*([^*]+?)\.\*\*\s+(.*)$/);
      if (!m) continue;
      const heading = m[1].trim();
      const body = m[2].trim();

      if (heading.toLowerCase() === 'spent cards') {
        const spentMatch = body.match(/\(([^)]+)\)/);
        const storeMatch = body.match(/Stores\s*\(([^)]+)\)/i);
        const listed = new Set<string>();
        for (const group of [spentMatch?.[1], storeMatch?.[1]]) {
          if (!group) continue;
          for (const part of group.split(/,\s*|\s+and\s+/i)) {
            if (part.trim()) listed.add(normalizeName(part));
          }
        }
        const actualSpent = activeHosts.filter((h) => /then discard (?:this card|it)\b/i.test(h.text));
        for (const h of actualSpent) {
          if (!listed.has(normalizeName(h.name))) {
            out.push({
              category: 'card-existence',
              subject: `Spent cards (${h.name})`,
              message: `Host card "${h.name}" says "then discard this card/it" in ${input.cardsJson.file}, but is not listed under Spent cards in the rulebook.`,
              left: { file: input.rulebook.file, line: lineNo, detail: line.trim() },
              right: {
                file: input.cardsJson.file,
                line: cardsIdx.cards.get(h.id)?.fields.text ?? 1,
                detail: h.text,
              },
            });
          }
        }
        for (const nameNorm of listed) {
          const card = activeByNorm.get(nameNorm);
          if (!card || !/then discard (?:this card|it)\b/i.test(card.text)) {
            out.push({
              category: 'card-existence',
              subject: `Spent cards (${nameNorm})`,
              message: `Rulebook Spent cards lists "${nameNorm}", which is not a spent active card in ${input.cardsJson.file}.`,
              left: { file: input.rulebook.file, line: lineNo, detail: line.trim() },
              right: {
                file: input.cardsJson.file,
                line: card ? (cardsIdx.cards.get(card.id)?.fields.text ?? 1) : (cardsIdx.sections.hosts ?? 1),
                detail: card ? card.text : 'not found',
              },
            });
          }
        }
        continue;
      }

      if (NON_CARD_RULING_TOPICS.has(heading.toLowerCase())) continue;

      const parts = heading
        .replace(/\s*\(Event\)/gi, '')
        .split(/,\s*(?:and\s+)?|\s+and\s+/i)
        .map((s) => s.trim())
        .filter(Boolean);

      for (const part of parts) {
        if (NON_CARD_RULING_TOPICS.has(part.toLowerCase())) continue;
        const norm = normalizeName(part);
        if (activeByNorm.has(norm)) continue;
        const retired = retiredByNorm.get(norm);
        out.push({
          category: 'card-existence',
          subject: part,
          message: retired
            ? `Rulebook ruling names "${part}", which is retired (openGame: false) in ${input.cardsJson.file}.`
            : `Rulebook ruling names "${part}", which does not exist in active card data ${input.cardsJson.file}.`,
          left: { file: input.rulebook.file, line: lineNo, detail: line.trim() },
          right: {
            file: input.cardsJson.file,
            line: retired ? (cardsIdx.cards.get(retired.id)?.fields.openGame ?? cardsIdx.cards.get(retired.id)?.cardLine ?? 1) : 1,
            detail: retired ? `${retired.name} has "openGame": false` : 'no active card with this name',
          },
        });
      }
    }
  }
}

function checkTimings(
  input: CheckRulesInput,
  cardsData: CardsFileData,
  cardsIdx: JsonLineIndex,
  out: Mismatch[],
): void {
  const rbLines = splitLines(input.rulebook.content);
  const engLines = splitLines(input.engineTs.content);
  const abLines = splitLines(input.abilitiesTs.content);
  const trigLines = splitLines(input.triggersTs.content);

  const activeHosts = cardsData.hosts.filter((h) => h.openGame);
  const activeCelestials = cardsData.celestials.filter((c) => c.openGame);
  const activeEvents = cardsData.events.filter((e) => e.openGame);
  const allActive = [...activeHosts, ...activeCelestials, ...activeEvents];

  // (a) Card data internal consistency: Host cadence vs text timing prefix
  for (const h of activeHosts) {
    const textTiming = extractPrimaryTiming(h.text);
    if (!textTiming || !h.cadence) continue;
    if (h.cadence.trim().toLowerCase() !== textTiming.toLowerCase()) {
      const textLine = cardsIdx.cards.get(h.id)?.fields.text ?? cardsIdx.cards.get(h.id)?.cardLine ?? 1;
      const cadLine = cardsIdx.cards.get(h.id)?.fields.cadence ?? cardsIdx.cards.get(h.id)?.cardLine ?? 1;
      out.push({
        category: 'timing',
        subject: h.name,
        message: `Host card "${h.name}" text starts with "${textTiming}", but its cadence field is "${h.cadence}".`,
        left: { file: input.cardsJson.file, line: textLine, detail: `"text": ${JSON.stringify(h.text)}` },
        right: { file: input.cardsJson.file, line: cadLine, detail: `"cadence": ${JSON.stringify(h.cadence)}` },
      });
    }
  }

  // (b) Rulebook "abilities marked *<Timing>* (<cards>)" vs Card data timing & internal rulebook timing
  const sortedNames = [...allActive].sort((a, b) => b.name.length - a.name.length);
  const rbTableTimings = new Map<string, { timing: TimingLabel; line: number; detail: string }>();
  for (let i = 0; i < rbLines.length; i++) {
    const line = rbLines[i];
    const row = line.match(/^\|\s*\*\*(?:[IVX]+\.\s+)?([^*]+)\*\*\s*\|\s*(.+?)\s*\|$/);
    if (!row) continue;
    const timing = extractPrimaryTiming(row[2]);
    if (timing) {
      rbTableTimings.set(normalizeName(row[1]), { timing, line: i + 1, detail: line.trim() });
    }
  }
  for (let i = 0; i < rbLines.length; i++) {
    const lineNo = i + 1;
    const line = rbLines[i];
    const re = /abilities marked \*([^*]+)\*\s*\(([^)]+)\)/gi;
    let m: RegExpExecArray | null;
    while ((m = re.exec(line)) !== null) {
      const statedTiming = extractCanonicalTiming(m[1]);
      if (!statedTiming) continue;
      const inside = m[2];
      for (const card of sortedNames) {
        const cardPattern = new RegExp(`\\b${escapeRegExp(card.name)}\\b`, 'i');
        if (!cardPattern.test(inside)) continue;
        const cardTiming = extractPrimaryTiming(card.text);
        if (cardTiming && cardTiming !== statedTiming) {
          const textLine = cardsIdx.cards.get(card.id)?.fields.text ?? cardsIdx.cards.get(card.id)?.cardLine ?? 1;
          out.push({
            category: 'timing',
            subject: card.name,
            message: `Rulebook lists "${card.name}" under abilities marked "${statedTiming}", but ${input.cardsJson.file} marks it "${cardTiming}".`,
            left: { file: input.rulebook.file, line: lineNo, detail: line.trim() },
            right: { file: input.cardsJson.file, line: textLine, detail: `"text": ${JSON.stringify(card.text)}` },
          });
        }
        const tableTiming = rbTableTimings.get(normalizeName(card.name));
        if (tableTiming && tableTiming.timing !== statedTiming) {
          out.push({
            category: 'timing',
            subject: card.name,
            message: `Rulebook contradicts itself on "${card.name}": line ${lineNo} lists it under "${statedTiming}", while line ${tableTiming.line} marks it "${tableTiming.timing}".`,
            left: { file: input.rulebook.file, line: lineNo, detail: line.trim() },
            right: { file: input.rulebook.file, line: tableTiming.line, detail: tableTiming.detail },
          });
        }
      }
    }
  }

  // (c) Rulebook Rulings explicit setup/usage timing statements vs Card data timing
  const rulingsStart = findLine(rbLines, /^##\s+\*\*Rulings\*\*/i);
  if (rulingsStart !== null) {
    for (let i = rulingsStart; i < rbLines.length; i++) {
      const lineNo = i + 1;
      const line = rbLines[i];
      if (/^##\s+/.test(line)) break;
      const m = line.match(/^\*\*([^*]+?)\.\*\*\s+(.*)$/);
      if (!m) continue;
      const heading = m[1].trim();
      const body = m[2].trim();
      if (NON_CARD_RULING_TOPICS.has(heading.toLowerCase())) continue;

      let rulingPrimary: TimingLabel | null = null;
      if (/^(?:Chosen|Made|Named) in the Morning\b/i.test(body)) rulingPrimary = 'In the Morning';
      else if (/^In the Evening\b/i.test(body)) rulingPrimary = 'In the Evening';
      else if (/^Decided on your turn\b/i.test(body)) rulingPrimary = 'On your turn';
      else if (/^Used at the Reaping\b/i.test(body)) rulingPrimary = 'At the Reaping';

      if (!rulingPrimary) continue;
      const parts = heading
        .replace(/\s*\(Event\)/gi, '')
        .split(/,\s*(?:and\s+)?|\s+and\s+/i)
        .map((s) => s.trim())
        .filter(Boolean);
      for (const part of parts) {
        const card = allActive.find((c) => normalizeName(c.name) === normalizeName(part));
        if (!card) continue;
        const cardTiming = extractPrimaryTiming(card.text);
        if (cardTiming && cardTiming !== rulingPrimary) {
          const textLine = cardsIdx.cards.get(card.id)?.fields.text ?? cardsIdx.cards.get(card.id)?.cardLine ?? 1;
          out.push({
            category: 'timing',
            subject: card.name,
            message: `Rulebook ruling places "${card.name}" "${rulingPrimary}", but ${input.cardsJson.file} marks it "${cardTiming}".`,
            left: { file: input.rulebook.file, line: lineNo, detail: line.trim() },
            right: { file: input.cardsJson.file, line: textLine, detail: `"text": ${JSON.stringify(card.text)}` },
          });
        }
      }
    }
  }

  // (d) Engine execution phase checks against card data & rulebook timing
  const morningRange = extractBlockRange(engLines, /export function\*\s+morning\b/);
  const eveningRange = extractBlockRange(engLines, /export function\*\s+evening\b/);
  const reapingRange = extractBlockRange(engLines, /export function\*\s+reaping\b/);
  const turnRange = extractBlockRange(abLines, /export const TURN\b/);
  const morningTrigRange = extractBlockRange(trigLines, /export function\*\s+morningTriggers\b/);
  const endOfDayTrigRange = extractBlockRange(trigLines, /export function\*\s+endOfDayTriggers\b/);

  const reapingCallLine = eveningRange
    ? findLine(engLines, /yield\*\s+reaping\(/, eveningRange.start, eveningRange.end)
    : null;
  const endOfDayDefLine = findLine(rbLines, /^\*\*At the end of the Day\.\*\*/i);

  // Check every active card with "At the end of the Day" doesn't run BEFORE reaping() in evening()
  if (eveningRange && reapingCallLine !== null && reapingCallLine > eveningRange.start) {
    for (const card of allActive) {
      if (extractPrimaryTiming(card.text) !== 'At the end of the Day') continue;
      const ref = idToEngineKey(card.id);
      if (!ref) continue;
      const pat = new RegExp(`\\b${ref.prefix}\\.${ref.key}\\b`);
      const preReapLine = findLine(engLines, pat, eveningRange.start, reapingCallLine - 1);
      if (preReapLine !== null) {
        const textLine = cardsIdx.cards.get(card.id)?.fields.text ?? cardsIdx.cards.get(card.id)?.cardLine ?? 1;
        out.push({
          category: 'timing',
          subject: card.name,
          message: `"${card.name}" is marked "At the end of the Day" (after Choirs score at the Reaping${endOfDayDefLine !== null ? `, rulebook:${endOfDayDefLine}` : ''}), but engine runs it in evening() before reaping() (line ${reapingCallLine}).`,
          left: { file: input.cardsJson.file, line: textLine, detail: `"text": ${JSON.stringify(card.text)}` },
          right: {
            file: input.engineTs.file,
            line: preReapLine,
            detail: `${engLines[preReapLine - 1].trim()} (before yield* reaping at line ${reapingCallLine})`,
          },
        });
      }
    }
  }

  // Check every active card with "In the Morning:" is handled in morning() or morningTriggers()
  if (morningRange) {
    for (const card of allActive) {
      if (extractPrimaryTiming(card.text) !== 'In the Morning') continue;
      const ref = idToEngineKey(card.id);
      if (!ref) continue;
      const pat = new RegExp(`\\b${ref.prefix}\\.${ref.key}\\b`);
      const inMorning = pat.test(engLines.slice(morningRange.start - 1, morningRange.end).join('\n'));
      const inMorningTrig = morningTrigRange
        ? pat.test(trigLines.slice(morningTrigRange.start - 1, morningTrigRange.end).join('\n'))
        : false;
      if (!inMorning && !inMorningTrig) {
        const textLine = cardsIdx.cards.get(card.id)?.fields.text ?? cardsIdx.cards.get(card.id)?.cardLine ?? 1;
        out.push({
          category: 'timing',
          subject: card.name,
          message: `"${card.name}" is marked "In the Morning" in ${input.cardsJson.file}, but is not referenced in engine morning() or morningTriggers().`,
          left: { file: input.cardsJson.file, line: textLine, detail: `"text": ${JSON.stringify(card.text)}` },
          right: { file: input.engineTs.file, line: morningRange.start, detail: 'missing from morning() / morningTriggers()' },
        });
      }
    }
  }

  // Check TURN entries in abilities.ts match cards with "On your turn:"
  if (turnRange) {
    const turnBodyLines = abLines.slice(turnRange.start - 1, turnRange.end);
    const turnEntries = new Map<string, number>();
    for (let i = 0; i < turnBodyLines.length; i++) {
      const m = turnBodyLines[i].match(/^\s*\[(H|C)\.([A-Za-z0-9_]+)\]:\s*\{/);
      if (m) turnEntries.set(`${m[1]}.${m[2]}`, turnRange.start + i);
    }

    for (const card of [...activeHosts, ...activeCelestials]) {
      const ref = idToEngineKey(card.id);
      if (!ref) continue;
      const fullKey = `${ref.prefix}.${ref.key}`;
      const hasOnTurnText = /\bOn your turn:/i.test(card.text);
      const entryLine = turnEntries.get(fullKey);
      const textLine = cardsIdx.cards.get(card.id)?.fields.text ?? cardsIdx.cards.get(card.id)?.cardLine ?? 1;

      if (hasOnTurnText && !entryLine) {
        out.push({
          category: 'timing',
          subject: card.name,
          message: `"${card.name}" has an "On your turn:" ability in ${input.cardsJson.file}, but is not registered in TURN in ${input.abilitiesTs.file}.`,
          left: { file: input.cardsJson.file, line: textLine, detail: `"text": ${JSON.stringify(card.text)}` },
          right: { file: input.abilitiesTs.file, line: turnRange.start, detail: 'missing from TURN' },
        });
      } else if (!hasOnTurnText && entryLine) {
        out.push({
          category: 'timing',
          subject: card.name,
          message: `"${card.name}" is registered in TURN (post-action "On your turn" activation phase) in ${input.abilitiesTs.file}, but its card text is not marked "On your turn:" (it says "${card.text}").`,
          left: { file: input.cardsJson.file, line: textLine, detail: `"text": ${JSON.stringify(card.text)}` },
          right: { file: input.abilitiesTs.file, line: entryLine, detail: abLines[entryLine - 1].trim() },
        });
      }
    }
  }

  // Silence unused variable warning if triggers has no endOfDayTriggers in minimal fixture
  void reapingRange;
  void endOfDayTrigRange;
}

function checkEngineRules(
  input: CheckRulesInput,
  cardsData: CardsFileData,
  cardsIdx: JsonLineIndex,
  out: Mismatch[],
): void {
  const rbLines = splitLines(input.rulebook.content);
  const engLines = splitLines(input.engineTs.content);
  const abLines = splitLines(input.abilitiesTs.content);

  // (a) The Echo: "Spent cards cannot be copied."
  const echo = cardsData.celestials.find((c) => c.id === 'celestial-the-echo' && c.openGame);
  if (echo && /Spent cards cannot be copied/i.test(echo.text)) {
    const spentHosts = cardsData.hosts.filter(
      (h) => h.openGame && extractPrimaryTiming(h.text) === 'On your turn' && /then discard (?:this card|it)\b/i.test(h.text),
    );
    const repRange = extractBlockRange(abLines, /function\s+repeatable\b/);
    const turnRange = extractBlockRange(abLines, /export const TURN\b/);
    if (repRange && turnRange) {
      const repBody = abLines.slice(repRange.start - 1, repRange.end).join('\n');
      const checksOnlyOnce = /!a\.once\b/.test(repBody) && !/spent|discard/i.test(repBody);
      if (checksOnlyOnce) {
        const unguarded: string[] = [];
        for (const h of spentHosts) {
          const ref = idToEngineKey(h.id);
          if (!ref) continue;
          const entryStart = findLine(abLines, new RegExp(`^\\s*\\[${ref.prefix}\\.${ref.key}\\]:\\s*\\{`), turnRange.start, turnRange.end);
          if (entryStart === null) continue;
          const entryBlock = extractBlockRange(abLines, new RegExp(`^\\s*\\[${ref.prefix}\\.${ref.key}\\]:\\s*\\{`));
          const body = entryBlock ? abLines.slice(entryBlock.start - 1, entryBlock.end).join('\n') : '';
          if (!/\bonce\s*:/.test(body)) unguarded.push(h.name);
        }
        if (unguarded.length > 0) {
          const echoLine = cardsIdx.cards.get(echo.id)?.fields.text ?? cardsIdx.cards.get(echo.id)?.cardLine ?? 1;
          out.push({
            category: 'engine-rule',
            subject: 'The Echo',
            message: `The Echo states "Spent cards cannot be copied", but engine repeatable() only excludes abilities with "once", allowing The Echo to copy spent cards (${unguarded.join(', ')}).`,
            left: { file: input.cardsJson.file, line: echoLine, detail: `"text": ${JSON.stringify(echo.text)}` },
            right: {
              file: input.abilitiesTs.file,
              line: repRange.start,
              detail: abLines
                .slice(repRange.start - 1, repRange.end)
                .map((l) => l.trim())
                .join(' '),
            },
          });
        }
      }
    }
  }

  // (b) Stale engine prompts referencing losing Glory at the Reaping when rulebook says "Nothing is lost at the Reaping"
  const nothingLostLine = findLine(rbLines, /Nothing is lost at the Reaping/i);
  if (nothingLostLine !== null) {
    for (let i = 0; i < engLines.length; i++) {
      const lineNo = i + 1;
      const line = engLines[i];
      if (/^\s*\/\//.test(line)) continue;
      if (/lose Glory at the Reaping/i.test(line)) {
        const bounty = cardsData.hosts.find((h) => h.id === 'host-bounty');
        const subject = /Bounty/i.test(line) ? 'Bounty' : `Engine prompt line ${lineNo}`;
        const cardLine = bounty ? (cardsIdx.cards.get(bounty.id)?.fields.text ?? 1) : nothingLostLine;
        out.push({
          category: 'engine-rule',
          subject,
          message: `Engine prompt at ${input.engineTs.file}:${lineNo} refers to losing Glory at the Reaping, contradicting ${bounty ? `${input.cardsJson.file}:${cardLine}` : `${input.rulebook.file}:${nothingLostLine}`} ("Nothing is lost at the Reaping").`,
          left: bounty
            ? { file: input.cardsJson.file, line: cardLine, detail: `"text": ${JSON.stringify(bounty.text)}` }
            : { file: input.rulebook.file, line: nothingLostLine, detail: rbLines[nothingLostLine - 1].trim() },
          right: { file: input.engineTs.file, line: lineNo, detail: line.trim() },
        });
      }
    }
  }
}

function checkRulebookInternalConsistency(input: CheckRulesInput, out: Mismatch[]): void {
  const rbLines = splitLines(input.rulebook.content);
  const engLines = splitLines(input.engineTs.content);

  // If "No offering, no harvest" applies, Reaping summaries in A Day at a Glance and Glossary must state it
  const harvestLine = findLine(rbLines, /no offering, no harvest/i);
  const engineHarvestLine = findLine(engLines, /if\s*\(!p\.offeredToday\)/);
  if (harvestLine !== null) {
    for (let i = 0; i < rbLines.length; i++) {
      const lineNo = i + 1;
      const line = rbLines[i];
      const isGlanceReaping = /^\|[^|]*\|\s*3\.\s*The Reaping\s*\|/i.test(line);
      const isGlossaryReaping = /^\*\*Reaping\.\*\*/i.test(line);
      if ((isGlanceReaping || isGlossaryReaping) && /scores 2 Glory/i.test(line) && !/offer/i.test(line)) {
        out.push({
          category: 'rulebook-consistency',
          subject: isGlanceReaping ? 'Reaping (A Day at a Glance)' : 'Reaping (Glossary)',
          message: `Rulebook Reaping summary at line ${lineNo} states every winning-color Choir card scores 2 Glory without the "if you Offered" ("no offering, no harvest") condition.`,
          left: { file: input.rulebook.file, line: lineNo, detail: line.trim() },
          right: {
            file: input.engineTs.file,
            line: engineHarvestLine ?? 0,
            detail: `${engineHarvestLine !== null ? engLines[engineHarvestLine - 1]?.trim() : 'offeredToday check (not found)'} (also rulebook:${harvestLine})`,
          },
        });
      }
    }
  }
}

export function checkRules(input: CheckRulesInput): Mismatch[] {
  const mismatches: Mismatch[] = [];
  const cardsData = JSON.parse(input.cardsJson.content) as CardsFileData;
  const engineCardsData = JSON.parse(input.engineCardsJson.content) as CardsFileData;
  const cardsIdx = indexCardJsonLines(input.cardsJson.content);
  const engineIdx = indexCardJsonLines(input.engineCardsJson.content);

  checkCardSync(input.cardsJson, input.engineCardsJson, cardsData, engineCardsData, cardsIdx, engineIdx, mismatches);
  checkDeckAndCounts(input, cardsData, cardsIdx, mismatches);
  checkCardColors(input, cardsData, cardsIdx, mismatches);
  checkTablesAndExistence(input, cardsData, cardsIdx, mismatches);
  checkTimings(input, cardsData, cardsIdx, mismatches);
  checkEngineRules(input, cardsData, cardsIdx, mismatches);
  checkRulebookInternalConsistency(input, mismatches);

  return mismatches;
}

export function formatReport(mismatches: Mismatch[]): string {
  if (mismatches.length === 0) {
    return 'Rule consistency check passed: 0 mismatches found.';
  }
  const lines: string[] = [
    `Rule consistency check found ${mismatches.length} mismatch${mismatches.length === 1 ? '' : 'es'}:`,
    '',
  ];
  const fmtLoc = (loc: Location) => (loc.line > 0 ? `${loc.file}:${loc.line}` : `${loc.file} (line not found)`);
  mismatches.forEach((m, idx) => {
    lines.push(`${idx + 1}. [${m.category}] ${m.subject}`);
    lines.push(`   ${m.message}`);
    lines.push(`   - ${fmtLoc(m.left)} — ${m.left.detail}`);
    lines.push(`   - ${fmtLoc(m.right)} — ${m.right.detail}`);
  });
  return lines.join('\n');
}

export function loadRepoInputs(repoRoot?: string): CheckRulesInput {
  const root = repoRoot ?? resolve(dirname(fileURLToPath(import.meta.url)), '../..');
  const read = (rel: string): TextFile => ({
    file: rel,
    content: readFileSync(resolve(root, rel), 'utf8'),
  });

  const engineTs = read('game/packages/engine/src/engine.ts');
  const coreTs = read('game/packages/engine/src/core.ts');

  const playersMatch = engineTs.content.match(/cfg\.players\.length\s*<\s*(\d+)\s*\|\|\s*cfg\.players\.length\s*>\s*(\d+)/);
  const handMatch = coreTs.content.match(/isCelestial\(s,\s*seat,\s*C\.dominion\)\s*\?\s*(\d+)\s*:\s*(\d+)/);

  return {
    rulebook: read('rules/The_Divide_Rulebook_v15.md'),
    cardsJson: read('cards/cards.json'),
    engineCardsJson: read('game/packages/engine/src/cards.data.json'),
    engineTs,
    abilitiesTs: read('game/packages/engine/src/abilities.ts'),
    triggersTs: read('game/packages/engine/src/triggers.ts'),
    coreTs,
    rulesTs: read('game/packages/engine/src/rules.ts'),
    engineFacts: {
      days: DAYS,
      tokensEach: DEFAULT_RULES.tokensEach ?? TOKENS_EACH,
      choirLimit: CHOIR_LIMIT,
      startingChoir: STARTING_CHOIR,
      choirPay: CHOIR_PAY,
      tokenWeight: TOKEN_WEIGHT,
      openSetAsideHosts: OPEN_SET_ASIDE_HOSTS,
      openSetAsideEvents: OPEN_SET_ASIDE_EVENTS,
      minPlayers: playersMatch ? Number(playersMatch[1]) : null,
      maxPlayers: playersMatch ? Number(playersMatch[2]) : null,
      baseHandLimit: handMatch ? Number(handMatch[2]) : null,
      dominionHandLimit: handMatch ? Number(handMatch[1]) : null,
    },
  };
}
