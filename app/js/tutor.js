// Prompts to Claude for lessons. Every call passes the UI language and asks for JSON.
import { askJSON } from './caps.js';
import { getLang, LANG_NAME } from './i18n.js';
import { doc, list } from './store.js';
import { LADDER, LEVELS, CANDO } from './data.js';

const uiLang = () => LANG_NAME[getLang()];
const langRule = () => getLang() === 'uk'
  ? 'Write every explanation, translation and hint in Ukrainian (українська мова). Never use Russian words or Russian spelling.'
  : 'Write every explanation, translation and hint in English.';

export function profileText() {
  const p = doc('profile');
  const parts = [
    `Role: ${p.role || 'Middle developer who codes with AI tools, with Project Manager skills'}`,
    p.stack && `Stack and tools: ${p.stack}`,
    p.years != null && p.years !== '' && `Years of experience: ${p.years}`,
    ...(p.projects || []).filter(Boolean).map((x, i) => `Project ${i + 1}: ${x}`),
    p.about && `About: ${p.about.slice(0, 1500)}`,
  ].filter(Boolean);
  return parts.join('\n');
}

export function frequentMistakes(n = 5) {
  return list('mistakes').sort((a, b) => (b.count || 0) - (a.count || 0)).slice(0, n).map(m => `"${m.wrong}" → "${m.right}" (${m.topic || 'other'})`);
}

const levelOf = () => doc('settings').level || 'A2';
// Grammar of the learner's level and the next one.
function grammarFocus(card) {
  const lv = levelOf();
  const key = lv === 'A1' ? 'A2' : lv === 'C1' ? 'B2' : lv;
  const ids = card.grammar?.[key] || [];
  const all = Object.fromEntries(LEVELS.flatMap(l => LADDER[l]));
  return ids.map(id => all[id]).filter(Boolean);
}
const transcript = msgs => msgs.filter(m => m.text).map(m => `${m.role === 'tutor' ? 'TUTOR' : 'LEARNER'}: ${m.text}`).join('\n');

// One tutor turn. first=true starts the conversation.
export function tutorTurn({ card, msgs, reviewWords, isIt, first }) {
  const lv = levelOf();
  const prompt = `You are role-playing for an English speaking lesson.
Character: ${card.who.name}, ${card.who.role}.
Scenario goal: ${card.goal}.
Stages, in order: ${card.stages.map((s, i) => `${i}) ${s}`).join('; ')}.
${card.variation ? `Twist for this lesson: ${card.variation}.` : ''}
Learner level: ${lv} (CEFR). Use vocabulary and grammar for ${lv}, gently stretching to the next level. Grammar to give chances for: ${grammarFocus(card).join('; ') || 'any'}.
Words the learner is reviewing — weave 2-3 of them naturally into your lines over the conversation and ask questions that invite the learner to use them: ${reviewWords.join(', ') || 'none'}.
Scenario key words: ${card.words.join(', ')}.
${isIt ? `Learner profile (use it for realistic questions, like a real interview for this role):\n${profileText()}` : ''}
${frequentMistakes().length ? `Learner's frequent mistakes — ask questions where they can practise the correct form: ${frequentMistakes().join('; ')}` : ''}
Rules: stay in role as a real person; never discuss the learner's mistakes; each reply is 1-2 short sentences and ALWAYS ends with a question; sound natural and friendly.
${first ? 'Start the conversation now with your first line.' : `Conversation so far:\n${transcript(msgs)}\nWrite your next line.`}
Return JSON only: {"reply": "your line in English", "stage": <index of the stage you are in after this line>, "done": <true only when all stages are covered and you have wrapped up the conversation>${first ? `, "goal": "the lesson goal in one short line in ${uiLang()}"` : ''}}.
${first ? langRule() : ''}`;
  return askJSON(prompt, { tier: 'quick' });
}

// Breakdown of one learner phrase.
export function analyze({ text, card, msgs, reviewWords, isIt }) {
  const lv = levelOf();
  const ladder = LEVELS.map(l => `${l}: ${LADDER[l].map(([id, t]) => `${id}=${t}`).join(', ')}`).join('\n');
  const last = [...msgs].reverse().find(m => m.role === 'tutor')?.text || '';
  const prompt = `You are an expert English teacher checking one phrase of a ${lv} learner in a spoken role-play.
