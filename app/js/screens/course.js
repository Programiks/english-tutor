// A lesson of «Мій курс»: words → scene and rule → exercises → sentences → about you → check.
// Exercises and checks are local; only free translations and «about you» are checked by Claude.
import { t, getLang } from '../i18n.js';
import { doc, setDoc } from '../store.js';
import { $, esc, today, addDays, toast } from '../ui.js';
import { UNITS, unitOf, itemByKey } from '../course.js';
import { strictCheck, grammarCheck } from '../tutor.js';
import { speak, speakParts, stopSpeak, hasVoice } from '../voice.js';
import { addWord, markActive } from '../srs.js';
import { createDock } from '../dock.js';
import { matches, gapOk, addMistake, words, shuffle } from './drills.js';
import { go } from '../app.js';

export const STEP_KEYS = ['words', 'scene', 'drill', 'build', 'about', 'check'];
const REPEAT_DAYS = [3, 7, 14, 30, 60];
const L = v => (v ? v[getLang()] || v.uk : '');
const errText = code => (code === 'rate_limited' ? t('errLimit') : code === 'no_sample' || code === 'not_granted' ? t('errNoClaude') : t('errClaude'));
const mark = s => esc(s).replace(/\*([^*]+)\*/g, '<em>$1</em>');
const plain = s => String(s).replace(/\*/g, '');
const mix = a => shuffle(a).map(x => x.w);
const sayEn = text => hasVoice() && speak(text, { look: 'tutor' });

// ---------- progress ----------
export const titleOf = u => (getLang() === 'en' && u.titleEn) || u.title;
export const needOf = u => (u.final ? { total: 20, pass: 16 } : { total: 10, pass: 8 });
export const unitState = id => doc('course').units?.[id] || {};
export const currentUnit = () => UNITS.find(u => !unitState(u.id).done);
export function isOpen(id) {
  const i = UNITS.findIndex(u => u.id === id);
  return i === 0 || !!unitState(id).done || !!unitState(UNITS[i - 1]?.id).done;
}
export const dueUnits = (day = today()) => UNITS.filter(u => !u.final && unitState(u.id).done && unitState(u.id).due <= day);
const saveUnit = (id, patch) => { const cs = doc('course'); setDoc('course', { units: { ...(cs.units || {}), [id]: { ...(cs.units?.[id] || {}), ...patch } } }); };
// Weak spots: an exercise answered wrongly returns in later lessons until it is answered correctly.
function saveWeak(key, ok) {
  if (!key) return;
  const weak = { ...(doc('course').weak || {}) };
  if (ok) { if (!weak[key]) return; if (--weak[key] <= 0) delete weak[key]; } else weak[key] = Math.min(3, (weak[key] || 0) + 1);
  setDoc('course', { weak });
}

