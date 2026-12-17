// Small DOM helpers shared by screens.
import { t } from './i18n.js';

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
export const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// Local calendar date as YYYY-MM-DD (never UTC).
export function today(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
export function addDays(day, n) {
  const [y, m, d] = day.split('-').map(Number);
  return today(new Date(y, m - 1, d + n));
}
export function daysBetween(a, b) {
  const p = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
  return Math.round((p(b) - p(a)) / 86400000);
}

let toastTimer;
export function toast(msg) {
  let el = $('#toast');
  if (!el) { el = document.createElement('div'); el.id = 'toast'; el.className = 'toast'; el.setAttribute('role', 'status'); document.body.append(el); }
  el.textContent = msg; el.classList.remove('hide');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.add('hide'), 2600);
}

// In-page confirm dialog (window.confirm does not work in artifacts).
export function confirmBox(text, yes, no = t('cancel')) {
  return new Promise(res => {
    const d = document.createElement('div');
    d.className = 'dialog';
    d.innerHTML = `<div class="card" role="dialog" aria-modal="true"><p></p><div class="row"><button class="btn accent" data-a="1"></button><button class="btn ghost" data-a="0"></button></div></div>`;
    d.querySelector('p').textContent = text;
    d.querySelector('[data-a="1"]').textContent = yes;
    d.querySelector('[data-a="0"]').textContent = no;
    d.addEventListener('click', e => {
      const b = e.target.closest('[data-a]');
      if (b || e.target === d) { d.remove(); res(b?.dataset.a === '1'); }
    });
    document.body.append(d);
    d.querySelector('[data-a="0"]').focus();
  });
}

// Debounce for autosaving fields.
export function debounce(fn, ms = 500) { let h; return (...a) => { clearTimeout(h); h = setTimeout(() => fn(...a), ms); }; }
