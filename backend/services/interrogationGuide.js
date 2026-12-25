// Topic plan for the Project Interrogator. It lives in code, not in the
// prompt: left to itself the model keeps drilling into whatever the candidate
// said last and never moves on, so the server decides which topic each
// question covers and caps every topic at one main question plus one
// follow-up.
//
// The current step goes into the system instruction, never into the chat
// messages. A live test showed that when the step was appended to the
// candidate's message, the model started writing its own fake
// "[Interviewer guide: ...]" notes in its replies (visible to the user) and
// then followed those instead of the real plan.
//
// Kept free of any AI/SDK imports so it can be unit-tested offline
// (see backend/tests/interrogationGuide.test.js). Keep TOPICS_PER_ROUND and
// QUESTIONS_PER_TOPIC in sync with the progress display in
// frontend/src/pages/ProjectInterrogator.jsx.
// Every topic the interrogator can cover, with a last-resort question used
// only if the model twice fails to ask one, so the interview can never stall.
// Each session (a "round") covers TOPICS_PER_ROUND of them. Round 1 is the
// first six; later rounds on the same project pick the least-used topics, so
// asking for another round brings new topics (see pickRoundTopicIndexes).
const TOPIC_POOL = [
    // Round 1
    { topic: 'the big picture: what the project does, who it is for, and why they built it', fallback: 'What problem does this project solve, and who is it for?' },
    { topic: 'their own role: which parts they personally built', fallback: 'Which part of this project did you build yourself?' },
    { topic: 'one technology from the tech stack: why they chose it and what it does in this project', fallback: 'Why did you pick one of the technologies in your stack for this project?' },
    { topic: 'how one main feature works, step by step, from what the user does to the result they see', fallback: 'Can you walk me through how one main feature works, step by step?' },
    { topic: 'one problem or bug they ran into while building it and how they fixed it', fallback: 'What was one problem you ran into while building it, and how did you fix it?' },
    { topic: 'how they tested that it works, and what they would improve or add next', fallback: 'How did you check that the project works, and what would you add next?' },
    // Round 2
    { topic: 'the data: what information the project stores, where, and how it is organised', fallback: 'What data does your project store, and how is it organised?' },
    { topic: 'the user interface: how the screens are built and how a user moves through the app', fallback: 'How did you build the screens a user sees, and how do they move between them?' },
    { topic: 'how the frontend and backend talk to each other, using one real request as the example', fallback: 'Can you explain how your frontend sends a request to your backend, using one example?' },
    { topic: 'login and safety: how users sign in and how their data is kept safe', fallback: 'How do users log in, and how do you keep their data safe?' },
    { topic: 'one design decision they made, and what they would do differently now', fallback: 'What is one design decision you made, and would you do it differently now?' },
    { topic: 'deployment: where the project runs and how they put it online', fallback: 'Where is your project hosted, and how did you put it online?' },
    // Round 3
    { topic: 'an outside service, library or API the project depends on, and why they used it', fallback: 'Which outside library or API does your project depend on, and why did you use it?' },
    { topic: 'how the project handles errors or wrong input from the user', fallback: 'What happens in your project when something goes wrong or the user enters bad input?' },
    { topic: 'speed: any part that was slow, and how they made it faster or would make it faster', fallback: 'Was any part of your project slow, and how did you or would you make it faster?' },
    { topic: 'the piece of code they are most proud of, and what it does', fallback: 'Which piece of code in this project are you most proud of, and what does it do?' },
    { topic: 'how they organised their work: planning, version control with Git, and keeping the code tidy', fallback: 'How did you plan and organise your work, and did you use Git?' },
    { topic: 'what they learned from building it, and how they would explain the project to a non-technical person', fallback: 'What did you learn from this project, and how would you explain it to a non-technical person?' }
];

const TOPICS_PER_ROUND = 6;
const QUESTIONS_PER_TOPIC = 2;
const TOTAL_QUESTIONS = TOPICS_PER_ROUND * QUESTIONS_PER_TOPIC;

// Round 1 topics, also used for sessions saved before rounds existed.
const DEFAULT_TOPIC_INDEXES = [0, 1, 2, 3, 4, 5];
const INTERROGATION_TOPICS = DEFAULT_TOPIC_INDEXES.map((i) => TOPIC_POOL[i].topic);

