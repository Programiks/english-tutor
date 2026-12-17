// Lesson: role-play with the tutor, breakdown of every phrase, summary.
import { t, pick, getLang } from '../i18n.js';
import { doc, setDoc, list, item, putItem } from '../store.js';
import { $, esc, today, toast } from '../ui.js';
import { SCENARIOS, ladderTopic } from '../data.js';
import { portrait } from '../art.js';
import { todayQueue, grade, addWord, wordId, markActive } from '../srs.js';
import { tutorTurn, analyze, summarize, translateLine, hintFor, wordInfo, customCard, drillCheck } from '../tutor.js';
import { speak, speakParts, stopSpeak, onSpeak, hasVoice, startMic, stopMic, isListening, micReady, isSpeaking } from '../voice.js';
import { createDock } from '../dock.js';
import { go } from '../app.js';

let L = null;          // current lesson (saved in doc state.lesson)
let root = null;
let busy = false;      // waiting for Claude
let micMode = 'idle';  // idle | listening | sending
let micNote = '';      // message under the mic
let pop = null;        // { msgId, word, info|null }
let view = 'talk';     // talk | summary
let summary = null;    // { data|null, err|null, stats }
let offSpeak = null;
let D = null;          // end-of-lesson mistake drill: { step: say|own|result, tries, said, res, busy }
let drillDock = null;

const newId = () => Math.random().toString(36).slice(2, 9);
const cardOf = l => l.card || SCENARIOS.find(s => s.id === l.scenarioId);
const isIt = c => c.group === 'it' || c.it === true;
const save = () => setDoc('state', { lesson: L });
const errText = code => (code === 'rate_limited' ? t('errLimit') : code === 'no_sample' || code === 'not_granted' ? t('errNoClaude') : t('errClaude'));

export function render(r, params = {}) {
  root = r; view = 'talk'; summary = null; pop = null; busy = false; micMode = 'idle'; micNote = '';
  const saved = doc('state').lesson;
  if (params.scenario) start({ scenarioId: params.scenario });
  else if (params.custom) startCustom(params.custom);
  else if (saved) {
    L = JSON.parse(JSON.stringify(saved));
    for (const m of L.msgs) if (m.pending) { m.pending = false; m.err = 'failed'; }
    draw();
  }
  else { go('home'); return; }
  offSpeak?.(); offSpeak = onSpeak(() => drawDock());
  micReady().then(() => drawDock());
}
export function leave() { drillDock?.destroy(); drillDock = null; stopSpeak(); if (isListening()) stopMic(); offSpeak?.(); offSpeak = null; root = null; }
export const keepParams = () => ({});
export function update() { if (root) draw(); }

function start({ scenarioId, card }) {
  const sc = card || SCENARIOS.find(s => s.id === scenarioId);
  if (!sc) { go('home'); return; }
  const review = todayQueue().slice(0, 3).map(w => ({ id: w.id, en: w.en }));
  L = { id: newId(), scenarioId: card ? null : sc.id, card: card || null, variation: sc.variations ? sc.variations[Math.floor(Math.random() * sc.variations.length)] : null,
    msgs: [], stage: 0, done: false, goal: '', review, used: [], mistakes: [], started: today() };
  save(); draw();
  firstTurn();
}

async function startCustom(text) {
  L = null;
  root.innerHTML = `<section class="band"><div class="page"><p class="thinking">${esc(t('thinking'))}</p></div></section>`;
  try {
    const c = await customCard(text);
    if (!root) return;
    const card = { id: 'custom', group: c.it ? 'it' : 'life', title: c.title || [text, text], who: { name: c.who?.name || 'Alex', role: c.who?.role || 'a person', look: c.look || 'tutor' },
      goal: c.goal || text, stages: (c.stages || []).slice(0, 5), words: (c.words || []).slice(0, 12), grammar: {}, it: !!c.it, art: 'hr' };
    start({ card });
  } catch (e) {
    if (!root) return;
    root.innerHTML = `<section class="band"><div class="page"><div class="note">${esc(errText(e?.code))}</div><div class="row"><button class="btn" id="again">${esc(t('retry'))}</button><button class="btn ghost" id="home">${esc(t('toHome'))}</button></div></div></section>`;
    $('#again', root).onclick = () => startCustom(text);
    $('#home', root).onclick = () => go('home');
  }
}

async function firstTurn() {
  const card = cardOf(L);
  busy = true; drawConvo();
  try {
    const r = await tutorTurn({ card: { ...card, variation: L.variation }, msgs: [], reviewWords: L.review.map(w => w.en), isIt: isIt(card), first: true });
    if (!root || !L) return;
    L.goal = r.goal || '';
    pushTutor(r);
  } catch (e) {
    if (!root || !L) return;
    L.firstErr = e?.code || 'failed';
  }
  busy = false; save(); draw();
}

