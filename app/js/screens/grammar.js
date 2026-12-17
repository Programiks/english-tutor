// «Граматика»: topics of the ladder by level, and a topic lesson: explanation (also by voice), exercises, speaking.
import { t } from '../i18n.js';
import { doc, list, item, putItem } from '../store.js';
import { $, esc, today, toast } from '../ui.js';
import { LEVELS, LADDER, ladderTopic } from '../data.js';
import { grammarLesson, grammarCheck } from '../tutor.js';
import { speak, speakParts, stopSpeak, hasVoice } from '../voice.js';
import { markActive } from '../srs.js';
import { createDock } from '../dock.js';
import { getLang } from '../i18n.js';
import { go } from '../app.js';

const errText = code => (code === 'rate_limited' ? t('errLimit') : code === 'no_sample' || code === 'not_granted' ? t('errNoClaude') : t('errClaude'));
const PASS = 6;
const mistakesOf = id => list('mistakes').filter(m => m.topic === id).reduce((a, m) => a + (m.count || 1), 0);
const statusOf = id => item('grammar', id)?.status || 'new';
const userLevel = () => doc('settings').level || 'A2';

// Topics worth doing first: frequent mistakes, then the next new topic of the learner's level.
export function recommended() {
  const all = LEVELS.flatMap(lv => LADDER[lv].map(([id, title]) => ({ id, title, level: lv })));
  const byMistakes = all.map(x => ({ ...x, n: mistakesOf(x.id) })).filter(x => x.n && statusOf(x.id) !== 'done').sort((a, b) => b.n - a.n);
  const lvIdx = LEVELS.indexOf(userLevel());
  const next = all.find(x => LEVELS.indexOf(x.level) >= Math.max(0, lvIdx - 1) && statusOf(x.id) !== 'done' && !byMistakes.some(y => y.id === x.id));
  return { byMistakes: byMistakes.slice(0, 3), next };
}

// Big cards of the three trainers (also used on the home screen).
export function trainerCards() {
  const st = doc('stats').drills || {};
  return [['tenses', '⏳', 'drTensesTitle', 'drTensesCard', 't4'], ['clock', '🕒', 'clkTitle', 'clkCard', 't3'], ['builder', '🔥', 'drBuilderTitle', 'drBuilderCard', 't1']]
    .map(([id, ic, ti, de, tint]) => `<button type="button" class="trainer ${tint}" data-trainer="${id}"><span class="tic" aria-hidden="true">${ic}</span><b>${esc(t(ti))}</b><span class="small">${esc(t(de))}</span>${st[id] ? `<span class="small tscore">✓ ${st[id].lastScore}/${st[id].of}</span>` : ''}</button>`).join('');
}

// ================= list of topics =================
let root = null, lvSel = null;
export const grammar = {
  render(r) { root = r; lvSel = lvSel || userLevel(); drawList(); },
  update() { drawList(); },
  leave() { root = null; },
};

function badge(id) {
  const g = item('grammar', id), st = statusOf(id);
  if (st === 'done') return `<span class="gbadge done">✓ ${esc(t('grStatusDone'))}${g?.best != null ? ` · ${g.best}/8` : ''}</span>`;
  if (st === 'started') return `<span class="gbadge started">${esc(t('grStatusStarted'))}</span>`;
  return `<span class="gbadge">${esc(t('grStatusNew'))}</span>`;
}

function drawList() {
  if (!root) return;
  const rec = recommended();
  const row = (x, why) => `<button type="button" class="card gtopic" data-topic="${x.id}">
      <span class="glevel">${esc(x.level)}</span>
      <span class="gtitle"><b>${esc(x.title)}</b>${why ? `<span class="small muted">${esc(why)}</span>` : ''}</span>
      ${badge(x.id)}</button>`;
  root.innerHTML = `
  <section class="band deep"><div class="wrap">
    <h1>${esc(t('grammarTitle'))}</h1>
    <p style="margin-top:8px;max-width:60ch">${esc(t('grammarLead'))}</p>
  </div></section>
  <section class="band"><div class="page">
    <div class="stack"><h2>${esc(t('drTrainers'))}</h2><div class="trainers">${trainerCards()}</div></div>
    ${rec.byMistakes.length || rec.next ? `<div class="stack"><h2>${esc(t('grRecommended'))}</h2>
      ${rec.byMistakes.map(x => row(x, t('grFromMistakes', { n: x.n }))).join('')}
      ${rec.next ? row(rec.next, t('grNext')) : ''}</div>` : ''}
    <div class="chips" role="group" aria-label="${esc(t('level'))}">${LEVELS.map(l => `<button type="button" class="chip" data-lv="${l}" aria-pressed="${l === lvSel}">${l}${l === userLevel() ? ` <small>${esc(t('grYours'))}</small>` : ''}</button>`).join('')}</div>
    <div class="stack">${LADDER[lvSel].map(([id, title]) => { const n = mistakesOf(id); return row({ id, title, level: lvSel }, n ? t('grFromMistakes', { n }) : ''); }).join('')}</div>
    <p class="small muted">${esc(t('grDoneHint'))}</p>
  </div></section>`;
  root.querySelectorAll('[data-lv]').forEach(b => b.onclick = () => { lvSel = b.dataset.lv; drawList(); });
  root.querySelectorAll('[data-topic]').forEach(b => b.onclick = () => go('topic', { id: b.dataset.topic }));
  root.querySelectorAll('[data-trainer]').forEach(b => b.onclick = () => go(b.dataset.trainer));
}

