// «Словник»: list, search, add, theme sets. «Слова на сьогодні»: spaced-repetition training.
import { t, pick } from '../i18n.js';
import { doc, list, item, delItem, putItem } from '../store.js';
import { $, esc, today, daysBetween, toast, confirmBox } from '../ui.js';
import { SETS, IRREGULAR, PHRASAL, ACTION_VERBS } from '../data.js';
import { addWord, wordId, todayQueue, grade, markActive } from '../srs.js';
import { wordInfo, themeSet, enrichWords, checkSentence, emojiFor } from '../tutor.js';
import { speak, hasVoice, hasMic, micReady, startMic, stopMic, isListening } from '../voice.js';
import { go } from '../app.js';

const errText = code => (code === 'rate_limited' ? t('errLimit') : code === 'no_sample' || code === 'not_granted' ? t('errNoClaude') : t('errClaude'));
const setTitle = id => ({ lesson: t('setLesson'), tap: t('setTap'), manual: t('setManual') }[id] || pick(SETS.find(s => s.id === id)?.title) || id);

// Frequency lists, loaded once from data/words.json.
let freq = null;
async function loadFreq() {
  if (freq) return freq;
  const r = await fetch('data/words.json');
  freq = await r.json();
  return freq;
}
const START = { ngsl: { A1: 0, A2: 300, B1: 800, B2: 1500, C1: 2200 }, spoken: { A1: 0, A2: 120, B1: 300, B2: 450, C1: 550 }, bsl: { A1: 0, A2: 0, B1: 0, B2: 300, C1: 800 } };

// Next items of a local set that the learner does not have yet.
async function candidates(set) {
  const have = new Set(list('words').map(w => w.en.toLowerCase()));
  const lv = doc('settings').level || 'A2';
  const fresh = arr => arr.filter(x => !have.has(x.toLowerCase()));
  if (set === 'irregular') return fresh(IRREGULAR.map(v => v.join(' – '))).slice(0, 20);
  if (set === 'phrasal') return fresh(PHRASAL).slice(0, 20);
  if (set === 'action') return fresh(ACTION_VERBS).slice(0, 20);
  const f = await loadFreq();
  if (set === 'business') return fresh(f.bsl.slice(START.bsl[lv] || 0)).slice(0, 20);
  // «Найуживаніші слова»: spoken list first, then the general list.
  return fresh([...f.spoken.slice(START.spoken[lv] || 0), ...f.ngsl.slice(START.ngsl[lv] || 0)]).slice(0, 20);
}

// Mark a word as known (no more reviews) or return it to reviews.
function setLearned(w, on) {
  putItem('words', w.id, on ? { ...w, learned: true, learnedOn: today(), known: true } : { ...w, learned: false, known: false, step: 0, due: today() });
}

// ---------- dictionary ----------
let ui = { q: '', set: 'all', busySet: null, adding: false };
let root = null;

export const dictionary = {
  render(r) { root = r; draw(); },
  update() { draw(); },
  leave() { root = null; },
};

