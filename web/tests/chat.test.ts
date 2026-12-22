import { describe, expect, it } from 'vitest';
import { ApiError, type ChatThread, type ChatThreads, type ChatUnread, type FeedItem, type Question } from '../src/lib/api';
import {
	announceNew, applyRead, applyReadToUnread, cardKey, chatTime, classifySendError, filterThreads, forYouTotal, lastLine, orderThreads, pickThread,
	questionForMe, questionHeadText, questionsOpenText, roleRequestFor, eventLine, timeline, senderLine, taskIDOfKey, threadHint, unreadOf, unreadText, type ChatMessage
} from '../src/lib/chat';
import { t } from '../src/lib/i18n/index';

const T1 = '0DCBB03D-997B-4C08-80CB-9FBD69226644';
const T2 = '1ECBB03D-997B-4C08-80CB-9FBD69226655';
const P = '2FCBB03D-997B-4C08-80CB-9FBD69226666';
const thread = (o: Partial<ChatThread>): ChatThread => ({ key: 'project', kind: 'project', title: 'Projekt', unread: 0, openQuestions: 0, openQuestionForMe: false, canWrite: true, ...o });
const card = (id: string, o: Partial<ChatThread> = {}): ChatThread => thread({ key: cardKey(id), kind: 'card', taskID: id, title: `Karte ${id.slice(0, 2)}`, ...o });
const threads = (list: ChatThread[], o: Partial<ChatThreads> = {}): ChatThreads => ({ projectID: P, role: 'edit', canWriteProjectChat: true, canWriteCards: true, unreadTotal: list.reduce((n, x) => n + x.unread, 0), threads: list, ...o });

describe('thread keys', () => {
	it('builds and reads task keys', () => {
		expect(cardKey(T1)).toBe(`task:${T1}`);
		expect(taskIDOfKey(`task:${T1}`)).toBe(T1);
		expect(taskIDOfKey('project')).toBeNull();
		expect(taskIDOfKey('task:')).toBeNull();
	});
});

describe('list order and filter', () => {
	const list = [card(T1, { unread: 2 }), thread({ unread: 0 }), card(T2)];
	it('keeps the project chat on top, cards as the server sent them', () => {
		const { project, cards } = orderThreads(list);
		expect(project?.key).toBe('project');
		expect(cards.map((c) => c.taskID)).toEqual([T1, T2]);
	});
	it('"Nur neue" hides quiet cards but never the project chat', () => {
		expect(filterThreads(list, 'all')).toHaveLength(3);
		expect(filterThreads(list, 'unread').map((x) => x.key)).toEqual([`task:${T1}`, 'project']);
	});
	it('picks the wanted thread, else the project chat, else the first', () => {
		expect(pickThread(list, `task:${T2}`)?.key).toBe(`task:${T2}`);
		expect(pickThread(list, 'task:gibtsnicht')?.key).toBe('project');
		expect(pickThread([card(T1)], undefined)?.key).toBe(`task:${T1}`);
		expect(pickThread([], undefined)).toBeNull();
	});
});

describe('role rules and hints (concept 10.3)', () => {
	it('words per case, verbatim', () => {
		expect(threadHint(thread({ canWrite: false }), 'read')).toBe('Du kannst hier mitlesen. Zum Schreiben brauchst du die Rolle ‚Bearbeiten‘.');
		expect(threadHint(thread({ canWrite: false }), 'comment')).toBe('Im Projekt-Chat liest du mit. Hier schreibt, wer die Rolle ‚Bearbeiten‘ hat. In den Gesprächen an Karten kannst du weiterschreiben.');
		expect(threadHint(card(T1, { canWrite: false }), 'read')).toBe('Du kannst hier mitlesen. Zum Schreiben an Karten brauchst du die Rolle ‚Kommentieren‘.');
	});
	it('no hint where writing is allowed, and never the "Bearbeiten" hint in a card conversation', () => {
		expect(threadHint(thread({ canWrite: true }), 'edit')).toBeNull();
		expect(threadHint(card(T1, { canWrite: true }), 'comment')).toBeNull();
		expect(threadHint(card(T1, { canWrite: false }), 'comment')).not.toContain('Bearbeiten');
	});
});

