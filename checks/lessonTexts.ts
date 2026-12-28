// What is needed to compare the texts of the lessons with the board, and to choose the openings that are checked.
import { Chess, type Square } from 'chess.js';
import { COURSES } from '../src/core/courses';
import type { Course, Lesson } from '../src/core/lessons';

const PIECES = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };
const ESCAPES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;' };

function factAbout(chess: Chess, square: Square): string {
  const piece = chess.get(square);
  const stands = piece ? `${piece.color === 'w' ? 'white' : 'black'} ${PIECES[piece.type]}` : 'empty';
  const attackers = (color: 'w' | 'b') => chess.attackers(square, color).sort().join(' ') || 'none';
  return `${square}: ${stands}; White: ${attackers('w')}; Black: ${attackers('b')}`;
}

/** For every square the text names, also inside a move: what stands there and who attacks it. */
export function squareFacts(fen: string, text: string): string[] {
  const chess = new Chess(fen);
  return [...new Set(text.match(/[a-h][1-8]/g))].map(square => factAbout(chess, square as Square));
}

const escaped = (text: string) => text.replace(/[&<>]/g, sign => ESCAPES[sign]);
const tag = (name: string, text: string) => `<${name}>${escaped(text)}</${name}>`;

function lessonPart(lesson: Lesson): string {
  return [
    tag('h2', lesson.name),
    ...(lesson.intro ? [tag('p', lesson.intro)] : []),
    `<ol>${lesson.moves.map(m => tag('li', `${m.san}: ${m.why}`)).join('')}</ol>`,
    tag('h3', 'The plan'),
    `<ul>${lesson.plan.next.map(text => tag('li', text)).join('')}</ul>`,
    tag('p', `Watch out: ${lesson.plan.watch}`),
  ].join('\n');
}

const coursePart = (course: Course) => [
  tag('h1', course.name),
  tag('p', `${course.share} of 100 games. ${course.idea}`),
  ...course.lessons.map(lessonPart),
].join('\n');

/** All texts of the openings as one page, to read them in one go. */
export function textsPage(courses: readonly Course[]): string {
  return `<!doctype html>
<html lang="en">
<meta charset="utf-8">
<title>Lesson texts</title>
<body style="max-width: 40em; margin: auto; font-family: sans-serif">
${courses.map(coursePart).join('\n')}
</body>
</html>
`;
}

/** The openings named in the environment variable LESSONS (ids with commas), or all, in the order of the site. */
export function chosenCourses(): readonly Course[] {
  const ids = process.env.LESSONS?.split(',').map(id => id.trim()).filter(Boolean) ?? [];
  if (ids.length === 0) return COURSES;
  const unknown = ids.find(id => !COURSES.some(c => c.id === id));
  if (unknown) throw new Error(`No opening is called ${unknown}`);
  return COURSES.filter(c => ids.includes(c.id));
}
