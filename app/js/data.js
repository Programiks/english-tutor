// Fixed program data: levels, grammar ladder, can-do goals, scenario cards, verb sets.
// UI-facing text has uk and en; material for Claude prompts is in English.

export const LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1'];

// Grammar ladder. Order of A2/B2 follows New Close-up A2/B2; B1 follows
// English Grammar Profile + Core Inventory. Topic ids are stable (saved in mistakes).
export const LADDER = {
  A1: [
    ['a1-be', 'to be, have got'],
    ['a1-pres', 'Present Simple'],
    ['a1-can', 'can / can\'t'],
    ['a1-there', 'there is / there are'],
    ['a1-pron', 'pronouns, possessives'],
    ['a1-plur', 'plurals, a / an / the'],
  ],
  A2: [
    ['a2-pres', 'Present Simple vs Present Continuous'],
    ['a2-past', 'Past Simple, Past Continuous, used to'],
    ['a2-fut', 'be going to / will'],
    ['a2-count', 'countable / uncountable, quantifiers'],
    ['a2-pp', 'Present Perfect (already, just, yet, ever, never, for, since)'],
    ['a2-art', 'articles, this / that, one / ones'],
    ['a2-cond', 'zero & first conditional'],
    ['a2-modal', 'can, could, may, should, must, have to'],
    ['a2-rel', 'relative pronouns (who, which, that)'],
    ['a2-pass', 'passive: Present & Past Simple'],
    ['a2-comp', 'comparatives & superlatives'],
    ['a2-adj', '-ing / -ed adjectives, adjective order'],
    ['a2-prep', 'prepositions of time & place'],
  ],
  B1: [
    ['b1-pp-ps', 'Past Simple vs Present Perfect'],
    ['b1-pastperf', 'Past Perfect'],
    ['b1-would', 'used to / would'],
    ['b1-fut', 'future forms (will, going to, Present Continuous)'],
    ['b1-cond2', 'first & second conditional'],
    ['b1-pass', 'passive in all tenses'],
    ['b1-rep', 'reported speech (basics)'],
    ['b1-deduct', 'must / might / can\'t for deduction'],
    ['b1-relcl', 'defining relative clauses'],
    ['b1-ger', 'gerund vs infinitive'],
    ['b1-phr', 'phrasal verbs for work and daily life'],
  ],
  B2: [
    ['b2-ppc', 'Present Perfect Continuous'],
    ['b2-pastpc', 'Past Perfect Continuous'],
    ['b2-futpc', 'Future Continuous & Future Perfect'],
    ['b2-pass', 'passive reporting, have something done'],
    ['b2-rep', 'reported speech & reporting verbs'],
    ['b2-modpast', 'modals for the past (should have, might have)'],
    ['b2-cond', 'all conditionals incl. mixed'],
    ['b2-relpart', 'relative & participle clauses'],
    ['b2-phrprep', 'phrasal & prepositional verbs, linkers'],
    ['b2-emph', 'inversion, cleft sentences, tag questions'],
    ['b2-degree', 'so / such, too / enough, modifying comparatives'],
  ],
  C1: [
    ['c1-inv', 'advanced inversion & emphasis'],
    ['c1-hedge', 'hedging & softening language'],
    ['c1-nom', 'nominalisation, formal register'],
    ['c1-colloc', 'collocations & idiomatic language'],
  ],
};

export function ladderTopic(id) {
  for (const lv of LEVELS) {
    const t = LADDER[lv].find(x => x[0] === id);
    if (t) return { id, level: lv, title: t[1] };
  }
  return null;
}

