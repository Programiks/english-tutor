// Bottom panel with the mic and a text field (mock interview, answer practice).
import { t } from './i18n.js';
import { esc } from './ui.js';
import { hasMic, micReady, startMic, stopMic, isSpeaking, stopSpeak, onSpeak } from './voice.js';

const MIC_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3" fill="currentColor"/><path d="M6 11a6 6 0 0 0 12 0M12 17v4M9 21h6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';

// Returns { draw(busy), destroy() }. onSend(text) is called with the phrase.
export function createDock(box, { onSend, keepText = false }) {
  let mode = 'idle', note = '', denied = false, busy = false, alive = true;
  const off = onSpeak(() => alive && draw(busy));
  micReady().then(d => { if (!d) note = t('errMicWindow'); if (alive) draw(busy); });

  function draw(b = busy) {
    busy = b;
    if (!alive || !box.isConnected) return;
    const draft = box.querySelector('input')?.value ?? '';
    const mic = hasMic() && !denied, listening = mode === 'listening';
    box.innerHTML = `
      <div class="microw">
        ${mic ? `<button type="button" class="mic${listening ? ' on' : ''}" data-mic aria-label="${esc(listening ? t('micListening') : t('micIdle'))}"${busy ? ' disabled' : ''}>${MIC_SVG}<span class="waves" aria-hidden="true"><i></i><i></i><i></i></span></button>
          <span class="miclabel">${esc(listening ? t('micListening') : t('micIdle'))}</span>` : ''}
        ${isSpeaking() ? `<button type="button" class="btn ghost stopbtn" data-stop>■ ${esc(t('stop'))}</button>` : ''}
        ${note ? `<p class="small muted micnote">${esc(note)}</p>` : ''}
      </div>
      <form class="sayrow"><input type="text" autocomplete="off" placeholder="${esc(t('typeHere'))}" aria-label="${esc(t('typeHere'))}">
        <button type="submit" class="btn accent"${busy ? ' disabled' : ''}>${esc(t('send'))}</button></form>`;
    const input = box.querySelector('input');
    input.value = draft;
    box.querySelector('form').onsubmit = e => {
      e.preventDefault();
      if (busy || mode !== 'idle') return;
      const v = input.value.trim(); if (!v) return;
      if (!keepText) input.value = '';
      onSend(v);
    };
    box.querySelector('[data-stop]')?.addEventListener('click', () => stopSpeak());
    box.querySelector('[data-mic]')?.addEventListener('click', onMic);
  }

  function onMic() {
    if (busy) return;
    const input = () => box.querySelector('input');
    if (mode === 'listening') {
      mode = 'sending'; draw();
      stopMic().then(text => {
        mode = 'idle';
        const said = (text || input()?.value || '').trim();
        if (input()) input().value = '';
        if (!said) { note = t('errNotHeard'); draw(); return; }
        note = ''; draw(); onSend(said);
      });
      return;
    }
    note = ''; mode = 'listening';
    const p = startMic({
      onText: txt => { const el = input(); if (el) el.value = txt; },
      onState: s => { if (s === 'idle' && mode === 'listening') { mode = 'idle'; draw(); } },
    });
    draw();
    p.catch(e => { mode = 'idle'; if (e?.code === 'not_granted') { denied = true; note = t('errMicDenied'); } draw(); });
  }

  return { draw, destroy() { alive = false; off(); if (mode === 'listening') stopMic(); } };
}