Situation: ${card.who.role}; goal: ${card.goal}.
The tutor just asked: "${last}"
The learner said (from speech recognition, so IGNORE punctuation, capital letters and missing commas): "${text}"
Interface language for explanations: ${uiLang()}. ${langRule()}

Rules:
- Correct only real mistakes: grammar, wrong word, word order. At most 3, the most important first. If the phrase is acceptable spoken English, it has no mistakes.
- "from" must be an exact piece copied from the learner's phrase, "to" the replacement, so they can be highlighted.
- "why": one short sentence in ${uiLang()} explaining the rule, with an example of the logic, e.g. for Ukrainian: «Yesterday означає „вчора", це минулий час, тому go змінюється на went (Past Simple)».
- "topic": the id of the matching grammar topic from this ladder (or "other"):
${ladder}
- If the learner spoke Ukrainian or Russian (fully or mostly), set "native": true and give "english": how to say it in English at ${lv} level. Do not scold.
- "serious": false if ALL mistakes are minor slips that do not hinder understanding (a/the, a missing plural -s, a small preposition); true otherwise.
- "spoken": the same explanation as the tutor would SAY it aloud, as segments for a voice: [{"lang": "${getLang()}", "text": "..."}, {"lang": "en", "text": "English piece"}, ...]. In ${uiLang()}, warm and short (2-3 short sentences): what the learner said, how to say it correctly, and why. Every English word or phrase is its own segment with "lang": "en"; no quotation marks. Example for Ukrainian: [{"lang":"uk","text":"Ви сказали"},{"lang":"en","text":"I go yesterday"},{"lang":"uk","text":". Правильно:"},{"lang":"en","text":"I went yesterday"},{"lang":"uk","text":", бо йдеться про минуле, тому go змінюється на"},{"lang":"en","text":"went"},{"lang":"uk","text":"."}]. Empty list if there are no mistakes.
- "natural": only if there is a noticeably more natural way to say it, else null.
- "used": which of these review words/phrases the learner used correctly (exact items from the list): ${reviewWords.join(', ') || 'none'}.
${isIt ? '- "interviewer": how this answer sounds to an interviewer: "verdict" one short line in ' + uiLang() + ' (to the point? concrete enough — numbers, result?), "stronger": a short stronger version in English. Max two lines total.' : '- "interviewer": null'}

Return JSON only:
{"ok": true|false, "praise": "if ok: a short warm praise in ${uiLang()}, else null", "native": false, "english": null, "original": "learner phrase as given", "corrected": "full corrected phrase", "fixes": [{"from": "...", "to": "...", "why": "...", "topic": "..."}], "serious": true, "spoken": [], "natural": null, "used": [], "interviewer": null}`;
  return askJSON(prompt, { tier: 'default' });
}

// ---- grammar topics ----
// Explanation + exercises + speaking tasks for one ladder topic. Own wording, never copied from textbooks.
export function grammarLesson({ id, title, level }) {
  const ui = getLang();
  const p = doc('profile') || {};
  return askJSON(`You are an experienced English teacher for Ukrainian-speaking adults. Teach the grammar topic "${title}" (CEFR ${level}, topic id ${id}) to a learner whose level is ${levelOf()}.
The learner works in IT (${p.role || 'developer with project manager skills'}); use work examples (team, code, meetings, clients) mixed with everyday life.
Interface language: ${uiLang()}. ${langRule()} Write your own explanations and examples; do not copy textbook texts.

Return JSON only:
{"title": "topic name in ${uiLang()} with the English term, e.g. «Минулий простий час (Past Simple)»",
 "idea": "the core idea in one or two simple sentences in ${uiLang()}",
 "use": ["when we use it, 2-4 short points in ${uiLang()}"],
 "forms": [{"label": "+", "en": "pattern and example"}, {"label": "−", "en": "..."}, {"label": "?", "en": "..."}] (or the key patterns of the topic if +/−/? does not fit),
 "signals": ["typical signal words, in English"] or [],
 "examples": [4 examples, each {"en": "...", "tr": "translation in ${uiLang()}"}],
 "pitfall": {"wrong": "a typical mistake of Ukrainian speakers", "right": "the correct version", "why": "short reason in ${uiLang()}"},
 "spoken": short explanation for a voice, 3-5 short sentences, as segments [{"lang": "${ui}", "text": "..."}, {"lang": "en", "text": "English piece"}]; every English word or example is its own "en" segment,
 "exercises": [8 items, easy to harder: 4 of type "choice" {"type": "choice", "prompt": "sentence with ___", "options": [3-4 options], "answer": index, "explain": "why, one sentence in ${uiLang()}"} and 4 of type "gap" {"type": "gap", "prompt": "sentence with ___ (base verb or hint in brackets)", "answers": ["all acceptable answers, lowercase"], "explain": "..."}],
 "speaking": [3 tasks for speaking practice, each {"task": "what to say, in ${uiLang()}, e.g. «Розкажіть, що ви робили вчора на роботі»", "sample": "a sample answer in English"}]}`, { tier: 'default' });
}

// Check a spoken/typed sentence for a grammar topic.
export function grammarCheck({ title, task }, sentence) {
  return askJSON(`A ${levelOf()} learner practises the grammar topic "${title}". Task: "${task}".
