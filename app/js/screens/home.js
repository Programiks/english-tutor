// Home = «Мій курс»: one clear next step, the path of the module, and what to review today.
import { t, getLang } from '../i18n.js';
import { doc } from '../store.js';
import { $, esc, today, daysBetween } from '../ui.js';
import { UNITS } from '../course.js';
import { STEP_KEYS, currentUnit, unitState, isOpen, dueUnits, titleOf, needOf } from './course.js';
import { todayQueue, learnedCount } from '../srs.js';
import { go } from '../app.js';

const stat = (v, label) => `<div class="stat"><b>${esc(v)}</b><span>${esc(label)}</span></div>`;

export function render(root) {
  const s = doc('settings'), stats = doc('stats');
  const streak = stats.lastDay && daysBetween(stats.lastDay, today()) <= 1 ? (stats.streak || 0) : 0;
  const cur = currentUnit(), done = UNITS.filter(u => unitState(u.id).done).length;
  const due = dueUnits(), words = todayQueue().length;
  const L = v => v[getLang()] || v.uk;
  const step = cur ? unitState(cur.id).step || 0 : 0;
  const steps = cur?.final ? ['check'] : STEP_KEYS;

  const now = cur ? `<div class="conow ${cur.tint}">
      <span class="big" aria-hidden="true">${cur.emoji}</span>
      <div><p class="small">${esc(t('coLesson', { n: UNITS.indexOf(cur) + 1, m: UNITS.length }))} · ${esc(t('coStepOf', { i: step + 1, n: steps.length, s: t('coS' + steps[step]) }))}</p>
        <h2>${esc(titleOf(cur))}</h2><p>${esc(L(cur.sub))}</p>
        <div class="dots" aria-hidden="true">${steps.map((_, i) => `<i class="${i < step ? 'on' : ''}"></i>`).join('')}</div></div>
      <button type="button" class="btn accent big" id="cont">${esc(t(done || step ? 'coContinue' : 'coStart'))}</button></div>`
    : `<div class="conow t6"><span class="big" aria-hidden="true">🏆</span><div><h2>${esc(t('coAllDone'))}</h2><p>${esc(t('coAllDoneText'))}</p></div><button type="button" class="btn accent big" data-go="practice">${esc(t('navPractice'))}</button></div>`;

  const node = (u, i) => {
    const st = unitState(u.id), open = isOpen(u.id), isCur = u === cur;
    const label = st.done ? `✓ ${t('coBest', { n: st.best, m: needOf(u).total })}` : isCur ? `▶ ${t('coNow')}` : open ? '' : '🔒';
    return `<li><button type="button" class="conode ${u.tint}${isCur ? ' cur' : ''}" data-unit="${u.id}"${open ? '' : ` disabled title="${esc(t('coLocked'))}"`}>
      <span class="e" aria-hidden="true">${u.emoji}</span><b>${i + 1}. ${esc(titleOf(u))}</b><span class="small">${esc(L(u.sub))}</span><span class="st">${esc(label)}</span></button></li>`;
  };

  root.innerHTML = `
  <section class="band deep"><div class="wrap">
    <h1>${esc(t('coHello'))}</h1>
    <div class="stats">${stat(`${done}/${UNITS.length}`, t('statLessons'))}${stat(streak, t('statStreak'))}${stat(learnedCount(), t('statLearned'))}${stat(s.level || '—', t('statLevel'))}</div>
    ${now}
  </div></section>
  <section class="band"><div class="wrap stack">
    ${due.length ? `<div class="card today"><div><h2>${esc(t('coRepeat'))}</h2><p class="muted" style="margin-top:6px">${esc(t('coRepeatText', { s: due.map(titleOf).join(', ') }))}</p></div><button type="button" class="btn" data-go="repeat">${esc(t('coRepeatGo'))}</button></div>` : ''}
    ${words ? `<div class="card today"><div><h2>${esc(t('wordsToday'))}</h2><p class="muted" style="margin-top:6px"><b>${esc(t('wordsDue', { n: words }))}</b></p></div><button type="button" class="btn" data-go="review">${esc(t('wordsBtn'))}</button></div>` : ''}
    <div><h2>${esc(t('coModule'))}</h2><p class="muted" style="margin-top:6px">${esc(t('coHow'))}</p></div>
    <ol class="copath">${UNITS.map(node).join('')}</ol>
  </div></section>`;

  $('#cont', root)?.addEventListener('click', () => go('unit', { id: cur.id }));
  root.querySelectorAll('[data-unit]').forEach(b => b.onclick = () => go('unit', { id: b.dataset.unit }));
  root.querySelectorAll('[data-go]').forEach(b => b.onclick = () => go(b.dataset.go));
}