// ---------- building the tasks ----------
function wordTask(u, w, kind) {
  const [en, tr, pic] = w;
  const others = mix(u.words.filter(x => x !== w)).slice(0, 3);
  const base = { word: true, pic, en, why: t('coWordsWhy', { en, tr }) };
  if (kind === 'type') return { ...base, type: 'gap', label: 'coWordType', prompt: `${tr}: ${en.split(' ').map(x => x[0] + '…').join(' ')}`, answers: [en] };
  const byEn = kind === 'mean', opts = mix([w, ...others]);
  return { ...base, type: 'choice', label: byEn ? 'coWordMean' : 'coWordPick', prompt: byEn ? en : tr, pic: byEn ? '' : pic, options: opts.map(x => (byEn ? x[1] : x[0])), answer: opts.indexOf(w) };
}
// Items of finished lessons: weak ones first.
function oldItems(n, except) {
  const done = new Set(UNITS.filter(x => x.id !== except && unitState(x.id).done).map(x => x.id));
  const weak = mix(Object.keys(doc('course').weak || {}).map(itemByKey).filter(x => x && done.has(x.unit) && x.type !== 'translate'));
  const rest = mix(UNITS.filter(x => done.has(x.id)).flatMap(x => [...x.k, ...x.d]).filter(x => !weak.includes(x)));
  return [...weak, ...rest].slice(0, n);
}
function checkItems(u) {
  if (u.final) {
    // Two tasks from every lesson, plus two more at random.
    const each = UNITS.filter(x => !x.final).map(x => mix(x.k));
    const first = each.flatMap(k => k.slice(0, 2)), more = mix(each.flatMap(k => k.slice(2)));
    return mix([...first, ...more.slice(0, needOf(u).total - first.length)]);
  }
  const old = oldItems(2, u.id);
  const w = mix(u.words).slice(0, 3);
  return [...mix([...mix(u.k).slice(0, 7 - old.length), ...old]), wordTask(u, w[0], 'pick'), wordTask(u, w[1], 'mean'), wordTask(u, w[2], 'type')];
}
const whyOf = it => (it.word ? it.why : L(unitOf(it.unit)?.why?.[it.why]));
const rightOf = it => (it.type === 'choice' ? it.options[it.answer] : it.type === 'order' ? it.en : it.answers[0]);
// The whole correct sentence, to show and to say aloud.
function fullOf(it) {
  if (it.word) return it.en;
  if (it.type === 'translate') { const s = it.answers[0]; return (s[0].toUpperCase() + s.slice(1)).replace(/\bi\b/g, 'I'); }
  if (it.type === 'order') return it.en;
  if (/^Which sentence/.test(it.prompt)) return rightOf(it);
  const parts = rightOf(it).split(' / ');
  let i = 0;
  return it.prompt.replace(/_{2,}/g, () => parts[i++] ?? parts.at(-1)).replace(/\s*\([^)]*\)/g, '');
}

// ---------- a round of tasks ----------
// strict: a wrong task comes back at the end; exam: no feedback until the end.
function newRound(items, { exam = false } = {}) {
  const r = { items, queue: items.map((_, i) => i), pos: 0, exam, tried: new Set(), first: new Set(), wrong: [], streak: 0, cur: null };
  newCur(r);
  return r;
}
function newCur(r) {
  const it = r.items[r.queue[r.pos]];
  r.cur = { it, idx: r.queue[r.pos], answered: false, ok: false, given: '', check: null, busy: false, picked: [], pool: it.type === 'order' ? shuffle(words(it.en)) : null };
}
async function submit(given) {
  const r = S.round, cur = r.cur, it = cur.it;
  if (cur.answered || cur.busy) return;
  cur.given = given;
  let ok;
  if (it.type === 'choice') ok = Number(given) === it.answer;
  else if (it.type === 'gap') ok = gapOk(it, given);
  else {
    ok = matches(given, it.type === 'order' ? [it.en, ...it.answers] : it.answers);
    if (!ok && it.type === 'translate') {
      cur.busy = true; draw();
      try { cur.check = await strictCheck({ task: `translate into English: "${it.uk}"`, expected: it.answers }, given); ok = !!cur.check.ok; }
      catch (e) { toast(errText(e?.code)); }   // no Claude: compare with our own answers only
      cur.busy = false;
      if (S?.round !== r || r.cur !== cur) return;
    }
  }
  cur.answered = true; cur.ok = ok;
  const firstTry = !r.tried.has(cur.idx);
  r.tried.add(cur.idx);
  // Fixing it a minute later does not count: only a later check or a review clears a weak spot.
  if (firstTry && (!ok || r.exam || S.repeat) && it.type !== 'translate') saveWeak(it.key, ok);
  if (ok) { if (firstTry) r.first.add(cur.idx); r.streak++; }
  else {
    r.streak = 0;
    const shown = it.type === 'choice' ? it.options[given] : given;
    if (firstTry) r.wrong.push({ it, given: shown });
    if (!r.exam) r.queue.push(cur.idx);
    if (!it.word && firstTry) addMistake(shown, cur.check?.corrected || rightOf(it), unitOf(it.unit).topic, whyOf(it));
  }
  if (r.exam) return nextTask();
  draw();
  sayEn(cur.check?.corrected || fullOf(it));
}
function nextTask() {
  const r = S.round;
  stopSpeak();
  r.pos++;
  if (r.pos >= r.queue.length) { r.over = true; r.exam ? finishExam() : S.repeat ? finishRepeat() : null; draw(); return; }
  newCur(r); draw();
}

