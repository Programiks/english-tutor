// «Пробна співбесіда» and «Мої відповіді».
import { t } from '../i18n.js';
import { doc, setDoc, list, item, putItem, delItem, newId } from '../store.js';
import { $, esc, today, toast, confirmBox } from '../ui.js';
import { portrait } from '../art.js';
import { addWord, markActive } from '../srs.js';
import { interviewTurn, interviewEval, compareAnswer, IV_WHO } from '../tutor.js';
import { speak, stopSpeak, onSpeak, hasVoice, isSpeaking, isListening, stopMic } from '../voice.js';
import { createDock } from '../dock.js';
import { go } from '../app.js';

const errText = code => (code === 'rate_limited' ? t('errLimit') : code === 'no_sample' || code === 'not_granted' ? t('errNoClaude') : t('errClaude'));
const FORMATS = [['hr', 'fmtHr'], ['tech', 'fmtTech'], ['pm', 'fmtPm'], ['mix', 'fmtMix']];
const profileEmpty = () => { const p = doc('profile') || {}; return !p.stack && !p.about && !(p.projects || []).some(Boolean); };

// ================= mock interview =================
let root = null, I = null, busy = false, dock = null, offSpeak = null, res = null, pick = { format: 'tech', total: 5 };
const save = () => setDoc('state', { interview: I });

export const interview = {
  render(r) {
    root = r; busy = false; res = null;
    const saved = doc('state').interview;
    I = saved ? JSON.parse(JSON.stringify(saved)) : null;
    offSpeak?.(); offSpeak = onSpeak(() => root?.querySelector('.lhead .portrait')?.classList.toggle('glow', isSpeaking()));
    draw();
  },
  update() { if (!busy) draw(); },
  leave() { stopSpeak(); dock?.destroy(); dock = null; offSpeak?.(); offSpeak = null; root = null; },
};

function draw() {
  if (!root) return;
  if (res) return drawResult();
  if (!I) return drawSetup();
  if (I.phase === 'eval') return drawEval();
  const who = IV_WHO[I.format];
  root.innerHTML = `
  <section class="lesson">
    <div class="lhead">
      ${portrait(who.look)}
      <div class="lwho"><b>${esc(who.name)}</b><span class="small muted">${esc(who.role)} · ${esc(t('ivQuestion', { i: Math.max(1, Math.min(I.asked, I.total)), n: I.total }))}</span></div>
      <div class="lctl"><button type="button" class="btn" id="end">${esc(t('ivEnd'))}</button><button type="button" class="btn ghost" id="home">${esc(t('toHome'))}</button></div>
    </div>
    <div class="convo" id="convo" aria-live="polite"></div>
    <div class="dock" id="dock"></div>
  </section>`;
  $('#end', root).onclick = finish;
  $('#home', root).onclick = () => { stopSpeak(); go('home'); };
  $('#convo', root).addEventListener('click', e => {
    const b = e.target.closest('[data-act]'); if (!b) return;
    if (b.dataset.act === 'say') speak(I.msgs[Number(b.dataset.i)].text, { look: who.look });
    if (b.dataset.act === 'retry') ask();
    if (b.dataset.act === 'end') finish();
  });
  drawConvo();
  dock?.destroy();
  dock = createDock($('#dock', root), { onSend: send });
  dock.draw(busy || I.closed);
}

function drawConvo() {
  const box = root && $('#convo', root); if (!box) return;
  const who = IV_WHO[I.format];
  const parts = [`<div class="goal">${esc(t('ivNoFeedback'))}</div>`];
  I.msgs.forEach((m, i) => parts.push(m.role === 'tutor'
    ? `<div class="msg tutor">${portrait(who.look)}<div class="mbody"><div class="bubble"><p>${esc(m.text)}</p></div>${hasVoice() ? `<div class="tools"><button type="button" data-act="say" data-i="${i}">${esc(t('repeat'))}</button></div>` : ''}</div></div>`
    : `<div class="msg me"><div class="mbody"><div class="bubble">${esc(m.text)}</div></div></div>`));
  if (I.err) parts.push(`<div class="note">${esc(errText(I.err))} <button class="btn" data-act="retry">${esc(t('retry'))}</button></div>`);
  if (busy) parts.push(`<p class="thinking">${esc(t('thinking'))}</p>`);
  if (I.closed && !busy) parts.push(`<div class="note"><button class="btn accent" data-act="end">${esc(t('ivEnd'))}</button></div>`);
  box.innerHTML = parts.join('');
  requestAnimationFrame(() => { box.scrollTop = box.scrollHeight; });
}

