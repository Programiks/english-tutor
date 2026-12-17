// «Котра година?»: telling the time in English. Works without Claude: times, phrases and checks are local.
import { t } from '../i18n.js';
import { doc, setDoc } from '../store.js';
import { $, esc, today } from '../ui.js';
import { speak, speakParts, stopSpeak, hasVoice } from '../voice.js';
import { markActive } from '../srs.js';
import { createDock } from '../dock.js';
import { getLang } from '../i18n.js';
import { go } from '../app.js';

const ONES = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
const TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty'];
const num = n => n < 20 ? ONES[n] : TENS[Math.floor(n / 10)] + (n % 10 ? '-' + ONES[n % 10] : '');
const hr = h => ONES[((h - 1 + 12) % 12) + 1];

// The main (British) phrase and every acceptable way to say a time.
export function phrases(h, m) {
  const H = hr(h), N = hr(h + 1);
  const digital = m === 0 ? [`${H} o'clock`, H] : [`${H} ${m < 10 ? 'oh ' + num(m) : num(m)}`];
  let main, extra = [];
  if (m === 0) main = `${H} o'clock`;
  else if (m === 15) { main = `quarter past ${H}`; extra = [`a quarter past ${H}`, `fifteen minutes past ${H}`, `fifteen past ${H}`]; }
  else if (m === 30) { main = `half past ${H}`; extra = [`thirty minutes past ${H}`]; }
  else if (m === 45) { main = `quarter to ${N}`; extra = [`a quarter to ${N}`, `fifteen minutes to ${N}`, `fifteen to ${N}`]; }
  else if (m < 30) { main = m % 5 ? `${num(m)} minutes past ${H}` : `${num(m)} past ${H}`; extra = m % 5 ? [`${num(m)} past ${H}`] : [`${num(m)} minutes past ${H}`]; }
  else { const r = 60 - m; main = r % 5 ? `${num(r)} minutes to ${N}` : `${num(r)} to ${N}`; extra = r % 5 ? [`${num(r)} to ${N}`] : [`${num(r)} minutes to ${N}`]; }
  const dig = `${((h - 1 + 12) % 12) + 1}:${String(m).padStart(2, '0')}`;
  return { main, american: digital[0], all: [main, ...extra, ...digital, dig, dig.replace(':', ' '), dig.replace(':', '')], digital: dig };
}
const norm = s => String(s || '').toLowerCase().replace(/[’`]/g, "'").replace(/^\s*(it's|it is|its)\s+/, '').replace(/\b(a\.?m\.?|p\.?m\.?)\b/g, '').replace(/-/g, ' ').replace(/[^a-z0-9': ]+/g, ' ').replace(/\s+/g, ' ').trim();
const said = (v, h, m) => phrases(h, m).all.some(p => norm(p) === norm(v));

// Wrong but plausible phrases: past/to swapped, hour off by one.
function distractors(h, m) {
  const out = new Set();
  const p = phrases(h, m).main;
  if (/ past /.test(p)) out.add(p.replace(' past ', ' to ').replace(new RegExp(hr(h) + '$'), hr(h + 1)));
  if (/ to /.test(p)) out.add(p.replace(' to ', ' past ').replace(new RegExp(hr(h + 1) + '$'), hr(h)));
  out.add(phrases(h + 1, m).main); out.add(phrases(h - 1, m).main);
  if (m === 30) out.add(`half to ${hr(h)}`);
  if (m !== 0) out.add(phrases(h, (60 - m) % 60 || 5).main);
  out.delete(p);
  return [...out].slice(0, 3);
}

function clockSvg(h, m, { small = false, label = '' } = {}) {
  const ha = ((h % 12) + m / 60) * 30, ma = m * 6;
  const nums = Array.from({ length: 12 }, (_, i) => { const a = (i + 1) * 30 * Math.PI / 180; return `<text x="${100 + 72 * Math.sin(a)}" y="${100 - 72 * Math.cos(a) + 7}" text-anchor="middle">${i + 1}</text>`; }).join('');
  const ticks = Array.from({ length: 60 }, (_, i) => { const a = i * 6 * Math.PI / 180, r1 = i % 5 ? 86 : 82; return `<line x1="${100 + r1 * Math.sin(a)}" y1="${100 - r1 * Math.cos(a)}" x2="${100 + 90 * Math.sin(a)}" y2="${100 - 90 * Math.cos(a)}" stroke="#0e2a33" stroke-width="${i % 5 ? 1 : 3}" opacity="${i % 5 ? .35 : .8}"/>`; }).join('');
  return `<svg class="clock${small ? ' small' : ''}" viewBox="0 0 200 200" role="img" aria-label="${esc(label || t('clkClock'))}">
    <circle cx="100" cy="100" r="96" fill="#fff8e7" stroke="#0e4a5a" stroke-width="6"/>
    ${ticks}<g class="cnum">${nums}</g>
    <line x1="100" y1="100" x2="${100 + 48 * Math.sin(ha * Math.PI / 180)}" y2="${100 - 48 * Math.cos(ha * Math.PI / 180)}" stroke="#0e4a5a" stroke-width="8" stroke-linecap="round"/>
    <line x1="100" y1="100" x2="${100 + 76 * Math.sin(ma * Math.PI / 180)}" y2="${100 - 76 * Math.cos(ma * Math.PI / 180)}" stroke="#ff5b3a" stroke-width="5" stroke-linecap="round"/>
    <circle cx="100" cy="100" r="7" fill="#0e4a5a"/>
  </svg>`;
}
// Rule picture: right half = past, left half = to.
function rulesSvg() {
  return `<svg class="clock rules" viewBox="0 0 200 200" role="img" aria-label="past / to">
    <path d="M100 100 L100 6 A94 94 0 0 1 100 194 Z" fill="#c9f2e7"/><path d="M100 100 L100 194 A94 94 0 0 1 100 6 Z" fill="#ffd9c7"/>
    <circle cx="100" cy="100" r="94" fill="none" stroke="#0e4a5a" stroke-width="5"/>
    <text x="150" y="105" text-anchor="middle" class="big">past</text><text x="50" y="105" text-anchor="middle" class="big">to</text>
    <text x="100" y="30" text-anchor="middle">o'clock</text><text x="100" y="182" text-anchor="middle">half past</text>
    <text x="168" y="70" text-anchor="middle" class="sm">quarter</text><text x="168" y="82" text-anchor="middle" class="sm">past</text>
    <text x="32" y="70" text-anchor="middle" class="sm">quarter</text><text x="32" y="82" text-anchor="middle" class="sm">to</text>
  </svg>`;
}

const rnd = n => Math.floor(Math.random() * n);
function randomTime(level) {
  const h = rnd(12) + 1;
  const m = level === 'easy' ? [0, 15, 30, 45][rnd(4)] : level === 'mid' ? rnd(12) * 5 : rnd(60);
  return { h, m };
}
const TYPES = ['pick', 'say', 'hear', 'digital'];

let root = null, C = null, level = 'easy', dock = null;
export const clock = {
  render(r) { root = r; draw(); },
  update() { draw(); },
  leave() { stopSpeak(); dock?.destroy(); dock = null; root = null; },
};

function newRound() {
  const tasks = Array.from({ length: 10 }, (_, i) => ({ ...randomTime(level), type: TYPES[i % 4] }));
  C = { tasks, i: 0, first: 0, streak: 0, best: 0, cur: null, done: false, errors: [] };
  newTask();
}
function newTask() {
  const tk = C.tasks[C.i];
  const opts = tk.type === 'hear'
    ? shuffle([{ h: tk.h, m: tk.m }, ...distractTimes(tk)])
    : shuffle([phrases(tk.h, tk.m).main, ...distractors(tk.h, tk.m)]);
  C.cur = { opts, answered: false, ok: false, given: null, retry: !!tk.retry };
  if (tk.type === 'hear') setTimeout(() => speak(`It's ${phrases(tk.h, tk.m).main}.`, { look: 'tutor' }), 150);
}
function distractTimes({ h, m }) {
  const set = [{ h: h + 1 > 12 ? 1 : h + 1, m }, { h, m: (60 - m) % 60 }, { h: h === 1 ? 12 : h - 1, m: m === 30 ? 30 : (m + 30) % 60 }];
  return set.filter(x => !(x.h === h && x.m === m)).slice(0, 3);
}
function shuffle(a) { for (let k = a.length - 1; k > 0; k--) { const j = rnd(k + 1); [a[k], a[j]] = [a[j], a[k]]; } return a; }

function answer(ok, given) {
  const tk = C.tasks[C.i];
  C.cur.answered = true; C.cur.ok = ok; C.cur.given = given;
  if (ok) { if (!tk.retry) C.first++; C.streak++; C.best = Math.max(C.best, C.streak); }
  else { C.streak = 0; C.errors.push({ ...tk, given }); C.tasks.push({ h: tk.h, m: tk.m, type: tk.type === 'hear' ? 'pick' : tk.type, retry: true }); }
  draw();
  const p = phrases(tk.h, tk.m);
  if (hasVoice()) speakParts([{ lang: getLang(), text: ok ? t('drGood') : t('clkRightIs') }, { lang: 'en', text: `It's ${p.main}.` }], { look: 'tutor' });
}
function nextTask() {
  stopSpeak();
  C.i++;
  if (C.i >= C.tasks.length) {
    C.done = true;
    const st = doc('stats'), d = { ...(st.drills || {}) };
    d.clock = { rounds: (d.clock?.rounds || 0) + 1, best: Math.max(d.clock?.best || 0, C.first), last: today(), lastScore: C.first, of: 10 };
    setDoc('stats', { drills: d }); markActive();
  } else newTask();
  draw();
}

function draw() {
  if (!root) return;
  dock?.destroy(); dock = null;
  let inner;
  if (!C) inner = setupHtml();
  else if (C.done) inner = resultHtml();
  else inner = taskHtml();
  root.innerHTML = `<section class="band"><div class="page">
    <div class="row" style="justify-content:space-between"><h1>${esc(t('clkTitle'))}</h1><button class="btn ghost" id="toGrammar">${esc(t('drAllTrainers'))}</button></div>
    ${inner}</div></section>`;
  bind();
}

function setupHtml() {
  const st = doc('stats').drills?.clock;
  return `<div class="card stack">
      <p>${esc(t('clkLead'))}</p>
      <div class="chips">${[['easy', 'clkEasy'], ['mid', 'clkMid'], ['hard', 'clkHard']].map(([v, k]) => `<button type="button" class="chip" data-lv="${v}" aria-pressed="${level === v}">${esc(t(k))}</button>`).join('')}</div>
      ${st ? `<p class="small muted">${esc(t('drLast', { n: st.lastScore, m: st.of, best: st.best }))}</p>` : ''}
      <div class="row"><button class="btn accent big" id="go">${esc(t('drStart'))}</button></div></div>
    <div class="card stack"><h2>${esc(t('clkRules'))}</h2>
      <div class="clkrules">${rulesSvg()}<ul class="cue">
        <li><b>What time is it?</b> — <i>It's …</i></li>
        <li>${esc(t('clkRulePast'))}</li><li>${esc(t('clkRuleTo'))}</li><li>${esc(t('clkRuleQuarter'))}</li>
        <li>${esc(t('clkRuleMinutes'))}</li><li>${esc(t('clkRuleUs'))}</li><li>${esc(t('clkRuleAmPm'))}</li>
      </ul></div>
      <div class="clkex">${[[3, 0], [3, 15], [3, 30], [3, 45], [3, 10], [3, 40]].map(([h, m]) => `<div>${clockSvg(h, m, { small: true })}<p><b>${esc(phrases(h, m).main)}</b><br><span class="small muted">${esc(phrases(h, m).american)}</span></p></div>`).join('')}</div>
    </div>`;
}

function taskHtml() {
  const tk = C.tasks[C.i], c = C.cur, p = phrases(tk.h, tk.m);
  const total = C.tasks.length;
  let body = '';
  if (tk.type === 'pick' || tk.type === 'digital') {
    body = `<p class="small muted">${esc(t(tk.type === 'pick' ? 'clkTaskPick' : 'clkTaskDigital'))}</p>
      ${tk.type === 'pick' ? clockSvg(tk.h, tk.m) : `<div class="digital">${esc(p.digital)}</div>`}
      <div class="opts">${c.opts.map((o, i) => `<button type="button" class="chip${c.answered && o === p.main ? ' right' : ''}${c.answered && i === c.given && !c.ok ? ' wrongpick' : ''}" data-o="${i}"${c.answered ? ' disabled' : ''}>${esc(o)}</button>`).join('')}</div>`;
  } else if (tk.type === 'hear') {
    body = `<p class="small muted">${esc(t('clkTaskHear'))}</p>
      ${hasVoice() ? `<button type="button" class="btn" id="hear">▶ ${esc(t('listen'))}</button>` : `<p class="q">It's ${esc(p.main)}.</p>`}
      <div class="clkopts">${c.opts.map((o, i) => `<button type="button" class="clkopt${c.answered && o.h === tk.h && o.m === tk.m ? ' right' : ''}${c.answered && i === c.given && !c.ok ? ' wrongpick' : ''}" data-o="${i}"${c.answered ? ' disabled' : ''}>${clockSvg(o.h, o.m, { small: true, label: String(i + 1) })}</button>`).join('')}</div>`;
  } else {
    body = `<p class="small muted">${esc(t('clkTaskSay'))}</p>${clockSvg(tk.h, tk.m)}
      ${c.given ? `<p class="bubble mine">${esc(c.given)}</p>` : ''}
      ${c.answered ? '' : `<div class="dock" id="cdock"></div>`}`;
  }
  const fb = c.answered ? `<div class="bd"><p class="${c.ok ? 'okline' : ''}">${c.ok ? '✓ ' + esc(t('drCorrect')) : '✗ ' + esc(t('drWrong'))}</p>
      <p class="right"><b>It's ${esc(p.main)}.</b></p><p class="small muted">${esc(t('clkAlso'))}: ${esc(p.american)} · ${esc(p.digital)}</p>
      ${!c.ok ? `<p class="small muted">${esc(t('drComesBack'))}</p>` : ''}</div>
      <div class="row"><button class="btn accent" id="nextTask">${esc(t('next'))}</button></div>` : '';
  return `<div class="row" style="justify-content:space-between"><span class="muted">${esc(t('questionOf', { i: C.i + 1, n: total }))} · ✓ ${C.first}/10</span><span class="streak${C.streak >= 3 ? ' hot' : ''}">🔥 ${C.streak}</span></div>
    <div class="bar"><i style="width:${Math.round(C.i / total * 100)}%"></i></div>
    <div class="card stack testq clktask">${c.retry ? `<span class="tag">${esc(t('drAgain'))}</span>` : ''}${body}${fb}</div>`;
}

function resultHtml() {
  const pct = C.first * 10;
  return `<div class="card stack" style="text-align:center;justify-items:center;padding:28px 20px">
      <p style="font-size:48px;line-height:1">${pct >= 90 ? '🏆' : pct >= 70 ? '💪' : '⏰'}</p>
      <h2>${esc(t(pct >= 90 ? 'drMoodTop' : pct >= 70 ? 'drMoodGood' : 'drMoodMore'))}</h2>
      <p>${esc(t('drScore', { n: C.first, m: 10 }))} · ${esc(t('drBestStreak', { n: C.best }))}</p></div>
    ${C.errors.length ? `<div class="card stack"><h2>${esc(t('drErrors'))}</h2>${C.errors.map(e => `<p>${esc(phrases(e.h, e.m).digital)} — <span class="ins">${esc(phrases(e.h, e.m).main)}</span></p>`).join('')}</div>` : ''}
    <div class="row"><button class="btn accent big" id="again">${esc(t('drNewRound'))}</button><button class="btn ghost" id="setup">${esc(t('drSettings'))}</button></div>`;
}

function bind() {
  $('#toGrammar', root).onclick = () => { stopSpeak(); go('grammar'); };
  root.querySelectorAll('[data-lv]').forEach(b => b.onclick = () => { level = b.dataset.lv; draw(); });
  $('#go', root)?.addEventListener('click', () => { newRound(); draw(); });
  $('#again', root)?.addEventListener('click', () => { newRound(); draw(); });
  $('#setup', root)?.addEventListener('click', () => { C = null; draw(); });
  if (!C || C.done) return;
  const tk = C.tasks[C.i], c = C.cur;
  root.querySelectorAll('[data-o]').forEach(b => b.onclick = () => {
    const i = Number(b.dataset.o), o = c.opts[i];
    const ok = tk.type === 'hear' ? (o.h === tk.h && o.m === tk.m) : o === phrases(tk.h, tk.m).main;
    answer(ok, i);
  });
  $('#hear', root)?.addEventListener('click', () => speak(`It's ${phrases(tk.h, tk.m).main}.`, { look: 'tutor' }));
  $('#nextTask', root)?.addEventListener('click', nextTask);
  const box = $('#cdock', root);
  if (box) { dock = createDock(box, { onSend: v => answer(said(v, tk.h, tk.m), v) }); dock.draw(false); }
}
