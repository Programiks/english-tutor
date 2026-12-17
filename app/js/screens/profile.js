// Profile: role, stack, experience, projects, about me; settings; reset.
import { t } from '../i18n.js';
import { doc, setDoc, resetAll } from '../store.js';
import { $, esc, toast, confirmBox, debounce } from '../ui.js';
import { LEVELS } from '../data.js';
import { capReady } from '../caps.js';
import { go } from '../app.js';

export function render(root) {
  const p = doc('profile'), s = doc('settings');
  const projects = p.projects || ['', '', ''];
  root.innerHTML = `
  <section class="band"><div class="page">
    <h1>${esc(t('profileTitle'))}</h1>
    <div class="card stack" id="pf">
      <label class="f">${esc(t('role'))}<input type="text" id="pRole" value="${esc(p.role || t('roleDefault'))}"></label>
      <div class="form2">
        <label class="f">${esc(t('stack'))}<input type="text" id="pStack" value="${esc(p.stack || '')}" placeholder="TypeScript, React, Node.js, Cursor, Claude Code"></label>
        <label class="f">${esc(t('years'))}<input type="number" id="pYears" min="0" max="50" value="${esc(p.years ?? '')}"></label>
      </div>
      <div class="stack" style="gap:10px"><b>${esc(t('projects'))}</b>
        ${[0, 1, 2].map(i => `<textarea id="pProj${i}" rows="2" aria-label="${esc(t('project', { n: i + 1 }))}" placeholder="${esc(t('project', { n: i + 1 }))}">${esc(projects[i] || '')}</textarea>`).join('')}
      </div>
      <label class="f">${esc(t('about'))}<textarea id="pAbout" rows="5" placeholder="${esc(t('aboutPh'))}">${esc(p.about || '')}</textarea></label>
    </div>
    <div class="card stack">
      <div class="form2">
        <label class="f">${esc(t('uiLang'))}<select id="sLang"><option value="uk">Українська</option><option value="en">English</option></select></label>
        <label class="f">${esc(t('level'))}<select id="sLevel">${LEVELS.map(l => `<option>${l}</option>`).join('')}</select></label>
        <label class="f">${esc(t('speed'))}<select id="sSpeed"><option value="normal">${esc(t('speedNormal'))}</option><option value="slow">${esc(t('speedSlow'))}</option></select></label>
        <label class="f">${esc(t('fixMode'))}<select id="sFix"><option value="ask">${esc(t('fixAsk'))}</option><option value="now">${esc(t('fixNowMode'))}</option><option value="end">${esc(t('fixEndMode'))}</option></select></label>
        <label class="f">${esc(t('newPerDay'))}<input type="number" id="sNew" min="1" max="50" value="${esc(s.newPerDay || 10)}"></label>
      </div>
    </div>
    <div class="row">
      <button type="button" class="btn ghost" id="install" hidden></button>
      <button type="button" class="link" data-go="about">${esc(t('navAbout'))}</button>
      <span style="flex:1"></span>
      <button type="button" class="btn ghost" id="reset" style="color:var(--err)">${esc(t('resetProgress'))}</button>
    </div>
  </div></section>`;

  $('#sLang', root).value = s.lang || 'uk';
  $('#sLevel', root).value = s.level || 'A2';
  $('#sSpeed', root).value = s.speed || 'normal';
  $('#sFix', root).value = s.fixMode || 'ask';

  const save = debounce(() => {
    setDoc('profile', {
      role: $('#pRole', root).value.trim(), stack: $('#pStack', root).value.trim(),
      years: $('#pYears', root).value === '' ? null : Number($('#pYears', root).value),
      projects: [0, 1, 2].map(i => $('#pProj' + i, root).value.trim()), about: $('#pAbout', root).value.trim(),
    });
    toast(t('saved'));
  }, 700);
  $('#pf', root).addEventListener('input', save);
  $('#sLang', root).addEventListener('change', e => document.getElementById(e.target.value === 'en' ? 'langEn' : 'langUk').click());
  $('#sLevel', root).addEventListener('change', e => { setDoc('settings', { level: e.target.value, levelSource: 'self' }); toast(t('saved')); });
  $('#sSpeed', root).addEventListener('change', e => { setDoc('settings', { speed: e.target.value }); toast(t('saved')); });
  $('#sFix', root).addEventListener('change', e => { setDoc('settings', { fixMode: e.target.value }); toast(t('saved')); });
  $('#sNew', root).addEventListener('change', e => { const n = Math.min(50, Math.max(1, Number(e.target.value) || 10)); e.target.value = n; setDoc('settings', { newPerDay: n }); toast(t('saved')); });
  $('#reset', root).addEventListener('click', async () => {
    if (await confirmBox(t('resetConfirm'), t('resetYes'))) { await resetAll(); go('start'); }
  });
  root.addEventListener('click', e => { const b = e.target.closest('[data-go]'); if (b) go(b.dataset.go); });
  installButton($('#install', root));
}

// Install-as-app button where the Claude desktop app offers it.
export async function installButton(btn) {
  const desk = await capReady('desktop');
  if (!desk || desk.app || !desk.install || !btn.isConnected) return;
  const st = await desk.install.state().catch(() => 'unavailable');
  if (st === 'unavailable' || (st === 'installed' && !desk.install.open)) return;
  btn.hidden = false;
  btn.textContent = st === 'installed' ? t('openApp') : t('install');
  btn.onclick = () => desk.install[st === 'installed' ? 'open' : 'request']().catch(() => {});
}