describe('words in the list and the question box', () => {
	it('counts', () => {
		expect(unreadText(2)).toBe('2 neu');
		expect(questionsOpenText(1)).toBe('1 Rückfrage offen');
		expect(questionsOpenText(3)).toBe('3 Rückfragen offen');
	});
	it('question head says "deine" only when the question is for the person', () => {
		expect(questionHeadText('Claude', true)).toBe('Rückfrage von Claude (Agent) · wartet auf deine Entscheidung');
		expect(questionHeadText('Claude', false)).toBe('Rückfrage von Claude (Agent) · wartet auf eine Entscheidung');
		expect(questionHeadText(null, true)).toBe('Rückfrage von Agent · wartet auf deine Entscheidung');
		expect(questionHeadText('Claude (Agent)', false)).toBe('Rückfrage von Claude (Agent) · wartet auf eine Entscheidung');
	});
	it('last message line names the sender; references show titles', () => {
		const at = '2026-12-05T18:52:00Z';
		expect(lastLine(thread({ lastMessage: { authorName: 'Vaty', authorKind: 'person', body: 'Kann ich das sehen?', createdAt: at } }), 'Lino')).toBe('Vaty: Kann ich das sehen?');
		expect(lastLine(thread({ lastMessage: { authorName: 'Lino', authorKind: 'person', body: 'Ja', createdAt: at } }), 'Lino')).toBe('Du: Ja');
		expect(lastLine(thread({ lastMessage: { authorName: 'Claude', authorKind: 'agent', body: 'Fertig', createdAt: at } }), 'Lino')).toBe('Claude (Agent): Fertig');
		expect(lastLine(thread({ lastMessage: { authorName: null, authorKind: null, body: `Siehe #[Deploy](task:${T1})`, createdAt: at } }), 'Lino')).toBe('Jemand: Siehe #Deploy');
		expect(lastLine(thread({ lastMessage: null }), 'Lino')).toBeNull();
		const long = lastLine(thread({ lastMessage: { authorName: 'A', authorKind: 'person', body: 'x'.repeat(300), createdAt: at } }), 'Lino')!;
		expect(long.length).toBeLessThanOrEqual(90);
		expect(long.endsWith('…')).toBe(true);
	});
});

describe('time', () => {
	const now = new Date(2026, 11, 6, 20, 0);
	it('today, yesterday, older', () => {
		expect(chatTime(new Date(2026, 11, 6, 18, 52).toISOString(), now)).toBe('Heute, 18:52');
		expect(chatTime(new Date(2026, 11, 5, 16, 5).toISOString(), now)).toBe('Gestern, 16:05');
		expect(chatTime(new Date(2026, 10, 30, 9, 0).toISOString(), now)).toBe('Mo., 30.11.');
		expect(chatTime(undefined, now)).toBe('');
		expect(chatTime('kaputt', now)).toBe('');
	});
});

describe('read state', () => {
	it('zeroes the thread and lowers the total, nothing else', () => {
		const before = threads([thread({ unread: 1 }), card(T1, { unread: 2 }), card(T2, { unread: 4 })]);
		const after = applyRead(before, `task:${T1}`);
		expect(after.threads.map((x) => x.unread)).toEqual([1, 0, 4]);
		expect(after.unreadTotal).toBe(5);
		expect(before.unreadTotal).toBe(7);
		expect(applyRead(before, 'task:fehlt')).toBe(before);
	});
	const unread: ChatUnread = {
		total: 5,
		projects: [{ projectID: P, unread: 3 }, { projectID: 'other', unread: 2 }],
		forYou: [{ projectID: P, projectName: 'Todolino', key: `task:${T1}`, taskID: T1, title: 'Karte', unread: 2, reason: 'mention' }]
	};
	it('lowers the per-project count, drops empty projects and the for-you entry', () => {
		const a = applyReadToUnread(unread, P, `task:${T1}`, 2);
		expect(a).toEqual({ total: 3, projects: [{ projectID: P, unread: 1 }, { projectID: 'other', unread: 2 }], forYou: [] });
		const b = applyReadToUnread(unread, P, 'project', 3);
		expect(b.projects).toEqual([{ projectID: 'other', unread: 2 }]);
		expect(b.forYou).toHaveLength(1);
		expect(applyReadToUnread(unread, P, 'project', 0)).toBe(unread);
		expect(applyReadToUnread(unread, P, 'project', 99).total).toBe(0);
	});
	it('reads the count of a project and the for-you total', () => {
		expect(unreadOf(unread, P)).toBe(3);
		expect(unreadOf(unread, 'x')).toBe(0);
		expect(unreadOf(null, P)).toBe(0);
		expect(forYouTotal(2, unread)).toBe(3);
		expect(forYouTotal(2, null)).toBe(2);
	});
});

