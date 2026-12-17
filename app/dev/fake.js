// Local test double for window.claude (only loaded on localhost with ?fake). Never published.
const wait = ms => new Promise(r => setTimeout(r, ms));
let turn = 0;

const sample = async (input) => ({ text: JSON.stringify(await answer(String(input))), truncated: false });
sample.json = async (input) => { await wait(400); return answer(String(input)); };
sample.limits = async () => ({ images: false, webSearch: false });

function answer(p) {
  if (p.includes('"reply"')) {
    turn++;
    const lines = ['Hi, I\'m Emma from the HR team. Thanks for joining! Could you tell me a bit about yourself?',
      'That sounds interesting. Why are you looking for a new role right now?',
      'Great. What are your expectations about the format: remote or hybrid?',
      'Thanks! Do you have any questions about our company?'];
    return { reply: lines[Math.min(turn - 1, 3)], stage: Math.min(turn - 1, 3), done: turn >= 4, goal: 'Розповісти про себе, мотивацію та очікування' };
  }
  if (p.includes('expert English teacher')) {
    const said = (p.match(/The learner said[^"]*"([^"]*)"/) || [])[1] || '';
    if (/yesterday i go/i.test(said)) return { ok: false, praise: null, native: false, english: null, original: said, corrected: said.replace(/go/i, 'went'),
      fixes: [{ from: 'go', to: 'went', why: 'Yesterday означає „вчора“, це минулий час, тому go змінюється на went (Past Simple)', topic: 'a2-past' }], natural: null, used: [],
      interviewer: { verdict: 'По суті, але бракує конкретики: додайте результат або цифру.', stronger: 'Yesterday I went to a meetup and presented our AI code-review tool.' } };
    if (/привіт|я /i.test(said)) return { ok: false, native: true, english: 'Hi, I am a developer.', original: said, corrected: 'Hi, I am a developer.', fixes: [], used: [], interviewer: null };
    return { ok: true, praise: 'Чудово, природно звучить!', native: false, original: said, corrected: said, fixes: [], natural: 'I\'ve been working as a developer for five years.', used: [], interviewer: null };
  }
  if (p.includes('Summarise')) return { main: { wrong: 'Yesterday I go', right: 'Yesterday I went', rule: 'Для подій у минулому з yesterday вживаємо Past Simple.' },
    useful: [{ en: 'I\'m looking for a new challenge', tr: 'Я шукаю новий виклик', example: 'I\'m looking for a new challenge in a product team.' }, { en: 'remote-first', tr: 'віддалена робота як основна', example: 'We are a remote-first company.' }, { en: 'notice period', tr: 'період попередження про звільнення', example: 'My notice period is two weeks.' }],
    support: 'Ви впевнено відповідали на питання HR — так тримати!', cando: [0, 2] };
  if (p.includes('Translate into')) return { tr: 'Привіт, я Емма з HR-команди. Дякую, що приєдналися! Розкажіть трохи про себе?' };
  if (p.includes('needs ideas')) return { hints: [{ en: 'I\'m a developer with five years of experience.', tr: 'Я розробник з п\'ятирічним досвідом.' }, { en: 'I work with React and AI tools.', tr: 'Я працюю з React та AI-інструментами.' }] };
  if (p.includes('dictionary form')) return { en: (p.match(/phrase "([^"]+)"/) || [])[1] || 'word', tr: 'приєднатися', example: 'Thanks for joining the call.' };
  if (p.includes('vocabulary set')) return { words: Array.from({ length: 20 }, (_, i) => ({ en: 'term ' + (i + 1), tr: 'термін ' + (i + 1), example: 'We discussed term ' + (i + 1) + ' at the stand-up.' })) };
  if (p.includes('most common meaning')) { const items = (p.match(/Items: (.*)\n/) || [])[1]?.split(' | ') || []; return { words: items.map(en => ({ en, tr: 'переклад: ' + en, example: 'Example with ' + en + '.' })) }; }
  if (p.includes('wrote a sentence')) return /\bwent\b|\bhave\b/i.test(p) ? { ok: true, corrected: '', comment: 'Чудово, слово вжито правильно!' } : { ok: false, corrected: 'I have joined the team.', comment: 'Потрібен допоміжний дієслово have.' };
  if (p.includes('role-play card')) return { title: ['Ремонт ноутбука', 'Laptop repair'], who: { name: 'Sam', role: 'repair shop technician' }, look: 'ben', goal: 'Explain a laptop problem', stages: ['greeting', 'describe the problem', 'price and time', 'agree'], words: ['screen', 'warranty'], it: false };
  return {};
}

// tts
let ttsListeners = [];
const tts = {
  async speak(text) { ttsListeners.forEach(f => f({ state: 'speaking' })); await wait(Math.min(3000, 40 * String(text).length)); ttsListeners.forEach(f => f({ state: 'idle', reason: 'completed' })); },
  stop() { ttsListeners.forEach(f => f({ state: 'idle', reason: 'viewer_stopped' })); },
  onState(f) { ttsListeners.push(f); },
};

// dictation
let dp = [], df = [], ds = [], timer;
const dictation = {
  async start() {
    ds.forEach(f => f({ state: 'listening' }));
    const words = (window.__fakeSay || 'Yesterday I go to the meetup').split(' ');
    let i = 0;
    timer = setInterval(() => { i++; dp.forEach(f => f({ text: words.slice(0, i).join(' ') })); if (i >= words.length) { clearInterval(timer); df.forEach(f => f({ text: words.join(' ') })); } }, 150);
  },
  async stop() { clearInterval(timer); await wait(100); ds.forEach(f => f({ state: 'idle', reason: 'stopped' })); },
  onPartial(f) { dp.push(f); }, onFinal(f) { df.push(f); }, onState(f) { ds.push(f); },
};

const caps = { sample, tts, dictation, db: null, user: null, desktop: null };
window.claude = { use: async name => { await wait(50); return caps[name] ?? null; } };