The learner said (speech recognition, IGNORE punctuation and capitals): "${sentence}"
Check whether the sentence is correct and uses the topic correctly. ${langRule()}
Return JSON only: {"ok": true|false, "corrected": "corrected sentence if not ok, else null", "comment": "one or two short warm sentences in ${uiLang()} to be said aloud: praise, or what is wrong and why"}`, { tier: 'quick' });
}

// ---- trainers ----
const TENSES = {
  A1: 'Present Simple, Present Continuous, Past Simple, be going to',
  A2: 'Present Simple, Present Continuous, Past Simple, Past Continuous, will, be going to, Present Perfect (basic)',
  B1: 'Present Simple/Continuous, Past Simple/Continuous, Present Perfect, Past Perfect, will, going to, Present Continuous for future',
  B2: 'all tenses incl. Present Perfect Continuous, Past Perfect Continuous, Future Continuous, Future Perfect',
  C1: 'all tenses incl. Future Perfect Continuous and subtle contrasts between them',
};
// A round of 10 tense exercises. scope: past | present | future | mix.
export function tenseRound(scope) {
  const lv = levelOf();
  const p = doc('profile') || {};
  return askJSON(`Create 10 original English tense exercises for a ${lv} learner (Ukrainian speaker, works in IT: ${p.role || 'developer with project manager skills'}).
Time scope: ${scope === 'mix' ? 'past, present and future mixed' : scope}. Tenses allowed at this level: ${TENSES[lv] || TENSES.B1} (only those of the scope).
Mix work contexts (sprints, code review, clients, deadlines) with everyday life. Start easy, end harder. ${langRule()}
Types (use each at least twice):
- "choice": a sentence with ___ and 3-4 verb forms; "answer" = index.
- "gap": a sentence with ___ and the base verb in brackets, e.g. "She ___ (work) on the API since Monday."; "answers" = all acceptable forms, lowercase, contractions included.
- "name": a full sentence; the learner picks which tense it is; "options" = 3-4 tense names in English; "answer" = index.
- "transform": "source" sentence + "target" what to change, in ${uiLang()} (e.g. «у минулий час», «у запитання», «у заперечення», «у Present Perfect»); "answers" = all acceptable full sentences, lowercase, no final punctuation.
For every item: "when": "past" | "present" | "future" (when the action happens, for a timeline picture), "tense": the tense name in English, "explain": one short sentence in ${uiLang()} why this form is right, "topic": one of a1-pres, a2-pres, a2-past, a2-fut, a2-pp, b1-pp-ps, b1-pastperf, b1-fut, b2-ppc, b2-pastpc, b2-futpc, or "other".
Return JSON only: {"items": [{"type": "...", "prompt": "...", "options": [...] or null, "answer": index or null, "answers": [...] or null, "source": "..." or null, "target": "..." or null, "when": "...", "tense": "...", "explain": "...", "topic": "..."}]}`, { tier: 'default' });
}

// A round of 10 sentence-building tasks («Прожарка речень»).
export function sentenceRound(focus) {
  const lv = levelOf();
  const p = doc('profile') || {};
  const fm = frequentMistakes(4);
  return askJSON(`Create 10 original sentence-building tasks for an intensive drill. Learner: ${lv}, Ukrainian speaker, works in IT (${p.role || 'developer with project manager skills'}${p.stack ? ', ' + p.stack : ''}).