// ---------- session ----------
let root = null, S = null, dock = null;
const screen = mode => ({
  render(r, params) {
    root = r;
    if (mode === 'repeat') { if (!S?.repeat) startRepeat(); }
    else {
      const id = params?.id || (S && !S.repeat ? S.id : null) || currentUnit()?.id;
      if (!id || !isOpen(id)) { setTimeout(() => go('home')); return; }
      if (!S || S.repeat || S.id !== id) enter(id);
    }
    draw();
  },
  update() { if (!S?.round?.cur?.busy && !S?.about?.busy) draw(); },
  leave() { stopSpeak(); dock?.destroy(); dock = null; root = null; if (S?.exam || S?.round?.over) S = null; },
});
export const unit = screen('unit');
export const repeat = screen('repeat');

const stepsOf = u => (u.final ? ['check'] : STEP_KEYS);
function enter(id) {
  const u = unitOf(id), st = unitState(id), steps = stepsOf(u);
  S = { id, u, steps, i: st.done ? 0 : Math.min(st.step || 0, steps.length - 1) };
  startStep();
}
function startStep() {
  const u = S.u, k = S.steps[S.i];
  Object.assign(S, { step: k, round: null, sub: null, exam: null, about: null, card: 0, guess: null });
  if (k === 'words') S.sub = 'cards';
  if (k === 'drill') S.round = newRound(u.d);
  if (k === 'build') S.round = newRound(u.b);
  if (k === 'about') S.about = { i: 0, res: null, said: '', busy: false };
  if (k === 'check') S.sub = 'intro';
}
function nextStep() {
  stopSpeak();
  S.i++;
  if (!unitState(S.id).done) saveUnit(S.id, { step: S.i });
  markActive();
  startStep(); draw(); window.scrollTo(0, 0);
}
function finishExam() {
  const r = S.round, u = S.u, n = r.first.size, { total, pass } = needOf(u), ok = n >= pass;
  S.exam = { n, total, pass, ok, wrong: r.wrong };
  S.round = null; S.sub = 'result';
  const old = unitState(u.id);
  if (ok) {
    saveUnit(u.id, { done: true, best: Math.max(old.best || 0, n), doneOn: old.doneOn || today(), stage: 0, due: addDays(today(), REPEAT_DAYS[0]) });
    const st = doc('stats'); if (!old.done) setDoc('stats', { lessons: (st.lessons || 0) + 1 });
    // The words of a passed lesson join the dictionary for spaced repetition.
    u.words.forEach(([en, tr], i) => addWord({ en, tr, set: 'course', order: i }));
  }
  markActive();
  if (hasVoice()) speakParts([{ lang: getLang(), text: `${t(ok ? 'coPassed' : 'coNotYet')} ${t('coScore', { n, m: total })}.` }], { look: 'tutor' });
}
// Only the mistakes, plus other tasks on the same rule.
function startFix() {
  const wrong = S.exam.wrong.map(w => w.it), extra = [];
  for (const it of wrong) if (!it.word) extra.push(...mix(unitOf(it.unit).d.filter(x => x.why === it.why && !wrong.includes(x) && !extra.includes(x))).slice(0, 1));
  S.exam = null; S.sub = 'fix'; S.round = newRound([...wrong, ...extra]);
}

