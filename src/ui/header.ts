// The top of every page, with links to the site's practice and analysis tools.
import { el } from './loadScreen';

export type Page = 'home' | 'review' | 'analyze' | 'openings' | 'puzzles';

export interface HeaderHandlers {
  onHome(): void;
  onAnalyze(): void;
  onOpenings(): void;
  onPuzzles(): void;
}

export interface Header {
  readonly element: HTMLElement;
  show(page: Page): void;
}

// Any other click is the browser's: it opens the site in a new tab or window.
const isPlainClick = (e: MouseEvent) => e.button === 0 && !e.ctrlKey && !e.metaKey && !e.shiftKey && !e.altKey;

function navButton(text: string, onClick: () => void): HTMLButtonElement {
  const node = el('button', { type: 'button', className: 'secondary nav-button' }, text);
  node.addEventListener('click', onClick);
  return node;
}

/** `head` is what the review screen adds to the header. */
export function createHeader({ onHome, onAnalyze, onOpenings, onPuzzles }: HeaderHandlers, head: HTMLElement): Header {
  const home = el('a', { href: './' }, 'BodurFish');
  home.addEventListener('click', e => {
    if (!isPlainClick(e)) return;
    e.preventDefault();
    onHome();
  });
  const pages = {
    analyze: navButton('Analyze', onAnalyze),
    openings: navButton('Openings', onOpenings),
    puzzles: navButton('Puzzles', onPuzzles),
  };
  const tagline = el('p', { className: 'tagline' }, 'Find your games and see where each one turned, move by move.');
  return {
    element: el('header', {}, el('h1', {}, home), pages.analyze, pages.openings, pages.puzzles, tagline, head),
    show(page) {
      tagline.hidden = page !== 'home';
      head.hidden = page !== 'review' && page !== 'analyze';
      for (const [name, button] of Object.entries(pages)) {
        if (name === page) button.setAttribute('aria-current', 'page');
        else button.removeAttribute('aria-current');
      }
    },
  };
}