function pushTutor(r) {
  const m = { id: newId(), role: 'tutor', text: String(r.reply || '').trim() };
  L.msgs.push(m);
  if (Number.isInteger(r.stage)) L.stage = r.stage;
  if (r.done) L.done = true;
  speak(m.text, { look: cardOf(L).who.look });
}

// ---- sending a phrase ----
async function send(text) {
  text = (text || '').trim();
  if (!text || busy || !L) return;
  const c = activeCoach();
  if (c) { attempt(c, text); return; }
  const m = { id: newId(), role: 'me', text, pending: true };
  L.msgs.push(m);
  save(); draw();
  await runTurn(m);
}

async function runTurn(m) {
  const card = cardOf(L);
  busy = true; m.err = null; drawConvo(); drawDock();
  const idx = L.msgs.indexOf(m);
  const before = L.msgs.slice(0, idx + 1);
  const needReply = !L.msgs.slice(idx + 1).some(x => x.role === 'tutor');
  const reviewWords = L.review.filter(w => !L.used.includes(w.en)).map(w => w.en);
  const ctx = { card: { ...card, variation: L.variation }, msgs: before, reviewWords, isIt: isIt(card) };
  const [a, r] = await Promise.allSettled([
    m.a ? Promise.resolve(m.a) : analyze({ ...ctx, text: m.text }),
    needReply ? tutorTurn(ctx) : Promise.resolve(null),
  ]);
  if (!L || !L.msgs.includes(m)) { busy = false; return; }
  let startCoach = false;
  if (a.status === 'fulfilled' && !m.a) { m.a = a.value; recordAnalysis(m.a); startCoach = planCoach(m); }
  if (r.status === 'fulfilled' && r.value) { if (m.coach && m.coach.state !== 'done') L.held = r.value; else pushTutor(r.value); }
  const failed = a.status === 'rejected' ? a.reason : r.status === 'rejected' ? r.reason : null;
  m.pending = false;
  m.err = failed ? (failed.code || 'failed') : null;
  busy = false;
  save(); draw();
  if (startCoach) speakCoach(m, m.coach.state === 'try' ? 'coachTry' : 'coachAsk');
}

// ---- working on a mistake right away ----
const hasMistakes = a => a && !a.native && !a.ok && (a.fixes || []).some(f => f.from && f.to);
const activeCoach = () => L?.msgs.find(x => x.coach && x.coach.state !== 'done') || null;
const look = () => cardOf(L).who.look;

// Decide what happens after a phrase with mistakes; true = the tutor waits and explains now.
function planCoach(m) {
  if (!hasMistakes(m.a)) return false;
  const mode = doc('settings').fixMode || 'ask';
  if (mode === 'end' || m.a.serious === false) { addLater(m); return false; }
  m.coach = { state: mode === 'now' ? 'try' : 'ask', tries: 0, said: [] };
  return true;
}
function addLater(m) {
  L.later = L.later || [];
  if (L.later.some(x => x.mid === m.id)) return;
  const fx = m.a.fixes.filter(f => f.from && f.to);
  L.later.push({ mid: m.id, wrong: m.a.original || m.text, right: m.a.corrected || '', fixes: fx, why: fx.map(f => f.why).filter(Boolean).join(' '), spoken: m.a.spoken || null });
}
// Spoken explanation of the mistake + a question/instruction, in the tutor's voice.
function explainParts(x, tailKey) {
  const ui = getLang();
  let parts = Array.isArray(x.spoken) && x.spoken.length ? x.spoken.map(p => ({ lang: p.lang === 'en' ? 'en' : ui, text: p.text })) : null;
  if (!parts) {
    parts = [{ lang: ui, text: t('coachYouSaid') }, { lang: 'en', text: x.wrong }, { lang: ui, text: t('coachRight') }, { lang: 'en', text: x.right }];
    if (x.why) parts.push({ lang: ui, text: x.why });
  }
  if (tailKey) parts.push({ lang: ui, text: t(tailKey) });
  return parts;
}
const coachItem = m => ({ wrong: m.a.original || m.text, right: m.a.corrected || '', why: (m.a.fixes || []).map(f => f.why).filter(Boolean).join(' '), spoken: m.a.spoken });
function speakCoach(m, tailKey) { stopSpeak(); return speakParts(explainParts(coachItem(m), tailKey), { look: look() }); }
const sayUi = (...bits) => speakParts(bits.map(b => typeof b === 'string' ? { lang: getLang(), text: b } : b), { look: look() });

