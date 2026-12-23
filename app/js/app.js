// Boot, router and header.
import { t, setLang, getLang } from './i18n.js';
import { loadCaps, onCaps, caps } from './caps.js';
import { initStore, onStore, doc, setDoc } from './store.js';
import { $, esc } from './ui.js';
import { iconPng } from './art.js';
import * as onboarding from './screens/onboarding.js';
import * as home from './screens/home.js';
import * as practice from './screens/practice.js';
import { unit, repeat } from './screens/course.js';
import * as profile from './screens/profile.js';
import * as pages from './screens/pages.js';
import * as lesson from './screens/lesson.js';
import { dictionary, review } from './screens/words.js';
import * as test from './screens/test.js';
import { interview, answers } from './screens/interview.js';
import { grammar, topic } from './screens/grammar.js';
import { tenses, builder } from './screens/drills.js';
import { clock } from './screens/clock.js';

// Local testing only: a fake window.claude on localhost with ?fake (the file is not published).
if (/^(localhost|127\.0\.0\.1)$/.test(location.hostname) && location.search.includes('fake')) await import('../dev/fake.js');

const SCREENS = {
  start: onboarding, home, practice, unit, repeat, profile, lesson, words: dictionary, review,
  progress: pages.progress, mistakes: pages.mistakes, about: pages.about,
  test, interview, answers, grammar, topic, tenses, builder, clock,
};
const NAV = [['home', 'navCourse'], ['practice', 'navPractice'], ['words', 'navWords'], ['progress', 'navProgress'], ['mistakes', 'navMistakes'], ['profile', 'navProfile']];

let current = null;     // { name, mod }
let params = {};        // in-memory params for the next screen (not in the hash)

export function go(name, p = {}) {
  params = p;
  if (location.hash.slice(1) === name) route(); else location.hash = name;
}
export const routeParams = () => params;

function route() {
  let name = location.hash.slice(1) || 'home';
  if (!SCREENS[name]) name = 'home';
  if (!doc('settings').onboarded && name !== 'start' && name !== 'test' && name !== 'about') name = 'start';
  current?.mod.leave?.();
  const root = $('#app');
  root.innerHTML = '';
  current = { name, mod: SCREENS[name] };
  current.mod.render(root, params);
  params = {};
  drawHeader();
  if (!rendering) window.scrollTo(0, 0);
}
let rendering = false;

// Re-render the current screen (language switch, synced data) without losing params.
export function refresh() {
  if (!current) return;
  if (current.mod.update) { current.mod.update(); drawHeader(); return; }
  rendering = true;
  const keep = current.mod.keepParams?.() || {};
  params = keep;
  route();
  rendering = false;
}

function drawHeader() {
  $('#brandName').textContent = t('appName');
  document.title = t('appName');
  const name = current?.name;
  const nav = $('#nav');
  nav.setAttribute('aria-label', t('navHome'));
  nav.classList.toggle('hide', name === 'start');
  nav.innerHTML = NAV.map(([r, k]) => `<a href="#${r}"${r === name ? ' aria-current="page"' : ''}>${esc(t(k))}</a>`).join('');
  const l = getLang();
  $('#langUk').setAttribute('aria-pressed', String(l === 'uk'));
  $('#langEn').setAttribute('aria-pressed', String(l === 'en'));
}

function switchLang(l) {
  if (l === getLang()) return;
  setLang(l);
  setDoc('settings', { lang: l });
  refresh();
}

{
  const icon = iconPng(128);
  $('#brandIcon').src = icon;
  setLang('uk');
  $('#langUk').addEventListener('click', () => switchLang('uk'));
  $('#langEn').addEventListener('click', () => switchLang('en'));
  window.addEventListener('hashchange', route);
  const topRO = new ResizeObserver(() => document.documentElement.style.setProperty('--top-h', $('#top').offsetHeight + 'px'));
  topRO.observe($('#top'));

  let synced = false;
  onStore(what => {
    const lang = doc('settings').lang;
    if (lang && lang !== getLang()) setLang(lang);
    if (what === '*') { if (!synced) { synced = true; route(); } else refresh(); }
  });
  onCaps((name, v) => {
    if (name === 'desktop' && v?.app?.dock) v.app.dock.setIcon(iconPng(256)).catch(() => {});
    current?.mod.onCaps?.(name, v);
  });
  initStore();
  loadCaps();
  if (!synced) { synced = true; route(); }
}

export { caps };
