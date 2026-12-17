// Spaced repetition, computed locally by dates (never through Claude).
import { list, item, putItem, doc, setDoc } from './store.js';
import { today, addDays, daysBetween } from './ui.js';

export const STEPS = [1, 3, 7, 14, 30, 60];

// A word: { id, en, uk, en_tr, example, set, added, step (-1 = new), due, learned, reps }
export const dueWords = (day = today()) => list('words').filter(w => !w.learned && w.step >= 0 && w.due <= day);
export const newWords = () => list('words').filter(w => !w.learned && w.step < 0).sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || a.added.localeCompare(b.added));
export const learnedCount = () => list('words').filter(w => w.learned).length;

// How many new words may still start today.
export function newLeftToday(day = today()) {
  const limit = Number(doc('settings').newPerDay) || 10;
  const started = list('words').filter(w => w.started === day).length;
  return Math.max(0, limit - started);
}

// Today's queue: reviews first, then new words up to the daily limit.
export function todayQueue(day = today()) {
  return [...dueWords(day), ...newWords().slice(0, newLeftToday(day))];
}

// Streak: any practice today counts once.
export function markActive(day = today()) {
  const s = doc('stats');
  if (s.lastDay === day) return;
  const gap = s.lastDay ? daysBetween(s.lastDay, day) : 99;
  setDoc('stats', { lastDay: day, streak: gap === 1 ? (s.streak || 0) + 1 : 1 });
}

// Add a word or phrase to the dictionary (returns false if it is already there).
export const wordId = en => 'w-' + en.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60);
export function addWord({ en, tr = '', example = '', set = 'manual', order }, day = today()) {
  const id = wordId(en);
  if (!en || item('words', id)) return false;
  putItem('words', id, { en: en.trim(), tr, example, set, added: day, step: -1, due: day, reps: 0, order: order ?? Date.now() });
  return true;
}

export function grade(id, ok, day = today()) {
  const w = item('words', id);
  if (!w) return;
  const n = { ...w, reps: (w.reps || 0) + 1, last: day };
  if (w.step < 0) n.started = day;
  if (ok) {
    if (w.step >= STEPS.length - 1) { n.learned = true; n.learnedOn = day; }
    else { n.step = Math.max(0, w.step + 1); n.due = addDays(day, STEPS[n.step]); }
  } else {
    n.step = 0; n.due = addDays(day, 1);
  }
  putItem('words', id, n);
}