Focus: ${focus === 'work' ? 'work situations (stand-ups, code review, clients, estimates, incidents, interviews)' : focus === 'life' ? 'everyday life' : 'a mix of work and everyday life'}.
${fm.length ? `The learner often makes these mistakes, build several tasks that train exactly them: ${fm.join('; ')}.` : ''}
Sentences 6-14 words, slightly above ${lv} by the end. ${langRule()}
Types (mix them, each at least twice):
- "order": the learner puts words in the right order. "en" = the correct sentence; "answers" = all acceptable orders (lowercase, no final punctuation); "hint" = translation in ${uiLang()}.
- "translate": "uk" = a natural sentence in ${uiLang()}; "answers" = 2-4 acceptable English translations (lowercase, no final punctuation).
- "transform": "source" = English sentence; "target" = what to do, in ${uiLang()} (negative, question, past, passive, reported speech, add "already"...); "answers" = acceptable results.
- "expand": "source" = a short English sentence; "target" = how to extend it in ${uiLang()} (add a reason with because / a contrast with although / a relative clause with which / a time clause with when...); "answers" = 1-2 example results.
For every item: "explain" = the key grammar point in ${uiLang()} (one sentence), "topic" = a grammar ladder id like a2-past, b1-pp-ps, b1-cond2, b1-pass, b1-rep, b1-relcl, a2-art, a2-prep, or "other".
Return JSON only: {"items": [{"type": "...", "en": "..." or null, "uk": "..." or null, "hint": "..." or null, "source": "..." or null, "target": "..." or null, "answers": ["..."], "explain": "...", "topic": "..."}]}`, { tier: 'default' });
}

// Strict check of a learner's sentence (when it does not match the expected answers exactly).
export function strictCheck({ task, expected }, answer) {
  return askJSON(`You are a strict but fair English teacher. Task for a ${levelOf()} learner: ${task}
Expected answers (examples, others may be correct too): ${expected.join(' | ')}
The learner wrote or said (may come from speech recognition: IGNORE punctuation and capital letters): "${answer}"
Is it fully correct, natural English that does what the task asks? Small natural variations are fine; any grammar, word order or word choice mistake is not. ${langRule()}
Return JSON only: {"ok": true|false, "corrected": "the best correct version", "fixes": [{"from": "piece of the learner's sentence", "to": "fix", "why": "short reason in ${uiLang()}"}], "comment": "one short sentence in ${uiLang()} to be said aloud"}`, { tier: 'quick' });
}

// One emoji per word for the word cards (a picture that helps to remember).
export function emojiFor(items) {
  return askJSON(`For each English word or phrase choose ONE emoji that best pictures its meaning, so it helps a learner remember it. If nothing fits, use a neutral but related one (e.g. 💬 for phrases, 🧠 for abstract words).
Items: ${items.join(' | ')}
Return JSON only: {"items": [{"en": "exactly as given", "emoji": "🙂"}]}`, { tier: 'quick' });
}

// «Робота над помилками»: a new sentence of the learner on the same pattern.
export function drillCheck({ wrong, right, why }, sentence) {
  return askJSON(`A ${levelOf()} English learner is practising a pattern after a mistake.
They had said: "${wrong}". Correct: "${right}". Rule: ${why || ''}
Now they made their OWN new sentence on the same pattern (from speech recognition, so IGNORE punctuation and capitals): "${sentence}"
Check whether the new sentence is correct English and uses the pattern correctly. ${langRule()}
Return JSON only: {"ok": true|false, "corrected": "corrected sentence if not ok, else null", "comment": "one short warm sentence in ${uiLang()} to be said aloud: praise, or what is wrong and why"}`, { tier: 'quick' });
}

// End-of-lesson summary.
export function summarize({ card, msgs, mistakes }) {
  const lv = levelOf();
  const can = (CANDO[lv] || []).map((c, i) => `${i}) ${c[1]}`).join('; ');
  const prompt = `Summarise an English speaking lesson for a ${lv} learner. ${langRule()}
Situation: ${card.who.role}; goal: ${card.goal}.
Conversation:
${transcript(msgs)}
Mistakes found during the lesson: ${mistakes.map(m => `"${m.from}" → "${m.to}" (${m.topic})`).join('; ') || 'none'}
Can-do statements of level ${lv}: ${can}

