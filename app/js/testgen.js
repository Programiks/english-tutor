// Level test: task generation and evaluation. Own tasks in IELTS/TOEFL-like formats, never copied items.
import { askJSON } from './caps.js';
import { getLang, LANG_NAME } from './i18n.js';
import { LADDER, LEVELS } from './data.js';

const uiLang = () => LANG_NAME[getLang()];
const langRule = () => getLang() === 'uk' ? 'Write all feedback in Ukrainian (not Russian).' : 'Write all feedback in English.';

// Approximate correspondence (common CEFR ↔ IELTS ↔ TOEFL iBT tables).
export const SCALE = {
  A1: { ielts: '2.0–2.5', toefl: '< 30' },
  A2: { ielts: '3.0–3.5', toefl: '30–41' },
  B1: { ielts: '4.0–5.0', toefl: '42–71' },
  B2: { ielts: '5.5–6.5', toefl: '72–94' },
  C1: { ielts: '7.0–8.0', toefl: '95–113' },
  C2: { ielts: '8.5–9.0', toefl: '114–120' },
};

// 20 items, 4 per level A1..C1, mixed formats; the app picks 15 adaptively.
export function grammarBank() {
  const ladder = LEVELS.map(l => `${l}: ${LADDER[l].map(x => x[1]).join('; ')}`).join('\n');
  return askJSON(`Write 20 original English test items for a placement test, 4 for each CEFR level A1, A2, B1, B2, C1 (vocabulary and grammar).
Use this grammar by level:\n${ladder}
Mix formats: "choice" (4 options, one correct), "gap" (one missing word, the learner types it), "transform" (rewrite the sentence using the given word, the learner types the missing part of 2-5 words), "form" (word formation: type the correct form of the word in capitals).
Make some items work-related (IT team, meetings, emails) and some everyday. Do not copy items from real exams.
For typed formats list every acceptable answer in "answers" (lowercase).
Return JSON only: {"items": [{"level": "B1", "type": "choice"|"gap"|"transform"|"form", "prompt": "sentence with ___ for the gap", "given": "word to use or the CAPITALS word, else null", "options": ["..."] or null, "answer": index for choice else null, "answers": ["..."] or null, "topic": "short grammar/vocab topic"}]}`, { tier: 'default' });
}

// Listening: 4 short fragments with 2 questions each.
export function listeningSet(level) {
  return askJSON(`Write 4 original short listening fragments for an English placement test around CEFR ${level}:
1) a dialogue between two people in everyday life, 2) a public announcement (airport, station or shop), 3) a short work call in an IT team, 4) a voice message from a client or colleague.
Each fragment 60-110 words, written as lines with a speaker "A" or "B" (announcement and message: one speaker "A").
For each fragment 2 multiple-choice questions (4 options) testing the main idea and a detail. Do not copy real exam material.
Return JSON only: {"fragments": [{"kind": "dialogue"|"announcement"|"call"|"message", "lines": [{"speaker": "A", "text": "..."}], "questions": [{"q": "...", "options": ["..."], "answer": index}]}]}`, { tier: 'default' });
}

// Reading: one text (work email or task description) with 4 questions.
export function readingSet(level) {
  return askJSON(`Write an original reading text for an English placement test at CEFR ${level}: either a work email from a project manager or a task description from a ticket in a software team, 170-240 words.
Then 4 multiple-choice questions (4 options): main idea, a detail, the meaning of a word in context, and what the reader should do next.
Return JSON only: {"title": "...", "text": "...", "questions": [{"q": "...", "options": ["..."], "answer": index}]}`, { tier: 'default' });
}

// Final evaluation of all parts.
export function evaluate(t) {
  return askJSON(`You are an experienced examiner. Evaluate an English placement test using the CEFR scale (A1-C2) and the public IELTS band descriptors.
Interface language for feedback: ${uiLang()}. ${langRule()}

Part 1 Vocabulary & grammar (adaptive, scored by the app): estimated level ${t.grammarLevel}; answers: ${t.grammarLog}
Part 2 Listening (scored by the app): ${t.listening ? `${t.listening.correct}/${t.listening.total} at about ${t.listening.textLevel}` : 'NOT RATED (no audio)'}
Part 3 Reading (scored by the app): ${t.reading.correct}/${t.reading.total} at about ${t.reading.textLevel}
Part 4 Writing task: "${t.writing.task}"
Learner's text (${t.writing.words} words): """${t.writing.text}"""
Assess: task achievement, coherence and cohesion, lexical resource, grammatical range and accuracy.
Part 5 Speaking (answers come from speech recognition or typing; DO NOT assess pronunciation):
${t.speaking.map((s, i) => `Q${i + 1} (${s.kind}): ${s.q}\nA: """${s.a}"""`).join('\n')}
Assess: fluency and coherence, lexical resource, grammatical range and accuracy.

Return JSON only:
{"parts": {"grammar": "CEFR", "listening": "CEFR or null", "reading": "CEFR", "writing": "CEFR", "speaking": "CEFR"},
 "overall": "CEFR level overall",
 "strengths": [2-3 items, each {"text": "in ${uiLang()}", "example": "a short quote from the learner's answers"}],
 "improve": [2-3 items, each {"text": "in ${uiLang()}", "example": "a short quote from the learner's answers", "better": "a better version in English"}]}`, { tier: 'default' });
}

// Writing tasks and speaking questions (fixed, the app picks one variant).
export const WRITING = [
  'Write an email to a client. The release of their app will be one week late because of a serious bug found in testing. Explain the reason, apologise and suggest two options.',
  'Write an email to your team lead. You want to start using an AI coding assistant in the team. Explain the benefits, the risks and how you would check its code.',
  'Write a message to a friend who wants to become a developer. Give advice on how to start and what to avoid.',
];
export const SPEAKING = [
  [
    { kind: 'about you', q: 'Let\'s talk about your work. What do you do, and what do you like most about it?' },
    { kind: 'long turn', q: 'Describe a project you are proud of.', cue: ['what the project was', 'what your role was', 'what difficulties you had', 'and explain why you are proud of it'] },
    { kind: 'discussion', q: 'Do you think AI tools will change the way developers work in the next five years? Why or why not?' },
  ],
  [
    { kind: 'about you', q: 'Where do you live, and what do you usually do in your free time?' },
    { kind: 'long turn', q: 'Describe a time when you had to learn something new quickly.', cue: ['what you had to learn', 'why you had to learn it quickly', 'how you did it', 'and explain how you felt about it'] },
    { kind: 'discussion', q: 'Is it better to work in an office or from home? What are the advantages and disadvantages of each?' },
  ],
  [
    { kind: 'about you', q: 'Tell me about your typical working day.' },
    { kind: 'long turn', q: 'Describe a difficult situation with a client or a teammate.', cue: ['what happened', 'who was involved', 'what you did', 'and explain what you learned from it'] },
    { kind: 'discussion', q: 'What makes a good manager in an IT team? Can these skills be learned?' },
  ],
];