function draw() {
  if (!root) return;
  const words = list('words');
  const sets = [...new Set(words.map(w => w.set))];
  const q = ui.q.trim().toLowerCase();
  const shown = words.filter(w => (ui.set === 'all' || w.set === ui.set) && (!q || w.en.toLowerCase().includes(q) || (w.tr || '').toLowerCase().includes(q)))
    .sort((a, b) => (b.added || '').localeCompare(a.added || '') || (a.order ?? 0) - (b.order ?? 0));
  const due = todayQueue().length;
  root.innerHTML = `
  <section class="band"><div class="page">
    <div class="row" style="justify-content:space-between"><h1>${esc(t('dictTitle'))}</h1>
      <button class="btn accent" id="rev"${due ? '' : ' disabled'}>${esc(t('wordsBtn'))}${due ? ` · ${due}` : ''}</button></div>
    <form class="card row" id="addForm">
      <input type="text" id="newWord" placeholder="${esc(t('addWordPh'))}" aria-label="${esc(t('addWordPh'))}" style="flex:1 1 220px;width:auto">
      <button class="btn" type="submit"${ui.adding ? ' disabled' : ''}>${esc(ui.adding ? t('thinking') : t('addWord'))}</button>
    </form>
    <div class="card stack">
      <div><h2>${esc(t('sets'))}</h2><p class="small muted" style="margin-top:4px">${esc(t('setsHint'))}</p></div>
      <div class="setgrid">${SETS.map(s => `<button type="button" class="chip" data-set="${s.id}"${ui.busySet ? ' disabled' : ''}>${ui.busySet === s.id ? `<span class="thinking">${esc(t('thinking'))}</span>` : `+ ${esc(pick(s.title))}`}</button>`).join('')}</div>
    </div>
    <div class="row">
      <input type="text" id="q" placeholder="${esc(t('search'))}" aria-label="${esc(t('search'))}" value="${esc(ui.q)}" style="flex:1 1 200px;width:auto">
      <select id="filt" aria-label="${esc(t('sets'))}" style="flex:0 1 240px;width:auto"><option value="all">${esc(t('filterAll'))} · ${words.length}</option>${sets.map(s => `<option value="${esc(s)}"${s === ui.set ? ' selected' : ''}>${esc(setTitle(s))} · ${words.filter(w => w.set === s).length}</option>`).join('')}</select>
    </div>
    ${shown.length ? `<div class="list" id="wl">${shown.slice(0, 400).map(row).join('')}</div>` : `<div class="empty">${esc(words.length ? '—' : t('emptyDict'))}</div>`}
  </div></section>`;
  $('#rev', root).onclick = () => go('review');
  $('#addForm', root).onsubmit = onAdd;
  $('#q', root).oninput = e => { ui.q = e.target.value; const pos = e.target.selectionStart; draw(); const el = $('#q', root); el.focus(); el.setSelectionRange(pos, pos); };
  $('#filt', root).onchange = e => { ui.set = e.target.value; draw(); };
  root.querySelector('.setgrid').onclick = e => { const b = e.target.closest('[data-set]'); if (b && !ui.busySet) addSet(b.dataset.set); };
  $('#wl', root)?.addEventListener('click', onRow);
}

function row(w) {
  const next = w.learned ? `<span class="tag" style="color:var(--ok)">✓ ${esc(t('learned'))}</span>` : w.step < 0 ? '' : `<span class="small muted">${esc(t('nextReview', { date: w.due <= today() ? t('dueToday') : w.due.slice(8) + '.' + w.due.slice(5, 7) }))}</span>`;
  return `<div class="card wrow" data-id="${esc(w.id)}">
    <div class="wmain"><p><b>${esc(w.en)}</b> — ${w.tr ? esc(w.tr) : `<span class="muted">${esc(t('noTr'))}</span>`}</p>${w.example ? `<p class="small muted">${esc(w.example)}</p>` : ''}
      <p class="row" style="gap:8px;margin-top:4px"><span class="tag" style="margin:0">${esc(setTitle(w.set))}</span>${next}</p></div>
    <div class="wact"><button type="button" class="iconbtn${w.learned ? ' on' : ''}" data-act="known" aria-label="${esc(w.learned ? t('unmarkKnown') : t('markKnown'))}" title="${esc(w.learned ? t('unmarkKnown') : t('markKnown'))}">✓</button>${hasVoice() ? `<button type="button" class="iconbtn" data-act="say" aria-label="${esc(t('listen'))}" title="${esc(t('listen'))}">▶</button>` : ''}<button type="button" class="iconbtn" data-act="del" aria-label="${esc(t('del'))}" title="${esc(t('del'))}">×</button></div>
  </div>`;
}