Return JSON only:
{"main": {"wrong": "the most important mistake as said", "right": "corrected", "rule": "the rule in one or two sentences in ${uiLang()}"} or null if there were no mistakes,
 "useful": [3 to 5 useful English phrases from this lesson worth learning, each {"en": "...", "tr": "translation in ${uiLang()}", "example": "a short example sentence"}],
 "support": "one warm, specific sentence of encouragement in ${uiLang()}",
 "cando": [indices of can-do statements the learner clearly demonstrated in this conversation]}`;
  return askJSON(prompt, { tier: 'default' });
}

// Translation of a tutor line, or a hint with possible answers.
export function translateLine(text) {
  return askJSON(`Translate into ${uiLang()} naturally. ${langRule()}\nText: "${text}"\nReturn JSON only: {"tr": "..."}`, { tier: 'quick' });
}
export function hintFor({ card, msgs }) {
  const lv = levelOf();
  return askJSON(`A ${lv} English learner is in a role-play (${card.who.role}; goal: ${card.goal}) and needs ideas for answering the last line.
Conversation:\n${transcript(msgs.slice(-6))}
Give 2 possible answers in simple ${lv} English the learner could say, each with a translation into ${uiLang()}. ${langRule()}
Return JSON only: {"hints": [{"en": "...", "tr": "..."}]}`, { tier: 'quick' });
}
export function wordInfo(word, sentence) {
  return askJSON(`English word or phrase "${word}" in the sentence "${sentence}".
Give its meaning in this context translated into ${uiLang()}, and a short example sentence${doc('settings').goal === 'work' ? ' in an IT work context' : ''}. ${langRule()}
Return JSON only: {"en": "dictionary form of the word", "tr": "...", "example": "..."}`, { tier: 'quick' });
}

// ---- vocabulary ----
const SET_TOPIC = {
  interview: 'job interviews in IT: talking about yourself, experience, strengths, salary, questions to the company',
  'dev-ai': 'software development and working with AI coding tools (prompts, code review of generated code, testing, debugging, deployment)',
  pm: 'project management: planning, estimates, risks, stakeholders, Agile/Scrum, deadlines, prioritisation',
  daily: 'everyday life: shopping, travel, cafes, health, small talk',
};

// Claude creates a theme set of 20 items for the learner's level.
export function themeSet(setId, have) {
  const lv = levelOf();
  const itCtx = setId !== 'daily';
  return askJSON(`Create a vocabulary set of 20 useful English words and phrases on the topic: ${SET_TOPIC[setId]}.
Learner level: ${lv} (CEFR): choose items the learner should learn at ${lv} or slightly above, most useful first.
Do not include any of these, the learner already has them: ${have.slice(0, 400).join(', ') || 'none'}.
For each give a translation into ${uiLang()} and a short natural example sentence${itCtx ? ' in an IT work context' : ' from everyday life'}. ${langRule()}
Return JSON only: {"words": [{"en": "...", "tr": "...", "example": "..."}]}`, { tier: 'quick' });
}

// Translation and an example for given items (frequency lists, verb sets).
export function enrichWords(items, kind) {
  const ex = kind === 'irregular' ? 'an example sentence using the past form' : kind === 'action' ? 'an example sentence about a result in a software project (CV / interview style)' : 'a short natural example sentence' + (doc('settings').goal === 'work' ? ', in a work context where natural' : '');
  return askJSON(`Give the most common meaning of each English item translated into ${uiLang()}, and ${ex}. ${langRule()}
Keep "en" exactly as given. Items: ${items.join(' | ')}
Return JSON only: {"words": [{"en": "...", "tr": "...", "example": "..."}]}`, { tier: 'quick' });
}

// Check a learner's sentence with a word.
export function checkSentence(word, sentence) {
  const lv = levelOf();
  return askJSON(`A ${lv} English learner wrote a sentence using "${word}": "${sentence}".
