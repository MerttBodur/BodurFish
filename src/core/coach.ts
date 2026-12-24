// Chess.com-style coach comments: one template sentence per move, built from the confirmed fact.
import { badgeText, type Badge } from './badges';
import { TEMPLATES, type Situation } from './coachTemplates';
import { BAD_LABELS, type Fact } from './facts';
import type { Color, GameReview, ReviewedMove } from './types';

export interface Coach { tag: string; title: string; text: string }

type Values = Record<string, string>;
type Draw = (situation: Situation, part: 'titles' | 'texts') => string;
interface Pick { situation: Situation; values: Values }

const FNV_OFFSET = 0x811c9dc5;
const FNV_PRIME = 0x01000193;

function fnv1a(text: string): number {
  let hash = FNV_OFFSET;
  for (let i = 0; i < text.length; i++) hash = Math.imul(hash ^ text.charCodeAt(i), FNV_PRIME) >>> 0;
  return hash;
}

/** mulberry32: a small seeded PRNG returning numbers in [0, 1). */
function prng(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffled(items: readonly string[], random: () => number): string[] {
  const deck = [...items];
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

/** One deck per situation and part; each is drawn in order and reshuffled from the same PRNG when empty. */
function makeDraw(gameId: string): Draw {
  const decks = new Map<string, { random: () => number; left: string[] }>();
  return (situation, part) => {
    const key = `${situation}|${part}`;
    const deck = decks.get(key) ?? { random: prng(fnv1a(`${gameId}|${key}`)), left: [] };
    decks.set(key, deck);
    if (deck.left.length === 0) deck.left = shuffled(TEMPLATES[situation][part], deck.random);
    return deck.left.shift() ?? '';
  };
}

const fill = (template: string, values: Values) => template.replace(/\{(\w+)\}/g, (_, name: string) => values[name] ?? '');

const COLOR_NAME: Record<Color, string> = { w: 'White', b: 'Black' };
const opponent = (color: Color): Color => (color === 'w' ? 'b' : 'w');

/** How a side is named: "you" when it is the player's side, else its color. */
function sideNames(side: Color, you: Color | null) {
  const isYou = side === you;
  const name = COLOR_NAME[side];
  return { owner: isYou ? 'you' : name, Owner: isYou ? 'You' : name, owners: isYou ? 'your' : `${name}'s`, Owners: isYou ? 'Your' : `${name}'s` };
}

function thingText(thing: string): string {
  return thing === 'material' ? 'material' : `a ${thing}`;
}

function factPick(fact: Fact, move: ReviewedMove, you: Color | null): Pick {
  const mover = sideNames(move.color, you);
  const other = sideNames(opponent(move.color), you);
  const ownerValues = { Owner: mover.Owner, owners: mover.owners, others: other.owners };
  switch (fact.kind) {
    case 'mateAllowed':
      return fact.n === 1 && fact.reply !== null
        ? { situation: 'mateAllowedInOne', values: { reply: fact.reply } }
        : { situation: 'mateAllowed', values: { winner: other.owner, n: String(fact.n) } };
    case 'mateMissed':
      return { situation: fact.n === 1 ? 'mateMissedInOne' : 'mateMissed', values: { ...ownerValues, n: String(fact.n), best: fact.best } };
    case 'forkAllowed':
      return { situation: 'forkAllowed', values: { ...ownerValues, reply: fact.reply, piece1: fact.targets[0], piece2: fact.targets[1] } };
    case 'fork':
      return { situation: 'fork', values: { ...ownerValues, piece1: fact.targets[0], piece2: fact.targets[1] } };
    case 'materialLost':
      return { situation: 'materialLost', values: { thing: thingText(fact.thing) } };
    case 'materialMissed':
      return { situation: 'materialMissed', values: { ...ownerValues, thing: thingText(fact.thing), best: fact.best } };
    case 'materialWon':
      return { situation: 'materialWon', values: { thing: thingText(fact.thing) } };
  }
}

/** Checkmate first, then the fact for the move, or the label's own sentence when there is none. */
function mainPick(fact: Fact | null, move: ReviewedMove, you: Color | null, opening: string): Pick {
  if (move.san.endsWith('#')) return { situation: 'checkmate', values: {} };
  if (fact) return factPick(fact, move, you);
  if (BAD_LABELS.has(move.label)) return { situation: 'fallbackBad', values: { Label: move.label, best: move.bestSan } };
  if (move.label === 'Book') return { situation: 'book', values: { opening } };
  return { situation: move.label.toLowerCase() as Situation, values: {} };
}

const BADGE_SITUATION: Record<Badge['kind'], { found: Situation; chance: Situation }> = {
  Growth: { found: 'growthFound', chance: 'growthChance' },
  Heroic: { found: 'heroicFound', chance: 'heroicChance' },
};

function moveTag(move: ReviewedMove, badge: Badge | null): string {
  const turn = Math.ceil(move.ply / 2);
  const number = move.color === 'w' ? `${turn}.` : `${turn}…`;
  const base = `${number} ${move.san}: ${move.label.toLowerCase()}`;
  return badge ? `${base} · ${badgeText(badge)}` : base;
}

function coachMove(review: GameReview, index: number, you: Color | null, badge: Badge | null, fact: Fact | null, draw: Draw): Coach {
  const move = review.moves[index];
  const opening = review.opening ? ` ${review.opening.name}.` : '';
  const main = mainPick(fact, move, you, opening);
  const sentences = [fill(draw(main.situation, 'texts'), main.values)];
  if (fact?.kind === 'materialLost' && fact.undefended) {
    const owner = sideNames(move.color, you).Owners;
    sentences.push(fill(draw('undefended', 'texts'), { Owners: owner, piece: fact.undefended.piece, square: fact.undefended.square }));
  }
  if (badge) {
    const situation = BADGE_SITUATION[badge.kind][badge.found ? 'found' : 'chance'];
    sentences.push(fill(draw(situation, 'texts'), { best: move.bestSan }));
  }
  const title = fill(draw(main.situation, 'titles'), { ...main.values, Label: move.label });
  return { tag: moveTag(move, badge), title, text: sentences.join(' ') };
}

/**
 * One comment per move, drawn in ply order so the same game always gets the same words. `facts` are
 * the review's `gameFacts`: slow to find, so the caller keeps them when only the side or the badges change.
 */
export function coachGame(review: GameReview, you: Color | null, badges: readonly (Badge | null)[],
  facts: readonly (Fact | null)[]): Coach[] {
  const draw = makeDraw(review.game.id);
  return review.moves.map((_, i) => coachMove(review, i, you, badges[i] ?? null, facts[i] ?? null, draw));
}

const RESULT_WORD: Record<string, Record<Color, string>> = {
  '1-0': { w: 'won', b: 'lost' },
  '0-1': { w: 'lost', b: 'won' },
  '1/2-1/2': { w: 'drew', b: 'drew' },
};

export function startCoach(review: GameReview, you: Color | null): Coach {
  const count = Math.ceil(review.moves.length / 2);
  const moves = count === 1 ? '1 move' : `${count} moves`;
  const opening = review.opening ? ` ${review.opening.name}.` : '';
  const { white, black, result } = review.game;
  let text = `${white} vs ${black}, ${moves}.${opening}`;
  if (you) {
    const outcome = RESULT_WORD[result]?.[you];
    text = outcome
      ? `You had ${COLOR_NAME[you]} and ${outcome} in ${moves}.${opening}`
      : `You had ${COLOR_NAME[you]} in a game of ${moves}.${opening}`;
  }
  return { tag: 'Game start', title: 'Ready to look back?', text };
}
