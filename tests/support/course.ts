// Two small openings for the tests of the lesson code. The real ones are in src/data/lessons/.
import type { CourseData, MoveData } from '../../src/core/lessons';

const PLAN = { next: ['Castle.', 'Push the d-pawn.'], watch: 'The pawn on e4 needs care.' };
const SOURCES = ['Chess Opening Theory/1. e4'];
const movesOf = (sans: string): MoveData[] => sans.split(' ').map(san => ({ san, why: `The reason for ${san}.` }));

export const courseData: CourseData = {
  id: 'italian-game', name: 'Italian Game', group: 'white', share: 5, idea: 'Bring your pieces out fast.',
  lessons: [
    {
      id: 'main', name: 'The main idea', after: 0, shows: 'e4 e5 Nf3 Nc6 Bc4',
      moves: movesOf('e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d3'), plan: PLAN, sources: SOURCES,
    },
    {
      id: 'two-knights', name: 'Two Knights Defense', after: 5, shows: 'e4 e5 Nf3 Nc6 Bc4 Nf6',
      intro: 'White has played the bishop to c4.',
      moves: movesOf('Nf6 d3 Be7 O-O O-O Re1'), plan: PLAN, sources: SOURCES,
    },
  ],
};

export const blackData: CourseData = {
  id: 'caro-kann-defense', name: 'Caro-Kann Defense', group: 'black-e4', share: 5.8, idea: 'Solid, with a free bishop.',
  lessons: [{
    id: 'main', name: 'The main idea', after: 0, shows: 'e4 c6',
    moves: movesOf('e4 c6 Nc3 d5 Nf3 Bg4 h3 Bxf3 Qxf3 e6'), plan: PLAN, sources: SOURCES,
  }],
};