// Can-do goals per level (paraphrased from the CEFR scale), shown in «Що ви вже вмієте».
export const CANDO = {
  A1: [
    ['Представитися і розповісти про себе простими фразами', 'Introduce yourself and talk about yourself in simple phrases'],
    ['Замовити їжу чи купити річ, якщо продавець говорить повільно', 'Order food or buy something when the other person speaks slowly'],
    ['Зрозуміти прості питання про ім\'я, роботу, місто', 'Understand simple questions about name, job and city'],
    ['Назвати числа, ціни, час і дати', 'Say numbers, prices, times and dates'],
    ['Заповнити просту анкету про себе', 'Fill in a simple form about yourself'],
    ['Попросити повторити або говорити повільніше', 'Ask someone to repeat or speak more slowly'],
  ],
  A2: [
    ['Розповісти про свою роботу, навчання і щоденні справи', 'Describe your job, studies and daily routine'],
    ['Розповісти, що ви робили минулого тижня чи на минулій роботі', 'Talk about what you did last week or in a previous job'],
    ['Впоратися з типовими ситуаціями в кафе, магазині, транспорті', 'Handle everyday situations in a cafe, shop or on transport'],
    ['Домовитися про зустріч і змінити плани', 'Arrange a meeting and change plans'],
    ['Зрозуміти головне в короткому повідомленні чи оголошенні', 'Understand the main point of a short message or announcement'],
    ['Написати коротке повідомлення колезі', 'Write a short message to a colleague'],
  ],
  B1: [
    ['Розповісти про свій досвід і пояснити свої рішення', 'Describe your experience and explain your decisions'],
    ['Розповісти про проєкт: мета, ваша роль, результат', 'Describe a project: the goal, your role and the result'],
    ['Висловити думку і коротко її аргументувати', 'Give an opinion and briefly support it'],
    ['Впоратися з більшістю ситуацій у подорожі', 'Deal with most situations while travelling'],
    ['Зрозуміти головне на робочому дзвінку на знайому тему', 'Follow the main points of a work call on a familiar topic'],
    ['Пояснити проблему і запропонувати рішення', 'Explain a problem and suggest a solution'],
    ['Написати зрозумілий робочий лист чи звіт про статус', 'Write a clear work email or status update'],
  ],
  B2: [
    ['Вільно говорити на співбесіді без довгих пауз', 'Speak fluently in an interview without long pauses'],
    ['Пояснити технічне рішення: переваги, недоліки, ризики', 'Explain a technical decision: pros, cons and risks'],
    ['Відстоювати свою позицію в дискусії ввічливо', 'Defend your position politely in a discussion'],
    ['Розповісти історію за схемою ситуація → дії → результат', 'Tell a story as situation → actions → result'],
    ['Розуміти живу розмову носіїв на робочі теми', 'Understand native speakers in work discussions'],
    ['Домовлятися про умови: зарплата, терміни, обсяг', 'Negotiate terms: salary, deadlines, scope'],
    ['Написати чіткий, структурований лист замовнику', 'Write a clear, structured email to a client'],
  ],
  C1: [
    ['Говорити спонтанно і точно навіть на складні теми', 'Speak spontaneously and precisely on complex topics'],
    ['Гнучко змінювати тон: формальний, дружній, дипломатичний', 'Switch tone flexibly: formal, friendly, diplomatic'],
    ['Розуміти довгі виступи і неявні думки', 'Understand long talks and implied meaning'],
    ['Проводити переговори і презентації впевнено', 'Lead negotiations and presentations confidently'],
    ['Писати складні тексти з ясною структурою', 'Write complex texts with a clear structure'],
    ['Пом\'якшувати критику і давати фідбек', 'Soften criticism and give feedback'],
  ],
};

