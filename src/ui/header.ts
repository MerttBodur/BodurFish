// The top of every page: the way back to the main page and the way to the analysis board.
import { el } from './loadScreen';

export type Page = 'home' | 'review' | 'analyze';

export interface HeaderHandlers {
  onHome(): void;
  onAnalyze(): void;
}

export interface Header {
  readonly element: HTMLElement;
  show(page: Page): void;
}

// Any other click is the browser's: it opens the site in a new tab or window.
const isPlainClick = (e: MouseEvent) => e.button === 0 && !e.ctrlKey && !e.metaKey && !e.shiftKey && !e.altKey;

/** `head` is what the review screen adds to the header. */
export function createHeader({ onHome, onAnalyze }: HeaderHandlers, head: HTMLElement): Header {
  const home = el('a', { href: './' }, 'BodurFish');
  home.addEventListener('click', e => {
    if (!isPlainClick(e)) return;
    e.preventDefault();
    onHome();
  });
  const analyze = el('button', { type: 'button', className: 'secondary analyze' }, 'Analyze');
  analyze.addEventListener('click', onAnalyze);
  const tagline = el('p', { className: 'tagline' }, 'Find your games and see where each one turned, move by move.');
  return {
    element: el('header', {}, el('h1', {}, home), analyze, tagline, head),
    show(page) {
      tagline.hidden = page !== 'home';
      head.hidden = page === 'home';
      if (page === 'analyze') analyze.setAttribute('aria-current', 'page');
      else analyze.removeAttribute('aria-current');
    },
  };
}
