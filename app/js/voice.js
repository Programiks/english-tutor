// Tutor voice (tts) and the learner's microphone (dictation), shared by all screens.
import { caps, capReady, onCaps } from './caps.js';
import { doc } from './store.js';

const FEMALE = new Set(['emma', 'olivia', 'lily', 'sophie', 'chloe', 'tutor']);
const voiceFor = look => (look ? (FEMALE.has(look) ? 'airy' : 'rounded') : undefined);

// ---- voice ----
let ttsState = 'idle';
const ttsSubs = new Set();
export const onSpeak = fn => { ttsSubs.add(fn); return () => ttsSubs.delete(fn); };
let ttsHooked = false;
function hookTts(t) {
  if (!t || ttsHooked) return;
  ttsHooked = true;
  t.onState?.(({ state }) => { ttsState = state; ttsSubs.forEach(f => f(state)); });
}
onCaps((n, v) => { if (n === 'tts') hookTts(v); });

export const hasVoice = () => !!caps.tts;
export const isSpeaking = () => ttsState === 'speaking';

export async function speak(text, { look, slow } = {}) {
  const t = caps.tts;
  if (!t || !text) return false;
  hookTts(t);
  const rate = (slow ?? doc('settings').speed === 'slow') ? 0.8 : 1;
  const opts = { language: 'en', rate };
  const v = voiceFor(look);
  if (v) opts.voice = v;
  try { await t.speak(String(text).slice(0, 2000), opts); return true; }
  catch (e) { return e?.code || false; }
}
// One voice, mixed languages: parts [{lang:'uk'|'en', text}] read as one reading (explanations of mistakes).
export async function speakParts(parts, { look } = {}) {
  const t = caps.tts;
  const lines = (parts || []).filter(p => p && String(p.text || '').trim());
  if (!t || !lines.length) return false;
  hookTts(t);
  const v = voiceFor(look) || 'airy';
  try { await t.speak(lines.map(p => ({ text: String(p.text).slice(0, 2000), voice: v, language: p.lang === 'en' ? 'en' : p.lang === 'uk' ? 'uk' : 'en', rate: 1 }))); return true; }
  catch (e) { return e?.code || false; }
}
// Several speakers as one reading (listening test): lines [{speaker:'A'|'B', text}].
export async function speakLines(lines) {
  const t = caps.tts;
  if (!t || !lines?.length) return false;
  hookTts(t);
  const v = { A: 'airy', B: 'rounded' };
  try { await t.speak(lines.map(l => ({ text: String(l.text).slice(0, 2000), voice: v[l.speaker] || 'airy', language: 'en' }))); return true; }
  catch (e) { return e?.code || false; }
}
export function stopSpeak() { try { caps.tts?.stop(); } catch {} }

// ---- microphone ----
let dict = null, hooked = false, active = null; // active = { finals, partial, onText, onState, resolve }
function hookDict(d) {
  if (!d || hooked) return;
  hooked = true; dict = d;
  d.onPartial?.(({ text }) => { if (active) { active.partial = text || ''; active.onText?.(current()); } });
  d.onFinal?.(({ text }) => { if (active && text) { active.finals.push(text.trim()); active.partial = ''; active.onText?.(current()); } });
  d.onState?.(({ state, reason }) => {
    if (!active) return;
    active.state = state;
    active.onState?.(state, reason);
    if (state === 'idle') { const a = active; active = null; a.resolve?.(joinText(a)); }
  });
}
onCaps((n, v) => { if (n === 'dictation') hookDict(v); });
capReady('dictation').then(hookDict);

const joinText = a => [...a.finals, a.partial].filter(Boolean).join(' ').replace(/\s+/g, ' ').trim();
const current = () => (active ? joinText(active) : '');
export const hasMic = () => !!caps.dictation;
export const micReady = () => capReady('dictation');
export const isListening = () => !!active;

// Call straight from a click: nothing may be awaited before dictation.start().
export function startMic({ onText, onState } = {}) {
  const d = caps.dictation;
  if (!d) return Promise.reject({ code: 'no_dictation' });
  hookDict(d);
  if (isSpeaking()) stopSpeak();
  active = { finals: [], partial: '', onText, onState, state: 'starting' };
  let p;
  try { p = d.start({ language: 'en' }); } catch (e) { p = Promise.reject(e); }
  return Promise.resolve(p).catch(e => { const a = active; active = null; a?.onState?.('idle', e?.code || 'error'); throw e; });
}

// Stop and get everything that was said.
export function stopMic() {
  if (!active || !dict) return Promise.resolve('');
  const a = active;
  const done = new Promise(res => { a.resolve = res; });
  dict.stop().catch(() => {});
  // If the state never returns to idle, settle with what we have.
  return Promise.race([done, new Promise(res => setTimeout(() => { if (active === a) active = null; res(joinText(a)); }, 4000))]);
}
