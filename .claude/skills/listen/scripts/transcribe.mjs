// Turns speech in an audio or video file into text through ElevenLabs Scribe, so an agent can "hear" it.
//   node transcribe.mjs <файл> [--lang eng] [--limit -0.5]
// Prints the text, then the words the recognizer was unsure about (with time), and saves next to the file:
//   <файл>.txt   plain text
//   <файл>.json  full answer: every word with start/end seconds and logprob (how sure the recognizer was)
// Key: ELEVENLABS_API_KEY from the environment, or from a .env file in the current folder, its parents, or this skill's folder.
import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const fail = msg => { console.error(msg); process.exit(1); };

const args = process.argv.slice(2);
const opt = (name, def) => { const i = args.indexOf(name); if (i < 0) return def; const v = args[i + 1]; args.splice(i, 2); return v; };
const lang = opt('--lang', '');                 // eng, ukr… порожньо = визначити саму мову
const limit = parseFloat(opt('--limit', '-0.5')); // нижче цього logprob слово вважається сумнівним
const src = args[0];
if (!src) fail('node transcribe.mjs <файл> [--lang eng] [--limit -0.5]');
if (!fs.existsSync(src)) fail(`Немає файла: ${src}`);

function envFrom(file) {
  try {
    const m = fs.readFileSync(file, 'utf8').match(/^[ \t]*ELEVENLABS_API_KEY[ \t]*=[ \t]*(.*?)[ \t]*$/m);
    return m ? m[1].replace(/^["']|["']$/g, '') : '';
  } catch { return ''; }
}
function findKey() {
  if (process.env.ELEVENLABS_API_KEY) return process.env.ELEVENLABS_API_KEY;
  for (let d = process.cwd(); ; d = path.dirname(d)) {
    const k = envFrom(path.join(d, '.env')); if (k) return k;
    if (path.dirname(d) === d) break;
  }
  return envFrom(path.join(HERE, '..', '.env'));
}
const key = findKey();
if (!key) fail('Немає ключа ElevenLabs. Створи його на elevenlabs.io → Developers → API Keys з доступом Speech to Text і впиши в .env рядок ELEVENLABS_API_KEY=ключ. Не вставляй ключ у чат.');

const size = fs.statSync(src).size;
if (size > 1024 ** 3) fail('Файл більший за 1 ГБ. Обріж його або витягни лише звук.');

const form = new FormData();
form.append('model_id', process.env.ELEVENLABS_STT_MODEL || 'scribe_v1');
form.append('timestamps_granularity', 'word');
form.append('tag_audio_events', 'false');
if (lang) form.append('language_code', lang);
form.append('file', new Blob([fs.readFileSync(src)]), path.basename(src));

const r = await fetch(`${process.env.ELEVENLABS_BASE || 'https://api.elevenlabs.io'}/v1/speech-to-text`, {
  method: 'POST', headers: { 'xi-api-key': key }, body: form,
});
if (!r.ok) {
  const body = await r.text();
  if (/missing_permissions|speech_to_text/.test(body)) fail('Ключ працює, але в ньому вимкнено Speech to Text. На elevenlabs.io → Developers → API Keys увімкни цей доступ.');
  if (r.status === 401) fail('Ключ ElevenLabs не підійшов: перевір рядок ELEVENLABS_API_KEY у .env.');
  if (/quota|credits/i.test(body)) fail('На рахунку ElevenLabs скінчились кредити. Поповнює людина сама.');
  fail(`ElevenLabs не розшифрував файл (${r.status}): ${body.slice(0, 200)}`);
}
const j = await r.json();
fs.writeFileSync(`${src}.json`, JSON.stringify(j, null, 2));
fs.writeFileSync(`${src}.txt`, (j.text || '') + '\n');

const t = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const words = (j.words || []).filter(w => w.type === 'word' && /[\p{L}\p{N}]/u.test(w.text));
const unsure = words.filter(w => typeof w.logprob === 'number' && w.logprob < limit);

console.log(`Мова: ${j.language_code || '?'}`);
console.log(j.text ? `\n${j.text}\n` : '\n(мови не знайдено: можливо, лише музика або тиша)\n');
if (unsure.length) {
  console.log(`Сумнівні слова (${unsure.length} з ${words.length}), розпізнавач не був певен:`);
  for (const w of unsure) console.log(`  ${t(w.start)}  ${w.text.trim()}  (${w.logprob.toFixed(2)})`);
} else if (words.length) console.log('Сумнівних слів немає.');
console.log(`\nЗбережено: ${src}.txt і ${src}.json`);