function drawSetup() {
  const past = list('interviews').sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  root.innerHTML = `<section class="band"><div class="page">
    <h1>${esc(t('mockTitle'))}</h1>
    <div class="card stack">
      ${profileEmpty() ? `<div class="note">${esc(t('ivProfileFirst'))} <button class="btn" data-go="profile">${esc(t('navProfile'))}</button></div>` : ''}
      <div><h3>${esc(t('ivFormat'))}</h3><div class="chips" style="margin-top:8px">${FORMATS.map(([id, k]) => `<button type="button" class="chip" data-f="${id}" aria-pressed="${pick.format === id}">${esc(t(k))}</button>`).join('')}</div></div>
      <div><h3>${esc(t('ivLength'))}</h3><div class="chips" style="margin-top:8px">${[5, 8].map(n => `<button type="button" class="chip" data-n="${n}" aria-pressed="${pick.total === n}">${esc(t('len' + n))}</button>`).join('')}</div></div>
      <p class="small muted">${esc(t('ivNoFeedback'))}</p>
      <div class="row"><button class="btn accent big" id="go">${esc(t('ivStart'))}</button><button class="link" data-go="answers">${esc(t('answersTitle'))} · ${list('answers').length}</button></div>
    </div>
    ${past.length ? `<div class="card stack"><h2>${esc(t('interviewsHistory'))}</h2><div class="list">${past.slice(0, 10).map(x => `<div class="row" style="justify-content:space-between"><span>${esc(x.date)} · ${esc(t(FORMATS.find(f => f[0] === x.format)?.[1] || 'fmtMix'))}</span><span class="muted">${x.answers?.length || 0} ${esc(t('ivAnswers'))}</span></div>`).join('')}</div></div>` : ''}
  </div></section>`;
  root.querySelectorAll('[data-f]').forEach(b => b.onclick = () => { pick.format = b.dataset.f; draw(); });
  root.querySelectorAll('[data-n]').forEach(b => b.onclick = () => { pick.total = Number(b.dataset.n); draw(); });
  root.querySelectorAll('[data-go]').forEach(b => b.onclick = () => go(b.dataset.go));
  $('#go', root).onclick = () => { I = { id: newId(), date: today(), format: pick.format, total: pick.total, asked: 0, msgs: [], closed: false }; save(); draw(); ask(); };
}

async function ask() {
  busy = true; I.err = null; drawConvo(); dock?.draw(true);
  try {
    const r = await interviewTurn({ format: I.format, total: I.total, asked: I.asked, msgs: I.msgs });
    if (!I) return;
    const kind = I.asked >= I.total ? 'end' : r.kind;
    if (kind === 'question' || (!I.asked && kind !== 'end')) I.asked++;
    if (kind === 'end') I.closed = true;
    I.msgs.push({ role: 'tutor', text: String(r.say || '').trim(), kind });
    save();
    if (root) speak(r.say, { look: IV_WHO[I.format].look });
  } catch (e) { if (I) I.err = e?.code || 'failed'; }
  busy = false;
  if (root && I) { $('.lwho .small', root) && ($('.lwho .small', root).textContent = `${IV_WHO[I.format].role} · ${t('ivQuestion', { i: Math.max(1, Math.min(I.asked, I.total)), n: I.total })}`); drawConvo(); dock?.draw(I.closed); }
}

function send(text) {
  if (busy || !I || I.closed) return;
  stopSpeak();
  I.msgs.push({ role: 'me', text });
  save();
  ask();
}

async function finish() {
  stopSpeak(); if (isListening()) stopMic();
  if (!I.msgs.some(m => m.role === 'me')) { I = null; setDoc('state', { interview: null }); return draw(); }
  I.phase = 'eval'; save(); draw();
}

function drawEval() {
  root.innerHTML = `<section class="band"><div class="page">${I.evalErr ? `<div class="note">${esc(errText(I.evalErr))} <button class="btn" id="re">${esc(t('retry'))}</button></div>` : `<p class="thinking">${esc(t('evaluating'))}</p>`}</div></section>`;
  $('#re', root)?.addEventListener('click', () => { I.evalErr = null; draw(); });
  if (!I.evalErr && !busy) runEval();
}

async function runEval() {
  busy = true;
  try {
    const r = await interviewEval({ format: I.format, msgs: I.msgs });
    const rec = { id: I.id, date: I.date, format: I.format, total: I.total, answers: r.answers || [], tips: r.tips || [], useful: r.useful || [] };
    putItem('interviews', I.id, rec);
    (rec.useful || []).forEach((u, i) => u?.en && addWord({ en: u.en, tr: u.tr || '', example: u.example || '', set: 'interview', order: i }));
    markActive();
    res = rec; I = null; setDoc('state', { interview: null });
  } catch (e) { I.evalErr = e?.code || 'failed'; save(); }
  busy = false;
  if (root) draw();
}