// Compare a repeated phrase with the correct one (speech recognition: no punctuation, contractions).
function norm(s) {
  return ' ' + String(s || '').toLowerCase().replace(/[’`]/g, "'")
    .replace(/n't\b/g, ' not').replace(/'m\b/g, ' am').replace(/'re\b/g, ' are').replace(/'ve\b/g, ' have').replace(/'ll\b/g, ' will').replace(/'d\b/g, ' would').replace(/'s\b/g, ' is')
    .replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim() + ' ';
}
export function sameAsRight(text, right, fixes = []) {
  const a = norm(text), b = norm(right);
  if (a === b) return true;
  const fixed = fixes.every(f => a.includes(norm(f.to)) && (b.includes(norm(f.from)) || !a.includes(norm(f.from))));
  const wa = a.trim().split(' '), wb = b.trim().split(' ');
  const common = wb.filter(w => wa.includes(w)).length / Math.max(wb.length, wa.length);
  return fixed && common >= 0.7;
}

async function attempt(m, text) {
  const c = m.coach;
  c.state = 'try'; c.tries++; c.said.push(text);
  const right = m.a.corrected || '';
  if (sameAsRight(text, right, m.a.fixes || [])) {
    c.state = 'done'; c.result = 'fixed'; save(); draw();
    await sayUi(t('coachGood'));
    return release();
  }
  if (c.tries < 2) {
    save(); draw();
    sayUi(t('coachAlmost'), { lang: 'en', text: right }, t('coachRepeat'));
    return;
  }
  c.state = 'done'; c.result = 'later'; addLater(m); save(); draw();
  await sayUi(t('coachRight'), { lang: 'en', text: right }, t('coachLater'));
  release();
}
function coachChoice(m, act) {
  const c = m.coach; if (!c) return;
  if (act === 'cNow') { c.state = 'try'; save(); draw(); speakCoach(m, 'coachTry'); return; }
  if (act === 'cExplain') { speakCoach(m, c.state === 'ask' ? 'coachAsk' : 'coachTry'); return; }
  if (act === 'cLater') { c.state = 'done'; c.result = 'later'; addLater(m); save(); draw(); sayUi(t('coachLater')).then(release); return; }
  if (act === 'cSkip') { c.state = 'done'; c.result = 'skipped'; stopSpeak(); save(); draw(); release(); }
}
// The tutor's reply that waited for the mistake to be worked on.
function release() {
  if (!L || activeCoach()) return;
  if (L.held) { const r = L.held; L.held = null; pushTutor(r); save(); }
  if (root && view === 'talk') draw();
}

function coachCard(m) {
  const c = m.coach; if (!c) return '';
  if (c.state === 'done') {
    if (c.result === 'fixed') return `<p class="coachdone">✓ ${esc(t('coachFixed'))}: <span class="ins">${esc(c.said[c.said.length - 1])}</span></p>`;
    if (c.result === 'later') return `<p class="coachdone muted">${esc(t('coachSaved'))}</p>`;
    return '';
  }
  const said = c.said.map(s => `<p class="small"><span class="del">${esc(s)}</span></p>`).join('');
  return `<div class="coach">
    <p><b>${esc(c.state === 'ask' ? t('coachAsk') : t('coachTry'))}</b></p>
    ${c.state === 'try' ? `${said}<p class="small muted">${esc(t('coachTryHint'))}</p>` : ''}
    <div class="row">
      ${c.state === 'ask' ? `<button type="button" class="btn accent" data-act="cNow" data-m="${m.id}">${esc(t('fixNow'))}</button>` : ''}
      <button type="button" class="btn" data-act="cLater" data-m="${m.id}">${esc(t('fixLater'))}</button>
      ${c.state === 'ask' ? `<button type="button" class="btn ghost" data-act="cSkip" data-m="${m.id}">${esc(t('fixSkip'))}</button>` : ''}
      ${hasVoice() ? `<button type="button" class="link" data-act="cExplain" data-m="${m.id}">▶ ${esc(t('coachListen'))}</button>` : ''}
    </div></div>`;
}

function recordAnalysis(a) {
  for (const f of a.fixes || []) {
    if (!f.from || !f.to) continue;
    L.mistakes.push({ from: f.from, to: f.to, topic: f.topic || 'other' });
    const id = ('m-' + (f.topic || 'other') + '-' + f.to.toLowerCase().replace(/[^a-z0-9]+/g, '-')).slice(0, 80);
    const old = item('mistakes', id);
    putItem('mistakes', id, { topic: f.topic || 'other', wrong: f.from, right: f.to, rule: { ...(old?.rule || {}), [getLang()]: f.why || '' }, count: (old?.count || 0) + 1, last: today() });
  }
  for (const u of a.used || []) {
    const w = L.review.find(x => x.en.toLowerCase() === String(u).toLowerCase());
    if (w && !L.used.includes(w.en)) { L.used.push(w.en); grade(w.id, true); }
  }
}

// ---- drawing ----
function draw() {
  if (!root || !L) return;
  if (view === 'summary') return drawSummary();
  if (view === 'drill') return drawDrill();
  const card = cardOf(L);
  const slow = doc('settings').speed === 'slow';
  root.innerHTML = `
  <section class="lesson">
    <div class="lhead">
      ${portrait(card.who.look)}
      <div class="lwho"><b>${esc(card.who.name)}</b><span class="small muted">${esc(pick(card.title))}</span></div>
      <div class="lctl">
        <div class="seg" role="group" aria-label="${esc(t('speed'))}">
          <button type="button" data-speed="normal" aria-pressed="${!slow}">${esc(t('speedNormal'))}</button>
          <button type="button" data-speed="slow" aria-pressed="${slow}">${esc(t('speedSlow'))}</button>
        </div>
        <button type="button" class="btn" id="end">${esc(t('endLesson'))}</button>
        <button type="button" class="btn ghost" id="home">${esc(t('toHome'))}</button>
      </div>
    </div>
    <div class="convo" id="convo" aria-live="polite"></div>
    <div class="dock" id="dock"></div>
  </section>`;
  root.querySelector('.lhead').addEventListener('click', e => {
    const s = e.target.closest('[data-speed]');
    if (s) { setDoc('settings', { speed: s.dataset.speed }); root.querySelectorAll('[data-speed]').forEach(b => b.setAttribute('aria-pressed', String(b === s))); }
  });
  $('#end', root).onclick = endLesson;
  $('#home', root).onclick = () => { stopSpeak(); go('home'); };
  drawConvo(); drawDock();
  $('#convo', root).addEventListener('click', onConvoClick);
}

function drawConvo() {
  const box = root && $('#convo', root);
  if (!box) return;
  const card = cardOf(L);
  const parts = [];
  if (L.goal) parts.push(`<div class="goal"><b>${esc(t('goalOfLesson'))}:</b> ${esc(L.goal)}</div>`);
  for (const m of L.msgs) parts.push(m.role === 'tutor' ? tutorMsg(m, card) : myMsg(m));
  if (L.firstErr && !L.msgs.length) parts.push(`<div class="note">${esc(errText(L.firstErr))} <button class="btn" data-act="first">${esc(t('retry'))}</button></div>`);
  if (busy) parts.push(`<p class="thinking">${esc(t('thinking'))}</p>`);
  if (L.done && !busy) parts.push(`<div class="note"><b>${esc(t('stagesDone'))}</b> <button class="btn accent" data-act="end">${esc(t('endLesson'))}</button></div>`);
  box.innerHTML = parts.join('');
  requestAnimationFrame(() => { box.scrollTop = box.scrollHeight; });
}

function tutorMsg(m, card) {
  const words = m.text.split(/(\s+)/).map(tok => /[A-Za-z]/.test(tok) ? `<button type="button" class="w" data-w="${esc(tok.replace(/[^A-Za-z'-]/g, ''))}" data-m="${m.id}">${esc(tok)}</button>` : esc(tok)).join('');
  const p = pop && pop.msgId === m.id ? popHtml() : '';
  return `<div class="msg tutor">${portrait(card.who.look)}<div class="mbody">
    <div class="bubble"><p>${words}</p>${m.tr ? `<p class="tr">${esc(m.tr)}</p>` : ''}</div>
    ${p}
    <div class="tools">
      <button type="button" data-act="tr" data-m="${m.id}">${esc(t('translate'))}</button>
      ${hasVoice() ? `<button type="button" data-act="say" data-m="${m.id}">${esc(t('repeat'))}</button>` : ''}
      <button type="button" data-act="hint" data-m="${m.id}">${esc(t('hint'))}</button>
    </div>
    ${m.hints ? `<div class="hints">${m.hints.map(h => `<p><b>${esc(h.en)}</b><br><span class="muted">${esc(h.tr)}</span></p>`).join('')}</div>` : ''}
  </div></div>`;
}

function popHtml() {
  const inDict = !!item('words', wordId(pop.info?.en || pop.word));
  return `<div class="pop">${pop.info ? `<p><b>${esc(pop.info.en || pop.word)}</b> — ${esc(pop.info.tr || '')}</p>${pop.info.example ? `<p class="small muted">${esc(pop.info.example)}</p>` : ''}
    <button type="button" class="btn${inDict ? ' ghost' : ''}" data-act="add"${inDict ? ' disabled' : ''}>${esc(inDict ? t('inDict') : t('toDict'))}</button>` : pop.err ? `<p>${esc(errText(pop.err))}</p>` : `<p class="thinking">${esc(t('thinking'))}</p>`}</div>`;
}

function myMsg(m) {
  let card = '';
  if (m.a) card = breakdown(m) + coachCard(m);
  else if (m.err) card = `<div class="bd err"><p>${esc(errText(m.err))}</p><button class="btn" data-act="retry" data-m="${m.id}">${esc(t('retry'))}</button></div>`;
  else if (m.pending) card = `<div class="bd"><p class="thinking">${esc(t('thinking'))}</p></div>`;
  else if (m.err === null && !m.a) card = '';
  const retryReply = m.a && m.err ? `<button class="btn" data-act="retry" data-m="${m.id}">${esc(t('retry'))}</button>` : '';
  return `<div class="msg me"><div class="mbody"><div class="bubble">${esc(m.text)}</div>${card}${m.a && m.err ? `<div class="bd err"><p>${esc(errText(m.err))}</p>${retryReply}</div>` : ''}</div></div>`;
}

// Highlight exact pieces in a phrase; null if a piece is not found.
function mark(text, pieces, cls) {
  let out = '', pos = 0;
  const low = text.toLowerCase();
  for (const p of pieces) {
    if (!p) continue;
    const i = low.indexOf(p.toLowerCase(), pos);
    if (i < 0) return null;
    out += esc(text.slice(pos, i)) + `<span class="${cls}">${esc(text.slice(i, i + p.length))}</span>`;
    pos = i + p.length;
  }
  return out + esc(text.slice(pos));
}

function breakdown(m) {
  const a = m.a, out = [];
  if (a.native) {
    out.push(`<p>${esc(t('nativeLang'))}</p><p class="right"><b>${esc(a.english || a.corrected || '')}</b></p>`);
    if (hasVoice()) out.push(`<button type="button" class="link" data-act="listen" data-text="${esc(a.english || a.corrected || '')}">▶ ${esc(t('listenRight'))}</button>`);
  } else if (a.ok || !(a.fixes || []).length) {
    out.push(`<p class="okline">✓ ${esc(t('noMistakes'))}${a.praise ? ` <span>${esc(a.praise)}</span>` : ''}</p>`);
    if (a.natural) out.push(`<p class="small">${esc(t('moreNatural', { text: a.natural }))}</p>`);
  } else {
    const fixes = a.fixes.filter(f => f.from && f.to);
    const orig = a.original || m.text;
    const o = mark(orig, fixes.map(f => f.from), 'del');
    const c = mark(a.corrected || '', fixes.map(f => f.to), 'ins');
    out.push(`<p class="wrong">${o ?? esc(orig)}</p><p class="right">${c ?? esc(a.corrected || '')}</p>`);
    out.push(`<ul class="fixes">${fixes.map(f => { const tp = ladderTopic(f.topic); return `<li>${o === null || c === null ? `<s>${esc(f.from)}</s> → <b>${esc(f.to)}</b> · ` : ''}<b>${esc(t('whyLabel'))}</b> ${esc(f.why || '')}${tp ? `<button type="button" class="tag taglink" data-act="topic" data-id="${esc(f.topic)}">${esc(t('topicLabel', { level: tp.level, title: tp.title }))} →</button>` : ''}</li>`; }).join('')}</ul>`);
    if (hasVoice()) out.push(`<button type="button" class="link" data-act="listen" data-text="${esc(a.corrected || '')}">▶ ${esc(t('listenRight'))}</button>`);
    if (a.natural) out.push(`<p class="small">${esc(t('moreNatural', { text: a.natural }))}</p>`);
  }
  for (const u of a.used || []) out.push(`<p class="used">${esc(t('newWordUsed', { word: u }))}</p>`);
  if (a.interviewer && (a.interviewer.verdict || a.interviewer.stronger)) {
    out.push(`<div class="iv"><b>${esc(t('interviewerView'))}</b><p>${esc(a.interviewer.verdict || '')}</p>${a.interviewer.stronger ? `<p><i>${esc(a.interviewer.stronger)}</i></p>` : ''}</div>`);
  }
  return `<div class="bd">${out.join('')}</div>`;
}

function drawDock() {
  const box = root && $('#dock', root);
  if (!box || !L) return;
  const mic = micAvailable();
  const speaking = isSpeaking();
  const listening = micMode === 'listening';
  const draft = $('#say', root)?.value ?? '';
  box.innerHTML = `
    <div class="microw">
      ${mic ? `<button type="button" class="mic${listening ? ' on' : ''}" id="mic" aria-label="${esc(listening ? t('micListening') : t('micIdle'))}"${busy ? ' disabled' : ''}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3" fill="currentColor"/><path d="M6 11a6 6 0 0 0 12 0M12 17v4M9 21h6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>
        <span class="waves" aria-hidden="true"><i></i><i></i><i></i></span></button>
        <span class="miclabel">${esc(listening ? t('micListening') : t('micIdle'))}</span>` : ''}
      ${speaking ? `<button type="button" class="btn ghost stopbtn" id="stop">■ ${esc(t('stop'))}</button>` : ''}
      ${micNote ? `<p class="small muted micnote">${esc(micNote)}</p>` : ''}
    </div>
    <form class="sayrow" id="sayform">
      <input type="text" id="say" autocomplete="off" placeholder="${esc(t('typeHere'))}" aria-label="${esc(t('typeHere'))}">
      <button type="submit" class="btn accent" id="sendBtn"${busy ? ' disabled' : ''}>${esc(t('send'))}</button>
    </form>`;
  $('#say', root).value = draft;
  $('#sayform', root).addEventListener('submit', e => {
    e.preventDefault();
    if (busy || micMode !== 'idle') return;
    const v = $('#say', root).value; $('#say', root).value = ''; send(v);
  });
  $('#mic', root)?.addEventListener('click', onMic);
  $('#stop', root)?.addEventListener('click', () => { stopSpeak(); });
  const portraitEl = root.querySelector('.lhead .portrait');
  portraitEl?.classList.toggle('glow', speaking);
}

// The mic shows once dictation is known to be available here.
let micDenied = false, micKnown = false, micHas = false;
const micAvailable = () => !micDenied && micKnown && micHas;
micReady().then(d => {
  micKnown = true; micHas = !!d;
  if (!d) micNote = t('errMicWindow');
  if (root) drawDock();
});

function onMic() {
  if (busy) return;
  if (micMode === 'listening') {
    micMode = 'sending'; drawDock();
    stopMic().then(text => {
      micMode = 'idle';
      const draft = ($('#say', root)?.value || '').trim();
      const said = (text || draft).trim();
      if (root && $('#say', root)) $('#say', root).value = '';
      if (!said) { micNote = t('errNotHeard'); drawDock(); return; }
      micNote = ''; drawDock(); send(said);
    });
    return;
  }
  micNote = '';
  micMode = 'listening';
  const p = startMic({
    onText: txt => { const el = root && $('#say', root); if (el) el.value = txt; },
    onState: (state, reason) => { if (state === 'idle' && micMode === 'listening') { micMode = 'idle'; drawDock(); } },
  });
  drawDock();
  p.catch(e => {
    micMode = 'idle';
    if (e?.code === 'not_granted') { micDenied = true; micNote = t('errMicDenied'); }
    drawDock();
  });
}

async function onConvoClick(e) {
  const b = e.target.closest('button');
  if (!b || !L) return;
  const m = L.msgs.find(x => x.id === b.dataset.m);
  const act = b.dataset.act;
  if (b.classList.contains('w')) {
    const word = b.dataset.w;
    if (!word) return;
    pop = { msgId: b.dataset.m, word, info: null };
    drawConvoKeep();
    try { const info = await wordInfo(word, m?.text || ''); if (pop && pop.word === word) { pop.info = info; drawConvoKeep(); } }
    catch (err) { if (pop && pop.word === word) { pop.err = err?.code || 'failed'; drawConvoKeep(); } }
    return;
  }
  if (act === 'add' && pop?.info) {
    addWord({ en: pop.info.en || pop.word, tr: pop.info.tr, example: pop.info.example, set: 'tap' });
    toast(t('inDict')); drawConvoKeep(); return;
  }
  if (act === 'tr' && m) {
    if (m.tr) { m.tr = null; drawConvoKeep(); return; }
    try { m.tr = (await translateLine(m.text)).tr; save(); } catch (err) { toast(errText(err?.code)); }
    drawConvoKeep(); return;
  }
  if (act === 'say' && m) { speak(m.text, { look: cardOf(L).who.look }); return; }
  if (act === 'hint' && m) {
    if (m.hints) { m.hints = null; drawConvoKeep(); return; }
    b.disabled = true;
    try { m.hints = (await hintFor({ card: cardOf(L), msgs: L.msgs.slice(0, L.msgs.indexOf(m) + 1) })).hints; save(); } catch (err) { toast(errText(err?.code)); }
    drawConvoKeep(); return;
  }
  if (act === 'topic') { stopSpeak(); go('topic', { id: b.dataset.id }); return; }
  if (act === 'listen') { speak(b.dataset.text, { look: cardOf(L).who.look }); return; }
  if (act && act[0] === 'c' && /^c[A-Z]/.test(act) && m) { coachChoice(m, act); return; }
  if (act === 'retry' && m) { runTurn(m); return; }
  if (act === 'first') { L.firstErr = null; firstTurn(); return; }
  if (act === 'end') { endLesson(); }
}
// Redraw without jumping to the bottom.
function drawConvoKeep() {
  const box = $('#convo', root); if (!box) return;
  const top = box.scrollTop; drawConvo(); requestAnimationFrame(() => { box.scrollTop = top; });
}

// ---- end of lesson ----
async function endLesson() {
  if (!L) return;
  stopSpeak(); if (isListening()) stopMic();
  const mine = L.msgs.filter(m => m.role === 'me');
  if (!mine.length) { setDoc('state', { lesson: null }); go('home'); return; }
  // Unfinished mistake work goes to the end-of-lesson list.
  for (const m of L.msgs) if (m.coach && m.coach.state !== 'done') { m.coach.state = 'done'; m.coach.result = 'later'; addLater(m); }
  L.held = null;
  if ((L.later || []).length > (L.drillIdx || 0) && view !== 'drill') { view = 'drill'; D = { step: 'say', tries: 0, said: [], res: null, busy: false }; save(); drawDrill(); speakDrill(); return; }
  view = 'summary';
  const stats = { phrases: mine.length, clean: mine.filter(m => m.a && (m.a.ok || !(m.a.fixes || []).length) && !m.a.native).length, used: [...L.used] };
  summary = { data: null, err: null, stats };
  drawSummary();
  try { summary.data = await summarize({ card: cardOf(L), msgs: L.msgs, mistakes: L.mistakes }); }
  catch (e) { summary.err = e?.code || 'failed'; }
  if (summary.data) finishLesson();
  drawSummary();
}

function finishLesson() {
  const d = summary.data, card = cardOf(L);
  (d.useful || []).slice(0, 5).forEach((p, i) => addWord({ en: p.en, tr: p.tr, example: p.example, set: 'lesson', order: Date.now() + i }));
  const lv = doc('settings').level || 'A2';
  const st = doc('stats');
  const cando = { ...(st.cando || {}) };
  cando[lv] = [...new Set([...(cando[lv] || []), ...(d.cando || []).filter(Number.isInteger)])];
  setDoc('stats', { lessons: (st.lessons || 0) + 1, phrases: (st.phrases || 0) + summary.stats.phrases, cando });
  markActive();
  putItem('lessons', L.id, { date: today(), scenario: L.scenarioId || 'custom', title: card.title, phrases: summary.stats.phrases, clean: summary.stats.clean, main: d.main || null, useful: d.useful || [] });
  summary.again = L.scenarioId ? { scenario: L.scenarioId } : null;
  summary.card = card;
  setDoc('state', { lesson: null });
}

function drawSummary() {
  if (!root) return;
  const s = summary, d = s.data;
  root.innerHTML = `
  <section class="band"><div class="page">
    <h1>${esc(t('summaryTitle'))}</h1>
    <div class="card sumstats"><div><b>${s.stats.phrases}</b><span>${esc(t('sumPhrases'))}</span></div><div><b>${s.stats.clean}</b><span>${esc(t('sumClean'))}</span></div></div>
    ${!d && !s.err ? `<p class="thinking">${esc(t('thinking'))}</p>` : ''}
    ${s.err ? `<div class="note">${esc(errText(s.err))} <button class="btn" id="retrySum">${esc(t('retry'))}</button></div>` : ''}
    ${d?.main ? `<div class="card stack"><h2>${esc(t('sumMainMistake'))}</h2><p><span class="del">${esc(d.main.wrong)}</span> → <span class="ins">${esc(d.main.right)}</span></p><p>${esc(d.main.rule || '')}</p></div>` : ''}
    ${d?.useful?.length ? `<div class="card stack"><h2>${esc(t('sumUseful'))}</h2><div class="list">${d.useful.map(p => `<p><b>${esc(p.en)}</b> — ${esc(p.tr)}${p.example ? `<br><span class="small muted">${esc(p.example)}</span>` : ''}</p>`).join('')}</div></div>` : ''}
    ${s.stats.used.length ? `<div class="card stack"><h2>${esc(t('sumUsedWords'))}</h2><p>${s.stats.used.map(esc).join(', ')}</p></div>` : ''}
    ${d?.support ? `<p class="support">${esc(d.support)}</p>` : ''}
    <div class="row">${s.again && d ? `<button class="btn accent" id="again">${esc(t('again'))}</button>` : ''}<button class="btn ghost" id="home">${esc(t('toHome'))}</button></div>
  </div></section>`;
  $('#retrySum', root)?.addEventListener('click', () => { s.err = null; drawSummary(); summarize({ card: cardOf(L), msgs: L.msgs, mistakes: L.mistakes }).then(x => { s.data = x; finishLesson(); drawSummary(); }, e => { s.err = e?.code || 'failed'; drawSummary(); }); });
  $('#again', root)?.addEventListener('click', () => go('lesson', s.again));
  $('#home', root).addEventListener('click', () => go('home'));
}

// ---- «Робота над помилками» at the end of the lesson ----
const drillItem = () => (L?.later || [])[L.drillIdx || 0];
function speakDrill() {
  const x = drillItem(); if (!x) return;
  stopSpeak();
  speakParts(explainParts(x, D.tries ? null : 'drillSayVoice'), { look: look() });
}
function drawDrill() {
  if (!root || !L) return;
  const x = drillItem();
  if (!x) { view = 'talk'; return endLesson(); }
  const i = (L.drillIdx || 0), n = L.later.length;
  const o = mark(x.wrong, x.fixes.map(f => f.from), 'del'), c = mark(x.right, x.fixes.map(f => f.to), 'ins');
  const r = D.res;
  root.innerHTML = `
  <section class="band"><div class="page">
    <div class="row" style="justify-content:space-between"><h1>${esc(t('drillTitle'))}</h1><span class="muted">${esc(t('ofN', { i: i + 1, n }))}</span></div>
    <div class="bar"><i style="width:${Math.round(i / n * 100)}%"></i></div>
    <div class="card stack">
      <p class="wrong">${o ?? esc(x.wrong)}</p>
      ${D.step !== 'say' || D.tries >= 2 ? `<p class="right">${c ?? esc(x.right)}</p>` : ''}
      ${x.why ? `<p>${esc(x.why)}</p>` : ''}
      ${hasVoice() ? `<div><button type="button" class="link" id="dExplain">▶ ${esc(t('coachListen'))}</button></div>` : ''}
    </div>
    <div class="card stack">
      <p><b>${esc(D.step === 'say' ? t('drillSay') : t('drillOwn'))}</b></p>
      ${D.said.map(s => `<p class="small"><span class="${D.step === 'say' ? 'del' : ''}">${esc(s)}</span></p>`).join('')}
      ${D.busy ? `<p class="thinking">${esc(t('thinking'))}</p>` : ''}
      ${r ? `<div class="bd"><p class="${r.ok ? 'okline' : ''}">${r.ok ? '✓ ' : ''}${esc(r.comment || '')}</p>${!r.ok && r.corrected ? `<p class="right"><b>${esc(r.corrected)}</b></p>` : ''}</div>` : ''}
      <div class="row">${D.step === 'result' ? `<button type="button" class="btn accent" id="dNext">${esc(t('next'))}</button>` : `<button type="button" class="btn ghost" id="dSkip">${esc(t('skip'))}</button>`}</div>
    </div>
    <div class="dock" id="ddock"></div>
  </div></section>`;
  $('#dExplain', root)?.addEventListener('click', () => speakParts(explainParts(x, null), { look: look() }));
  $('#dSkip', root)?.addEventListener('click', nextDrill);
  $('#dNext', root)?.addEventListener('click', nextDrill);
  drillDock?.destroy();
  drillDock = D.step === 'result' ? null : createDock($('#ddock', root), { onSend: drillSend });
  drillDock?.draw(D.busy);
}
function nextDrill() {
  stopSpeak();
  L.drillIdx = (L.drillIdx || 0) + 1; save();
  D = { step: 'say', tries: 0, said: [], res: null, busy: false };
  if (!drillItem()) { drillDock?.destroy(); drillDock = null; view = 'talk'; endLesson(); return; }
  drawDrill(); speakDrill();
}
async function drillSend(text) {
  const x = drillItem(); if (!x || D.busy) return;
  if (D.step === 'say') {
    D.tries++; D.said.push(text);
    if (sameAsRight(text, x.right, x.fixes)) { D.step = 'own'; D.said = []; drawDrill(); sayUi(t('coachGood'), t('drillOwnVoice')); return; }
    if (D.tries < 2) { drawDrill(); sayUi(t('coachAlmost'), { lang: 'en', text: x.right }, t('coachRepeat')); return; }
    D.step = 'own'; D.said = []; drawDrill(); sayUi(t('coachRight'), { lang: 'en', text: x.right }, t('drillOwnVoice')); return;
  }
  D.said = [text]; D.busy = true; drawDrill();
  try { D.res = await drillCheck(x, text); D.step = 'result'; if (D.res.comment) sayUi(D.res.comment); markActive(); }
  catch (e) { toast(errText(e?.code)); }
  D.busy = false;
  if (root && view === 'drill') drawDrill();
}