Is the word used correctly and is the sentence grammatical (ignore punctuation and capitals)? ${langRule()}
Return JSON only: {"ok": true|false, "corrected": "corrected sentence or the same", "comment": "one short line in ${uiLang()}: what is wrong, or a short praise"}`, { tier: 'quick' });
}

// ---- mock interview ----
const IV_TOPICS = {
  hr: 'HR screening: "Tell me about yourself", why you are looking for a job, strengths and weaknesses, salary expectations, schedule and format, questions to the company',
  tech: 'technical interview for a Middle developer who works with AI coding tools: your last project and your contribution, how you use AI tools and check generated code, debugging a hard bug, code review, testing, git, estimating tasks',
  pm: 'PM skills and behavioural questions: a conflict in the team, a missed deadline, priorities when time is short, a difficult client, risks, Agile/Scrum, a failure and what it taught you',
  mix: 'a mix of HR, technical (Middle developer with AI tools) and PM/behavioural questions',
};
export const IV_WHO = { hr: { name: 'Emma', role: 'HR recruiter', look: 'emma' }, tech: { name: 'Daniel', role: 'Tech lead', look: 'daniel' }, pm: { name: 'Olivia', role: 'Head of Delivery', look: 'olivia' }, mix: { name: 'Daniel', role: 'Engineering manager', look: 'daniel' } };

// Next interviewer line: a new question, one follow-up, or the closing line.
export function interviewTurn({ format, total, asked, msgs }) {
  const who = IV_WHO[format];
  const prompt = `You are ${who.name}, ${who.role}, running a realistic job interview in English.
Format: ${IV_TOPICS[format]}. Ask ${total} main questions in total, one at a time; these topics must come up.
Candidate profile (make questions specific to it, like a real interview for this role):
${profileText()}
Candidate's English level: ${levelOf()}. Speak naturally but clearly.
Rules: no feedback on language during the interview; react briefly and naturally (a few words) and then ask. You may ask ONE short follow-up question after an answer when it is vague or lacks results or numbers, but not after every answer.
Main questions asked so far: ${asked}.
${msgs.length ? `Interview so far:\n${transcript(msgs)}` : 'Start: greet the candidate in one sentence and ask the first question.'}
${asked >= total ? 'All main questions are done: thank the candidate and close the interview in one or two sentences, with no question.' : ''}
Return JSON only: {"say": "your line in English", "kind": "question"|"followup"|"end"}`;
  return askJSON(prompt, { tier: 'quick' });
}

// Evaluation after the interview.
export function interviewEval({ format, msgs }) {
  const qa = [];
  msgs.forEach((m, i) => { if (m.role === 'me') { const q = [...msgs.slice(0, i)].reverse().find(x => x.role === 'tutor'); qa.push({ q: q?.text || '', a: m.text }); } });
  const prompt = `Evaluate a candidate's answers in a mock job interview (${IV_TOPICS[format]}). Candidate level: ${levelOf()}. ${langRule()}
Answers come from speech recognition: ignore punctuation and capitals.
${qa.map((x, i) => `Q${i + 1}: ${x.q}\nA${i + 1}: ${x.a}`).join('\n\n')}

For each answer assess language (grammar, vocabulary, coherence) and content (relevant? structure situation → task → action → result? specifics and numbers?) and write a stronger version in natural English at about ${levelOf()} or slightly above, keeping the candidate's facts.
Return JSON only:
{"answers": [{"q": "question", "a": "answer", "language": "one or two lines in ${uiLang()}", "content": "one or two lines in ${uiLang()}", "stronger": "stronger answer in English"}],
 "tips": [exactly 3 main pieces of advice in ${uiLang()}],
 "useful": [3 to 5 useful English phrases for such interviews, each {"en": "...", "tr": "translation in ${uiLang()}", "example": "..."}]}`;
  return askJSON(prompt, { tier: 'default' });
}

// Compare a practice answer with the saved best version.
export function compareAnswer({ q, saved, answer }) {
  return askJSON(`Interview question: "${q}"
The candidate's saved best answer: """${saved}"""
Now the candidate answered (speech recognition, ignore punctuation): """${answer}"""
Compare: what key points are missing, what is better or worse, and language mistakes if any. Be brief and encouraging. ${langRule()}
Return JSON only: {"verdict": "one line in ${uiLang()}", "missing": ["key points from the saved answer that were missed, in ${uiLang()}"], "fixes": [{"from": "...", "to": "..."}]}`, { tier: 'quick' });
}

// A scenario card for «Своя ситуація».
export function customCard(text) {
  return askJSON(`A learner described a situation for an English role-play (any language): "${text}".
Create a role-play card. Return JSON only:
{"title": ["short title in Ukrainian", "short title in English"], "who": {"name": "an English first name", "role": "who the character is"}, "look": one of "emma","daniel","olivia","marcus","robert","lily","sophie","james","chloe","patel","ben",
 "goal": "what the learner practises, in English", "stages": ["4 stages of the conversation"], "words": ["10 key words or phrases"], "it": true if it is about work in IT}`, { tier: 'default' });
}
