const { test } = require('node:test');
const assert = require('node:assert/strict');
const { toGroqChatMessages } = require('../services/geminiService');

test('toGroqChatMessages maps Gemini roles to OpenAI-style roles in order', () => {
    const messages = toGroqChatMessages({
        systemInstruction: 'You are an interviewer.',
        history: [
            { role: 'user', text: 'Project: Resume Optimizer' },
            { role: 'model', text: 'What does it do?' }
        ],
        message: 'It scores resumes.'
    });

    assert.deepEqual(messages, [
        { role: 'system', content: 'You are an interviewer.' },
        { role: 'user', content: 'Project: Resume Optimizer' },
        { role: 'assistant', content: 'What does it do?' },
        { role: 'user', content: 'It scores resumes.' }
    ]);
});

test('toGroqChatMessages works for the first turn with no history', () => {
    const messages = toGroqChatMessages({ systemInstruction: 'sys', message: 'Begin the interview now.' });

    assert.deepEqual(messages, [
        { role: 'system', content: 'sys' },
        { role: 'user', content: 'Begin the interview now.' }
    ]);
});