// ================= topic lesson =================
let troot = null, G = null, dock = null;
// G = { id, level, title, c: content|null, err, step: learn|practice|speak|done, i, picked, typed, correct, s: {i, said, res, busy, ok} }

export const topic = {
  render(r, params = {}) {
    troot = r;
    const id = params.id || G?.id;
    const tp = id && ladderTopic(id);
    if (!tp) { go('grammar'); return; }
    if (!G || G.id !== id || params.id) G = { id, level: tp.level, title: tp.title, c: null, err: null, step: 'learn', i: 0, picked: null, typed: '', correct: 0, s: { i: 0, said: '', res: null, busy: false, ok: 0 } };
    load();
  },
  update() { if (!G?.s.busy) drawTopic(); },
  leave() { stopSpeak(); dock?.destroy(); dock = null; troot = null; },
};

async function load() {
  const saved = item('grammar', G.id)?.content?.[getLang()];
  if (saved) { G.c = saved; return drawTopic(); }
  G.err = null; drawTopic();
  try {
    const c = await grammarLesson({ id: G.id, title: G.title, level: G.level });
    if (!c || !Array.isArray(c.exercises)) throw { code: 'failed' };
    const old = item('grammar', G.id) || { id: G.id, level: G.level, status: 'new' };
    putItem('grammar', G.id, { ...old, content: { ...(old.content || {}), [getLang()]: c } });
    G.c = c;
  } catch (e) { G.err = e?.code || 'failed'; }
  drawTopic();
}

const stepNames = () => [t('grLearn'), t('grPractice'), t('grSpeak')];
function shell(inner) {
  const idx = { learn: 0, practice: 1, speak: 2, done: 3 }[G.step];
  return `<section class="band"><div class="page">
    <div class="row" style="justify-content:space-between"><span class="tag" style="margin:0">${esc(G.level)}</span><button class="btn ghost" id="toList">${esc(t('grAll'))}</button></div>
    <h1>${esc(G.c?.title || G.title)}</h1>
    <ol class="gsteps">${stepNames().map((n, i) => `<li class="${i < idx ? 'past' : i === idx ? 'now' : ''}">${esc(n)}</li>`).join('')}</ol>
    ${inner}
  </div></section>`;
}

function drawTopic() {
  if (!troot || !G) return;
  dock?.destroy(); dock = null;
  if (!G.c) {
    troot.innerHTML = shell(G.err ? `<div class="note">${esc(errText(G.err))} <button class="btn" id="retry">${esc(t('retry'))}</button></div>` : `<p class="thinking">${esc(t('grLoading'))}</p>`);
    $('#retry', troot)?.addEventListener('click', load);
  } else if (G.step === 'learn') troot.innerHTML = shell(learnHtml());
  else if (G.step === 'practice') troot.innerHTML = shell(practiceHtml());
  else if (G.step === 'speak') troot.innerHTML = shell(speakHtml());
  else troot.innerHTML = shell(doneHtml());
  $('#toList', troot).onclick = () => { stopSpeak(); go('grammar'); };
  bind();
}

