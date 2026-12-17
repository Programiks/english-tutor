// Home: progress, time plan, today's words, scenario grids, mock interview.
import { t, pick } from '../i18n.js';
import { doc, setDoc, list, item } from '../store.js';
import { $, esc, today, daysBetween } from '../ui.js';
import { SCENARIOS, ladderTopic } from '../data.js';
import { sceneArt, portrait, heroArt } from '../art.js';
import { todayQueue, learnedCount } from '../srs.js';
import { recommended, trainerCards } from './grammar.js';
import { go } from '../app.js';

const FIRST = { work: 'hr', travel: 'cafe', people: 'party', films: 'party' };

export function render(root) {
  const s = doc('settings'), stats = doc('stats');
  const lessons = stats.lessons || 0;
  const streak = stats.lastDay && daysBetween(stats.lastDay, today()) <= 1 ? (stats.streak || 0) : 0;
  const words = list('words');
  const due = todayQueue().length;
  const time = s.time || '20';
  const lastTest = list('tests').filter(x => x.done).sort((a, b) => (b.date || '').localeCompare(a.date || ''))[0];
  const retest = lastTest && daysBetween(lastTest.date, today()) >= 30;
  const resume = doc('state').lesson;

  // Most frequent mistake topic, for the tutor's line.
  const topMistake = list('mistakes').sort((a, b) => (b.count || 0) - (a.count || 0))[0];
  const topic = topMistake && (ladderTopic(topMistake.topic)?.title || topMistake.rule);

  const firstGroup = s.goal === 'work' || !s.goal ? 'it' : 'life';
  const firstId = FIRST[s.goal] || 'hr';
  const groups = firstGroup === 'it' ? ['it', 'life'] : ['life', 'it'];
  const card = sc => `<button type="button" class="sc${sc.id === firstId ? ' first' : ''}" data-sc="${sc.id}">${sceneArt(sc.art)}<div>${portrait(sc.who.look)}<b>${esc(pick(sc.title))}</b></div></button>`;
  const ordered = g => { const a = SCENARIOS.filter(x => x.group === g); const i = a.findIndex(x => x.id === firstId); if (i > 0) a.unshift(a.splice(i, 1)[0]); return a; };

  root.innerHTML = `
  <section class="band deep">
    <div class="wrap hero">
      <div>
        <h1>${esc(lessons ? t('helloBack') : t('hello'))}</h1>
        ${lessons ? `<div class="stats">
          ${stat(streak, t('statStreak'))}${stat(lessons, t('statLessons'))}${stat(learnedCount(), t('statLearned'))}${stat(words.length, t('statInDict'))}${stat(s.level || '—', t('statLevel'))}
        </div>` : `<p class="muted" style="margin-top:12px;font-size:18px;max-width:52ch">${esc(t('firstInvite'))}</p>`}
        ${topic ? `<p style="margin-top:14px;font-weight:600">${esc(t('tutorNote', { topic }))}</p>` : ''}
        <h3 style="margin-top:22px">${esc(t('timeQ'))}</h3>
        <div class="times" id="times">
          ${[['5', 'time5'], ['20', 'time20'], ['45', 'time45']].map(([v, k]) => `<button type="button" class="chip" data-v="${v}" aria-pressed="${v === time}">${esc(t(k))}</button>`).join('')}
        </div>
        <div class="plan"><p id="planText">${esc(t('plan' + time))}</p><button type="button" class="btn light" id="planGo">${esc(t('start'))}</button></div>
        <p class="small muted" style="margin-top:10px">${esc(t('planNote'))}</p>
        ${resume ? `<button type="button" class="btn accent" id="resume" style="margin-top:14px">${esc(t('continueLesson'))}</button>` : ''}
      </div>
      ${heroArt()}
    </div>
  </section>
  <section class="band">
    <div class="wrap stack">
      <div class="card today">
        <div><h2>${esc(t('wordsToday'))}</h2><p class="muted" style="margin-top:6px">${due ? `<b>${esc(t('wordsDue', { n: due }))}</b>` : esc(t('wordsNone'))}</p></div>
        <button type="button" class="btn" id="review"${due ? '' : ' disabled'}>${esc(t('wordsBtn'))}</button>
      </div>
      ${(() => { const r = recommended(); const x = r.byMistakes[0] || r.next; return `<div class="card today">
        <div><h2>${esc(t('grammarTitle'))}</h2><p class="muted" style="margin-top:6px">${x ? `<b>${esc(x.level)} · ${esc(x.title)}</b>${r.byMistakes[0] ? ' · ' + esc(t('grFromMistakes', { n: x.n })) : ''}` : esc(t('grHomeHint'))}</p></div>
        <div class="row">${x ? `<button type="button" class="btn" data-topic="${x.id}">${esc(t('grOpen'))}</button>` : ''}<button type="button" class="link" data-go="grammar">${esc(t('grAll'))}</button></div>
      </div>`; })()}
      <div class="trainers">${trainerCards()}</div>
      ${retest ? `<div class="note"><b>${esc(t('retestHint'))}</b><button type="button" class="link" data-go="test">${esc(t('testLink'))}</button></div>` : ''}
      <div class="groups" id="groups">
        ${groups.map(g => `<section><div class="ghead"><h2>${esc(t(g === 'it' ? 'groupIt' : 'groupLife'))}</h2></div><div class="grid">${ordered(g).map(card).join('')}</div></section>`).join('')}
      </div>
      <form class="own" id="own">
        <input type="text" id="ownText" placeholder="${esc(t('ownPlaceholder'))}" aria-label="${esc(t('ownSituation'))}">
        <button type="submit" class="btn ghost">${esc(t('ownSituation'))}</button>
      </form>
    </div>
  </section>
  <section class="band panel">
    <div class="wrap mock">
      <div><h2>${esc(t('mockTitle'))}</h2><p class="muted" style="margin-top:6px">${esc([t('fmtHr'), t('fmtTech'), t('fmtPm')].join(' · '))}</p></div>
      <div class="row"><button type="button" class="btn big accent" data-go="interview">${esc(t('mockBtn'))}</button><button type="button" class="link" data-go="answers">${esc(t('answersTitle'))}</button><button type="button" class="link" data-go="test">${esc(t('testLink'))}</button></div>
    </div>
  </section>`;

  $('#times', root).addEventListener('click', e => {
    const b = e.target.closest('[data-v]'); if (!b) return;
    setDoc('settings', { time: b.dataset.v });
    root.querySelectorAll('#times [data-v]').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
    $('#planText', root).textContent = t('plan' + b.dataset.v);
  });
  $('#planGo', root).addEventListener('click', () => {
    const tm = doc('settings').time || '20';
    const next = tm === '5' ? null : { name: 'lesson', p: { scenario: firstId } };
    if (todayQueue().length) go('review', { then: next });
    else if (next) go(next.name, next.p);
    else go('words');
  });
  $('#review', root).addEventListener('click', () => go('review'));
  $('#resume', root)?.addEventListener('click', () => go('lesson', { resume: true }));
  $('#groups', root).addEventListener('click', e => { const b = e.target.closest('[data-sc]'); if (b) go('lesson', { scenario: b.dataset.sc }); });
  root.addEventListener('click', e => { const b = e.target.closest('[data-go]'); if (b) go(b.dataset.go); const tp = e.target.closest('[data-topic]'); if (tp) go('topic', { id: tp.dataset.topic }); const tr = e.target.closest('[data-trainer]'); if (tr) go(tr.dataset.trainer); });
  $('#own', root).addEventListener('submit', e => {
    e.preventDefault();
    const text = $('#ownText', root).value.trim();
    if (text) go('lesson', { custom: text }); else $('#ownText', root).focus();
  });
}

const stat = (v, label) => `<div class="stat"><b>${esc(v)}</b><span>${esc(label)}</span></div>`;
