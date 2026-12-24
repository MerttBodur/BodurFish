import { isValidRating } from '../core/ratingScale';

export interface Profile {
  rating: number;
  source: 'lichess' | 'chesscom' | 'fide' | 'level' | 'manual';
  names: string[];
}

const PROFILE_KEY = 'bodurfish.profile';
const SOURCES: readonly string[] = ['lichess', 'chesscom', 'fide', 'level', 'manual'];

// Private windows can throw just by touching localStorage.
export function defaultStorage(): Storage | null {
  try {
    return localStorage;
  } catch {
    return null;
  }
}

function isProfile(value: unknown): value is Profile {
  if (typeof value !== 'object' || value === null) return false;
  const p = value as Record<string, unknown>;
  return typeof p.rating === 'number' && isValidRating(p.rating)
    && typeof p.source === 'string' && SOURCES.includes(p.source)
    && Array.isArray(p.names) && p.names.every(n => typeof n === 'string');
}

export function loadProfile(storage: Pick<Storage, 'getItem'> | null = defaultStorage()): Profile | null {
  if (!storage) return null;
  try {
    const text = storage.getItem(PROFILE_KEY);
    if (text === null) return null;
    const parsed: unknown = JSON.parse(text);
    return isProfile(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export function saveProfile(p: Profile, storage: Pick<Storage, 'setItem'> | null = defaultStorage()): boolean {
  if (!storage) return false;
  try {
    storage.setItem(PROFILE_KEY, JSON.stringify(p));
    return true;
  } catch {
    return false;
  }
}
