// Claude capabilities: loaded after the first render, each may resolve null.
export const caps = { db: undefined, user: undefined, sample: undefined, tts: undefined, dictation: undefined, desktop: undefined };
const listeners = new Set();
export const onCaps = fn => { listeners.add(fn); return () => listeners.delete(fn); };

export function loadCaps() {
  const use = window.claude?.use;
  for (const name of Object.keys(caps)) {
    const p = use ? Promise.resolve().then(() => use.call(window.claude, name)).catch(() => null) : Promise.resolve(null);
    p.then(v => { caps[name] = v || null; listeners.forEach(fn => { try { fn(name, caps[name]); } catch (e) { console.error(e); } }); });
  }
}

// Wait for one capability (resolves null if missing).
export function capReady(name) {
  if (caps[name] !== undefined) return Promise.resolve(caps[name]);
  return new Promise(res => { const off = onCaps((n, v) => { if (n === name) { off(); res(v); } }); });
}

// Ask Claude for JSON. Throws {code} on failure.
export async function askJSON(prompt, { tier = 'default', signal } = {}) {
  const sample = await capReady('sample');
  if (!sample) throw { code: 'no_sample' };
  const opts = { modelTier: tier, cache: false };
  if (signal) opts.signal = signal;
  try {
    return await sample.json(prompt, opts);
  } catch (e) {
    if (e?.code) throw e;
    throw { code: 'failed', message: String(e?.message || e) };
  }
}