function drawResult() {
  const r = res;
  root.innerHTML = `<section class="band deep"><div class="wrap"><h1>${esc(t('ivResult'))}</h1><p class="muted" style="margin-top:6px">${esc(r.date)} · ${esc(t(FORMATS.find(f => f[0] === r.format)[1]))}</p></div></section>
  <section class="band"><div class="page">
    ${r.tips.length ? `<div class="card stack"><h2>${esc(t('ivTips'))}</h2><ol class="parts">${r.tips.map(x => `<li>${esc(x)}</li>`).join('')}</ol></div>` : ''}
    ${r.answers.map((a, i) => `<div class="card stack">
      <p class="small muted">${esc(t('ivQuestion', { i: i + 1, n: r.answers.length }))}</p>
      <p class="q">${esc(a.q)}</p>
      <p class="muted">${esc(a.a)}</p>
      <p><b>${esc(t('ivLang'))}:</b> ${esc(a.language || '')}</p>
      <p><b>${esc(t('ivContent'))}:</b> ${esc(a.content || '')}</p>
      <div class="bd"><p><b>${esc(t('ivStronger'))}</b></p><p class="ins">${esc(a.stronger || '')}</p>
        <div class="row">${hasVoice() ? `<button type="button" class="btn ghost" data-say="${i}">▶ ${esc(t('listen'))}</button>` : ''}<button type="button" class="btn" data-keep="${i}">${esc(t('saveAnswer'))}</button></div></div>
    </div>`).join('')}
    ${r.useful.length ? `<div class="card stack"><h2>${esc(t('sumUseful'))}</h2>${r.useful.map(u => `<p><b>${esc(u.en)}</b> — ${esc(u.tr || '')}</p>`).join('')}<p class="small muted">${esc(t('inDict'))}</p></div>` : ''}
    <div class="row"><button class="btn accent" id="again">${esc(t('ivStart'))}</button><button class="btn ghost" data-go="answers">${esc(t('answersTitle'))}</button><button class="btn ghost" data-go="home">${esc(t('toHome'))}</button></div>
  </div></section>`;
  root.querySelectorAll('[data-say]').forEach(b => b.onclick = () => speak(r.answers[Number(b.dataset.say)].stronger));
  root.querySelectorAll('[data-keep]').forEach(b => b.onclick = () => {
    const a = r.answers[Number(b.dataset.keep)];
    const id = 'a-' + newId();
    putItem('answers', id, { id, q: a.q, text: a.stronger, added: today(), source: r.format });
    b.textContent = t('savedAnswer'); b.disabled = true;
  });
  root.querySelectorAll('[data-go]').forEach(b => b.onclick = () => go(b.dataset.go));
  $('#again', root).onclick = () => { res = null; draw(); };
}

// ================= my answers =================
let aRoot = null, editing = null, adding = false, practice = null, pDock = null;
// practice = { id, text|null, busy, result|null, err|null }

export const answers = {
  render(r) { aRoot = r; editing = null; adding = false; practice = null; drawAnswers(); },
  update() { if (!practice?.busy) drawAnswers(); },
  leave() { stopSpeak(); pDock?.destroy(); pDock = null; aRoot = null; },
};