function learnHtml() {
  const c = G.c;
  return `
    <div class="card stack gidea"><p class="lead">${esc(c.idea || '')}</p>
      ${hasVoice() ? `<div><button class="btn accent" id="explain">▶ ${esc(t('coachListen'))}</button></div>` : ''}</div>
    ${c.use?.length ? `<div class="card stack"><h2>${esc(t('grUse'))}</h2><ul class="cue">${c.use.map(u => `<li>${esc(u)}</li>`).join('')}</ul></div>` : ''}
    ${c.forms?.length ? `<div class="card stack"><h2>${esc(t('grForms'))}</h2><div class="forms">${c.forms.map(f => `<div class="form"><b>${esc(f.label)}</b><span>${esc(f.en)}</span></div>`).join('')}</div>
      ${c.signals?.length ? `<p class="small muted">${esc(t('grSignals'))}</p><div class="chips">${c.signals.map(s => `<span class="chip">${esc(s)}</span>`).join('')}</div>` : ''}</div>` : ''}
    ${c.examples?.length ? `<div class="card stack"><h2>${esc(t('grExamples'))}</h2>${c.examples.map((e, i) => `<div class="gex">${hasVoice() ? `<button type="button" class="iconbtn" data-ex="${i}" aria-label="${esc(t('listen'))}">▶</button>` : ''}<p><b>${esc(e.en)}</b><br><span class="muted">${esc(e.tr || '')}</span></p></div>`).join('')}</div>` : ''}
    ${c.pitfall ? `<div class="card stack"><h2>${esc(t('grPitfall'))}</h2><p><span class="del">${esc(c.pitfall.wrong)}</span> → <span class="ins">${esc(c.pitfall.right)}</span></p><p>${esc(c.pitfall.why || '')}</p></div>` : ''}
    <div class="row"><button class="btn accent big" data-step="practice">${esc(t('grToPractice'))}</button></div>`;
}

