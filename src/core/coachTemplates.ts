// Sentence data for the coach. Each variant states only what its fact states and uses the same
// placeholders as the first variant of its situation, except {san}, the move itself. A situation with no titles never sets one.
export type Situation =
  | 'reasons' | 'allows' | 'better' | 'betterPlain'
  | 'checkmate' | 'mateAllowed' | 'mateAllowedInOne' | 'mateMissed' | 'mateMissedInOne'
  | 'forkAllowed' | 'fork' | 'materialLost' | 'materialMissed' | 'materialWon' | 'undefended'
  | 'fallbackBad' | 'best' | 'excellent' | 'good' | 'great' | 'brilliant' | 'tricky' | 'book'
  | 'growthChance' | 'heroicChance' | 'growthFound' | 'heroicFound';

export interface Variants {
  titles: string[];
  texts: string[];
  /** The wording after ", but ": no capital and no period. */
  clauses?: string[];
}

export const TEMPLATES: Record<Situation, Variants> = {
  reasons: {
    titles: [],
    texts: ['This {reasons}.', '{san} {reasons}.', 'This move {reasons}.'],
  },
  allows: {
    titles: [],
    texts: ['This allows {reply}, which {reason}.', 'After this, {reply} {reason}.', 'Now {reply} {reason}.'],
    clauses: ['it allows {reply}, which {reason}', 'now {reply} {reason}', 'after it, {reply} {reason}'],
  },
  better: {
    titles: [],
    texts: [
      '{best} was better: it {reasons}.',
      'Better was {best}: it {reasons}.',
      '{best} was stronger: it {reasons}.',
    ],
    clauses: [
      '{best} was better: it {reasons}',
      '{best} was stronger: it {reasons}',
      'better was {best}: it {reasons}',
    ],
  },
  betterPlain: {
    titles: [],
    texts: ['{best} was better.', 'Better was {best}.', '{best} was stronger.'],
    clauses: ['{best} was better', '{best} was stronger', 'better was {best}'],
  },
  checkmate: {
    titles: ['Checkmate', 'Checkmate!', 'That is mate'],
    texts: ['This is checkmate.', 'Checkmate. The game is over.', 'Checkmate, and the game ends here.'],
  },
  mateAllowed: {
    titles: ['Checkmate is coming', 'Mate is coming', 'A forced mate'],
    texts: [
      'This lets {winner} force checkmate in {n}.',
      'After this, {winner} can force checkmate in {n}.',
      'Now {winner} can force checkmate in {n}.',
      'This allows {winner} a forced checkmate in {n}.',
    ],
    clauses: [
      'it lets {winner} force checkmate in {n}',
      'now {winner} can force checkmate in {n}',
      'it allows {winner} a forced checkmate in {n}',
    ],
  },
  mateAllowedInOne: {
    titles: ['Checkmate is coming', 'Mate is coming', 'Checkmate next move'],
    texts: [
      'This allows {reply}, checkmate.',
      'That allows checkmate with {reply}.',
      'After this, {reply} is checkmate.',
    ],
    clauses: [
      'it allows {reply}, checkmate',
      'it allows checkmate with {reply}',
      'now {reply} is checkmate',
    ],
  },
  mateMissed: {
    titles: ['A missed mate', 'Mate was there', 'Mate was available'],
    texts: [
      '{Owner} missed mate in {n}, starting with {best}.',
      '{Owner} could have forced mate in {n} with {best}.',
      '{Owner} had mate in {n}, starting with {best}, and missed it.',
    ],
    clauses: [
      '{owner} missed mate in {n}, starting with {best}',
      '{owner} could have forced mate in {n} with {best}',
      '{owner} had mate in {n}, starting with {best}, and missed it',
    ],
  },
  mateMissedInOne: {
    titles: ['A missed mate', 'Mate was there', 'Mate was available'],
    texts: [
      '{Owner} missed mate with {best}.',
      '{Owner} could have played {best}, checkmate.',
      '{Owner} had checkmate with {best} and missed it.',
    ],
    clauses: [
      '{owner} missed mate with {best}',
      '{owner} could have played {best}, checkmate',
      '{owner} had checkmate with {best} and missed it',
    ],
  },
  forkAllowed: {
    titles: ['Watch the fork', 'A fork is coming', 'This allows a fork'],
    texts: [
      'This lets {reply} fork {owners} {piece1} and {piece2}.',
      '{reply} can now fork {owners} {piece1} and {piece2}.',
      'This allows {reply}, a fork of {owners} {piece1} and {piece2}.',
    ],
    clauses: [
      'it lets {reply} fork {owners} {piece1} and {piece2}',
      'now {reply} can fork {owners} {piece1} and {piece2}',
      'it allows {reply}, a fork of {owners} {piece1} and {piece2}',
    ],
  },
  fork: {
    titles: ['Fork!', 'A fork', 'Double attack'],
    texts: [
      'Fork! This attacks {others} {piece1} and {piece2}.',
      'This forks {others} {piece1} and {piece2}.',
      'A fork, attacking {others} {piece1} and {piece2} at once.',
    ],
  },
  materialLost: {
    titles: ['This loses {thing}', 'That drops {thing}', 'This gives up {thing}'],
    texts: [
      'This loses {thing} after {reply}.',
      'That drops {thing} after {reply}.',
      'This gives up {thing} after {reply}.',
      'This move costs {thing} after {reply}.',
    ],
    clauses: [
      'it loses {thing} after {reply}',
      'it drops {thing} after {reply}',
      'it gives up {thing} after {reply}',
    ],
  },
  undefended: {
    titles: [],
    texts: [
      '{Owners} {piece} on {square} was not defended.',
      '{Owners} {piece} on {square} had no defender.',
      '{Owners} {piece} on {square} was left undefended.',
    ],
  },
  materialMissed: {
    titles: ['Missed material', 'A missed chance', 'Material was available'],
    texts: [
      '{Owner} missed a chance to win {thing} with {best}.',
      '{Owner} could have won {thing} with {best}.',
      '{Owner} could have picked up {thing} with {best}.',
    ],
    clauses: [
      '{owner} missed a chance to win {thing} with {best}',
      '{owner} could have won {thing} with {best}',
      '{owner} could have picked up {thing} with {best}',
    ],
  },
  materialWon: {
    titles: ['Material won', 'Material gained', 'Winning material'],
    texts: [
      'This wins {thing}.',
      'That picks up {thing}.',
      'This gains {thing}.',
    ],
  },
  fallbackBad: {
    titles: ['{Label}', '{Label}', '{Label}'],
    texts: [
      '{Label}. {best} was best.',
      '{Label}. The best move was {best}.',
      '{Label}. Better was {best}.',
    ],
  },
  best: {
    titles: ['Best move', 'The best move', 'Top choice'],
    texts: ['The best move.', 'That is the best move.', 'The top move here.'],
  },
  excellent: {
    titles: ['Excellent', 'Excellent move', 'Very strong'],
    texts: ['Nearly the best move.', 'Almost the best move.', 'Very close to the best move.'],
  },
  good: {
    titles: ['Good', 'Good move', 'A solid move'],
    texts: ['A solid move.', 'A good move.', 'A reasonable choice.'],
  },
  great: {
    titles: ['Great move', 'A great find', 'Great'],
    texts: ['The only good move here.', 'Only this move holds up here.', 'Every other move was worse.'],
  },
  brilliant: {
    titles: ['Brilliant', 'Brilliant move', 'A brilliant find'],
    texts: ['A sound sacrifice.', 'A sacrifice that works.', 'This sacrifice holds up.'],
  },
  tricky: {
    titles: ['Tricky move', 'Tricky', 'A tricky choice'],
    texts: [
      'Hard to answer: one reply is clearly better than the rest.',
      'This sets a problem: one reply is clearly better than the rest.',
      'Not the best move, but one reply is clearly better than the rest.',
    ],
  },
  book: {
    titles: ['Opening move', 'Book move', 'Opening theory'],
    texts: [
      'A known opening move.{opening}',
      'Still in opening theory.{opening}',
      'A standard opening move.{opening}',
    ],
  },
  growthChance: {
    titles: [],
    texts: [
      'The move that held, {best}, is above your level today. Worth learning.',
      '{best} held here, and it is above your level today. Worth learning.',
      '{best} was the move that held. It is above your level today, and worth learning.',
    ],
  },
  heroicChance: {
    titles: [],
    texts: [
      '{best} was very hard to find, even for a top grandmaster.',
      'Even a top grandmaster would have struggled to find {best}.',
      'Finding {best} was very hard, even for a top grandmaster.',
    ],
  },
  growthFound: {
    titles: [],
    texts: [
      'You found a move that players at your level usually miss.',
      'Players at your level usually miss this move, and you found it.',
      'This is a move that players at your level usually miss. You found it.',
    ],
  },
  heroicFound: {
    titles: [],
    texts: [
      'Few top grandmasters would have found this.',
      'Not many top grandmasters would find this move.',
      'Only a few top grandmasters would have found this.',
    ],
  },
};