// Scenario cards. art = illustration id in art.js; who = portrait style.
export const SCENARIOS = [
  {
    id: 'hr', group: 'it', art: 'hr', title: ['Співбесіда з HR', 'HR interview'],
    who: { name: 'Emma', role: 'HR recruiter at a product company', look: 'emma' },
    goal: 'Introduce yourself, explain why you are looking for a job, discuss expectations, ask questions about the company',
    stages: ['small talk and "Tell me about yourself"', 'why you are looking for a new role, motivation', 'expectations: format, schedule, start date', 'your questions to the company'],
    grammar: { A2: ['a2-pres', 'a2-past', 'a2-pp'], B1: ['b1-pp-ps', 'b1-fut', 'b1-ger'], B2: ['b2-ppc', 'b2-relpart', 'b2-modpast'] },
    words: ['background', 'responsible for', 'motivated', 'remote / hybrid', 'notice period', 'career growth', 'team player', 'strength', 'weakness', 'relocate', 'expectations', 'challenge'],
    variations: ['startup that moves fast', 'large outsourcing company', 'recruiter is in a hurry and asks short questions', 'the role is slightly more senior than you'],
    course: 'B2 U10 A working life, U12 Talking points',
  },
  {
    id: 'tech', group: 'it', art: 'tech', title: ['Технічна співбесіда', 'Technical interview'],
    who: { name: 'Daniel', role: 'Tech lead', look: 'daniel' },
    goal: 'Describe your last project and contribution, how you use AI coding tools and review generated code, how you found a hard bug',
    stages: ['your last project, stack and your contribution', 'how you work with AI coding tools and check their output', 'a hard bug: how you found and fixed it', 'code review, tests, git workflow'],
    grammar: { A2: ['a2-past', 'a2-pp', 'a2-pass'], B1: ['b1-pp-ps', 'b1-pastperf', 'b1-cond2'], B2: ['b2-cond', 'b2-pass', 'b2-ppc'] },
    words: ['codebase', 'refactor', 'deploy', 'pull request', 'edge case', 'root cause', 'regression', 'unit test', 'trade-off', 'scalable', 'prompt', 'hallucinate'],
    variations: ['backend-heavy questions', 'frontend and UX questions', 'the interviewer is sceptical about AI tools', 'live debugging discussion'],
    course: 'B2 U9 It\'s a technical issue',
  },
  {
    id: 'pm', group: 'it', art: 'pm', title: ['Співбесіда на PM-навички', 'PM skills interview'],
    who: { name: 'Olivia', role: 'Head of Delivery', look: 'olivia' },
    goal: 'Tell STAR stories (situation, task, action, result) about a missed deadline, a conflict and priorities',
    stages: ['how you plan and estimate work', 'a missed deadline: what happened and what you did', 'a conflict in the team or with a client', 'prioritising when time is short'],
    grammar: { A2: ['a2-past', 'a2-modal', 'a2-fut'], B1: ['b1-pastperf', 'b1-rep', 'b1-would'], B2: ['b2-modpast', 'b2-rep', 'b2-cond'] },
    words: ['stakeholder', 'deadline', 'estimate', 'scope creep', 'prioritise', 'trade-off', 'risk', 'escalate', 'milestone', 'retrospective', 'backlog', 'deliver'],
    variations: ['fixed-price project', 'Scrum team with a difficult product owner', 'distributed team across time zones', 'the interviewer pushes for numbers'],
    course: 'B2 U10 A working life, U8 Wellbeing (reaching a decision)',
  },
  {
    id: 'salary', group: 'it', art: 'salary', title: ['Обговорення зарплати', 'Salary negotiation'],
    who: { name: 'Emma', role: 'HR recruiter', look: 'emma' },
    goal: 'State your salary expectations, justify them and negotiate politely',
    stages: ['the offer is presented', 'you state your expectations', 'justify with experience and market', 'agree on a package or next steps'],
    grammar: { A2: ['a2-comp', 'a2-modal', 'a2-cond'], B1: ['b1-cond2', 'b1-ger'], B2: ['b2-degree', 'b2-cond'] },
    words: ['gross / net', 'range', 'benefits', 'bonus', 'counter-offer', 'market rate', 'flexible', 'compensation', 'paid leave', 'probation', 'review', 'negotiable'],
    variations: ['the offer is lower than expected', 'they offer equity instead of money', 'they ask your current salary', 'a very good offer with a short deadline'],
    course: 'B2 U12 Talking points (modifying comparatives, so/such)',
  },
  {
    id: 'standup', group: 'it', art: 'standup', title: ['Daily stand-up', 'Daily stand-up'],
    who: { name: 'Marcus', role: 'Team lead', look: 'marcus' },
    goal: 'Say what you did yesterday, what you will do today and what blocks you',
    stages: ['what you did yesterday', 'what you plan today', 'blockers and help you need', 'a quick follow-up question from the lead'],
    grammar: { A2: ['a2-pp', 'a2-pres', 'a2-fut'], B1: ['b1-fut', 'b1-pp-ps'], B2: ['b2-ppc', 'b2-futpc'] },
    words: ['blocker', 'ticket', 'in progress', 'merge', 'pair up', 'ETA', 'on track', 'follow up', 'sync', 'hotfix', 'review', 'staging'],
    variations: ['production incident yesterday', 'you are behind schedule', 'a new teammate joins', 'sprint planning is tomorrow'],
    course: 'A2 U3 (present continuous for future), U5 (present perfect)',
  },
  {
    id: 'client', group: 'it', art: 'client', title: ['Дзвінок клієнту', 'Client call'],
    who: { name: 'Robert', role: 'Client, product owner', look: 'robert' },
    goal: 'Explain a delay, report what the team said and offer options',
    stages: ['greeting and status', 'explain the delay and its reason', 'report what the team said', 'offer two or three options and agree on next steps'],
    grammar: { A2: ['a2-past', 'a2-fut', 'a2-modal'], B1: ['b1-rep', 'b1-cond2', 'b1-pass'], B2: ['b2-rep', 'b2-modpast', 'b2-pass'] },
    words: ['delay', 'workaround', 'priority', 'release', 'scope', 'option', 'impact', 'reschedule', 'commit to', 'update', 'feasible', 'sign off'],
    variations: ['the client is angry', 'the client wants a new feature now', 'budget is the main issue', 'a calm client who asks many details'],
    course: 'B2 U5 Have you seen the news? (reported speech), U7 (presenting options)',
  },
  {
    id: 'cafe', group: 'life', art: 'cafe', title: ['Кафе в Лондоні', 'Cafe in London'],
    who: { name: 'Lily', role: 'Barista in a London cafe', look: 'lily' },
    goal: 'Order, ask about the menu, pay',
    stages: ['greeting and order', 'questions about the menu or options', 'something to eat, size, to go or to stay', 'paying and small talk'],
    grammar: { A2: ['a2-count', 'a2-fut', 'a2-modal'], B1: ['b1-ger'], B2: ['b2-degree'] },
    words: ['to go / to have here', 'oat milk', 'decaf', 'pastry', 'receipt', 'contactless', 'large', 'still / sparkling', 'gluten-free', 'refill'],
    variations: ['they have run out of something', 'wrong order', 'very busy morning', 'the barista is chatty'],
    course: 'A2 U4 Eat it up',
  },
  {
    id: 'hotel', group: 'life', art: 'hotel', title: ['Заселення в готель', 'Hotel check-in'],
    who: { name: 'Sophie', role: 'Hotel receptionist', look: 'sophie' },
    goal: 'Check in and solve a problem with the room',
    stages: ['check-in and booking details', 'questions about breakfast, Wi-Fi, checkout', 'a problem with the room', 'agree on a solution'],
    grammar: { A2: ['a2-pp', 'a2-modal', 'a2-prep'], B1: ['b1-pass', 'b1-cond2'], B2: ['b2-pass', 'b2-modpast'] },
    words: ['reservation', 'check out', 'deposit', 'key card', 'upgrade', 'noisy', 'air conditioning', 'late checkout', 'reception', 'luggage'],
    variations: ['no record of your booking', 'the room is not ready', 'late arrival at midnight', 'noisy room'],
    course: 'A2 U5 Home sweet home, B2 U6 The back of beyond',
  },
  {
    id: 'airport', group: 'life', art: 'airport', title: ['Аеропорт', 'Airport'],
    who: { name: 'James', role: 'Check-in agent', look: 'james' },
    goal: 'Check in, deal with luggage and a delayed flight',
    stages: ['passport and booking', 'luggage and seat', 'the flight is delayed', 'connection and next steps'],
    grammar: { A2: ['a2-pass', 'a2-modal', 'a2-fut'], B1: ['b1-pass', 'b1-fut'], B2: ['b2-futpc', 'b2-pass'] },
    words: ['boarding pass', 'carry-on', 'overweight', 'aisle / window seat', 'gate', 'delay', 'connecting flight', 'cancelled', 'voucher', 'baggage claim'],
    variations: ['overweight luggage', 'missed connection', 'lost luggage', 'gate change'],
    course: 'A2 U10 Getting there!',
  },
  {
    id: 'party', group: 'life', art: 'party', title: ['Знайомство на вечірці', 'Meeting people at a party'],
    who: { name: 'Chloe', role: 'Guest at a friend\'s party', look: 'chloe' },
    goal: 'Make small talk: about yourself, work, hobbies, plans',
    stages: ['hello and how you know the host', 'work in simple words', 'hobbies, travel, films', 'plans and saying goodbye'],
    grammar: { A2: ['a2-pres', 'a2-pp', 'a2-past'], B1: ['b1-pp-ps', 'b1-ger'], B2: ['b2-ppc', 'b2-emph'] },
    words: ['how do you know', 'what do you do', 'into (something)', 'hang out', 'catch up', 'by the way', 'sounds fun', 'keep in touch', 'small world', 'actually'],
    variations: ['the guest also works in IT', 'the guest knows nothing about IT', 'a loud party, short questions', 'you meet the host\'s boss'],
    course: 'A2 U1 Who am I?, U7 Time to relax; B2 U1',
  },
  {
    id: 'doctor', group: 'life', art: 'doctor', title: ['У лікаря', 'At the doctor\'s'],
    who: { name: 'Dr Patel', role: 'GP doctor', look: 'patel' },
    goal: 'Describe symptoms and understand the doctor\'s advice',
    stages: ['what is wrong', 'how long and how it started', 'questions from the doctor', 'advice and medicine'],
    grammar: { A2: ['a2-pp', 'a2-modal', 'a2-past'], B1: ['b1-ger', 'b1-deduct'], B2: ['b2-ppc', 'b2-modpast'] },
    words: ['symptom', 'sore throat', 'temperature', 'prescription', 'painkiller', 'allergic to', 'dizzy', 'twice a day', 'appointment', 'sick note'],
    variations: ['back pain from sitting all day', 'a cold before an important interview', 'an allergy', 'a follow-up visit'],
    course: 'A2 U8 Ready, steady, go!, B2 U8 Wellbeing',
  },
  {
    id: 'shop', group: 'life', art: 'shop', title: ['У магазині', 'In a shop'],
    who: { name: 'Ben', role: 'Shop assistant', look: 'ben' },
    goal: 'Choose, try on and return an item',
    stages: ['what you are looking for', 'size, colour, price', 'trying on and deciding', 'paying or returning an item'],
    grammar: { A2: ['a2-comp', 'a2-count', 'a2-adj'], B1: ['b1-cond2', 'b1-pass'], B2: ['b2-pass', 'b2-degree'] },
    words: ['fitting room', 'size', 'refund', 'exchange', 'receipt', 'on sale', 'too tight', 'suits you', 'out of stock', 'discount'],
    variations: ['returning a faulty item without a receipt', 'buying a gift', 'everything is out of stock', 'a pushy assistant'],
    course: 'A2 U2 All dressed up, B2 U4 It fits like a glove',
  },
];

