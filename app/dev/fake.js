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
      fixes: [{ from: 'go', to: 'went', why: 'Yesterday означає „вчора“, це минулий час, тому go змінюється на went (Past Simple)', topic: 'a2-past' }], serious: true, spoken: [{ lang: 'uk', text: 'Ви сказали' }, { lang: 'en', text: 'I go' }, { lang: 'uk', text: '. Правильно:' }, { lang: 'en', text: 'I went' }, { lang: 'uk', text: ', бо це минуле.' }], natural: null, used: [],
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
  if (p.includes('placement test, 4 for each')) {
    const items = [];
    for (const level of ['A1', 'A2', 'B1', 'B2', 'C1']) {
      items.push({ level, type: 'choice', prompt: `(${level}) She ___ to work every day.`, options: ['go', 'goes', 'going', 'gone'], answer: 1, answers: null, given: null, topic: 'present simple' });
      items.push({ level, type: 'gap', prompt: `(${level}) I have lived here ___ 2019.`, options: null, answer: null, answers: ['since'], given: null, topic: 'for/since' });
      items.push({ level, type: 'transform', prompt: `(${level}) It's a pity I didn't test it. WISH → I ___ it.`, given: 'WISH', options: null, answer: null, answers: ['wish i had tested'], topic: 'wish' });
      items.push({ level, type: 'form', prompt: `(${level}) The release was a big ___.`, given: 'SUCCEED', options: null, answer: null, answers: ['success'], topic: 'word formation' });
    }
    return { items };
  }
  if (p.includes('listening fragments')) return { fragments: [1, 2, 3, 4].map(n => ({ kind: 'dialogue', lines: [{ speaker: 'A', text: `Fragment ${n}: the meeting moved to Friday.` }, { speaker: 'B', text: 'Great, thanks for telling me.' }], questions: [{ q: 'When is the meeting?', options: ['Monday', 'Friday', 'Today', 'Never'], answer: 1 }, { q: 'How does B feel?', options: ['Angry', 'Thankful', 'Sad', 'Bored'], answer: 1 }] })) };
  if (p.includes('reading text')) return { title: 'Sprint update', text: 'Hi team,\nThe release moves to next Tuesday because QA found a bug in payments.\nPlease update your tickets by Friday.', questions: [0, 1, 2, 3].map(i => ({ q: 'Question ' + (i + 1) + '?', options: ['A', 'B', 'C', 'D'], answer: 0 })) };
  if (p.includes('experienced examiner')) return { parts: { grammar: 'B1', listening: 'B1', reading: 'B2', writing: 'B1', speaking: 'B1' }, overall: 'B1',
    strengths: [{ text: 'Добре структуровані відповіді.', example: 'First, I checked the logs' }], improve: [{ text: 'Плутаєте Past Simple і Present Perfect.', example: 'I have finished it yesterday', better: 'I finished it yesterday' }] };
  if (p.includes('running a realistic job interview')) {
    const n = Number((p.match(/Main questions asked so far: (\d+)/) || [])[1] || 0);
    if (p.includes('All main questions are done')) return { say: 'Thank you for your time. We will get back to you soon.', kind: 'end' };
    return { say: n ? `Good. Question ${n + 1}: tell me about a hard bug you fixed.` : 'Hi, nice to meet you. Tell me about yourself.', kind: 'question' };
  }
  if (p.includes('Evaluate a candidate')) return { answers: [{ q: 'Tell me about yourself.', a: 'I am developer five years', language: 'Пропущено дієслово am/have been.', content: 'Бракує конкретики: проєкти, результат.', stronger: 'I have been a developer for five years, mostly building web apps with Python.' }], tips: ['Додавайте цифри.', 'Використовуйте STAR.', 'Закінчуйте результатом.'], useful: [{ en: 'I was responsible for', tr: 'я відповідав за', example: 'I was responsible for the API.' }] };
  if (p.includes('tense exercises')) return { items: [
    { type: 'choice', prompt: 'Yesterday we ___ the release.', options: ['ship', 'shipped', 'have shipped'], answer: 1, when: 'past', tense: 'Past Simple', explain: 'yesterday — минуле.', topic: 'a2-past' },
    { type: 'gap', prompt: 'She ___ (work) on the API right now.', answers: ['is working', "'s working"], when: 'present', tense: 'Present Continuous', explain: 'right now — процес зараз.', topic: 'a2-pres' },
    { type: 'name', prompt: 'I will call the client tomorrow.', options: ['Past Simple', 'Future Simple', 'Present Perfect'], answer: 1, when: 'future', tense: 'Future Simple', explain: 'will + V.', topic: 'a2-fut' },
    { type: 'transform', prompt: null, source: 'We fix bugs every day.', target: 'у минулий час', answers: ['we fixed bugs every day'], when: 'past', tense: 'Past Simple', explain: 'fix → fixed.', topic: 'a2-past' } ] };
  if (p.includes('sentence-building tasks')) return { items: [
    { type: 'order', en: 'I have already fixed the bug.', answers: ['i have already fixed the bug'], hint: 'Я вже виправив баг.', explain: 'already між have і V3.', topic: 'a2-pp' },
    { type: 'translate', uk: 'Ми випустили реліз учора.', answers: ['we released the release yesterday', 'we shipped the release yesterday'], explain: 'yesterday → Past Simple.', topic: 'a2-past' },
    { type: 'transform', source: 'The team tests the code.', target: 'у пасив', answers: ['the code is tested by the team'], explain: 'be + V3.', topic: 'b1-pass' } ] };
  if (p.includes('strict but fair English teacher')) return /shipped|released/i.test(p.split('learner wrote or said')[1] || '') ? { ok: true, corrected: 'We shipped the release yesterday.', fixes: [], comment: 'Чудово!' } : { ok: false, corrected: 'We released it yesterday.', fixes: [{ from: 'release', to: 'released', why: 'минулий час' }], comment: 'Потрібен минулий час.' };
  if (p.includes('Teach the grammar topic')) return { title: 'Минулий простий час (Past Simple)', idea: 'Past Simple — про завершені дії в минулому з конкретним часом.', use: ['завершена дія в минулому', 'послідовність подій'], forms: [{ label: '+', en: 'I worked / I went' }, { label: '−', en: "I didn't work" }, { label: '?', en: 'Did you work?' }], signals: ['yesterday', 'ago', 'last week'], examples: [{ en: 'I fixed the bug yesterday.', tr: 'Я виправив баг учора.' }, { en: 'We met the client last week.', tr: 'Ми зустрілися з клієнтом минулого тижня.' }], pitfall: { wrong: 'I go yesterday', right: 'I went yesterday', why: 'yesterday — минуле' }, spoken: [{ lang: 'uk', text: 'Past Simple — це минуле.' }, { lang: 'en', text: 'I went' }],
    exercises: [0, 1, 2, 3].map(i => ({ type: 'choice', prompt: `Yesterday I ___ the release (${i}).`, options: ['deploy', 'deployed', 'deploying'], answer: 1, explain: 'Минулий час: -ed.' })).concat([0, 1, 2, 3].map(i => ({ type: 'gap', prompt: `Last week we ___ (meet) the client (${i}).`, answers: ['met'], explain: 'meet – met.' }))),
    speaking: [{ task: 'Розкажіть, що ви робили вчора на роботі.', sample: 'Yesterday I fixed two bugs.' }, { task: 'Що ви робили минулих вихідних?', sample: 'I went to the mountains.' }] };
  if (p.includes('practises the grammar topic')) return /\b(went|fixed|met|worked)\b/i.test(p.split('learner said')[1] || '') ? { ok: true, corrected: null, comment: 'Чудово, Past Simple ужито правильно!' } : { ok: false, corrected: 'Yesterday I worked on the API.', comment: 'Потрібен минулий час.' };
  if (p.includes('ONE emoji')) { const items = (p.match(/Items: (.*)\n/) || [])[1]?.split(' | ') || []; const em = ['🚀','📅','🤝','💡','🧠','☕','📊','🛠️']; return { items: items.map((en, i) => ({ en, emoji: em[i % em.length] })) }; }
  if (p.includes('practising a pattern')) return /\bwent\b|\bsaw\b|\bmet\b/i.test(p.split('OWN new sentence')[1] || '') ? { ok: true, corrected: null, comment: 'Чудово, минулий час ужито правильно!' } : { ok: false, corrected: 'I went to the office yesterday.', comment: 'Тут потрібен минулий час.' };
  if (p.includes('saved best answer')) return { verdict: 'Непогано, але пропущено результат.', missing: ['п\'ять років досвіду'], fixes: [{ from: 'I am developer', to: 'I am a developer' }] };
  if (p.includes('role-play card')) return { title: ['Ремонт ноутбука', 'Laptop repair'], who: { name: 'Sam', role: 'repair shop technician' }, look: 'ben', goal: 'Explain a laptop problem', stages: ['greeting', 'describe the problem', 'price and time', 'agree'], words: ['screen', 'warranty'], it: false };
  return {};
}

// tts
let ttsListeners = [];
const tts = {
  async speak(text) { window.__spoken = (window.__spoken || []).concat([Array.isArray(text) ? text.map(l => `[${l.language}] ${l.text}`).join(' ') : String(text)]); ttsListeners.forEach(f => f({ state: 'speaking' })); await wait(Math.min(1500, 20 * JSON.stringify(text).length)); ttsListeners.forEach(f => f({ state: 'idle', reason: 'completed' })); },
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
