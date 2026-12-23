// Trainers: «Часи» (tenses) and «Прожарка речень» (sentence building). A strict round:
// a wrong item comes back at the end of the round until it is answered correctly.
import { t, getLang } from '../i18n.js';
import { doc, setDoc, item, putItem } from '../store.js';
import { $, esc, today, toast } from '../ui.js';
import { tenseRound, sentenceRound, strictCheck } from '../tutor.js';
import { speak, speakParts, stopSpeak, hasVoice } from '../voice.js';
import { markActive } from '../srs.js';
import { createDock } from '../dock.js';
import { go } from '../app.js';

const errText = code => (code === 'rate_limited' ? t('errLimit') : code === 'no_sample' || code === 'not_granted' ? t('errNoClaude') : t('errClaude'));
const say = (...bits) => speakParts(bits.map(b => typeof b === 'string' ? { lang: getLang(), text: b } : b), { look: 'tutor' });

// Normalise for comparison: lowercase, contractions expanded, no punctuation.
export function normC(s) {
  return String(s || '').toLowerCase().replace(/[’`]/g, "'")
    .replace(/won't\b/g, 'will not').replace(/can't\b/g, 'cannot').replace(/can not\b/g, 'cannot').replace(/shan't\b/g, 'shall not')
    .replace(/n't\b/g, ' not').replace(/'m\b/g, ' am').replace(/'re\b/g, ' are').replace(/'ve\b/g, ' have').replace(/'ll\b/g, ' will').replace(/'d\b/g, ' would')
    .replace(/[^a-z0-9' ]+/g, ' ').replace(/\s+/g, ' ').trim();
}
// "'s" may be "is" or "has" (or a possessive): compare every reading.
const forms = v => { const n = normC(v); return [...new Set([n, n.replace(/'s\b/g, ' is').replace(/\s+/g, ' '), n.replace(/'s\b/g, ' has').replace(/\s+/g, ' ')])]; };
const same = (x, y) => { const fy = forms(y); return forms(x).some(f => fy.includes(f)); };
export const matches = (v, list) => (list || []).some(a => same(a, v));
// A gap answer may come with the words just before the gap ("she's working" for "She ___ (work)").
export function gapOk(it, given) {
  if (matches(given, it.answers)) return true;
  const before = normC(String(it.prompt || '').split(/_{2,}/)[0]);
  return forms(given).some(g => (it.answers || []).some(a => forms(a).some(n => { if (!g.endsWith(' ' + n)) return false; const pre = g.slice(0, g.length - n.length).trim(); return before.endsWith(pre); })));
}

// Save a mistake so grammar recommendations and «Мої помилки» see it.
export function addMistake(wrong, right, topic, why) {
  if (!wrong || !right) return;
  const tp = topic || 'other';
  const id = ('m-' + tp + '-' + String(right).toLowerCase().replace(/[^a-z0-9]+/g, '-')).slice(0, 80);
  const old = item('mistakes', id);
  putItem('mistakes', id, { topic: tp, wrong, right, rule: { ...(old?.rule || {}), [getLang()]: why || '' }, count: (old?.count || 0) + 1, last: today() });
}

// ---------- tense cheat sheet (static) ----------
const SHEET = [
  ['Simple', ['worked / did you work?', 'work(s) / do you work?', 'will work']],
  ['Continuous', ['was / were working', 'am / is / are working', 'will be working']],
  ['Perfect', ['had worked', 'have / has worked', 'will have worked']],
  ['Perfect Continuous', ['had been working', 'have / has been working', 'will have been working']],
];
function sheetHtml() {
  return `<div class="card stack"><h2>${esc(t('drTenseSheet'))}</h2>
    <div class="tsheet" role="table">
      <div class="th" role="columnheader"></div>${['drPast', 'drPresent', 'drFuture'].map(k => `<div class="th" role="columnheader">${esc(t(k))}</div>`).join('')}
      ${SHEET.map(([name, cells]) => `<div class="rh" role="rowheader">${name}</div>${cells.map((c, i) => `<div class="cell w${i}" role="cell">${esc(c)}</div>`).join('')}`).join('')}
    </div>
    <p class="small muted">${esc(t('drSheetNote'))}</p></div>`;
}
// Timeline picture: past — now — future with a marker.
function timeline(when) {
  const x = when === 'past' ? 60 : when === 'future' ? 260 : 160;
  return `<svg class="tline" viewBox="0 0 320 56" role="img" aria-label="${esc(t(when === 'past' ? 'drPast' : when === 'future' ? 'drFuture' : 'drPresent'))}">
    <line x1="14" y1="22" x2="306" y2="22" stroke="currentColor" stroke-width="3" stroke-linecap="round" opacity=".35"/>
    <path d="M300 15 L312 22 L300 29" fill="none" stroke="currentColor" stroke-width="3" opacity=".35"/>
    <line x1="160" y1="10" x2="160" y2="34" stroke="currentColor" stroke-width="3" opacity=".6"/>
    <circle cx="${x}" cy="22" r="10" fill="#ff5b3a"/>
    <text x="60" y="52" text-anchor="middle">${esc(t('drPast'))}</text><text x="160" y="52" text-anchor="middle">${esc(t('drNow'))}</text><text x="260" y="52" text-anchor="middle">${esc(t('drFuture'))}</text>
  </svg>`;
}

// ---------- shared round engine ----------
let root = null, R = null, dock = null, kind = null, opt = {};
// R = { kind, opt, items, queue: [idx], pos, first: Set(idx ok on first try), tried: Set, streak, best, cur, errors: [] , done }

function screen(k) {
  return {
    render(r) { root = r; kind = k; if (!R || R.kind !== k) R = null; draw(); },
    update() { if (!R?.cur?.busy && !R?.loading) draw(); },
    leave() { stopSpeak(); dock?.destroy(); dock = null; root = null; },
  };
}
export const tenses = screen('tenses');
export const builder = screen('builder');

async function startRound() {
  R = { kind, opt: { ...opt }, loading: true, err: null };
  draw();
  try {
    const res = kind === 'tenses' ? await tenseRound(opt.scope || 'mix') : await sentenceRound(opt.focus || 'mix');
    const items = (res.items || []).filter(validItem);
    if (!items.length) throw { code: 'failed' };
    Object.assign(R, { loading: false, items, queue: items.map((_, i) => i), pos: 0, first: new Set(), tried: new Set(), streak: 0, best: 0, errors: [], cur: null, done: false });
    newCur();
  } catch (e) { R.loading = false; R.err = e?.code || 'failed'; }
  draw();
}
function validItem(it) {
  if (!it || !it.type) return false;
  if (it.type === 'choice' || it.type === 'name') return Array.isArray(it.options) && Number.isInteger(it.answer);
  if (it.type === 'order') return !!it.en;
  if (it.type === 'translate') return !!it.uk && (it.answers || []).length;
  return (it.answers || []).length || it.source;
}
function newCur() {
  const idx = R.queue[R.pos];
  const it = R.items[idx];
  R.cur = { idx, answered: false, ok: false, given: '', check: null, busy: false, picked: [], pool: it.type === 'order' ? shuffle(words(it.en)) : null };
  if (it.type === 'translate' && hasVoice()) say(it.uk);
}
export const words = s => String(s).replace(/[.!?]+$/, '').split(/\s+/).filter(Boolean);
export function shuffle(a) {
  const b = a.map((w, i) => ({ w, i }));
  for (let k = b.length - 1; k > 0; k--) { const j = Math.floor(Math.random() * (k + 1)); [b[k], b[j]] = [b[j], b[k]]; }
  if (b.every((x, i) => x.i === i) && b.length > 1) [b[0], b[1]] = [b[1], b[0]];
  return b;
}
const rightText = it => it.type === 'choice' || it.type === 'name' ? it.options[it.answer] : it.type === 'order' ? it.en : (it.answers || [])[0] || it.en || '';
const fullRight = (it, given) => it.type === 'choice' ? (it.prompt || '').replace(/_{2,}/, it.options[it.answer]) : it.type === 'gap' ? (it.prompt || '').replace(/_{2,}/, (it.answers || [])[0] || '').replace(/\s*\([^)]*\)/, '') : it.type === 'name' ? it.prompt : (R.cur.check?.corrected || rightText(it));

// Learner answered; ok decided locally or by Claude.
async function submit(given) {
  const it = R.items[R.cur.idx], c = R.cur;
  if (c.answered || c.busy) return;
  c.given = given;
  let ok;
  if (it.type === 'choice' || it.type === 'name') ok = Number(given) === Number(it.answer);
  else if (it.type === 'gap') ok = gapOk(it, given);
  else if (it.type === 'order') ok = matches(given, [it.en, ...(it.answers || [])]);
  else {
    ok = matches(given, it.answers);
    if (!ok) {
      c.busy = true; draw();
      try {
        const task = it.type === 'translate' ? `translate into English: "${it.uk}"` : `${it.type === 'expand' ? 'extend' : 'change'} the sentence "${it.source}": ${it.target}`;
        c.check = await strictCheck({ task, expected: it.answers || [] }, given);
        ok = !!c.check.ok;
      } catch (e) { c.busy = false; toast(errText(e?.code)); draw(); return; }
      c.busy = false;
    }
  }
  c.answered = true; c.ok = ok;
  const firstTry = !R.tried.has(c.idx);
  R.tried.add(c.idx);
  if (ok) { if (firstTry) R.first.add(c.idx); R.streak++; R.best = Math.max(R.best, R.streak); }
  else {
    R.streak = 0;
    R.queue.push(c.idx); // comes back at the end of the round
    const right = fullRight(it, given);
    R.errors.push({ given: it.type === 'choice' || it.type === 'name' ? it.options[given] : given, right, explain: c.check?.fixes?.map(f => f.why).filter(Boolean).join(' ') || it.explain });
    const fx = c.check?.fixes?.find(f => f.from && f.to);
    if (fx) addMistake(fx.from, fx.to, it.topic, fx.why);
    else if (it.type !== 'name') addMistake(String(R.errors.at(-1).given), rightText(it), it.topic, it.explain);
  }
  draw();
  const en = fullRight(it, given);
  if (hasVoice()) ok ? say(t('drGood'), { lang: 'en', text: en }) : say(t('drWrongVoice'), { lang: 'en', text: en });
}
function next() {
  stopSpeak();
  R.pos++;
  if (R.pos >= R.queue.length) return finish();
  newCur(); draw(); window.scrollTo(0, 0);
}
function finish() {
  R.done = true;
  const st = doc('stats'), d = { ...(st.drills || {}) };
  const k = R.kind, n = R.items.length, score = R.first.size;
  d[k] = { rounds: (d[k]?.rounds || 0) + 1, best: Math.max(d[k]?.best || 0, score), last: today(), lastScore: score, of: n };
  setDoc('stats', { drills: d });
  markActive();
  draw();
  if (hasVoice()) say(t('drDoneVoice', { n: score, m: n }));
}

// ---------- drawing ----------
function draw() {
  if (!root) return;
  dock?.destroy(); dock = null;
  const title = kind === 'tenses' ? t('drTensesTitle') : t('drBuilderTitle');
  let inner;
  if (!R) inner = setupHtml();
  else if (R.loading) inner = `<p class="thinking">${esc(t('drPreparing'))}</p>`;
  else if (R.err) inner = `<div class="note">${esc(errText(R.err))} <button class="btn" id="retry">${esc(t('retry'))}</button></div>`;
  else if (R.done) inner = resultHtml();
  else inner = taskHtml();
  root.innerHTML = `<section class="band"><div class="page">
    <div class="row" style="justify-content:space-between"><h1>${esc(title)}</h1><button class="btn ghost" id="toGrammar">${esc(t('drAllTrainers'))}</button></div>
    ${inner}
  </div></section>`;
  bind();
}

function setupHtml() {
  const st = doc('stats').drills?.[kind];
  const last = st ? `<p class="small muted">${esc(t('drLast', { n: st.lastScore, m: st.of, best: st.best }))}</p>` : '';
  if (kind === 'tenses') {
    const sc = opt.scope || 'mix';
    return `<div class="card stack">
      <p>${esc(t('drTensesLead'))}</p>
      <div class="chips">${[['past', 'drPast'], ['present', 'drPresent'], ['future', 'drFuture'], ['mix', 'drMix']].map(([v, k]) => `<button type="button" class="chip" data-scope="${v}" aria-pressed="${sc === v}">${esc(t(k))}</button>`).join('')}</div>
      <p class="small muted">${esc(t('drStrictNote'))}</p>${last}
      <div class="row"><button class="btn accent big" id="go">${esc(t('drStart'))}</button></div></div>
      ${sheetHtml()}`;
  }
  const f = opt.focus || 'mix';
  return `<div class="card stack roast">
    <p class="lead">${esc(t('drBuilderLead'))}</p>
    <ul class="cue"><li>${esc(t('drTypeOrder'))}</li><li>${esc(t('drTypeTranslate'))}</li><li>${esc(t('drTypeTransform'))}</li><li>${esc(t('drTypeExpand'))}</li></ul>
    <div class="chips">${[['work', 'drWork'], ['life', 'drLife'], ['mix', 'drMix']].map(([v, k]) => `<button type="button" class="chip" data-focus="${v}" aria-pressed="${f === v}">${esc(t(k))}</button>`).join('')}</div>
    <p class="small muted">${esc(t('drStrictNote'))} ${esc(t('drUsesMistakes'))}</p>${last}
    <div class="row"><button class="btn accent big" id="go">🔥 ${esc(t('drStart'))}</button></div></div>`;
}

function head() {
  const total = R.items.length;
  const left = R.queue.length - R.pos;
  return `<div class="row" style="justify-content:space-between">
      <span class="muted">${esc(t('drLeft', { n: left }))} · ✓ ${R.first.size}/${total}</span>
      <span class="streak${R.streak >= 3 ? ' hot' : ''}">🔥 ${R.streak}</span></div>
    <div class="bar"><i style="width:${Math.round(Math.min(R.pos, R.queue.length) / R.queue.length * 100)}%"></i></div>`;
}

function taskHtml() {
  const it = R.items[R.cur.idx], c = R.cur;
  const again = R.queue.indexOf(c.idx) !== R.pos ? `<span class="tag">${esc(t('drAgain'))}</span>` : '';
  let body = '';
  const gapped = s => esc(s || '').replace(/_{2,}/g, '<span class="gap">_____</span>');
  if (it.type === 'choice' || it.type === 'name') {
    body = `<p class="small muted">${esc(t(it.type === 'name' ? 'drTaskName' : 'drTaskChoice'))}</p><p class="q">${gapped(it.prompt)}</p>
      <div class="opts">${it.options.map((o, i) => `<button type="button" class="chip${c.answered && i === it.answer ? ' right' : ''}${c.answered && String(i) === String(c.given) && !c.ok ? ' wrongpick' : ''}" data-opt="${i}"${c.answered ? ' disabled' : ''}>${esc(o)}</button>`).join('')}</div>`;
  } else if (it.type === 'gap') {
    body = `<p class="small muted">${esc(t('drTaskGap'))}</p><p class="q">${gapped(it.prompt)}</p>
      ${c.answered ? `<p><span class="${c.ok ? 'ins' : 'del'}">${esc(c.given)}</span></p>` : `<form class="sayrow" id="gapForm"><input type="text" id="gapIn" autocomplete="off" autocapitalize="off" placeholder="${esc(t('typeAnswer'))}" aria-label="${esc(t('typeAnswer'))}"><button class="btn" type="submit">${esc(t('check'))}</button></form>`}`;
  } else if (it.type === 'order') {
    body = `<p class="small muted">${esc(t('drTaskOrder'))}</p>${it.hint ? `<p class="q">${esc(it.hint)}</p>` : ''}
      <div class="built${c.answered ? (c.ok ? ' ok' : ' bad') : ''}">${c.picked.length ? c.picked.map((p, k) => `<button type="button" class="wchip" data-back="${k}"${c.answered ? ' disabled' : ''}>${esc(p.w)}</button>`).join('') : `<span class="muted small">${esc(t('drTapWords'))}</span>`}</div>
      ${c.answered ? '' : `<div class="pool">${c.pool.map((p, k) => `<button type="button" class="wchip" data-pick="${k}">${esc(p.w)}</button>`).join('')}</div>
      <div class="row"><button class="btn accent" id="orderCheck"${c.pool.length ? ' disabled' : ''}>${esc(t('check'))}</button><button class="link" id="orderReset">${esc(t('drReset'))}</button></div>`}`;
  } else {
    const task = it.type === 'translate' ? `<p class="small muted">${esc(t('drTaskTranslate'))}</p><p class="q">${esc(it.uk)}</p>`
      : `<p class="small muted">${esc(it.type === 'expand' ? t('drTaskExpand') : t('drTaskTransform'))}: <b>${esc(it.target || '')}</b></p><p class="q">${esc(it.source || '')}</p>`;
    body = `${task}${hasVoice() && it.type !== 'translate' ? `<button type="button" class="link" id="hearSrc">▶ ${esc(t('listen'))}</button>` : ''}
      ${c.given ? `<p class="bubble mine">${esc(c.given)}</p>` : ''}
      ${c.busy ? `<p class="thinking">${esc(t('drChecking'))}</p>` : ''}
      ${c.answered ? '' : `<div class="dock" id="ddock"></div>`}`;
  }
  let fb = '';
  if (c.answered) {
    const fixes = c.check?.fixes?.filter(f => f.from && f.to) || [];
    fb = `<div class="bd">
      <p class="${c.ok ? 'okline' : ''}">${c.ok ? '✓ ' + esc(t('drCorrect')) : '✗ ' + esc(t('drWrong'))}</p>
      ${!c.ok || c.check ? `<p class="right"><b>${esc(fullRight(it, c.given))}</b> ${hasVoice() ? `<button type="button" class="iconbtn" id="hearRight" aria-label="${esc(t('listen'))}">▶</button>` : ''}</p>` : ''}
      ${fixes.map(f => `<p class="small"><span class="del">${esc(f.from)}</span> → <span class="ins">${esc(f.to)}</span> · ${esc(f.why || '')}</p>`).join('')}
      ${it.tense ? `<p class="small"><b>${esc(it.tense)}</b>${it.explain ? ' — ' + esc(it.explain) : ''}</p>` : it.explain ? `<p class="small">${esc(it.explain)}</p>` : ''}
      ${it.when ? timeline(it.when) : ''}
      ${!c.ok ? `<p class="small muted">${esc(t('drComesBack'))}</p>` : ''}
    </div>
    <div class="row"><button class="btn accent" id="nextTask">${esc(t('next'))}</button></div>`;
  }
  return `${head()}<div class="card stack testq">${again}${body}${fb}</div>`;
}

function resultHtml() {
  const n = R.items.length, s = R.first.size;
  const pct = Math.round(s / n * 100);
  const mood = pct >= 90 ? 'drMoodTop' : pct >= 70 ? 'drMoodGood' : 'drMoodMore';
  return `<div class="card stack" style="text-align:center;justify-items:center;padding:28px 20px">
      <p style="font-size:48px;line-height:1">${pct >= 90 ? '🏆' : pct >= 70 ? '💪' : '🔥'}</p>
      <h2>${esc(t(mood))}</h2>
      <p>${esc(t('drScore', { n: s, m: n }))} · ${esc(t('drBestStreak', { n: R.best }))}</p>
    </div>
    ${R.errors.length ? `<div class="card stack"><h2>${esc(t('drErrors'))}</h2>${R.errors.map(e => `<div><p><span class="del">${esc(e.given)}</span> → <span class="ins">${esc(e.right)}</span></p>${e.explain ? `<p class="small muted">${esc(e.explain)}</p>` : ''}</div>`).join('')}<p class="small muted">${esc(t('drErrorsSaved'))}</p></div>` : ''}
    <div class="row"><button class="btn accent big" id="again">${esc(t('drNewRound'))}</button><button class="btn ghost" id="setup">${esc(t('drSettings'))}</button></div>`;
}

function bind() {
  $('#toGrammar', root).onclick = () => { stopSpeak(); go('grammar'); };
  root.querySelectorAll('[data-scope]').forEach(b => b.onclick = () => { opt.scope = b.dataset.scope; draw(); });
  root.querySelectorAll('[data-focus]').forEach(b => b.onclick = () => { opt.focus = b.dataset.focus; draw(); });
  $('#go', root)?.addEventListener('click', startRound);
  $('#retry', root)?.addEventListener('click', startRound);
  $('#again', root)?.addEventListener('click', startRound);
  $('#setup', root)?.addEventListener('click', () => { R = null; draw(); });
  if (!R || R.loading || R.err || R.done) return;
  const it = R.items[R.cur.idx], c = R.cur;
  root.querySelectorAll('[data-opt]').forEach(b => b.onclick = () => submit(b.dataset.opt));
  $('#gapForm', root)?.addEventListener('submit', e => { e.preventDefault(); const v = $('#gapIn', root).value.trim(); if (v) submit(v); });
  if (!c.answered) $('#gapIn', root)?.focus();
  root.querySelectorAll('[data-pick]').forEach(b => b.onclick = () => { c.picked.push(c.pool.splice(Number(b.dataset.pick), 1)[0]); draw(); });
  root.querySelectorAll('[data-back]').forEach(b => b.onclick = () => { c.pool.push(c.picked.splice(Number(b.dataset.back), 1)[0]); draw(); });
  $('#orderReset', root)?.addEventListener('click', () => { c.pool.push(...c.picked); c.picked = []; draw(); });
  $('#orderCheck', root)?.addEventListener('click', () => submit(c.picked.map(p => p.w).join(' ')));
  $('#hearSrc', root)?.addEventListener('click', () => speak(it.source, { look: 'tutor' }));
  $('#hearRight', root)?.addEventListener('click', () => speak(fullRight(it, c.given), { look: 'tutor' }));
  $('#nextTask', root)?.addEventListener('click', next);
  const dbox = $('#ddock', root);
  if (dbox) { dock = createDock(dbox, { onSend: v => submit(v) }); dock.draw(c.busy); }
}