async function onRow(e) {
  const b = e.target.closest('[data-act]'); if (!b) return;
  const id = b.closest('[data-id]').dataset.id, w = item('words', id);
  if (!w) return;
  if (b.dataset.act === 'say') speak(w.en);
  if (b.dataset.act === 'known') { setLearned(w, !w.learned); toast(w.learned ? t('backToReview') : t('knowItDone')); draw(); }
  if (b.dataset.act === 'del' && await confirmBox(t('delConfirm', { w: w.en }), t('del'))) { delItem('words', id); draw(); }
}

async function onAdd(e) {
  e.preventDefault();
  const en = $('#newWord', root).value.trim();
  if (!en || ui.adding) return;
  if (item('words', wordId(en))) { toast(t('inDict')); return; }
  ui.adding = true; draw();
  let info = {};
  try { info = await wordInfo(en, en); } catch (err) { toast(errText(err?.code)); }
  addWord({ en, tr: info.tr || '', example: info.example || '', set: 'manual' });
  ui.adding = false; draw();
  toast(t('inDict'));
}

async function addSet(id) {
  const s = SETS.find(x => x.id === id);
  ui.busySet = id; draw();
  try {
    let items;
    if (s.kind === 'claude') items = (await themeSet(id, list('words').map(w => w.en))).words || [];
    else {
      const c = await candidates(id);
      if (!c.length) { toast(t('setEmpty')); ui.busySet = null; draw(); return; }
      const got = (await enrichWords(c, id)).words || [];
      const byEn = new Map(got.map(x => [String(x.en).toLowerCase(), x]));
      items = c.map(en => { const x = byEn.get(en.toLowerCase()) || {}; return { en, tr: x.tr || '', example: x.example || '' }; });
    }
    let n = 0;
    items.forEach((w, i) => { if (w?.en && addWord({ en: w.en, tr: w.tr || '', example: w.example || '', set: id, order: i })) n++; });
    toast(n ? t('setAdded', { n }) : t('setEmpty'));
  } catch (err) { toast(errText(err?.code)); }
  ui.busySet = null; draw();
}

// ---------- training ----------
let R = null; // { queue: [ids], i, kind, reveal, said, sentence, check, done, then }

export const review = {
  render(r, params = {}) {
    root = r;
    const q = todayQueue().map(w => w.id);
    R = { queue: q, i: 0, reveal: false, said: '', check: null, then: params.then || null, ok: 0 };
    micReady().then(() => drawReview());
    drawReview();
    addPictures(q);
  },
  update() { drawReview(); },
  leave() { if (isListening()) stopMic(); root = null; },
};

// Pictures for the cards: one quick request for all words of the session that have none.
async function addPictures(ids) {
  const need = ids.map(id => item('words', id)).filter(w => w && !w.emoji).slice(0, 40);
  if (!need.length) return;
  try {
    const got = (await emojiFor(need.map(w => w.en))).items || [];
    const by = new Map(got.map(x => [String(x.en).toLowerCase(), x.emoji]));
    for (const w of need) { const e = by.get(w.en.toLowerCase()); if (e && [...e].length <= 4) putItem('words', w.id, { ...item('words', w.id), emoji: e }); }
    if (root && R) drawReview();
  } catch { /* cards work without pictures */ }
}
const TINTS = ['t1', 't2', 't3', 't4', 't5', 't6'];
const tintOf = id => TINTS[[...id].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7) % TINTS.length];

// Exercise type rotates; falls back when the mic or Claude is missing.
function kindFor(i) {
  const k = ['card', 'reverse', 'say', 'sentence'][i % 4];
  if (k === 'say' && !hasMic()) return 'reverse';
  return k;
}

