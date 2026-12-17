// First run: level, goal, microphone check. Fits 1280x800 without scrolling.
import { t } from '../i18n.js';
import { capReady } from '../caps.js';
import { doc, setDoc } from '../store.js';
import { $, $$, esc } from '../ui.js';
import { heroArt } from '../art.js';
import { go } from '../app.js';

const LEVELS = [['A1', 'lvl0'], ['A2', 'lvl1'], ['B1', 'lvl2'], ['B2', 'lvl3']];
const GOALS = [['work', 'goalWork'], ['travel', 'goalTravel'], ['people', 'goalPeople'], ['films', 'goalFilms']];

let st = {};
let dict = null, micTimer = null;

export function render(root) {
  const s = doc('settings');
  st = { level: st.level ?? s.level ?? null, goal: st.goal ?? s.goal ?? 'work', test: st.test ?? false, mic: st.mic ?? s.mic ?? null, heard: st.heard ?? '' };
  root.innerHTML = `
  <section class="ob">
    <div class="ob-art">
      <h1>${esc(t('obTitle'))}</h1>
      ${heroArt()}
      <p>${esc(t('obLead'))}</p>
    </div>
    <div class="ob-form">
      <div>
        <h3>1. ${esc(t('obLevel'))}</h3>
        <div class="ob-grid" id="lv">${LEVELS.map(([v, k]) => `<button type="button" class="chip" data-v="${v}" aria-pressed="false">${esc(t(k))} <small>${v}</small></button>`).join('')}</div>
        <button type="button" class="link" id="testLink">${esc(t('obTestLink'))}</button>
      </div>
      <div>
        <h3>2. ${esc(t('obGoal'))}</h3>
        <div class="ob-grid" id="gl">${GOALS.map(([v, k]) => `<button type="button" class="chip" data-v="${v}" aria-pressed="false">${esc(t(k))}</button>`).join('')}</div>
      </div>
      <div>
        <h3>3. ${esc(t('obMic'))}</h3>
        <div class="ob-mic">
          <button type="button" class="btn accent" id="micBtn">${esc(t('obMicBtn'))}</button>
          <button type="button" class="btn ghost" id="textBtn">${esc(t('obMicText'))}</button>
        </div>
        <p class="small" id="micMsg" role="status" aria-live="polite"></p>
      </div>
      <div class="row">
        <button type="button" class="btn big" id="startBtn">${esc(t('obStart'))}</button>
        <span class="small muted" id="startMsg"></span>
      </div>
    </div>
  </section>`;

  $('#lv', root).addEventListener('click', e => { const b = e.target.closest('[data-v]'); if (b) { st.level = b.dataset.v; st.test = false; sync(root); } });
  $('#gl', root).addEventListener('click', e => { const b = e.target.closest('[data-v]'); if (b) { st.goal = b.dataset.v; sync(root); } });
  $('#testLink', root).addEventListener('click', () => { st.test = true; st.level = null; sync(root); });
  $('#textBtn', root).addEventListener('click', () => { stopMic(); st.mic = 'text'; st.heard = ''; sync(root); });
  $('#micBtn', root).addEventListener('click', () => startMic(root));
  $('#startBtn', root).addEventListener('click', () => finish(root));
  sync(root);
  curRoot = root;
  capReady('dictation').then(d => {
    if (d && d !== dict) {
      d.onPartial?.(({ text }) => { if (text && st.mic === 'listening' && curRoot) { st.heard = text; sync(curRoot); } });
      d.onFinal?.(({ text }) => { if (text && st.mic === 'listening' && curRoot) { st.heard = text.trim(); st.mic = 'ok'; sync(curRoot); stopMic(); } });
    }
    dict = d;
    if (curRoot === root) sync(root);
  });
}
let curRoot = null;

function sync(root) {
  $$('#lv [data-v]', root).forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === st.level)));
  $$('#gl [data-v]', root).forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === st.goal)));
  $('#testLink', root).style.fontWeight = st.test ? '800' : '';
  $('#testLink', root).textContent = (st.test ? '✓ ' : '') + t('obTestLink');
  const msg = $('#micMsg', root);
  if (st.heard) { msg.className = 'small heard'; msg.textContent = t('obMicHeard', { text: st.heard }); }
  else if (st.mic === 'text') { msg.className = 'small muted'; msg.textContent = t('obMicTextOn'); }
  else if (st.mic === 'listening') { msg.className = 'small'; msg.textContent = t('obMicSay'); }
  else if (st.mic === 'denied') { msg.className = 'small muted'; msg.textContent = t('errMicDenied'); }
  else if (dict === null) { msg.className = 'small muted'; msg.textContent = t('errMicWindow'); }
  else msg.textContent = '';
  $('#micBtn', root).classList.toggle('hide', dict === null || st.mic === 'denied');
  $('#startMsg', root).textContent = st.level || st.test ? (st.test ? t('obTestLater') : '') : t('obNeedLevel');
  $('#startBtn', root).disabled = !(st.level || st.test);
}

function startMic(root) {
  if (!dict) return;
  st.heard = ''; st.mic = 'listening'; sync(root);
  let p;
  try { p = dict.start({ language: 'en' }); } catch (e) { p = Promise.reject(e); }
  p.catch(e => { st.mic = e?.code === 'not_granted' ? 'denied' : null; sync(root); });
  clearTimeout(micTimer);
  micTimer = setTimeout(stopMic, 7000);
}
function stopMic() {
  clearTimeout(micTimer);
  if (dict) dict.stop().catch(() => {});
  if (st.mic === 'listening') st.mic = st.heard ? 'ok' : null;
}

function finish() {
  stopMic();
  const level = st.level || doc('settings').level || 'A2';
  setDoc('settings', { onboarded: true, level, levelSource: st.test ? 'default' : 'self', goal: st.goal, mic: st.mic === 'text' ? 'text' : (st.heard ? 'ok' : st.mic || null), time: doc('settings').time || '20', speed: doc('settings').speed || 'normal', newPerDay: doc('settings').newPerDay || 10 });
  go(st.test ? 'test' : 'home');
  st = {};
}

export function leave() { stopMic(); curRoot = null; }
export const keepParams = () => ({});