function startRepeat() {
  const us = dueUnits().slice(0, 3);
  if (!us.length) { S = { repeat: true, ids: [] }; return; }
  const weak = doc('course').weak || {};
  const items = us.flatMap(u => {
    const all = mix([...u.k, ...u.d]).sort((a, b) => (weak[b.key] || 0) - (weak[a.key] || 0));
    return [...all.slice(0, us.length === 1 ? 6 : 4), wordTask(u, mix(u.words)[0], 'type')];
  });
  S = { repeat: true, ids: us.map(u => u.id), round: newRound(items) };
}
function finishRepeat() {
  const bad = new Set(S.round.wrong.filter(w => !w.it.word).map(w => w.it.unit));
  for (const id of S.ids) {
    const stage = bad.has(id) ? 0 : Math.min((unitState(id).stage || 0) + 1, REPEAT_DAYS.length - 1);
    saveUnit(id, { stage, due: addDays(today(), bad.has(id) ? 1 : REPEAT_DAYS[stage]) });
  }
  markActive();
}

// ---------- drawing ----------
function draw() {
  if (!root || !S) return;
  dock?.destroy(); dock = null;
  const title = S.repeat ? t('coRepeat') : `${S.u.emoji} ${titleOf(S.u)}`;
  const body = S.repeat ? repeatHtml() : S.round ? (S.round.over ? stepDoneHtml() : taskHtml()) : ({ words: wordsHtml, scene: sceneHtml, about: aboutHtml, check: checkHtml })[S.step]();
  root.innerHTML = `<section class="band"><div class="page">
    <div class="cotop"><button type="button" class="btn ghost" id="exit">← ${esc(t('coExit'))}</button><h1>${esc(title)}</h1></div>
    ${!S.repeat && !S.u.final ? `<ol class="costeps">${S.steps.map((k, i) => `<li class="${i < S.i || S.exam?.ok ? 'done' : i === S.i ? 'cur' : ''}"${i === S.i ? ' aria-current="step"' : ''}>${esc(t('coS' + k))}</li>`).join('')}</ol>` : ''}
    ${body}
  </div></section>`;
  bind();
}

function wordsHtml() {
  const w = S.u.words[S.card], n = S.u.words.length;
  return `<p class="muted">${esc(t('coWordsLead'))} · ${esc(t('coWordOf', { i: S.card + 1, n }))}</p>
    <div class="wcard ${S.u.tint}"><span class="e" aria-hidden="true">${w[2]}</span><span class="en">${esc(w[0])}</span><span class="tr">${esc(w[1])}</span>
      ${hasVoice() ? `<button type="button" class="cohear" data-say="${esc(w[0])}" aria-label="${esc(t('listen'))}">▶</button>` : ''}</div>
    <div class="navrow"><button type="button" class="btn accent big" id="nextCard">${esc(S.card + 1 < n ? t('next') : t('coTrain'))}</button>
      <button type="button" class="link" id="know">${esc(t('coKnow'))}</button></div>`;
}

