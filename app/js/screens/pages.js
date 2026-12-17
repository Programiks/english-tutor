// Smaller screens: progress, mistakes, about, and a placeholder for sections still to come.
import { t, pick, getLang } from '../i18n.js';
import { doc, setDoc, list } from '../store.js';
import { $, esc, today, addDays } from '../ui.js';
import { CANDO, LADDER, ladderTopic } from '../data.js';
import { learnedCount } from '../srs.js';
import { go } from '../app.js';
import { installButton } from './profile.js';

const onGo = root => root.addEventListener('click', e => { const b = e.target.closest('[data-go]'); if (b) go(b.dataset.go); });

export const progress = {
  render(root) {
    const s = doc('settings'), lv = s.level || 'A2';
    const ticked = doc('stats').cando?.[lv] || [];
    const can = CANDO[lv] || [];
    const tests = list('tests').filter(x => x.done).sort((a, b) => b.date.localeCompare(a.date));
    const mistakes = list('mistakes');
    // Words learned per week, last 8 weeks.
    const weeks = [];
    for (let i = 7; i >= 0; i--) {
      const end = addDays(today(), -i * 7), start = addDays(end, -6);
      weeks.push({ end, n: list('words').filter(w => w.learnedOn && w.learnedOn >= start && w.learnedOn <= end).length });
    }
    const max = Math.max(1, ...weeks.map(w => w.n));
    const allTicked = can.length && can.every((_, i) => ticked.includes(i));
    root.innerHTML = `
    <section class="band"><div class="page">
      <h1>${esc(t('progressTitle'))}</h1>
      <div class="card stack">
        <h2>${esc(t('canDo'))} · ${esc(lv)}</h2>
        <div class="list">${can.map((c, i) => `<div class="row" style="flex-wrap:nowrap;align-items:flex-start"><span aria-hidden="true" style="flex:none;width:26px;height:26px;border-radius:50%;display:grid;place-items:center;font-weight:800;background:${ticked.includes(i) ? 'var(--ok-bg);color:var(--ok)' : 'var(--panel);color:var(--muted)'}">${ticked.includes(i) ? '✓' : ''}</span><span>${esc(pick(c))}</span></div>`).join('')}</div>
        ${allTicked ? `<div class="note"><b>${esc(t('canDoAll'))}</b><button class="link" data-go="test">${esc(t('testLink'))}</button></div>` : ''}
      </div>
      <div class="card stack">
        <h2>${esc(t('ladderTitle'))} · ${esc(lv)}</h2>
        <div class="list">${(LADDER[lv] || []).map(([id, title]) => { const m = mistakes.filter(x => x.topic === id).reduce((a, x) => a + (x.count || 0), 0); return `<div class="row" style="justify-content:space-between;flex-wrap:nowrap"><span>${esc(title)}</span><span class="small ${m ? '' : 'muted'}" style="flex:none">${m ? '✗ ' + m : '—'}</span></div>`; }).join('')}</div>
      </div>
      <div class="card stack">
        <h2>${esc(t('weekWords'))}</h2>
        <p class="muted">${esc(t('statLearned'))}: <b>${learnedCount()}</b></p>
        <div style="display:grid;grid-template-columns:repeat(8,minmax(0,1fr));gap:6px;align-items:end;height:120px">
          ${weeks.map(w => `<div style="display:grid;gap:4px;align-content:end;height:100%;text-align:center"><span class="small">${w.n || ''}</span><div style="height:${Math.max(4, (w.n / max) * 80)}px;border-radius:6px;background:${w.n ? 'var(--deep)' : 'var(--line)'}"></div><span class="small muted">${esc(w.end.slice(8))}.${esc(w.end.slice(5, 7))}</span></div>`).join('')}
        </div>
      </div>
      <div class="card stack">
        <h2>${esc(t('testsHistory'))}</h2>
        ${tests.length ? `<div class="list">${tests.map(x => `<div class="row" style="justify-content:space-between"><span>${esc(x.date)}</span><b>${esc(x.overall || '')}${x.ielts ? ' · IELTS ≈ ' + esc(x.ielts) : ''}</b></div>`).join('')}</div>` : `<button class="btn" data-go="test">${esc(t('testLink'))}</button>`}
      </div>
    </div></section>`;
    onGo(root);
  },
};

export const mistakes = {
  render(root) {
    const items = list('mistakes').sort((a, b) => (b.count || 0) - (a.count || 0));
    root.innerHTML = `
    <section class="band"><div class="page">
      <h1>${esc(t('mistakesTitle'))}</h1>
      ${items.length ? `<div class="list">${items.map(m => {
        const tp = ladderTopic(m.topic);
        return `<div class="card stack" style="gap:8px">
          <div class="row" style="justify-content:space-between"><span class="small muted">${tp ? esc(t('topicLabel', { level: tp.level, title: tp.title })) : ''}</span><b class="small">${esc(t('timesLabel'))}: ${esc(m.count || 1)}</b></div>
          <p><s style="color:var(--err)">${esc(m.wrong)}</s> → <b style="color:var(--ok)">${esc(m.right)}</b></p>
          <p class="small">${esc(m.rule?.[getLang()] || m.rule?.uk || m.rule || '')}</p>
        </div>`;
      }).join('')}</div>` : `<div class="empty">${esc(t('noMistakesYet'))}</div>`}
    </div></section>`;
  },
};

export const about = {
  render(root) {
    root.innerHTML = `
    <section class="band"><div class="page">
      <h1>${esc(t('aboutTitle'))}</h1>
      <div class="card stack">
        <p>${esc(t('aboutText'))}</p>
        <p class="small"><a href="https://www.newgeneralservicelist.com" target="_blank" rel="noopener">newgeneralservicelist.com</a> · <a href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noopener">CC BY-SA 4.0</a> · <a href="https://www.coe.int/en/web/common-european-framework-reference-languages" target="_blank" rel="noopener">CEFR</a> · <a href="https://www.englishprofile.org" target="_blank" rel="noopener">English Profile</a></p>
        <div class="row"><button type="button" class="btn ghost" id="install" hidden></button></div>
      </div>
    </div></section>`;
    installButton($('#install', root));
  },
};

export const soon = {
  render(root) {
    root.innerHTML = `<section class="band"><div class="page"><div class="empty">${esc(t('soon'))}</div><button class="btn" data-go="home">${esc(t('toHome'))}</button></div></section>`;
    onGo(root);
  },
};
