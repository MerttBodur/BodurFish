// The bottom of every page. The texts are on a page of their own, licenses.html, which opens in a new tab:
// the analysis on screen goes on.
import { el } from './loadScreen';

const link = (href: string, text: string) => el('a', { href, target: '_blank', rel: 'noopener' }, text);

export const createFooter = (): HTMLElement => el('footer', {}, el('nav', { ariaLabel: 'About this site' },
  link('licenses.html', 'Licenses'),
  link('licenses.html#privacy', 'Privacy'),
  link('https://github.com/MerttBodur/BodurFish', 'Source code')));