// Verb sets for the dictionary (stage: vocabulary).
export const IRREGULAR = [
  ['be', 'was/were', 'been'], ['begin', 'began', 'begun'], ['break', 'broke', 'broken'], ['bring', 'brought', 'brought'],
  ['build', 'built', 'built'], ['buy', 'bought', 'bought'], ['catch', 'caught', 'caught'], ['choose', 'chose', 'chosen'],
  ['come', 'came', 'come'], ['cost', 'cost', 'cost'], ['cut', 'cut', 'cut'], ['do', 'did', 'done'], ['draw', 'drew', 'drawn'],
  ['drink', 'drank', 'drunk'], ['drive', 'drove', 'driven'], ['eat', 'ate', 'eaten'], ['fall', 'fell', 'fallen'],
  ['feel', 'felt', 'felt'], ['find', 'found', 'found'], ['fly', 'flew', 'flown'], ['forget', 'forgot', 'forgotten'],
  ['get', 'got', 'got/gotten'], ['give', 'gave', 'given'], ['go', 'went', 'gone'], ['grow', 'grew', 'grown'],
  ['have', 'had', 'had'], ['hear', 'heard', 'heard'], ['hide', 'hid', 'hidden'], ['hold', 'held', 'held'],
  ['keep', 'kept', 'kept'], ['know', 'knew', 'known'], ['lead', 'led', 'led'], ['learn', 'learnt/learned', 'learnt/learned'],
  ['leave', 'left', 'left'], ['lend', 'lent', 'lent'], ['let', 'let', 'let'], ['lose', 'lost', 'lost'], ['make', 'made', 'made'],
  ['mean', 'meant', 'meant'], ['meet', 'met', 'met'], ['pay', 'paid', 'paid'], ['put', 'put', 'put'], ['read', 'read', 'read'],
  ['ride', 'rode', 'ridden'], ['ring', 'rang', 'rung'], ['rise', 'rose', 'risen'], ['run', 'ran', 'run'], ['say', 'said', 'said'],
  ['see', 'saw', 'seen'], ['sell', 'sold', 'sold'], ['send', 'sent', 'sent'], ['set', 'set', 'set'], ['shake', 'shook', 'shaken'],
  ['show', 'showed', 'shown'], ['shut', 'shut', 'shut'], ['sing', 'sang', 'sung'], ['sit', 'sat', 'sat'], ['sleep', 'slept', 'slept'],
  ['speak', 'spoke', 'spoken'], ['spend', 'spent', 'spent'], ['stand', 'stood', 'stood'], ['steal', 'stole', 'stolen'],
  ['swim', 'swam', 'swum'], ['take', 'took', 'taken'], ['teach', 'taught', 'taught'], ['tear', 'tore', 'torn'],
  ['tell', 'told', 'told'], ['think', 'thought', 'thought'], ['throw', 'threw', 'thrown'], ['understand', 'understood', 'understood'],
  ['wake', 'woke', 'woken'], ['wear', 'wore', 'worn'], ['win', 'won', 'won'], ['write', 'wrote', 'written'],
  ['arise', 'arose', 'arisen'], ['bear', 'bore', 'borne'], ['beat', 'beat', 'beaten'], ['bend', 'bent', 'bent'],
  ['bet', 'bet', 'bet'], ['bind', 'bound', 'bound'], ['bite', 'bit', 'bitten'], ['blow', 'blew', 'blown'],
  ['burn', 'burnt/burned', 'burnt/burned'], ['deal', 'dealt', 'dealt'], ['dig', 'dug', 'dug'], ['feed', 'fed', 'fed'],
  ['fight', 'fought', 'fought'], ['forbid', 'forbade', 'forbidden'], ['forgive', 'forgave', 'forgiven'], ['freeze', 'froze', 'frozen'],
  ['hang', 'hung', 'hung'], ['hit', 'hit', 'hit'], ['hurt', 'hurt', 'hurt'], ['lay', 'laid', 'laid'], ['lie', 'lay', 'lain'],
  ['light', 'lit', 'lit'], ['quit', 'quit', 'quit'], ['seek', 'sought', 'sought'], ['shine', 'shone', 'shone'],
  ['shoot', 'shot', 'shot'], ['split', 'split', 'split'], ['spread', 'spread', 'spread'], ['stick', 'stuck', 'stuck'],
  ['strike', 'struck', 'struck'], ['swear', 'swore', 'sworn'], ['undertake', 'undertook', 'undertaken'], ['withdraw', 'withdrew', 'withdrawn'],
];