function sceneHtml() {
  const u = S.u, sc = u.scene, g = S.guess;
  const scene = `<div class="scene ${u.tint}"><p class="pic" aria-hidden="true">${sc.pic}</p><p class="txt" lang="en">${esc(sc.en)} ${hasVoice() ? `<button type="button" class="cohear" data-say="${esc(sc.en)}" aria-label="${esc(t('listen'))}">▶</button>` : ''}</p>
      ${S.showTr ? `<p>${esc(sc.uk)}</p>` : `<button type="button" class="link" id="showTr">${esc(t('coShowTr'))}</button>`}</div>`;
  if (S.sub !== 'rule') return `${scene}<div class="card stack"><p class="small muted">${esc(t('coGuess'))}</p><p class="q">${gapped(sc.q)}</p>
      <div class="opts">${sc.options.map((o, i) => `<button type="button" class="chip${g != null && i === sc.answer ? ' right' : ''}${g === i && i !== sc.answer ? ' wrongpick' : ''}" data-guess="${i}"${g != null ? ' disabled' : ''}>${esc(o)}</button>`).join('')}</div>
      ${g != null ? `<p class="popin"><b>${esc(g === sc.answer ? t('coGuessOk') : t('coGuessNo', { s: sc.options[sc.answer] }))}</b></p><div class="row"><button type="button" class="btn accent big" id="seeRule">${esc(t('coSeeRule'))}</button></div>` : ''}</div>`;
  const forms = u.duel
    ? `<div class="vs">${u.versus.map(v => `<div><b>${esc(v.name)}</b><span class="muted">${esc(L(v.when))}</span><span class="ex" lang="en">${mark(v.ex)}</span><span class="small muted">${esc(v.uk)}</span></div>`).join('')}</div>`
    : `<h2>${esc(t('coForms'))}</h2>${u.forms.map(f => `<div class="f3">${[['coYes', '✅'], ['coNo', '🚫'], ['coQ', '❓']].map(([k, e], i) => `<div><span class="k">${e} ${esc(t(k))}</span><span lang="en">${mark(f[i])}</span></div>`).join('')}<p class="small muted">${esc(f[3])}</p></div>`).join('')}`;
  return `<div class="card stack popin"><h2>${esc(t('coRule'))}</h2><p class="rulebox">${esc(L(u.rule))}</p>
      ${hasVoice() ? `<div class="row"><button type="button" class="btn" id="hearRule">▶ ${esc(t('coHearRule'))}</button></div>` : ''}
      ${forms}
      <h3>${esc(t('coSignals'))}</h3><div class="chips">${u.signals.map(s => `<span class="tag" lang="en">${esc(s)}</span>`).join('')}</div>
      <p class="trap">⚠️ ${esc(t('coTrap'))}: ${esc(L(u.trap))}</p>
      <div class="row"><button type="button" class="btn accent big" id="stepNext">${esc(t('coToDrill'))}</button></div></div>`;
}
const gapped = s => esc(s || '').replace(/_{2,}/g, '<span class="gap">_____</span>');