function drawReview() {
  if (!root || !R) return;
  const total = R.queue.length;
  if (!total || R.i >= total) {
    root.innerHTML = `<section class="band"><div class="page"><div class="card stack" style="text-align:center;justify-items:center;padding:36px 20px">
      <h1>✓</h1><h2>${esc(t('reviewDone'))}</h2>
      <div class="row" style="justify-content:center">${R.then ? `<button class="btn accent big" id="next">${esc(t('nextLesson'))}</button>` : ''}<button class="btn ghost" id="home">${esc(t('toHome'))}</button><button class="btn ghost" id="dict">${esc(t('dictTitle'))}</button></div>
    </div></div></section>`;
    $('#next', root)?.addEventListener('click', () => go(R.then.name, R.then.p));
    $('#home', root).onclick = () => go('home');
    $('#dict', root).onclick = () => go('words');
    return;
  }
  const w = item('words', R.queue[R.i]);
  if (!w) { R.i++; return drawReview(); }
  const kind = kindFor(R.i);
  const pct = Math.round((R.i / total) * 100);
  let body = '';
  const sayBtn = hasVoice() ? `<button type="button" class="iconbtn" data-act="say" aria-label="${esc(t('listen'))}" title="${esc(t('listen'))}">▶</button>` : '';
  const answer = (front, back, hintKey) => `
    <p class="small muted">${esc(t(hintKey))}</p>
    <div class="flip ${tintOf(w.id)}${R.reveal ? ' open' : ''}">
      <div class="face">${w.emoji ? `<span class="pic" aria-hidden="true">${esc(w.emoji)}</span>` : `<span class="pic ghostpic" aria-hidden="true">✦</span>`}${front}</div>
      ${R.reveal ? `<div class="face back">${back}${w.example ? `<p class="muted small">${esc(w.example)}</p>` : ''}</div>` : `<button type="button" class="btn big" id="show">↻ ${esc(t('tapToFlip'))}</button>`}
    </div>
    ${R.reveal ? `<p><b>${esc(t('cardQuestion'))}</b></p>
      <div class="grade"><button class="btn big yes" data-g="1">✓ ${esc(t('remember'))}</button><button class="btn big no" data-g="0">✗ ${esc(t('forgot'))}</button></div>`
      : `<button type="button" class="link" data-act="known">✓ ${esc(t('knowIt'))}</button>`}`;
  if (kind === 'card') body = answer(`<p class="front">${esc(w.en)} ${sayBtn}</p>`, `<p class="back">${esc(w.tr || '—')}</p>`, 'cardHint');
  if (kind === 'reverse') body = answer(`<p class="front">${esc(w.tr || w.example || '—')}</p>`, `<p class="back">${esc(w.en)} ${sayBtn}</p>`, 'cardHintRev');
  if (kind === 'say') {
    const listening = isListening();
    body = `<p class="small muted">${esc(t('sayAloud'))}</p><p class="front">${esc(w.tr || '—')}</p>
      ${R.said ? `<p>${esc(t('heardWord', { text: R.said }))}</p>` : ''}
      ${R.reveal ? `<p class="back">${esc(w.en)}</p><div class="row" style="justify-content:center"><button class="btn accent big" data-g="${R.sayOk ? 1 : 0}">${esc(t('next'))}</button>${R.sayOk ? '' : `<button class="btn ghost" id="again">${esc(t('sayAgain'))}</button>`}</div>`
        : `<button type="button" class="mic${listening ? ' on' : ''}" id="mic" aria-label="${esc(listening ? t('micListening') : t('micIdle'))}"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3" fill="currentColor"/><path d="M6 11a6 6 0 0 0 12 0M12 17v4M9 21h6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg><span class="waves" aria-hidden="true"><i></i><i></i><i></i></span></button>
           <span class="miclabel">${esc(listening ? t('micListening') : t('micIdle'))}</span>
           <button class="link" id="show">${esc(t('showAnswer'))}</button>`}`;
  }
  if (kind === 'sentence') {
    body = `<p class="small muted">${esc(t('makeSentence'))}</p><p class="front">${esc(w.en)}</p><p class="muted">${esc(w.tr || '')}</p>
      ${R.check ? `<div class="bd" style="justify-self:center;text-align:start">${R.check.err ? `<p>${esc(errText(R.check.err))}</p>` : `<p class="${R.check.ok ? 'okline' : ''}">${R.check.ok ? '✓ ' : ''}${esc(R.check.comment || '')}</p>${!R.check.ok && R.check.corrected ? `<p class="right"><b>${esc(R.check.corrected)}</b></p>` : ''}`}</div>
        <div class="row" style="justify-content:center">${R.check.err ? `<button class="btn ghost" data-g="1">${esc(t('remember'))}</button><button class="btn ghost" data-g="0">${esc(t('forgot'))}</button>` : `<button class="btn accent big" data-g="${R.check.ok ? 1 : 0}">${esc(t('next'))}</button>`}</div>`
        : `<form class="sayrow" id="sentForm"><input type="text" id="sent" placeholder="${esc(t('sentencePh'))}" aria-label="${esc(t('sentencePh'))}" value="${esc(R.sentence || '')}"><button class="btn" type="submit"${R.checking ? ' disabled' : ''}>${esc(R.checking ? t('thinking') : t('check'))}</button></form>`}`;
  }
  if ((kind === 'say' || kind === 'sentence') && !R.reveal && !R.check) body += `<button type="button" class="link" data-act="known">✓ ${esc(t('knowIt'))}</button>`;
  root.innerHTML = `
  <section class="band"><div class="page">
    <div class="row" style="justify-content:space-between"><h1>${esc(t('wordsToday'))}</h1><span class="muted">${esc(t('ofN', { i: R.i + 1, n: total }))}</span></div>
    <div class="bar"><i style="width:${pct}%"></i></div>
    <div class="card review">${body}</div>
    <div class="row"><button class="btn ghost" id="home">${esc(t('toHome'))}</button></div>
  </div></section>`;
  const box = root.querySelector('.review');
  box.addEventListener('click', e => onReviewClick(e, w, kind));
  $('#home', root).onclick = () => go('home');
  $('#sentForm', root)?.addEventListener('submit', e => { e.preventDefault(); onSentence(w); });
  if (kind === 'sentence' && !R.check) $('#sent', root)?.focus();
}

