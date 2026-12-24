// "Who was winning": White's winning chance after each move, with the player's mistakes marked.
import type { Color, GameReview } from '../../core/types';
import { el, svg } from '../loadScreen';
import { GRAPH, graphLabel, graphPaths, graphPly, playerMistakes, whitePoints } from './format';

export interface Graph {
  readonly element: HTMLElement;
  show(review: GameReview, ply: number, you: Color | null): void;
}

/** Clicking is a shortcut; the arrow keys and the step buttons do the same from the keyboard. */
export function createGraph(onPick: (ply: number) => void): Graph {
  const area = svg('path', { class: 'graph-area' });
  const now = svg('path', { class: 'graph-now' });
  const dots = svg('path', { class: 'graph-dots' });
  const picture = svg('svg', { class: 'graph', viewBox: `0 0 ${GRAPH.width} ${GRAPH.height}`, role: 'img' },
    area, svg('path', { class: 'graph-middle', d: `M0 76H${GRAPH.width}` }), now, dots);
  let count = 0;
  picture.addEventListener('click', e => {
    const box = picture.getBoundingClientRect();
    onPick(graphPly((e.clientX - box.left) / box.width * GRAPH.width, count));
  });

  return {
    element: el('div', { className: 'graph-block' }, el('h2', {}, 'Who was winning'), picture),
    show(review, ply, you) {
      const points = whitePoints(review);
      count = points.length;
      const paths = graphPaths(points, ply, playerMistakes(review.moves, you));
      area.setAttribute('d', paths.area);
      now.setAttribute('d', paths.now);
      dots.setAttribute('d', paths.dots);
      picture.setAttribute('aria-label', graphLabel(points, ply));
    },
  };
}