function taskHtml() {
  const r = S.round, cur = r.cur, it = cur.it, done = cur.answered;
  const again = r.queue.indexOf(cur.idx) !== r.pos ? `<span class="tag">${esc(t('drAgain'))}</span>` : !S.repeat && !it.word && it.unit !== S.id && !S.u.final ? `<span class="tag">${esc(t('coOld'))}</span>` : '';
  const head = `<div class="navrow"><span class="muted">${esc(r.exam ? t('questionOf', { i: r.pos + 1, n: r.items.length }) : t('drLeft', { n: r.queue.length - r.pos }))}</span>${r.exam ? '' : `<span class="streak${r.streak >= 3 ? ' hot' : ''}">🔥 ${r.streak}</span>`}</div>
    <div class="bar"><i style="width:${Math.round(r.pos / r.queue.length * 100)}%"></i></div>`;
  const lead = k => `<p class="small muted">${esc(t(k))}</p>`;
  let body;
  if (it.type === 'choice') body = `${lead(it.label || 'drTaskChoice')}${it.pic ? `<p class="wpic" aria-hidden="true">${it.pic}</p>` : ''}<p class="q">${gapped(it.prompt)}</p>
      <div class="opts">${it.options.map((o, i) => `<button type="button" class="chip${done && i === it.answer ? ' right' : ''}${done && !cur.ok && String(i) === String(cur.given) ? ' wrongpick' : ''}" data-opt="${i}"${done ? ' disabled' : ''}>${esc(o)}</button>`).join('')}</div>`;
  else if (it.type === 'gap') body = `${lead(it.label || 'drTaskGap')}${it.pic ? `<p class="wpic" aria-hidden="true">${it.pic}</p>` : ''}<p class="q">${gapped(it.prompt)}</p>
      ${done ? `<p><span class="${cur.ok ? 'ins' : 'del'}">${esc(cur.given)}</span></p>` : `<form class="sayrow" id="gapForm"><input type="text" id="gapIn" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="${esc(t('typeAnswer'))}" aria-label="${esc(t('typeAnswer'))}"><button class="btn" type="submit">${esc(t('check'))}</button></form>`}`;
  else if (it.type === 'order') body = `${lead('drTaskOrder')}<p class="q">${esc(it.hint)}</p>
      <div class="built${done ? (cur.ok ? ' ok' : ' bad') : ''}">${cur.picked.length ? cur.picked.map((p, k) => `<button type="button" class="wchip" data-back="${k}"${done ? ' disabled' : ''}>${esc(p.w)}</button>`).join('') : `<span class="muted small">${esc(t('drTapWords'))}</span>`}</div>
      ${done ? '' : `<div class="pool">${cur.pool.map((p, k) => `<button type="button" class="wchip" data-pick="${k}">${esc(p.w)}</button>`).join('')}</div>
      <div class="row"><button type="button" class="btn accent" id="orderCheck"${cur.pool.length ? ' disabled' : ''}>${esc(t('check'))}</button><button type="button" class="link" id="orderReset">${esc(t('drReset'))}</button></div>`}`;
  else body = `${lead('drTaskTranslate')}<p class="q">${esc(it.uk)}</p>${cur.given ? `<p class="bubble mine">${esc(cur.given)}</p>` : ''}
      ${cur.busy ? `<p class="thinking">${esc(t('drChecking'))}</p>` : ''}${done ? '' : '<div class="dock" id="cdock"></div>'}`;
  const right = cur.check?.corrected || fullOf(it);
  const fb = done ? `<div class="bd ${cur.ok ? 'popin' : 'shake'}" role="status"><p class="${cur.ok ? 'okline' : ''}"><b>${cur.ok ? '✓ ' + esc(t('drCorrect')) : '✗ ' + esc(t('drWrong'))}</b></p>
      <p class="right"><b lang="en">${esc(right)}</b> ${hasVoice() ? `<button type="button" class="iconbtn" data-say="${esc(right)}" aria-label="${esc(t('listen'))}">▶</button>` : ''}</p>
      ${!cur.ok ? `<p>💡 ${esc(cur.check?.comment || whyOf(it))}</p><p class="small muted">${esc(t('drComesBack'))}</p>` : ''}</div>
      <div class="row"><button type="button" class="btn accent big" id="nextTask">${esc(t('next'))}</button></div>` : '';
  return `${head}<div class="card stack testq">${again}${body}${fb}</div>`;
}

function stepDoneHtml() {
  const r = S.round, n = r.first.size, m = r.items.length, toCheck = S.sub === 'fix';
  return `<div class="card stack cores"><p class="e" aria-hidden="true">${n === m ? '🌟' : '💪'}</p><h2>${esc(t('coStepDone'))}</h2><p>${esc(t('coStepDoneText', { n, m }))}</p>
    <button type="button" class="btn accent big" id="${toCheck ? 'startCheck' : 'stepNext'}">${esc(toCheck ? t('coRetry') : t('coS' + S.steps[S.i + 1]))} →</button></div>`;
}