function practiceHtml() {
  const ex = G.c.exercises, it = ex[G.i];
  const answered = G.picked != null;
  const ok = answered && isRight(it, G.picked);
  const prompt = esc(it.prompt).replace(/_{2,}/g, '<span class="gap">_____</span>');
  let body = `<p class="small muted">${esc(t('questionOf', { i: G.i + 1, n: ex.length }))}</p><p class="q">${prompt}</p>`;
  if (it.type === 'choice') body += `<div class="opts">${(it.options || []).map((o, i) => `<button type="button" class="chip${answered && i === it.answer ? ' right' : ''}${answered && i === G.picked && !ok ? ' wrongpick' : ''}" data-opt="${i}"${answered ? ' disabled' : ''}>${esc(o)}</button>`).join('')}</div>`;
  else body += answered ? `<p><span class="${ok ? 'ins' : 'del'}">${esc(G.picked)}</span></p>` : `<form class="sayrow" id="gapForm"><input type="text" id="gap" autocomplete="off" placeholder="${esc(t('typeAnswer'))}" aria-label="${esc(t('typeAnswer'))}"><button class="btn" type="submit">${esc(t('check'))}</button></form>`;
  if (answered) body += `<div class="bd"><p class="${ok ? 'okline' : ''}">${ok ? '✓ ' + esc(t('grCorrect')) : esc(t('grWrong', { a: rightText(it) }))}</p>${it.explain ? `<p class="small">${esc(it.explain)}</p>` : ''}</div>
    <div class="row"><button class="btn accent" id="nextEx">${esc(t('next'))}</button></div>`;
  return `<div class="bar"><i style="width:${Math.round(G.i / ex.length * 100)}%"></i></div><div class="card stack testq">${body}</div>`;
}
const normA = s => String(s ?? '').toLowerCase().replace(/[’']/g, "'").replace(/[^a-z0-9' ]+/g, ' ').replace(/\s+/g, ' ').trim();
const isRight = (it, v) => it.type === 'choice' ? Number(v) === Number(it.answer) : (it.answers || []).some(a => normA(a) === normA(v));
const rightText = it => it.type === 'choice' ? (it.options || [])[it.answer] : (it.answers || [])[0] || '';

function speakHtml() {
  const tasks = G.c.speaking || [], s = G.s, tk = tasks[s.i];
  if (!tk) { G.step = 'done'; return doneHtml(); }
  return `<div class="card stack">
    <p class="small muted">${esc(t('questionOf', { i: s.i + 1, n: tasks.length }))}</p>
    <p class="q">${esc(tk.task)}</p>
    <details><summary class="small">${esc(t('grSample'))}</summary><p style="margin-top:6px"><i>${esc(tk.sample || '')}</i></p></details>
    ${s.said ? `<p class="bubble mine">${esc(s.said)}</p>` : ''}
    ${s.busy ? `<p class="thinking">${esc(t('thinking'))}</p>` : ''}
    ${s.res ? `<div class="bd"><p class="${s.res.ok ? 'okline' : ''}">${s.res.ok ? '✓ ' : ''}${esc(s.res.comment || '')}</p>${!s.res.ok && s.res.corrected ? `<p class="right"><b>${esc(s.res.corrected)}</b></p>` : ''}</div>` : ''}
    <div class="row">${s.res ? `<button class="btn accent" id="nextSp">${esc(t('next'))}</button>${!s.res.ok ? `<button class="btn ghost" id="againSp">${esc(t('sayAgain'))}</button>` : ''}` : `<button class="btn ghost" id="skipSp">${esc(t('skip'))}</button>`}</div>
  </div>
  <div class="dock" id="gdock"></div>`;
}

function doneHtml() {
  const n = G.c.exercises.length, sp = (G.c.speaking || []).length;
  const passed = G.correct >= PASS;
  return `<div class="card stack" style="text-align:center;justify-items:center;padding:30px 20px">
    <h2>${esc(passed ? t('grResult') : t('grAlmostDone'))}</h2>
    <p>${esc(t('grScore', { n: G.correct, m: n }))}</p>
    ${sp ? `<p>${esc(t('grSpeakScore', { n: G.s.ok, m: sp }))}</p>` : ''}
    <p class="small muted">${esc(t('grDoneHint'))}</p>
    <div class="row" style="justify-content:center"><button class="btn accent" id="again">${esc(t('grAgain'))}</button><button class="btn ghost" id="toList2">${esc(t('grAll'))}</button></div>
  </div>`;
}

function finishTopic() {
  const old = item('grammar', G.id) || { id: G.id, level: G.level };
  const best = Math.max(old.best ?? 0, G.correct);
  putItem('grammar', G.id, { ...old, best, last: today(), status: best >= PASS ? 'done' : 'started' });
  markActive();
}

function bind() {
  const c = G.c; if (!c) return;
  $('#explain', troot)?.addEventListener('click', () => speakParts(c.spoken?.length ? c.spoken : [{ lang: getLang(), text: c.idea }], { look: 'tutor' }));
  troot.querySelectorAll('[data-ex]').forEach(b => b.onclick = () => speak(c.examples[Number(b.dataset.ex)].en, { look: 'tutor' }));
  troot.querySelectorAll('[data-step]').forEach(b => b.onclick = () => {
    stopSpeak(); G.step = b.dataset.step; G.i = 0; G.picked = null; G.correct = 0;
    const old = item('grammar', G.id); if (!old || old.status === 'new') putItem('grammar', G.id, { ...(old || { id: G.id, level: G.level }), status: 'started' });
    drawTopic(); window.scrollTo(0, 0);
  });
  troot.querySelectorAll('[data-opt]').forEach(b => b.onclick = () => answer(Number(b.dataset.opt)));
  $('#gapForm', troot)?.addEventListener('submit', e => { e.preventDefault(); const v = $('#gap', troot).value.trim(); if (v) answer(v); });
  if (G.step === 'practice' && G.picked == null) $('#gap', troot)?.focus();
  $('#nextEx', troot)?.addEventListener('click', () => {
    G.i++; G.picked = null;
    if (G.i >= c.exercises.length) { G.step = (c.speaking || []).length ? 'speak' : 'done'; if (G.step === 'done') finishTopic(); if (G.step === 'speak') speakTask(); }
    drawTopic();
  });
  if (G.step === 'speak' && $('#gdock', troot) && !G.s.res) { dock = createDock($('#gdock', troot), { onSend: speakSend }); dock.draw(G.s.busy); }
  $('#skipSp', troot)?.addEventListener('click', nextSpeak);
  $('#nextSp', troot)?.addEventListener('click', nextSpeak);
  $('#againSp', troot)?.addEventListener('click', () => { G.s.res = null; G.s.said = ''; drawTopic(); });
  $('#again', troot)?.addEventListener('click', () => { G.step = 'learn'; G.i = 0; G.picked = null; G.correct = 0; G.s = { i: 0, said: '', res: null, busy: false, ok: 0 }; drawTopic(); window.scrollTo(0, 0); });
  $('#toList2', troot)?.addEventListener('click', () => go('grammar'));
}

function answer(v) {
  const it = G.c.exercises[G.i];
  G.picked = v;
  if (isRight(it, v)) G.correct++;
  drawTopic();
}

function speakTask() { const tk = (G.c.speaking || [])[G.s.i]; if (tk) speakParts([{ lang: getLang(), text: tk.task }], { look: 'tutor' }); }
function nextSpeak() {
  stopSpeak();
  G.s.i++; G.s.said = ''; G.s.res = null;
  if (G.s.i >= (G.c.speaking || []).length) { G.step = 'done'; finishTopic(); }
  else speakTask();
  drawTopic();
}
async function speakSend(text) {
  const tk = G.c.speaking[G.s.i]; if (!tk || G.s.busy) return;
  G.s.said = text; G.s.busy = true; drawTopic();
  try {
    G.s.res = await grammarCheck({ title: G.title, task: tk.task }, text);
    if (G.s.res.ok) G.s.ok++;
    if (G.s.res.comment) speakParts([{ lang: getLang(), text: G.s.res.comment }], { look: 'tutor' });
  } catch (e) { toast(errText(e?.code)); }
  G.s.busy = false;
  if (troot) drawTopic();
}
