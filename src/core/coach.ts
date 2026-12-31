// The coach's comments: what a move does, what is wrong with it and what was better, in template sentences.
import { Chess } from 'chess.js';
import { isAnalysis } from './analysis';
import { badgeText, type Badge } from './badges';
import { TEMPLATES, type Situation } from './coachTemplates';
import type { Explanation } from './explain';
import { BAD_LABELS, type Fact } from './facts';
import { resultAt } from './lineReview';
import { startFenOf } from './lines';
import { openingAt } from './openings';
import { reasonText } from './reasonText';
import type { Reason } from './reasons';
import type { Color, GameReview, Label, ReviewedMove } from './types';

export interface Coach { tag: string; title: string; text: string }

type Values = Record<string, string>;
type Draw = (situation: Situation, part: 'titles' | 'texts' | 'clauses') => string;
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
    if (deck.left.length === 0) deck.left = shuffled(TEMPLATES[situation][part] ?? [], deck.random);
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
  const ownerValues = { Owner: mover.Owner, owner: mover.owner, owners: mover.owners, others: other.owners };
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
      return { situation: 'materialLost', values: { thing: thingText(fact.thing), reply: fact.reply } };
    case 'materialMissed':
      return { situation: 'materialMissed', values: { ...ownerValues, thing: thingText(fact.thing), best: fact.best } };
    case 'materialWon':
      return { situation: 'materialWon', values: { thing: thingText(fact.thing) } };
  }
}

/** The label's own sentence. */
function labelPick(move: ReviewedMove): Pick {
  if (BAD_LABELS.has(move.label)) return { situation: 'fallbackBad', values: { best: move.bestSan, Label: move.label } };
  if (move.label === 'Book') return { situation: 'book', values: { opening: openingName(move) } };
  return { situation: move.label.toLowerCase() as Situation, values: {} };
}