function aboutHtml() {
  const a = S.about, [q, start] = S.u.about[a.i], r = a.res;
  return `<p class="muted">${esc(t('questionOf', { i: a.i + 1, n: S.u.about.length }))} · ${esc(t('coAboutLead'))}</p>
    <div class="scene ${S.u.tint}"><p class="txt" style="font-size:22px">${esc(L(q))}</p><p>${esc(t('coAboutStart'))} <b lang="en">${esc(start)}</b></p></div>
    <div class="card stack">
      ${a.said ? `<p class="small muted">${esc(t('coYouSaid'))}</p><p class="bubble mine">${esc(a.said)}</p>` : ''}
      ${a.busy ? `<p class="thinking">${esc(t('drChecking'))}</p>` : ''}
      ${r ? `<div class="bd popin" role="status"><p class="${r.ok ? 'okline' : ''}"><b>${r.ok ? '✓ ' + esc(t('drCorrect')) : '💡 ' + esc(t('coBetter'))}</b></p>${!r.ok && r.corrected ? `<p class="right"><b lang="en">${esc(r.corrected)}</b></p>` : ''}<p>${esc(r.comment || '')}</p></div>` : `<div class="dock" id="adock"></div>`}
      <div class="row">${r ? `<button type="button" class="btn accent big" id="aNext">${esc(t('next'))}</button>${r.ok ? '' : `<button type="button" class="btn ghost" id="aAgain">${esc(t('coAgainSay'))}</button>`}` : `<button type="button" class="link" id="aNext"${a.busy ? ' disabled' : ''}>${esc(t('skip'))}</button>`}</div></div>`;
}
async function aboutSend(text) {
  const a = S.about, me = S;
  a.said = text; a.busy = true; draw();
  try {
    const res = await grammarCheck({ title: S.u.title, task: L(S.u.about[a.i][0]) }, text);
    if (S !== me || S.about !== a) return;
    a.res = res; a.busy = false; draw();
    if (hasVoice()) speakParts([{ lang: getLang(), text: res.comment || '' }, !res.ok && res.corrected ? { lang: 'en', text: res.corrected } : null], { look: 'tutor' });
  } catch (e) { a.busy = false; toast(errText(e?.code)); if (S === me) draw(); }
}

function checkHtml() {
  const u = S.u, need = needOf(u), x = S.exam;
  if (!x) return `<div class="card stack cores"><p class="e" aria-hidden="true">${u.final ? '🏆' : '🎯'}</p><h2>${esc(u.final ? titleOf(u) : t('coCheckTitle'))}</h2>
      <p>${esc(t(u.final ? 'coFinalText' : 'coCheckText', { n: need.total, m: need.pass }))}</p><button type="button" class="btn accent big" id="startCheck">${esc(t('coCheckGo'))}</button></div>`;
  const nx = UNITS[UNITS.indexOf(u) + 1];
  return `<div class="card stack cores"><p class="e" aria-hidden="true">${x.ok ? '🎉' : '💪'}</p><h2>${esc(t(x.ok ? (u.final ? 'coAllDone' : 'coPassed') : 'coNotYet'))}</h2>
      <p class="sc">${esc(t('coScore', { n: x.n, m: x.total }))}</p>
      ${x.ok ? (u.final ? `<p>${esc(t('coAllDoneText'))}</p>` : `<p class="muted">${esc(t('coBack', { d: unitState(u.id).due.split('-').reverse().join('.') }))}</p>`) : `<p>${esc(t('coNeed', { m: x.pass }))}</p>`}
      <div class="row" style="justify-content:center">${x.ok ? (nx ? `<button type="button" class="btn accent big" id="nextUnit">${esc(t('coNextUnit'))}: ${esc(titleOf(nx))} →</button>` : '') : `<button type="button" class="btn accent big" id="fix">${esc(t('coFix'))}</button>`}</div></div>
    ${x.wrong.length ? `<div class="card stack"><h2>${esc(t('coMistakes'))}</h2>${x.wrong.map(w => `<div><p><span class="del">${esc(w.given)}</span> → <b lang="en">${esc(fullOf(w.it))}</b></p><p class="small muted">${esc(whyOf(w.it))}</p></div>`).join('')}</div>` : ''}`;
}

function repeatHtml() {
  if (!S.ids.length) return `<div class="card stack cores"><p class="e" aria-hidden="true">🌿</p><p>${esc(t('coRepeatNone'))}</p></div>`;
  if (!S.round.over) return taskHtml();
  return `<div class="card stack cores"><p class="e" aria-hidden="true">🌟</p><h2>${esc(t('coRepeatDone'))}</h2><p class="sc">${esc(t('coScore', { n: S.round.first.size, m: S.round.items.length }))}</p><p class="muted">${esc(t('coRepeatNext'))}</p></div>`;
}