export const PHRASAL = [
  'set up', 'figure out', 'find out', 'run into', 'deal with', 'come up with', 'look into', 'look up', 'look forward to', 'carry out',
  'point out', 'turn out', 'take over', 'take on', 'give up', 'go on', 'go over', 'go through', 'get back to', 'get along with',
  'get over', 'get rid of', 'put off', 'put forward', 'bring up', 'break down', 'back up', 'roll out', 'roll back', 'sign up',
  'sign off', 'log in', 'shut down', 'start over', 'catch up', 'keep up with', 'keep on', 'fill in', 'fill out', 'hand over',
  'hand in', 'work out', 'sort out', 'call off', 'call back', 'check in', 'check out', 'cut down on', 'drop by', 'end up',
  'fall behind', 'follow up', 'get across', 'get by', 'hold on', 'lay off', 'make up', 'move on', 'narrow down', 'opt out',
  'pass on', 'pick up', 'run out of', 'scale up', 'set aside', 'show up', 'sum up', 'take off', 'think over', 'try out',
  'turn down', 'wrap up', 'write down', 'ask for', 'build on', 'come across', 'count on', 'look after', 'run through', 'stand out',
  'step down', 'take up', 'turn up', 'walk through', 'wind up', 'speak up', 'stick to', 'reach out', 'push back', 'phase out',
  'break into', 'cut off', 'draw up', 'iron out', 'jump in', 'kick off', 'lock in', 'map out', 'spin up', 'tear down',
];