function drawAnswers() {
  if (!aRoot) return;
  if (practice) return drawPractice();
  const all = list('answers').sort((a, b) => (b.added || '').localeCompare(a.added || ''));
  aRoot.innerHTML = `<section class="band"><div class="page">
    <div class="row" style="justify-content:space-between"><h1>${esc(t('answersTitle'))}</h1><button class="btn" id="add">${esc(t('addAnswer'))}</button></div>
    ${adding ? editForm({ id: '', q: '', text: '' }) : ''}
    ${all.length ? all.map(a => editing === a.id ? editForm(a) : `<div class="card stack" data-id="${esc(a.id)}">
      <p class="q">${esc(a.q)}</p><p>${esc(a.text)}</p>
      <div class="row">
        <button type="button" class="btn accent" data-act="practice">${esc(t('practice'))}</button>
        ${hasVoice() ? `<button type="button" class="btn ghost" data-act="say">▶ ${esc(t('listen'))}</button>` : ''}
        <button type="button" class="btn ghost" data-act="edit">${esc(t('edit'))}</button>
        <button type="button" class="link" data-act="del">${esc(t('del'))}</button>
      </div></div>`).join('') : (adding ? '' : `<div class="empty">${esc(t('answersEmpty'))}<br><br><button class="btn accent" data-go="interview">${esc(t('mockBtn'))}</button></div>`)}
  </div></section>`;
  $('#add', aRoot).onclick = () => { adding = true; editing = null; drawAnswers(); $('#fq', aRoot)?.focus(); };
  aRoot.querySelector('[data-go]')?.addEventListener('click', () => go('interview'));
  aRoot.querySelectorAll('form.aform').forEach(f => f.onsubmit = e => {
    e.preventDefault();
    const q = f.querySelector('[name=q]').value.trim(), text = f.querySelector('[name=text]').value.trim();
    if (!q || !text) return;
    const id = f.dataset.id || 'a-' + newId();
    putItem('answers', id, { ...(item('answers', id) || { added: today(), source: 'manual' }), id, q, text });
    editing = null; adding = false; drawAnswers();
  });
  aRoot.querySelectorAll('[data-cancel]').forEach(b => b.onclick = () => { editing = null; adding = false; drawAnswers(); });
  aRoot.querySelectorAll('[data-id] [data-act]').forEach(b => b.onclick = async () => {
    const a = item('answers', b.closest('[data-id]').dataset.id); if (!a) return;
    if (b.dataset.act === 'say') speak(a.text);
    if (b.dataset.act === 'edit') { editing = a.id; adding = false; drawAnswers(); }
    if (b.dataset.act === 'del' && await confirmBox(t('delConfirm', { w: a.q.slice(0, 60) }), t('del'))) { delItem('answers', a.id); drawAnswers(); }
    if (b.dataset.act === 'practice') { practice = { id: a.id, busy: false, result: null, err: null, text: '' }; drawAnswers(); }
  });
}

function editForm(a) {
  return `<form class="card stack aform" data-id="${esc(a.id)}">
    <input type="text" name="q" id="fq" value="${esc(a.q)}" placeholder="${esc(t('questionPh'))}" aria-label="${esc(t('questionPh'))}">
    <textarea name="text" rows="6" placeholder="${esc(t('answerPh'))}" aria-label="${esc(t('answerPh'))}">${esc(a.text)}</textarea>
    <div class="row"><button class="btn accent" type="submit">${esc(t('saveBtn'))}</button><button class="btn ghost" type="button" data-cancel>${esc(t('cancel'))}</button></div>
  </form>`;
}

function drawPractice() {
  const a = item('answers', practice.id);
  if (!a) { practice = null; return drawAnswers(); }
  const r = practice.result;
  aRoot.innerHTML = `<section class="band"><div class="page">
    <div class="row" style="justify-content:space-between"><h1>${esc(t('practiceTitle'))}</h1><button class="btn ghost" id="back">${esc(t('answersTitle'))}</button></div>
    <div class="card stack"><p class="q">${esc(a.q)}</p>${hasVoice() ? `<div class="row"><button class="btn ghost" id="sayq">▶ ${esc(t('listen'))}</button></div>` : ''}</div>
    ${practice.text ? `<div class="card stack"><p class="small muted">${esc(t('yourAnswerNow'))}</p><p>${esc(practice.text)}</p></div>` : ''}
    ${practice.busy ? `<p class="thinking">${esc(t('thinking'))}</p>` : ''}
    ${practice.err ? `<div class="note">${esc(errText(practice.err))}</div>` : ''}
    ${r ? `<div class="card stack"><p><b>${esc(r.verdict || '')}</b></p>
      ${r.missing?.length ? `<div><h3>${esc(t('missingPoints'))}</h3><ul class="cue">${r.missing.map(x => `<li>${esc(x)}</li>`).join('')}</ul></div>` : ''}
      ${r.fixes?.length ? `<div>${r.fixes.map(f => `<p class="small"><span class="del">${esc(f.from)}</span> → <span class="ins">${esc(f.to)}</span></p>`).join('')}</div>` : ''}
      <details><summary>${esc(t('answersTitle'))}</summary><p style="margin-top:8px">${esc(a.text)}</p></details></div>` : ''}
    <div class="dock" id="pdock"></div>
  </div></section>`;
  $('#back', aRoot).onclick = () => { practice = null; pDock?.destroy(); pDock = null; drawAnswers(); };
  $('#sayq', aRoot)?.addEventListener('click', () => speak(a.q));
  pDock?.destroy();
  pDock = createDock($('#pdock', aRoot), { onSend: text => runCompare(a, text) });
  pDock.draw(practice.busy);
}

async function runCompare(a, text) {
  practice.text = text; practice.busy = true; practice.err = null; practice.result = null; drawPractice();
  try { practice.result = await compareAnswer({ q: a.q, saved: a.text, answer: text }); markActive(); }
  catch (e) { practice.err = e?.code || 'failed'; }
  practice.busy = false;
  if (aRoot && practice) drawPractice();
}