// ---------- events ----------
const on = (sel, fn) => $(sel, root)?.addEventListener('click', fn);
function toCheck() { stopSpeak(); S.i = S.steps.length - 1; startStep(); draw(); }
function bind() {
  on('#exit', () => { stopSpeak(); go('home'); });
  root.querySelectorAll('[data-say]').forEach(b => b.onclick = () => sayEn(b.dataset.say));
  on('#nextCard', () => {
    if (S.card + 1 < S.u.words.length) { S.card++; draw(); sayEn(S.u.words[S.card][0]); $('#nextCard', root)?.focus(); }
    else { S.sub = 'quiz'; S.round = newRound(mix(S.u.words).map((w, i) => wordTask(S.u, w, ['mean', 'pick', 'type'][i % 3]))); draw(); }
  });
  on('#know', toCheck);
  on('#showTr', () => { S.showTr = true; draw(); });
  root.querySelectorAll('[data-guess]').forEach(b => b.onclick = () => { S.guess = Number(b.dataset.guess); draw(); sayEn(fillScene()); $('#seeRule', root)?.focus(); });
  on('#seeRule', () => { S.sub = 'rule'; draw(); window.scrollTo(0, 0); hearRule(); });
  on('#hearRule', hearRule);
  on('#stepNext', nextStep);
  on('#startCheck', () => { S.sub = 'exam'; S.round = newRound(checkItems(S.u), { exam: true }); draw(); });
  on('#fix', () => { startFix(); draw(); window.scrollTo(0, 0); });
  on('#nextUnit', () => { const nx = UNITS[UNITS.indexOf(S.u) + 1]; stopSpeak(); enter(nx.id); draw(); window.scrollTo(0, 0); });
  on('#aNext', () => { const a = S.about; stopSpeak(); if (a.i + 1 < S.u.about.length) { S.about = { i: a.i + 1, res: null, said: '', busy: false }; draw(); } else nextStep(); });
  on('#aAgain', () => { S.about = { ...S.about, res: null, said: '' }; draw(); });
  const ad = $('#adock', root);
  if (ad) { dock = createDock(ad, { onSend: aboutSend }); dock.draw(S.about.busy); }
  const r = S.round;
  if (!r || r.over) return;
  const cur = r.cur;
  root.querySelectorAll('[data-opt]').forEach(b => b.onclick = () => submit(b.dataset.opt));
  $('#gapForm', root)?.addEventListener('submit', e => { e.preventDefault(); const v = $('#gapIn', root).value.trim(); if (v) submit(v); });
  root.querySelectorAll('[data-pick]').forEach(b => b.onclick = () => { cur.picked.push(cur.pool.splice(Number(b.dataset.pick), 1)[0]); draw(); });
  root.querySelectorAll('[data-back]').forEach(b => b.onclick = () => { cur.pool.push(cur.picked.splice(Number(b.dataset.back), 1)[0]); draw(); });
  on('#orderReset', () => { cur.pool.push(...cur.picked); cur.picked = []; draw(); });
  on('#orderCheck', () => submit(cur.picked.map(p => p.w).join(' ')));
  on('#nextTask', nextTask);
  if (cur.answered) $('#nextTask', root)?.focus(); else $('#gapIn', root)?.focus();
  const cd = $('#cdock', root);
  if (cd) { dock = createDock(cd, { onSend: submit }); dock.draw(cur.busy); }
}
function fillScene() {
  const sc = S.u.scene, parts = sc.options[sc.answer].split(' / ');
  let i = 0;
  return sc.q.replace(/_{2,}/g, () => parts[i++]);
}
function hearRule() {
  if (!hasVoice()) return;
  const u = S.u, ex = u.duel ? u.versus.map(v => plain(v.ex)) : u.forms[0].slice(0, 3).map(plain);
  speakParts([{ lang: getLang(), text: L(u.rule) }, ...ex.map(text => ({ lang: 'en', text })), { lang: getLang(), text: `${t('coTrap')}. ${L(u.trap)}` }], { look: 'tutor' });
}