function next(ok) {
  const w = item('words', R.queue[R.i]);
  if (w) grade(w.id, ok);
  markActive();
  R.i++; R.reveal = false; R.said = ''; R.sayOk = false; R.check = null; R.sentence = ''; R.checking = false;
  drawReview();
}

function onReviewClick(e, w, kind) {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.g != null) return next(b.dataset.g === '1');
  if (b.dataset.act === 'say') return speak(w.en);
  if (b.dataset.act === 'known') { setLearned(w, true); toast(t('knowItDone')); R.i++; R.reveal = false; R.said = ''; R.check = null; R.sentence = ''; return drawReview(); }
  if (b.id === 'show') { if (isListening()) stopMic(); R.reveal = true; return drawReview(); }
  if (b.id === 'again') { R.reveal = false; R.said = ''; return drawReview(); }
  if (b.id === 'mic') {
    if (isListening()) {
      stopMic().then(text => {
        R.said = text || '';
        const norm = s => s.toLowerCase().replace(/[^a-z' ]/g, ' ').replace(/\s+/g, ' ').trim();
        const target = norm(w.en.split(/[–(]/)[0]);
        R.sayOk = !!R.said && norm(R.said).includes(target);
        R.reveal = true; drawReview();
        if (!R.said) toast(t('errNotHeard'));
      });
    } else {
      startMic({ onState: st => { if (st === 'idle' && root) drawReview(); } }).catch(() => {});
      drawReview();
    }
  }
}

async function onSentence(w) {
  const s = ($('#sent', root)?.value || '').trim();
  if (!s || R.checking) return;
  R.sentence = s; R.checking = true; drawReview();
  try { R.check = await checkSentence(w.en, s); }
  catch (err) { R.check = { err: err?.code || 'failed' }; }
  R.checking = false; drawReview();
}
