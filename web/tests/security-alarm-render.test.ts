import { render } from 'svelte/server';
import { describe, expect, it } from 'vitest';
import ChatQuestion from '../src/lib/components/chat/ChatQuestion.svelte';
import NowWaitingList from '../src/lib/components/now/NowWaitingList.svelte';
import QuestionAnswer from '../src/lib/components/overview/QuestionAnswer.svelte';

/* Card 6B3F41C9: what a person actually reads, rendered on the server. */
const WORD = 'Sicherheitsalarm';
const question = (alarm?: boolean) => ({ id: 'q', taskID: 't', prompt: 'Fremde Anmeldung. Warst du das?', options: [], blocking: true, askedByType: 'Integration', askedByLabel: 'Watch', state: 'open', version: 1, createdAt: '2026-12-25T10:00:00Z', alarm });
const waiting = (alarm?: boolean) => ({ kind: 'question' as const, id: 'q', projectID: 'p', taskID: 't', taskTitle: 'Server', text: 'Warst du das?', createdAt: '2026-12-25T10:00:00Z', alarm });

const views: [string, (alarm?: boolean) => string][] = [
	['card chat', (alarm) => render(ChatQuestion, { props: { question: question(alarm) as never, forMe: true, canAnswer: true, onopen: () => {} } }).body],
	['now list', (alarm) => render(NowWaitingList, { props: { items: [waiting(alarm)], now: new Date('2026-12-25T11:00:00Z') } }).body],
	['question frame', (alarm) => render(QuestionAnswer, { props: { prompt: 'Warst du das?', options: [], alarm, onanswer: async () => true } as never }).body]
];

describe.each(views)('security alarm in the %s', (_name, html) => {
	it('says so for an alarm', () => expect(html(true)).toContain(WORD));
	it('stays quiet for an ordinary question', () => expect(html(undefined)).not.toContain(WORD));
});
