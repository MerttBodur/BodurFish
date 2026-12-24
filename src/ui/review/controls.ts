// The step buttons and the keys that do the same, with the sound button beside them.
import type { Step } from '../../core/lines';
import { el, svg } from '../loadScreen';
import { isSoundOn, setSoundOn } from './sounds';

const KEYS: Record<string, Step> = { ArrowLeft: 'previous', ArrowRight: 'next', Home: 'first', End: 'last' };

/** Steps with the arrow keys, Home and End while `isActive`; keys typed into a field are left alone. */
export function listenForSteps(isActive: () => boolean, onStep: (step: Step) => void) {
  document.addEventListener('keydown', e => {
    const target = e.target as HTMLElement;
    if (!isActive() || e.altKey || e.ctrlKey || e.metaKey) return;
    if (/^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName) || !(e.key in KEYS)) return;
    e.preventDefault();
    onStep(KEYS[e.key]);
  });
}

/** A button drawn as an icon and named `name`; `text` is shown beside the icon. */
export function iconButton(name: string, path: string, onClick: () => void, text?: string): HTMLButtonElement {
  const icon = svg('svg', { width: '24', height: '24', viewBox: '0 0 24 24', 'aria-hidden': 'true' }, svg('path', { d: path }));
  const button = el('button', { type: 'button' }, icon, ...(text ? [text] : []));
  button.setAttribute('aria-label', name);
  button.addEventListener('click', onClick);
  return button;
}

const SPEAKER = 'M4 9.5V14.5H8L13 19V5L8 9.5Z';

function soundButton(): HTMLButtonElement {
  const button = iconButton('Sound', SPEAKER, () => {
    setSoundOn(!isSoundOn());
    show();
  });
  function show() {
    button.setAttribute('aria-pressed', String(isSoundOn()));
    button.querySelector('path')!.setAttribute('d', SPEAKER + (isSoundOn() ? 'M16.5 9Q18.5 12 16.5 15' : 'M17 9.5L21 14.5M21 9.5L17 14.5'));
  }
  show();
  return button;
}

export function createControls(onStep: (step: Step) => void) {
  const first = iconButton('First move', 'M18 5L11 12L18 19M6 5V19', () => onStep('first'));
  const previous = iconButton('Previous move', 'M15 5L8 12L15 19', () => onStep('previous'));
  const next = iconButton('Next move', 'M9 5L16 12L9 19', () => onStep('next'));
  const last = iconButton('Last move', 'M6 5L13 12L6 19M18 5V19', () => onStep('last'));
  next.className = 'next';
  const element = el('div', { className: 'controls' }, first, previous, next, last, soundButton());
  element.setAttribute('role', 'group');
  element.setAttribute('aria-label', 'Step through the game');
  return {
    element,
    update(isStart: boolean, isEnd: boolean) {
      first.disabled = previous.disabled = isStart;
      next.disabled = last.disabled = isEnd;
    },
  };
}