describe('sending errors', () => {
	it('offline waits, a silent server fails, a refusal is rejected', () => {
		expect(classifySendError(new TypeError('Failed to fetch'), false)).toBe('waiting');
		expect(classifySendError(new TypeError('Failed to fetch'), true)).toBe('failed');
		expect(classifySendError(new ApiError(503), true)).toBe('failed');
		expect(classifySendError(new ApiError(429), true)).toBe('failed');
		expect(classifySendError(new ApiError(403, 'forbidden'), true)).toBe('rejected');
		expect(classifySendError(new ApiError(422, 'validation'), true)).toBe('rejected');
	});
});

describe('announcing new messages', () => {
	const m = (id: string, authorID: string, authorName = 'Vaty'): ChatMessage => ({ id, authorID, authorName, authorKind: 'person', body: 'x', createdAt: '2026-12-06T10:00:00Z' });
	it('says nothing for the first load, own or known messages', () => {
		expect(announceNew(null, [m('1', 'u')], 'me')).toBeNull();
		expect(announceNew([m('1', 'u')], [m('1', 'u')], 'me')).toBeNull();
		expect(announceNew([m('1', 'u')], [m('1', 'u'), m('2', 'me')], 'me')).toBeNull();
	});
	it('names the author for one, counts for several', () => {
		expect(announceNew([], [m('1', 'u', 'Vaty')], 'me')).toBe('Neue Nachricht von Vaty');
		expect(announceNew([], [m('1', 'u'), m('2', 'v')], 'me')).toBe('2 neue Nachrichten');
	});
});

describe('wording is the concept wording', () => {
	it('offline and error lines', () => {
		expect(t('chat.offline')).toBe('Keine Verbindung. Du kannst weiterschreiben. Nachrichten werden gesendet, sobald du wieder online bist.');
		expect(t('chat.waiting')).toBe('Wartet auf Verbindung · wird von selbst gesendet');
		expect(t('chat.failed')).toBe('Nicht gesendet: Der Server hat nicht geantwortet. Dein Text bleibt hier stehen.');
		expect(t('chat.sentHint', { time: '19:42' })).toBe('Gesendet 19:42 · Der Agent liest das bei seinem nächsten Schritt.');
		expect(t('chat.empty')).toBe('Noch keine Nachrichten in diesem Projekt. Schreib die erste Nachricht ans Team. Gespräche an Karten erscheinen hier von selbst.');
	});
});

// ---- Nachforderung f-5270e5cd -------------------------------------------------------------------------------------
const ME = '3AAAB03D-997B-4C08-80CB-9FBD69226677';
const question = (o: Partial<Question> = {}): Question => ({ id: 'q1', taskID: T1, askedByType: 'Integration', prompt: 'Weiter?', options: [], blocking: false, state: 'open', version: 1, ...o });

describe('B1/B2 question head', () => {
	it('"deine" only when the question is addressed to the person themselves (B1)', () => {
		expect(questionForMe(question({ assigneeID: ME }), ME)).toBe(true);
		expect(questionForMe(question({ assigneeID: ME.toLowerCase() }), ME)).toBe(true);
		expect(questionForMe(question({ assigneeID: null }), ME)).toBe(false);
		expect(questionForMe(question({ assigneeID: T2 }), ME)).toBe(false);
		expect(questionForMe(question(), undefined)).toBe(false);
	});
	it('a person asking is named without "(Agent)", an agent keeps it (B2)', () => {
		expect(questionHeadText('Anna Eigentum', false, true)).toBe('Rückfrage von Anna Eigentum · wartet auf eine Entscheidung');
		expect(questionHeadText('Anna Eigentum', true, true)).toBe('Rückfrage von Anna Eigentum · wartet auf deine Entscheidung');
		expect(questionHeadText('Claude', false, false)).toBe('Rückfrage von Claude (Agent) · wartet auf eine Entscheidung');
		expect(questionHeadText(null, false, true)).toBe('Rückfrage von Jemand · wartet auf eine Entscheidung');
	});
	it('sender line: person without suffix, agent with, "Du" for yourself, and a blank before the time (B8)', () => {
		expect(senderLine({ authorName: 'Anna', authorKind: 'person' }, 'Lino', 'Heute, 18:43')).toBe('Anna · Heute, 18:43');
		expect(senderLine({ authorName: 'Lino', authorKind: 'person' }, 'Lino', 'Heute, 18:43')).toBe('Du · Heute, 18:43');
		expect(senderLine({ authorName: 'Claude', authorKind: 'agent' }, 'Lino', '')).toBe('Claude (Agent)');
	});
});

