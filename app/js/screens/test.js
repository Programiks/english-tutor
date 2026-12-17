// «Тест рівня»: 5 parts, can be paused and resumed; result in CEFR with approximate IELTS / TOEFL.
import { t } from '../i18n.js';
import { doc, setDoc, putItem, list } from '../store.js';
import { $, esc, today, toast } from '../ui.js';
import { LEVELS } from '../data.js';
import { grammarBank, listeningSet, readingSet, evaluate, SCALE, WRITING, SPEAKING } from '../testgen.js';
import { hasVoice, speakLines, stopSpeak, micReady, hasMic, startMic, stopMic, isListening } from '../voice.js';
import { markActive } from '../srs.js';
import { caps, capReady } from '../caps.js';
import { go } from '../app.js';

const PARTS = 5, GRAMMAR_N = 15;
let root = null, T = null, result = null, loading = '', err = null;
const save = () => setDoc('state', { test: T });
const errText = code => (code === 'rate_limited' ? t('errLimit') : code === 'no_sample' || code === 'not_granted' ? t('errNoClaude') : t('errClaude'));
const norm = s => String(s || '').toLowerCase().replace(/[’']/g, "'").replace(/[^a-z0-9' -]/g, ' ').replace(/\s+/g, ' ').trim();

export function render(r) {
  root = r; result = null; err = null; loading = '';
  T = doc('state').test ? JSON.parse(JSON.stringify(doc('state').test)) : null;
  draw();
  micReady().then(() => { if (root && T?.part === 4) draw(); });
}
export function leave() { stopSpeak(); if (isListening()) stopMic(); root = null; }
export function update() { draw(); }

// ---------- start & generation ----------
async function startTest() {
  const s = doc('settings');
  const lv = s.levelSource === 'self' && s.level ? s.level : 'B1';
  const v = Math.floor(Math.random() * SPEAKING.length);
  T = { id: Math.random().toString(36).slice(2, 9), started: today(), part: 0, level0: lv,
    g: { bank: null, asked: [], cur: null, lvl: Math.max(0, LEVELS.indexOf(lv)) },
    l: { set: null, plays: [0, 0, 0, 0], ans: {}, skipped: false }, r: { set: null, ans: {} },
    w: { task: WRITING[Math.floor(Math.random() * WRITING.length)], text: '' },
    s: { qs: SPEAKING[v], ans: ['', '', ''], i: 0 } };
  save();
  await ensure('g');
  capReady('tts').then(() => ensure('l').catch(() => {}));
  ensure('r').catch(() => {});
}

const pending = {};
// Make sure a part's tasks exist; generate them once.
function ensure(part) {
  if (!T) return Promise.resolve();
  if (part === 'g' && T.g.bank) return Promise.resolve();
  if (part === 'l' && (T.l.set || T.l.skipped)) return Promise.resolve();
  if (part === 'r' && T.r.set) return Promise.resolve();
  if (pending[part]) return pending[part];
  if (part === 'l' && caps.tts === null) { T.l.skipped = true; save(); return Promise.resolve(); }
  const id = T.id;
  const job = (part === 'g' ? grammarBank() : part === 'l' ? listeningSet(T.level0) : readingSet(T.level0))
    .then(res => {
      if (!T || T.id !== id) return;
      if (part === 'g') { T.g.bank = (res.items || []).filter(x => LEVELS.includes(x.level)); pickNext(); }
      if (part === 'l') T.l.set = (res.fragments || []).slice(0, 4);
      if (part === 'r') T.r.set = res;
      save();
    })
    .catch(e => { if (T && T.id === id) T['err_' + part] = e?.code || 'failed'; throw e; })
    .finally(() => { delete pending[part]; if (root) draw(); });
  pending[part] = job;
  return job;
}

// ---------- grammar: adaptive ----------
function pickNext() {
  const used = new Set(T.g.asked.map(a => a.idx));
  for (let d = 0; d < LEVELS.length; d++) {
    for (const lv of [T.g.lvl - d, T.g.lvl + d]) {
      if (lv < 0 || lv >= LEVELS.length) continue;
      const i = T.g.bank.findIndex((x, k) => x.level === LEVELS[lv] && !used.has(k));
      if (i >= 0) { T.g.cur = i; return; }
    }
  }
  T.g.cur = null;
}
function answerGrammar(given) {
  const it = T.g.bank[T.g.cur];
  const ok = it.type === 'choice' ? Number(given) === Number(it.answer) : (it.answers || []).some(a => norm(a) === norm(given));
  T.g.asked.push({ idx: T.g.cur, level: it.level, ok, given: String(given) });
  T.g.lvl = ok ? Math.min(LEVELS.length - 1, T.g.lvl + 1) : Math.max(0, T.g.lvl - 1);
  if (T.g.asked.length >= GRAMMAR_N) { T.g.cur = null; T.part = 1; } else pickNext();
  if (T.g.cur === null && T.part === 0) T.part = 1;
  save(); draw();
}
function grammarLevel() {
  let best = 'A1';
  for (const lv of LEVELS) {
    const a = T.g.asked.filter(x => x.level === lv);
    if (a.length >= 2 && a.filter(x => x.ok).length / a.length >= 0.6) best = lv;
  }
  return best;
}
const scoreLevel = (correct, total, base) => {
  const i = LEVELS.indexOf(base), r = total ? correct / total : 0;
  return LEVELS[Math.max(0, Math.min(LEVELS.length - 1, r >= 0.75 ? i : r >= 0.5 ? i - 1 : i - 2))];
};

// ---------- drawing ----------
function shell(inner, partIdx) {
  const names = t('testParts');
  return `<section class="band"><div class="page">
    <div class="row" style="justify-content:space-between"><h1>${esc(t('testTitle'))}</h1>${partIdx != null ? `<span class="muted">${esc(t('partOf', { i: partIdx + 1, n: PARTS }))} · ${esc(names[partIdx])}</span>` : ''}</div>
    ${partIdx != null ? `<div class="bar"><i style="width:${Math.round((partIdx / PARTS) * 100)}%"></i></div>` : ''}
    ${inner}
    ${partIdx != null ? `<div class="row"><button class="btn ghost" id="pause">${esc(t('toHome'))}</button><span class="small muted">${esc(t('testPaused'))}</span></div>` : ''}
  </div></section>`;
}

function draw() {
  if (!root) return;
  if (result) return drawResult();
  if (!T) return drawIntro();
  const p = T.part;
  let html = '';
  if (p === 0) html = partGrammar();
  else if (p === 1) html = partListening();
  else if (p === 2) html = partReading();
  else if (p === 3) html = partWriting();
  else if (p === 4) html = partSpeaking();
  else html = partEval();
  root.innerHTML = shell(html, Math.min(p, 4));
  $('#pause', root)?.addEventListener('click', () => { stopSpeak(); go('home'); });
  bind();
}

function drawIntro() {
  const names = t('testParts'), mins = [6, 5, 4, 5, 5];
  root.innerHTML = shell(`
    <div class="card stack">
      <p>${esc(t('testIntro'))}</p>
      <ol class="parts">${names.map((n, i) => `<li><b>${esc(n)}</b> <span class="muted small">${esc(t('minutes', { n: mins[i] }))}</span></li>`).join('')}</ol>
      <p class="small muted">${esc(t('approxNote'))}. ${esc(t('pronNote'))}</p>
      ${err ? `<div class="note">${esc(errText(err))}</div>` : ''}
      <div class="row"><button class="btn accent big" id="go"${loading ? ' disabled' : ''}>${esc(loading ? t('preparing') : t('testStart'))}</button>
      ${list('tests').some(x => x.done) ? `<button class="link" id="hist">${esc(t('testsHistory'))}</button>` : ''}</div>
    </div>`, null);
  $('#go', root).onclick = async () => {
    loading = 'g'; err = null; draw();
    try { await startTest(); } catch (e) { err = e?.code || 'failed'; T = null; setDoc('state', { test: null }); }
    loading = ''; draw();
  };
  $('#hist', root)?.addEventListener('click', () => go('progress'));
}

const waitOrRetry = part => T['err_' + part]
  ? `<div class="note">${esc(errText(T['err_' + part]))} <button class="btn" data-retry="${part}">${esc(t('retry'))}</button></div>`
  : `<p class="thinking">${esc(t('preparing'))}</p>`;

function partGrammar() {
  if (!T.g.bank) { if (!T.err_g) ensure('g').catch(() => {}); return waitOrRetry('g'); }
  const it = T.g.bank[T.g.cur];
  if (!it) return '';
  const n = T.g.asked.length + 1;
  const prompt = esc(it.prompt).replace(/_{2,}/g, '<span class="gap">_____</span>');
  let body = `<p class="small muted">${esc(t('questionOf', { i: n, n: GRAMMAR_N }))}</p><p class="q">${prompt}</p>`;
  if (it.type === 'choice') body += `<div class="opts">${(it.options || []).map((o, i) => `<button type="button" class="chip" data-opt="${i}">${esc(o)}</button>`).join('')}</div>`;
  else {
    if (it.type === 'transform' && it.given) body += `<p>${esc(t('rewriteWith', { w: it.given }))}</p>`;
    if (it.type === 'form' && it.given) body += `<p>${esc(t('formOf', { w: it.given }))}</p>`;
    body += `<form class="sayrow" id="gform"><input type="text" id="gans" autocomplete="off" placeholder="${esc(t('typeAnswer'))}" aria-label="${esc(t('typeAnswer'))}"><button class="btn" type="submit">${esc(t('next'))}</button></form>`;
  }
  return `<div class="card stack testq">${body}</div>`;
}

function partListening() {
  if (caps.tts === undefined) { capReady('tts').then(() => root && draw()); return `<p class="thinking">${esc(t('preparing'))}</p>`; }
  if (T.l.skipped || !hasVoice()) {
    if (!T.l.skipped) { T.l.skipped = true; save(); }
    return `<div class="card stack"><p>${esc(t('noVoiceSkip'))}</p><div class="row"><button class="btn accent" data-next="2">${esc(t('next'))}</button></div></div>`;
  }
  if (!T.l.set) { if (!T.err_l) ensure('l').catch(() => {}); return waitOrRetry('l'); }
  const all = T.l.set.flatMap((f, fi) => f.questions.map((_, qi) => `${fi}-${qi}`));
  const done = all.every(k => T.l.ans[k] != null);
  return `<p class="note">${esc(t('listenHint'))}</p>
    ${T.l.set.map((f, fi) => `<div class="card stack">
      <div class="row" style="justify-content:space-between"><h3>${esc(t('fragment', { n: fi + 1 }))}</h3>
        <button class="btn${T.l.plays[fi] >= 2 ? ' ghost' : ''}" data-play="${fi}"${T.l.plays[fi] >= 2 ? ' disabled' : ''}>▶ ${esc(t('playFragment'))}</button></div>
      <p class="small muted">${esc(t('playsLeft', { n: 2 - T.l.plays[fi] }))}</p>
      ${f.questions.map((q, qi) => qBlock(`l${fi}-${qi}`, q, T.l.ans[`${fi}-${qi}`])).join('')}
    </div>`).join('')}
    <div class="row"><button class="btn accent big" data-next="2"${done ? '' : ' disabled'}>${esc(t('next'))}</button></div>`;
}

function qBlock(key, q, chosen) {
  return `<div class="qb"><p><b>${esc(q.q)}</b></p><div class="opts">${(q.options || []).map((o, i) => `<button type="button" class="chip" data-q="${key}" data-i="${i}" aria-pressed="${chosen === i}">${esc(o)}</button>`).join('')}</div></div>`;
}

function partReading() {
  if (!T.r.set) { if (!T.err_r) ensure('r').catch(() => {}); return waitOrRetry('r'); }
  const s = T.r.set;
  const done = s.questions.every((_, i) => T.r.ans[i] != null);
  return `<div class="card stack"><h3>${esc(s.title || '')}</h3><div class="reading">${esc(s.text).split(/\n+/).map(p => `<p>${p}</p>`).join('')}</div></div>
    <div class="card stack">${s.questions.map((q, i) => qBlock(`r${i}`, q, T.r.ans[i])).join('')}</div>
    <div class="row"><button class="btn accent big" data-next="3"${done ? '' : ' disabled'}>${esc(t('next'))}</button></div>`;
}

const countWords = s => (String(s).trim().match(/[A-Za-z'’-]+/g) || []).length;
function partWriting() {
  const n = countWords(T.w.text);
  return `<div class="card stack"><p class="small muted">${esc(t('writeHint'))}</p><p class="q">${esc(T.w.task)}</p>
    <textarea id="wtext" rows="10" aria-label="${esc(t('testParts')[3])}">${esc(T.w.text)}</textarea>
    <div class="row" style="justify-content:space-between"><span class="small ${n >= 80 && n <= 150 ? '' : 'muted'}" id="wc">${esc(t('wordsCount', { n }))}</span>
    <button class="btn accent" data-next="4" id="wnext"${n >= 20 ? '' : ' disabled'}>${esc(t('next'))}</button></div></div>`;
}

let recording = false;
function partSpeaking() {
  const i = T.s.i, q = T.s.qs[i];
  const mic = hasMic();
  return `<div class="card stack"><p class="small muted">${esc(t('questionOf', { i: i + 1, n: 3 }))} · ${esc(t('speakHint'))}</p>
    <p class="q">${esc(q.q)}</p>
    ${q.cue ? `<p class="small">${esc(t('part2Hint'))}</p><ul class="cue">${q.cue.map(c => `<li>${esc(c)}</li>`).join('')}</ul>` : ''}
    ${mic ? `<div class="row"><button type="button" class="btn ${recording ? 'ghost' : 'accent'}" id="rec">${recording ? '■ ' + esc(t('stopRecord')) : '● ' + esc(t('record'))}</button></div>` : `<p class="small muted">${esc(t('errMicWindow'))}</p>`}
    <textarea id="stext" rows="7" aria-label="${esc(t('testParts')[4])}">${esc(T.s.ans[i])}</textarea>
    <div class="row" style="justify-content:flex-end"><button class="btn accent" id="snext"${T.s.ans[i].trim() ? '' : ' disabled'}>${esc(i < 2 ? t('next') : t('finish'))}</button></div></div>`;
}

function partEval() {
  if (!loading) runEval();
  return err ? `<div class="note">${esc(errText(err))} <button class="btn" id="reEval">${esc(t('retry'))}</button></div>` : `<p class="thinking">${esc(t('evaluating'))}</p>`;
}

async function runEval() {
  loading = 'e'; err = null;
  const g = grammarLevel();
  const lAll = T.l.set && !T.l.skipped ? T.l.set.flatMap((f, fi) => f.questions.map((q, qi) => T.l.ans[`${fi}-${qi}`] === q.answer)) : null;
  const rAll = T.r.set.questions.map((q, i) => T.r.ans[i] === q.answer);
  const payload = {
    grammarLevel: g,
    grammarLog: T.g.asked.map(a => `${a.level}:${a.ok ? 'right' : 'wrong'}`).join(', '),
    listening: lAll ? { correct: lAll.filter(Boolean).length, total: lAll.length, textLevel: T.level0 } : null,
    reading: { correct: rAll.filter(Boolean).length, total: rAll.length, textLevel: T.level0 },
    writing: { task: T.w.task, text: T.w.text, words: countWords(T.w.text) },
    speaking: T.s.qs.map((q, i) => ({ kind: q.kind, q: q.q + (q.cue ? ' (' + q.cue.join('; ') + ')' : ''), a: T.s.ans[i] })),
  };
  try {
    const res = await evaluate(payload);
    const parts = { grammar: res.parts?.grammar || g, listening: lAll ? (res.parts?.listening || scoreLevel(payload.listening.correct, payload.listening.total, T.level0)) : null,
      reading: res.parts?.reading || scoreLevel(payload.reading.correct, payload.reading.total, T.level0), writing: res.parts?.writing, speaking: res.parts?.speaking };
    const overall = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'].includes(res.overall) ? res.overall : g;
    result = { id: T.id, date: today(), done: true, parts, overall, ielts: SCALE[overall].ielts, toefl: SCALE[overall].toefl,
      strengths: res.strengths || [], improve: res.improve || [], scores: { listening: payload.listening, reading: payload.reading } };
    putItem('tests', T.id, result);
    const appLevel = overall === 'C2' ? 'C1' : overall;
    setDoc('settings', { level: appLevel, levelSource: 'test' });
    markActive();
    T = null; setDoc('state', { test: null });
    toast(t('levelSet', { level: appLevel }));
  } catch (e) { err = e?.code || 'failed'; }
  loading = '';
  if (root) draw();
}

function drawResult() {
  const r = result, names = t('testParts');
  const keys = ['grammar', 'listening', 'reading', 'writing', 'speaking'];
  const pos = lv => (['A1', 'A2', 'B1', 'B2', 'C1', 'C2'].indexOf(lv) + 1) / 6 * 100;
  root.innerHTML = `<section class="band deep"><div class="wrap">
      <p class="muted">${esc(t('testResult'))} · ${esc(r.date)}</p>
      <h1 style="font-size:clamp(44px,8vw,80px);margin-top:6px">${esc(r.overall)}</h1>
      <p style="font-size:18px;margin-top:6px">${esc(t('overallLevel'))} · ${esc(t('ieltsApprox', { v: r.ielts }))} · ${esc(t('toeflApprox', { v: r.toefl }))}</p>
      <p class="small muted" style="margin-top:8px">${esc(t('approxNote'))}</p>
    </div></section>
    <section class="band"><div class="page">
      <div class="card stack"><h2>${esc(t('perPart'))}</h2>
        ${keys.map((k, i) => `<div class="lvrow"><span>${esc(names[i])}</span><div class="lvbar">${r.parts[k] ? `<i style="width:${pos(r.parts[k])}%"></i>` : ''}</div><b>${esc(r.parts[k] || t('notRated'))}</b></div>`).join('')}
        <p class="small muted">${esc(t('pronNote'))}</p>
      </div>
      ${r.strengths.length ? `<div class="card stack"><h2>${esc(t('strengths'))}</h2>${r.strengths.map(s => `<div><p>${esc(s.text)}</p>${s.example ? `<p class="small muted">«${esc(s.example)}»</p>` : ''}</div>`).join('')}</div>` : ''}
      ${r.improve.length ? `<div class="card stack"><h2>${esc(t('improve'))}</h2>${r.improve.map(s => `<div><p>${esc(s.text)}</p>${s.example ? `<p class="small"><span class="del">${esc(s.example)}</span></p>` : ''}${s.better ? `<p class="small">${esc(t('betterVersion'))} <span class="ins">${esc(s.better)}</span></p>` : ''}</div>`).join('')}</div>` : ''}
      <div class="row"><button class="btn accent" id="home">${esc(t('toHome'))}</button><button class="btn ghost" id="prog">${esc(t('navProgress'))}</button></div>
    </div></section>`;
  $('#home', root).onclick = () => go('home');
  $('#prog', root).onclick = () => go('progress');
}

// ---------- events ----------
function bind() {
  root.querySelectorAll('[data-retry]').forEach(b => b.onclick = () => { delete T['err_' + b.dataset.retry]; ensure(b.dataset.retry).catch(() => {}); draw(); });
  root.querySelectorAll('[data-next]').forEach(b => b.onclick = () => { stopSpeak(); T.part = Number(b.dataset.next); save(); draw(); window.scrollTo(0, 0); });
  root.querySelectorAll('[data-opt]').forEach(b => b.onclick = () => answerGrammar(b.dataset.opt));
  $('#gform', root)?.addEventListener('submit', e => { e.preventDefault(); const v = $('#gans', root).value.trim(); if (v) answerGrammar(v); });
  $('#gans', root)?.focus();
  root.querySelectorAll('[data-play]').forEach(b => b.onclick = () => {
    const fi = Number(b.dataset.play);
    if (T.l.plays[fi] >= 2) return;
    T.l.plays[fi]++; save(); draw();
    speakLines(T.l.set[fi].lines);
  });
  root.querySelectorAll('[data-q]').forEach(b => b.onclick = () => {
    const k = b.dataset.q, i = Number(b.dataset.i);
    if (k[0] === 'l') T.l.ans[k.slice(1)] = i; else T.r.ans[Number(k.slice(1))] = i;
    save(); const y = window.scrollY; draw(); window.scrollTo(0, y);
  });
  const wt = $('#wtext', root);
  if (wt) wt.oninput = () => { T.w.text = wt.value; const n = countWords(wt.value); $('#wc', root).textContent = t('wordsCount', { n }); $('#wnext', root).disabled = n < 20; saveSoon(); };
  const st = $('#stext', root);
  if (st) st.oninput = () => { T.s.ans[T.s.i] = st.value; $('#snext', root).disabled = !st.value.trim(); saveSoon(); };
  $('#rec', root)?.addEventListener('click', onRec);
  $('#snext', root)?.addEventListener('click', () => {
    if (recording) return;
    if (T.s.i < 2) { T.s.i++; save(); draw(); } else { T.part = 5; save(); draw(); }
  });
  $('#reEval', root)?.addEventListener('click', () => { err = null; draw(); });
}
let saveTimer;
const saveSoon = () => { clearTimeout(saveTimer); saveTimer = setTimeout(save, 600); };

function onRec() {
  if (recording) {
    recording = false;
    stopMic().then(() => { save(); draw(); });
    return;
  }
  const before = T.s.ans[T.s.i] ? T.s.ans[T.s.i].trim() + ' ' : '';
  recording = true;
  startMic({
    onText: txt => { T.s.ans[T.s.i] = before + txt; const el = $('#stext', root); if (el) el.value = T.s.ans[T.s.i]; const nb = $('#snext', root); if (nb) nb.disabled = !T.s.ans[T.s.i].trim(); },
    onState: s => { if (s === 'idle' && recording) { recording = false; save(); if (root) draw(); } },
  }).catch(() => { recording = false; draw(); });
  draw();
}