// Picks the topics for the next round on a project: the ones used least so
// far across its earlier rounds, ties broken by pool order, then kept in pool
// order so the interview still flows from big picture to details.
const pickRoundTopicIndexes = (previousRounds = []) => {
    const useCount = TOPIC_POOL.map(() => 0);
    previousRounds.forEach((indexes) => {
        (indexes && indexes.length ? indexes : DEFAULT_TOPIC_INDEXES).forEach((i) => {
            if (useCount[i] !== undefined) useCount[i]++;
        });
    });
    return TOPIC_POOL.map((_, i) => i)
        .sort((a, b) => useCount[a] - useCount[b] || a - b)
        .slice(0, TOPICS_PER_ROUND)
        .sort((a, b) => a - b);
};

const topicsFor = (topicIndexes) =>
    (topicIndexes && topicIndexes.length === TOPICS_PER_ROUND ? topicIndexes : DEFAULT_TOPIC_INDEXES).map((i) => TOPIC_POOL[i]);

// What the panelist should do on this turn, given how many questions have
// already been asked, which topics this round covers, and which round it is.
const buildInterviewerGuide = (questionsAsked, topicIndexes, round = 1) => {
    if (questionsAsked >= TOTAL_QUESTIONS) {
        return 'All topics are covered. Do not ask another question. Briefly acknowledge their last answer, thank them in one sentence, and tell them to click "End & Grade" to see their report.';
    }

    const topics = topicsFor(topicIndexes);
    const topicNumber = Math.floor(questionsAsked / QUESTIONS_PER_TOPIC) + 1;
    const topic = topics[topicNumber - 1].topic;
    const isFollowUp = questionsAsked % QUESTIONS_PER_TOPIC !== 0;

    // No "question N of 12" counter here: a live test showed that near the
    // end the model treats the count as a cue to wrap up early.
    const keepGoing = 'The interview is not over: a separate closing turn comes later, so do not end the interview, say goodbye, or mention a report.';

    if (questionsAsked === 0) {
        const opening = round > 1
            ? `This is round ${round} of practice on this project, with new topics, and the candidate has not answered anything in this round yet, so don't react to an answer. Tell them in a few words that this round covers new topics, then ask a simple opening question`
            : `This is the start of the interview and the candidate has not answered anything yet, so don't react to an answer. Greet them in a few words, then ask a simple opening question`;
        return `${opening} on topic 1 of ${TOPICS_PER_ROUND}: ${topic}.`;
    }
    if (isFollowUp) {
        return `Ask ONE simple follow-up on topic ${topicNumber} (${topic}) about something specific they just said. If they already covered it well, ask about a different simple detail of the same topic. Do not go deeper than this. ${keepGoing}`;
    }
    return `Move to topic ${topicNumber} of ${TOPICS_PER_ROUND}: ${topic}. Ask a fresh, simple opening question on this topic. Do not continue the previous topic. ${keepGoing}`;
};

const fallbackQuestion = (questionsAsked, topicIndexes) => {
    const topics = topicsFor(topicIndexes);
    return topics[Math.min(Math.floor(questionsAsked / QUESTIONS_PER_TOPIC), topics.length - 1)].fallback;
};

// Safety net: if the model still writes a bracketed plan/guide/step note into
// its reply, drop it so it never reaches the stored transcript or the UI.
const LEAKED_NOTE = /\[\s*(interviewer guide|current step|interview plan|note)\b[^\]]*(\]|$)/gi;
const stripLeakedNotes = (text) => (text || '').replace(LEAKED_NOTE, '').replace(/\n{3,}/g, '\n\n').trim();

// True if a reply actually asks the candidate something. A live test showed
// the model sometimes replies with only a reaction ("Good, that's clear."),
// which stalls the interview, so the service regenerates such replies once.
const asksQuestion = (text) => /\?|\b(walk me through|tell me|explain|describe)\b/i.test(text || '');

// True if a reply tries to close the interview ("out of time", "feedback
// report", "End & Grade"). Only the final turn may do that.
const endsInterview = (text) =>
    /\b(out of time|wrap (things|this|it) up|wraps up|feedback report|end\s*&\s*grade|thank(s| you) for (walking|your time|talking))/i.test(text || '');

// A mid-interview reply is usable only if it asks something and doesn't
// try to end the interview. The closing turn is always accepted.
const isUsableReply = (text, questionsAsked) =>
    questionsAsked >= TOTAL_QUESTIONS || (asksQuestion(text) && !endsInterview(text));

module.exports = {
    TOPIC_POOL,
    TOPICS_PER_ROUND,
    DEFAULT_TOPIC_INDEXES,
    INTERROGATION_TOPICS,
    pickRoundTopicIndexes,
    QUESTIONS_PER_TOPIC,
    TOTAL_QUESTIONS,
    buildInterviewerGuide,
    stripLeakedNotes,
    asksQuestion,
    endsInterview,
    isUsableReply,
    fallbackQuestion
};