export const ACTION_VERBS = [
  'led', 'delivered', 'estimated', 'prioritized', 'negotiated', 'automated', 'reduced', 'launched', 'mentored', 'designed',
  'implemented', 'migrated', 'optimized', 'refactored', 'shipped', 'coordinated', 'facilitated', 'resolved', 'streamlined', 'scaled',
  'built', 'integrated', 'debugged', 'reviewed', 'documented', 'onboarded', 'planned', 'tracked', 'reported', 'escalated',
  'aligned', 'identified', 'introduced', 'improved', 'increased', 'cut', 'saved', 'owned', 'drove', 'presented',
];

// Theme sets the dictionary offers. kind: 'claude' (generated), 'list' (from data).
export const SETS = [
  { id: 'interview', kind: 'claude', title: ['Співбесіда', 'Interview'] },
  { id: 'dev-ai', kind: 'claude', title: ['Розробка та AI-інструменти', 'Development and AI tools'] },
  { id: 'pm', kind: 'claude', title: ['Управління проєктом', 'Project management'] },
  { id: 'daily', kind: 'claude', title: ['Повсякденне', 'Everyday'] },
  { id: 'frequent', kind: 'ngsl', title: ['Найуживаніші слова', 'Most frequent words'] },
  { id: 'business', kind: 'bsl', title: ['Ділова лексика', 'Business vocabulary'] },
  { id: 'irregular', kind: 'list', title: ['Неправильні дієслова', 'Irregular verbs'] },
  { id: 'phrasal', kind: 'list', title: ['Фразові дієслова', 'Phrasal verbs'] },
  { id: 'action', kind: 'list', title: ['Дієслова для співбесіди та PM', 'Interview and PM verbs'] },
];