/** The name of the position after `move`, not of what the game became later; empty when it has none. */
function openingName(move: ReviewedMove): string {
  const opening = openingAt(move.fenAfter);
  return opening ? ` ${opening.name}.` : '';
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

/** What the comments of one game have in common; `isLine` when they are on a line beside the game. */
interface Voice { you: Color | null; draw: Draw; isLine: boolean }

const say = ({ draw }: Voice, { situation, values }: Pick, part: 'titles' | 'texts' | 'clauses' = 'texts') =>
  fill(draw(situation, part), values);

const MAX_REASONS = 2;
/** The labels whose own sentence adds something to what the move does. */
const PRAISED: ReadonlySet<Label> = new Set<Label>(['Great', 'Brilliant', 'Tricky']);

/** What a good move does, in up to two phrases. Won material replaces the capture that won it. */
function goodPhrases({ fact, reasons }: Explanation, others: string, isLine: boolean): string[] {
  const phrase = (reason: Reason) => reasonText(reason, others, isLine);
  if (fact?.kind !== 'materialWon') return reasons.slice(0, MAX_REASONS).map(phrase);
  const rest = reasons.filter(({ kind }) => kind !== 'captures' && kind !== 'recaptures').map(phrase);
  return rest.length > 0 ? [`wins ${thingText(fact.thing)}`, ...rest].slice(0, MAX_REASONS) : [];
}

function goodText(move: ReviewedMove, explanation: Explanation, voice: Voice): string {
  const phrases = goodPhrases(explanation, sideNames(opponent(move.color), voice.you).owners, voice.isLine);
  const { fact } = explanation;
  if (phrases.length === 0 && !fact) return say(voice, labelPick(move));
  const main = phrases.length > 0
    ? say(voice, { situation: 'reasons', values: { san: move.san, reasons: phrases.join(' and ') } })
    : say(voice, factPick(fact!, move, voice.you));
  if (move.label === 'Book') return main + openingName(move);
  return PRAISED.has(move.label) ? `${main} ${say(voice, labelPick(move))}` : main;
}

/** The better move, with what it does when that is known; null when the fact's sentence already names it. */
function betterPick(move: ReviewedMove, { fact, better }: Explanation, others: string, isLine: boolean): Pick | null {
  if (fact?.kind === 'mateMissed' || fact?.kind === 'materialMissed') return null;
  if (better.length === 0) return { situation: 'betterPlain', values: { best: move.bestSan } };
  const reasons = better.map((reason: Reason) => reasonText(reason, others, isLine)).join(' and ');
  return { situation: 'better', values: { best: move.bestSan, reasons } };
}

function problemPick(move: ReviewedMove, { fact, allows }: Explanation, you: Color | null): Pick | null {
  if (fact) return factPick(fact, move, you);
  if (!allows) return null;
  const reason = reasonText(allows.reason, sideNames(move.color, you).owners);
  return { situation: 'allows', values: { reply: allows.reply, reason } };
}

/**
 * What is wrong with a bad move, always in the first wording. Null when nothing is known, and when it could only
 * be told by naming a better move.
 */
export function problemText(move: ReviewedMove, explanation: Explanation, you: Color): string | null {
  const { fact } = explanation;
  if (fact?.kind === 'mateMissed' || fact?.kind === 'materialMissed') return null;
  const pick = problemPick(move, explanation, you);
  return pick && fill(TEMPLATES[pick.situation].texts[0], pick.values);
}

function undefendedPick(move: ReviewedMove, fact: Fact | null, you: Color | null): Pick | null {
  if (fact?.kind !== 'materialLost' || !fact.undefended) return null;
  return { situation: 'undefended', values: { Owners: sideNames(move.color, you).Owners, ...fact.undefended } };
}

/** "This {reason}, but {what is wrong}." and then the better move, which is what is wrong when nothing else is found. */
function badText(move: ReviewedMove, explanation: Explanation, voice: Voice): string {
  const others = sideNames(opponent(move.color), voice.you).owners;
  const reason = explanation.reasons[0];
  const problem = problemPick(move, explanation, voice.you);
  const better = betterPick(move, explanation, others, voice.isLine);
  const wrong = problem ?? better;
  if (!wrong || (!reason && !problem && explanation.better.length === 0)) return say(voice, labelPick(move));
  const first = reason
    ? say(voice, { situation: 'reasons', values: { san: move.san, reasons: `${reasonText(reason, others, voice.isLine)}, but ${say(voice, wrong, 'clauses')}` } })
    : say(voice, wrong);
  const rest = [undefendedPick(move, explanation.fact, voice.you), problem && better];
  return [first, ...rest.filter((pick) => pick !== null).map((pick) => say(voice, pick))].join(' ');
}

function moveText(move: ReviewedMove, explanation: Explanation, voice: Voice): string {
  if (move.san.endsWith('#')) {
    // Only the first sentence stays true beside a line: the others say the game is over.
    return voice.isLine ? TEMPLATES.checkmate.texts[0] : say(voice, { situation: 'checkmate', values: {} });
  }
  return BAD_LABELS.has(move.label) ? badText(move, explanation, voice) : goodText(move, explanation, voice);
}

function moveTitle(move: ReviewedMove, fact: Fact | null, voice: Voice): string {
  const pick = move.san.endsWith('#') ? { situation: 'checkmate' as const, values: {} }
    : fact ? factPick(fact, move, voice.you) : labelPick(move);
  return say(voice, pick, 'titles');
}

function coachMove(move: ReviewedMove, explanation: Explanation, badge: Badge | null, voice: Voice): Coach {
  const text = moveText(move, explanation, voice);
  const badgeLine = badge && say(voice, {
    situation: BADGE_SITUATION[badge.kind][badge.found ? 'found' : 'chance'], values: { best: move.bestSan },
  });
  return {
    tag: moveTag(move, badge),
    title: moveTitle(move, explanation.fact, voice),
    text: badgeLine ? `${text} ${badgeLine}` : text,
  };
}

/**
 * One comment per move, drawn in ply order so the same game always gets the same words. `explanations` are
 * the review's `explainGame`: slow to find, so the caller keeps them when only the side or the badges change.
 */
export function coachGame(review: GameReview, you: Color | null, badges: readonly (Badge | null)[],
  explanations: readonly Explanation[]): Coach[] {
  const voice: Voice = { you, draw: makeDraw(review.game.id), isLine: false };
  return review.moves.map((move, i) => coachMove(move, explanations[i], badges[i] ?? null, voice));
}

/**
 * The comment on one move of a line beside the game, without a badge. It draws from fresh decks, so it is the same every time it is
 * asked; a line's review has an id of its own, so its words differ from one line move to the next.
 */
export function coachMoveAt(review: GameReview, index: number, explanation: Explanation, you: Color | null): Coach {
  const voice: Voice = { you, draw: makeDraw(review.game.id), isLine: true };
  return coachMove(review.moves[index], explanation, null, voice);
}

const RESULT_WORD: Record<string, Record<Color, string>> = {
  '1-0': { w: 'won', b: 'lost' },
  '0-1': { w: 'lost', b: 'won' },
  '1/2-1/2': { w: 'drew', b: 'drew' },
};

function analysisCoach({ game, loaded }: GameReview): Coach {
  const tag = 'Analysis';
  if (loaded) {
    const text = 'Step through it and try other moves, or press Review to have the whole game reviewed.';
    return { tag, title: 'Your game is on the board', text };
  }
  const fen = startFenOf(game);
  if (resultAt(fen) === '*') {
    const text = 'Play a move for either side and I will tell you what I think of it. Press Review to have the whole line reviewed.';
    return { tag, title: 'Your move', text };
  }
  const why = new Chess(fen).isInsufficientMaterial() ? 'Neither side can win this position.' : 'There is no move to play in this position.';
  return { tag, title: 'The game is over here', text: `${why} Load another one to go on.` };
}

export function startCoach(review: GameReview, you: Color | null): Coach {
  if (isAnalysis(review)) return analysisCoach(review);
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
