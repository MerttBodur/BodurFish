import { SourceError, blitzRating } from '../core/gameSources';
import { LEVEL_CHOICES, MAX_RATING, MIN_RATING, isValidRating, toLichessBlitz } from '../core/ratingScale';
import type { Profile } from '../storage/profile';
import { el } from './loadScreen';

const MAX_NAMES = 5;
const DEFAULT_LEVEL = 'Club player';
const RANGE_MESSAGE = `Enter a whole number from ${MIN_RATING} to ${MAX_RATING}.`;
const LOOKUP_FAILED = 'Could not look that up. Try again, or pick a level.';

// Adds a name to the recent names: trimmed, no empty or repeated
// (case-insensitive) names, newest kept, at most 5.
export function addName(names: readonly string[], name: string): string[] {
  const trimmed = name.trim();
  if (!trimmed) return [...names];
  const others = names.filter(n => n.toLowerCase() !== trimmed.toLowerCase());
  return [...others, trimmed].slice(-MAX_NAMES);
}

const wholeNumber = (text: string): number => (/^\s*\d+\s*$/.test(text) ? Number(text) : NaN);

type Source = Profile['source'];

export function createRatingForm(current: Profile | null, onSaved: (p: Profile) => void): { element: HTMLElement } {
  let source: Source = current?.source ?? 'manual';
  const names = current?.names ?? [];
  let lookupNames: string[] = [];

  const message = el('p', { className: 'error', hidden: true });
  message.setAttribute('role', 'alert');
  const show = (text: string | null) => { message.textContent = text ?? ''; message.hidden = text === null; };

  const text = (id: string, extra: Partial<HTMLInputElement> = {}) =>
    el('input', { id, type: 'text', autocomplete: 'off', spellcheck: false, ...extra });
  const lichessName = text('rating-lichess');
  const chesscomName = text('rating-chesscom');
  const fideRating = text('rating-fide', { inputMode: 'numeric' });
  const rating = text('rating-value', { inputMode: 'numeric', value: current ? String(current.rating) : '' });
  const level = el('select', { id: 'rating-level' },
    ...LEVEL_CHOICES.map(c => el('option', { value: String(c.rating), selected: c.name === DEFAULT_LEVEL }, c.name)));

  const fill = (value: number, from: Source) => {
    rating.value = String(value);
    source = from;
    show(null);
  };
  rating.addEventListener('input', () => { source = 'manual'; });

  // Runs a lookup with its button disabled; a failure is shown and the field is left alone.
  const lookup = (button: HTMLButtonElement, action: () => Promise<void>) => {
    button.addEventListener('click', () => {
      show(null);
      button.disabled = true;
      void action()
        .catch(e => show(e instanceof SourceError ? e.message : LOOKUP_FAILED))
        .finally(() => { button.disabled = false; });
    });
    return button;
  };
  const button = (label: string) => el('button', { type: 'button', className: 'secondary' }, label);

  const useLichess = lookup(button('Use my Lichess rating'), async () => {
    const found = await blitzRating('lichess', lichessName.value);
    fill(found, 'lichess');
    lookupNames = addName(lookupNames, lichessName.value);
  });
  const useChesscom = lookup(button('Suggest from Chess.com'), async () => {
    const found = await blitzRating('chesscom', chesscomName.value);
    fill(toLichessBlitz('chesscomBlitz', found), 'chesscom');
    lookupNames = addName(lookupNames, chesscomName.value);
  });
  const useFide = button('Suggest from FIDE');
  useFide.addEventListener('click', () => {
    const typed = wholeNumber(fideRating.value);
    if (!isValidRating(typed)) return show(RANGE_MESSAGE);
    fill(toLichessBlitz('fide', typed), 'fide');
  });
  const useLevel = button('Use this level');
  useLevel.addEventListener('click', () => fill(Number(level.value), 'level'));

  const save = el('button', { type: 'submit', className: 'primary' }, 'Save');
  const element = el('form', { className: 'panel rating-panel' },
    el('h2', {}, 'Your rating'),
    el('p', { className: 'quiet' }, "BodurFish compares each move's difficulty with your rating. "
      + 'This one is used for games from other sites and for games without a rating in the file.'),
    row('Lichess name', lichessName, useLichess),
    row('Chess.com name', chesscomName, useChesscom),
    row('FIDE rating', fideRating, useFide),
    row('Or pick a level', level, useLevel),
    row('Rating (Lichess blitz)', rating, save),
    message);
  element.noValidate = true;
  element.addEventListener('submit', e => {
    e.preventDefault();
    const value = wholeNumber(rating.value);
    if (!isValidRating(value)) return show(RANGE_MESSAGE);
    show(null);
    onSaved({ rating: value, source, names: lookupNames.reduce(addName, names) });
  });
  return { element };
}

function row(label: string, input: HTMLInputElement | HTMLSelectElement, action: HTMLButtonElement): HTMLElement {
  return el('div', { className: 'row' },
    el('div', { className: 'field' }, el('label', { htmlFor: input.id }, label), input), action);
}