describe('B3 role request', () => {
	it('asks for the role the blocked conversation needs, nothing where writing is allowed', () => {
		expect(roleRequestFor(thread({ kind: 'project', canWrite: false }), 'read')).toBe('edit');
		expect(roleRequestFor(thread({ kind: 'project', canWrite: false }), 'comment')).toBe('edit');
		expect(roleRequestFor(card(T1, { canWrite: false }), 'read')).toBe('comment');
		expect(roleRequestFor(card(T1, { canWrite: true }), 'comment')).toBeNull();
		expect(roleRequestFor(thread({ kind: 'project', canWrite: true }), 'edit')).toBeNull();
	});
	it('the button words follow the concept', () => {
		expect(t('chat.roleRequest.edit')).toBe('Rolle ‚Bearbeiten‘ anfragen');
		expect(t('chat.roleRequest.comment')).toBe('Rolle ‚Kommentieren‘ anfragen');
		expect(t('chat.roleRequest.sent', { role: 'Bearbeiten' })).toBe('Angefragt: Rolle ‚Bearbeiten‘. Wer das Projekt verwaltet, sieht sie unter „Für dich“ und kann dir die Rolle geben.');
	});
});

describe('B4 event lines in the project chat', () => {
	const item = (kind: string, o: Partial<FeedItem> = {}): FeedItem => ({ id: `e-${kind}`, source: 'task', projectID: P, projectName: 'Chatraum', taskID: T1, taskTitle: 'Deploy prüfen', sequence: 1, actorType: 'Integration', actorID: T2, actorName: 'Claude', kind, createdAt: '2026-12-05T18:52:00Z', ...o });
	it('review, question and done become one calm line each; everything else stays out', () => {
		expect(eventLine(item('review.requested'))).toBe('Claude (Agent) hat ein Review angefragt: #Deploy prüfen');
		expect(eventLine(item('question.asked', { actorType: 'Person', actorName: 'Anna' }))).toBe('Anna hat eine Rückfrage gestellt: #Deploy prüfen');
		expect(eventLine(item('task.status_changed', { actorType: 'Person', actorName: 'Anna' }), { done: true })).toBe('Anna hat die Karte erledigt: #Deploy prüfen');
		expect(eventLine(item('task.status_changed'), { done: false })).toBeNull();
		expect(eventLine(item('task.status_changed'))).toBeNull();
		expect(eventLine(item('comment.created'))).toBeNull();
		expect(eventLine(item('progress.posted'))).toBeNull();
	});
	it('an event on a card the person may not read shows "Karte ohne Zugriff"', () => {
		expect(eventLine(item('review.requested', { taskTitle: null }))).toBe('Claude (Agent) hat ein Review angefragt: Karte ohne Zugriff');
	});
	it('the timeline merges messages and events by time', () => {
		const msgs: ChatMessage[] = [
			{ id: 'm1', authorID: ME, authorName: 'Lino', authorKind: 'person', body: 'Hallo', createdAt: '2026-12-05T18:00:00Z' },
			{ id: 'm2', authorID: ME, authorName: 'Lino', authorKind: 'person', body: 'Danke', createdAt: '2026-12-05T19:00:00Z' }
		];
		const out = timeline(msgs, [item('review.requested')]);
		expect(out.map((x) => (x.type === 'message' ? x.message.id : x.id))).toEqual(['m1', 'e-review.requested', 'm2']);
	});
});

describe('done line in the project chat (card 6CE66748)', () => {
	const change = (id: string, sequence: number, minute: number, taskID = 't1'): FeedItem => ({
		id, source: 'task', projectID: 'p1', projectName: 'P', taskID, taskTitle: 'Packen', sequence,
		actorType: 'Person', actorID: 'u1', actorName: 'Anna', kind: 'task.status_changed',
		createdAt: `2026-12-22T10:0${minute}:00Z`
	});
	const ids = (events: FeedItem[], done = ['t1']) => timeline([], events, new Set(done)).map((e) => (e.type === 'event' ? e.id : ''));

	it('shows one line after take over, review and accept, the newest change', () => {
		// The feed answers newest first.
		expect(ids([change('accept', 3, 3), change('review', 2, 2), change('claim', 1, 1)])).toEqual(['accept']);
	});
	it('takes the higher sequence when two changes share a time', () => {
		expect(ids([change('claim', 1, 1), change('accept', 2, 1)])).toEqual(['accept']);
		expect(ids([change('accept', 2, 1), change('claim', 1, 1)])).toEqual(['accept']);
	});
	it('keeps one line per done card and none for an open one', () => {
		const events = [change('b', 1, 2, 't2'), change('a', 2, 3), change('open', 1, 4, 't3'), change('old', 1, 1)];
		expect(ids(events, ['t1', 't2'])).toEqual(['b', 'a']);
	});
});
