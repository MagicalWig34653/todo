import { describe, expect, it } from 'vitest';
import { createApi, type FetchLike, type AssistantChatAction, type AssistantChatMessage, type AssistantChatStatus, type AssistantConversationSummary } from '../src/lib/api';
import {
	announceAnswers, canWithdraw, composerHint, composerPlaceholder, runnerBox, runnerGap, contextLine, contextPayload, conversationLine, deriveContext, grantableUsers, limitText, messageNotice, needsPolling, panelView,
	pendingQuestion, requestStep, routeOf, routeLabel, apiReason, apiUsage, runnerReason, sendBlocked, fieldNotice, noticeAtField, canAskOverApi, sendBody, sourceLabel, suggestions, textTooLong, MAX_TEXT, actionView
} from '../src/lib/sideAssistant';
import { t } from '../src/lib/i18n/index';

const P = '2FCBB03D-997B-4C08-80CB-9FBD69226666';
const T1 = '0DCBB03D-997B-4C08-80CB-9FBD69226644';
const T2 = '1ECBB03D-997B-4C08-80CB-9FBD69226655';
const U = '3ACBB03D-997B-4C08-80CB-9FBD69226677';

const status = (o: Partial<AssistantChatStatus> = {}): AssistantChatStatus => ({ available: true, runner: 'online', requested: false, canAskLino: true, declined: false, paired: true, notify: false, ...o });
const msg = (o: Partial<AssistantChatMessage>): AssistantChatMessage => ({ id: 'm1', conversationID: 'c1', role: 'user', text: 'Frage', createdAt: '2026-12-07T10:00:00Z', state: 'answered', ...o });

function recorder(...responses: Response[]) {
	const calls: { url: string; init?: RequestInit }[] = [];
	let i = 0;
	const fetchFn: FetchLike = async (url, init) => {
		calls.push({ url, init });
		return responses[Math.min(i++, responses.length - 1)].clone();
	};
	return { calls, api: createApi(fetchFn) };
}

describe('assistant api (spec 10b, /v1/assistant/...)', () => {
	it('reads the status and asks Lino with POST', async () => {
		const { calls, api } = recorder(Response.json(status({ available: false })), Response.json({ requested: true }));
		expect((await api.assistantChatStatus()).available).toBe(false);
		expect(await api.requestAssistantAccess()).toEqual({ requested: true });
		expect(calls[0].url).toBe('/v1/assistant/status');
		expect(calls[1].url).toBe('/v1/assistant/access-requests');
		expect(calls[1].init?.method).toBe('POST');
	});
	it('lists, opens and deletes conversations', async () => {
		const { calls, api } = recorder(Response.json([]), Response.json({ conversation: {}, messages: [] }), new Response(null, { status: 204 }));
		await api.assistantConversations();
		await api.assistantConversation('c1');
		await api.deleteAssistantConversation('c1');
		expect(calls.map((c) => c.url)).toEqual(['/v1/assistant/conversations', '/v1/assistant/conversations/c1', '/v1/assistant/conversations/c1']);
		expect(calls[2].init?.method).toBe('DELETE');
	});
	it('sends a question with the idempotency key in the body, and withdraws or retries by message id', async () => {
		const { calls, api } = recorder(Response.json({ conversationID: 'c1', message: msg({}) }), Response.json(msg({})), Response.json(msg({})));
		await api.sendAssistantMessage({ text: 'Hallo', clientUUID: 'u-1', context: { projectID: P } });
		await api.withdrawAssistantMessage('m1');
		await api.retryAssistantMessage('m1');
		expect(calls[0].url).toBe('/v1/assistant/messages');
		expect(JSON.parse(String(calls[0].init?.body))).toEqual({ text: 'Hallo', clientUUID: 'u-1', context: { projectID: P } });
		expect(calls[1].url).toBe('/v1/assistant/messages/m1/withdraw');
		expect(calls[2].url).toBe('/v1/assistant/messages/m1/retry');
	});
	it('manages accounts and requests in the administration', async () => {
		const { calls, api } = recorder(Response.json({ accounts: [], requests: [] }), Response.json({}), new Response(null, { status: 204 }), Response.json({}));
		await api.assistantAdmin();
		await api.grantAssistantAccount(U);
		await api.revokeAssistantAccount(U);
		await api.decideAssistantRequest('r1', true);
		expect(calls.map((c) => `${c.init?.method ?? 'GET'} ${c.url}`)).toEqual([
			'GET /v1/admin/assistant-access',
			`PUT /v1/admin/assistant-access/accounts/${U}`,
			`DELETE /v1/admin/assistant-access/accounts/${U}`,
			'POST /v1/admin/assistant-access/requests/r1/decide'
		]);
		expect(JSON.parse(String(calls[3].init?.body))).toEqual({ approve: true });
	});
});

describe('context (concept 10.4)', () => {
	it('a card wins over the project, the project over nothing', () => {
		expect(deriveContext({ project: { id: P, name: 'Todolino' }, card: null })).toEqual({ kind: 'project', projectID: P, label: 'Todolino' });
		expect(deriveContext({ project: { id: P, name: 'Todolino' }, card: { id: T1, title: 'Deploy', projectID: P } })).toEqual({ kind: 'task', projectID: P, id: T1, label: 'Deploy' });
		expect(deriveContext({ project: null, card: null })).toEqual({ kind: 'none' });
	});
	it('names the context in the "Bezieht sich auf" chip', () => {
		expect(contextLine({ kind: 'project', projectID: P, label: 'Todolino' })).toBe('Projekt Todolino');
		expect(contextLine({ kind: 'task', id: T1, projectID: P, label: 'Deploy' })).toBe('Karte Deploy');
		expect(contextLine({ kind: 'none' })).toBeNull();
	});
	it('builds the payload from the context and the # references of the text', () => {
		const text = `Was ist mit #[Deploy](task:${T2}) und #[Deploy](task:${T2}) los?`;
		expect(contextPayload({ kind: 'project', projectID: P, label: 'X' }, text)).toEqual({ projectID: P, linkedTaskIDs: [T2] });
		expect(contextPayload({ kind: 'task', id: T1, projectID: P, label: 'X' }, `#[Selbst](task:${T1})`)).toEqual({ projectID: P, taskID: T1 });
		expect(contextPayload({ kind: 'none' }, 'ohne')).toBeUndefined();
	});
});

describe('send body', () => {
	it('trims the text and leaves out an unset conversation and context', () => {
		expect(sendBody({ text: '  Hallo  ', conversationID: null, clientUUID: 'u', context: { kind: 'none' } })).toEqual({ text: 'Hallo', clientUUID: 'u' });
		expect(sendBody({ text: 'Hi', conversationID: 'c1', clientUUID: 'u', context: { kind: 'project', projectID: P, label: 'X' } })).toEqual({
			text: 'Hi', conversationID: 'c1', clientUUID: 'u', context: { projectID: P }
		});
	});
	it('knows the 4000 character limit', () => {
		expect(textTooLong('a'.repeat(MAX_TEXT))).toBe(false);
		expect(textTooLong('a'.repeat(MAX_TEXT + 1))).toBe(true);
	});
});

describe('states and wording (concept 10.12)', () => {
	it('decides what the panel shows', () => {
		expect(panelView(null)).toBe('loading');
		expect(panelView(status({ available: false }))).toBe('blocked');
		expect(panelView(status())).toBe('ready');
	});
	it('the request button turns into "Angefragt" after the tap and for an old request', () => {
		expect(requestStep(status({ available: false }), false)).toBe('ask');
		expect(requestStep(status({ available: false }), true)).toBe('asked');
		expect(requestStep(status({ available: false, requested: true }), false)).toBe('asked');
		expect(requestStep(status({ available: false, canAskLino: false }), false)).toBe('none');
		expect(requestStep(status({ available: false, canAskLino: false, declined: true }), false)).toBe('declined');
		expect(t('assistantChat.blocked.title')).toBe('Der Assistent ist vorerst nur für Lino und Vaty da.');
		expect(t('assistantChat.blocked.hint')).toBe('Den Projekt-Chat kannst du wie gewohnt nutzen.');
		expect(t('assistantChat.blocked.ask')).toBe('Bei Lino anfragen');
		expect(t('assistantChat.blocked.asked')).toBe('Angefragt · Die Anfrage liegt bei Lino');
	});
	it('an open question shows the matching notice', () => {
		expect(messageNotice(msg({ state: 'answering', progress: 'Liest 14 Karten und den Projekt-Chat …' }))).toEqual({ kind: 'working', text: 'Liest 14 Karten und den Projekt-Chat …' });
		expect(messageNotice(msg({ state: 'sent' }))?.kind).toBe('working');
		expect(messageNotice(msg({ state: 'waiting', waitReason: 'runner_offline' }))).toEqual({ kind: 'runnerOffline' });
		expect(messageNotice(msg({ state: 'waiting', waitReason: 'limit', retryAt: new Date(2026, 11, 7, 22, 10).toISOString() }))).toEqual({ kind: 'limit', time: '22:10' });
		expect(messageNotice(msg({ state: 'failed', error: 'connection' }))).toEqual({ kind: 'failed' });
		expect(messageNotice(msg({ state: 'answered' }))).toBeNull();
		expect(messageNotice(msg({ role: 'assistant', state: 'answered' }))).toBeNull();
	});
	it('the texts are the ones of the concept', () => {
		expect(t('assistantChat.runnerOffline.title')).toBe('Runner nicht erreichbar.');
		expect(t('assistantChat.runnerOffline.body')).toBe('Deine Frage ist gespeichert. Sie wird beantwortet, sobald der Runner wieder da ist.');
		expect(t('assistantChat.withdraw')).toBe('Frage zurückziehen');
		expect(t('assistantChat.toProjectChat')).toBe('Zum Projekt-Chat');
		expect(t('assistantChat.cancel')).toBe('Abbrechen');
		expect(t('assistantChat.failed.body')).toBe('Die Antwort ist nicht angekommen. Die Verbindung wurde unterbrochen. Deine Frage ist gespeichert.');
		expect(t('assistantChat.retry')).toBe('Noch einmal senden');
		expect(t('assistantChat.empty.title')).toBe('Frag deinen Assistenten.');
		expect(t('assistantChat.empty.body')).toBe('Er kennt deine Projekte und Karten und antwortet nur dir. Er ändert nichts, bevor du es bestätigst.');
		expect(t('assistantChat.history.back')).toBe('‹ Zurück zum Gespräch');
		expect(t('assistantChat.history.new')).toBe('Neues Gespräch');
		expect(t('assistantChat.history.delete')).toBe('Löschen');
	});
	it('the limit text carries the time, or reads without it when the server sent none', () => {
		expect(limitText('22:10')).toBe('Die Claude-Abos sind gerade ausgelastet. Das liegt am Abo, nicht an Todolino. Voraussichtlich ab 22:10 geht es weiter. Deine Frage ist gespeichert und wird dann beantwortet.');
		expect(limitText('')).toBe('Die Claude-Abos sind gerade ausgelastet. Das liegt am Abo, nicht an Todolino. Deine Frage ist gespeichert und wird dann beantwortet.');
	});
	it('the line under the field names the runner', () => {
		expect(composerHint(status(), false)).toBe('Läuft über den Runner · ohne Begrenzung');
		// B8: the line under the field never contradicts the box above it
		expect(composerHint(status({ runner: 'offline' }), false)).toBe('Dein Mac ist nicht erreichbar · Fragen warten, bis er wieder da ist');
		expect(composerHint(status(), true)).toBe('Dein Mac ist nicht erreichbar · Fragen warten, bis er wieder da ist');
		expect(composerHint(status({ runner: 'offline', paired: false }), false)).toBe('Noch kein Mac verbunden · Fragen warten. Verbinden: Einstellungen › Agenten & Runner');
		// "Weitere Frage" only when one is already waiting, never in an empty conversation
		expect(composerPlaceholder(false)).toBe('Frag etwas …');
		expect(composerPlaceholder(true)).toBe('Weitere Frage … sie wartet mit');
	});
	it('only the open question can be withdrawn', () => {
		expect(canWithdraw(msg({ state: 'waiting' }))).toBe(true);
		expect(canWithdraw(msg({ state: 'answering' }))).toBe(true);
		expect(canWithdraw(msg({ state: 'answered' }))).toBe(false);
		expect(canWithdraw(msg({ state: 'failed' }))).toBe(false);
		expect(canWithdraw(msg({ role: 'assistant', state: 'answered' }))).toBe(false);
	});
	it('polls while a question has no answer, and finds that question', () => {
		const done = [msg({ id: 'a' }), msg({ id: 'b', role: 'assistant' })];
		expect(needsPolling(done)).toBe(false);
		expect(needsPolling([...done, msg({ id: 'c', state: 'waiting' })])).toBe(true);
		expect(needsPolling([...done, msg({ id: 'c', state: 'failed' })])).toBe(false);
		expect(pendingQuestion(done)).toBeNull();
		expect(pendingQuestion([...done, msg({ id: 'c', state: 'failed' })])?.id).toBe('c');
		expect(pendingQuestion([msg({ id: 'c', state: 'waiting' }), msg({ id: 'd', role: 'assistant' })])).toBeNull();
	});
	it('announces new answers for the screen reader, not the first load', () => {
		const a = msg({ id: 'a' });
		const answer = msg({ id: 'b', role: 'assistant', text: 'Zwei Punkte' });
		expect(announceAnswers(null, [a, answer])).toBeNull();
		expect(announceAnswers([a], [a])).toBeNull();
		expect(announceAnswers([a], [a, answer])).toBe('Der Assistent hat geantwortet.');
	});
	it('three questions to tap, matching the context', () => {
		expect(suggestions({ kind: 'project', projectID: P, label: 'Todolino' })).toEqual(['Was braucht mich heute?', 'Fasse das Projekt Todolino zusammen', 'Welche Karten sind überfällig?']);
		expect(suggestions({ kind: 'none' })).toHaveLength(3);
		expect(suggestions({ kind: 'task', id: T1, projectID: P, label: 'Deploy' })).toHaveLength(3);
	});
});

describe('sources and the list of earlier conversations', () => {
	it('names a card source with # and a project chat source with its date', () => {
		expect(sourceLabel({ kind: 'task', id: T1, title: 'Chat sichtbar machen' })).toBe('# Chat sichtbar machen');
		expect(sourceLabel({ kind: 'project', id: P, title: 'Todolino', date: '2026-12-02' })).toBe('Projekt-Chat · 2.12.');
		expect(sourceLabel({ kind: 'project', id: P, title: 'Todolino' })).toBe('Projekt-Chat');
	});
	it('one line per conversation: date, context, number of messages', () => {
		const now = new Date(2026, 11, 7, 20, 0);
		const c = (o: Partial<AssistantConversationSummary>): AssistantConversationSummary => ({
			id: 'c', title: 'Was ist offen?', createdAt: new Date(2026, 11, 7, 19, 20).toISOString(), updatedAt: new Date(2026, 11, 7, 19, 20).toISOString(), messageCount: 4, context: { kind: 'project', id: P, label: 'Todolino' }, ...o
		});
		expect(conversationLine(c({}), now)).toBe('Heute, 19:20 · Projekt Todolino · 4 Nachrichten');
		expect(conversationLine(c({ messageCount: 1, context: { kind: 'none' } }), now)).toBe('Heute, 19:20 · alle Projekte · 1 Nachricht');
		expect(conversationLine(c({ context: { kind: 'task', id: T1, label: 'Deploy' } }), now)).toBe('Heute, 19:20 · Karte Deploy · 4 Nachrichten');
	});
});

describe('administration', () => {
	it('offers only accounts that are not entered yet and not locked', () => {
		const users = [
			{ id: U, displayName: 'Vaty', isAdmin: false },
			{ id: 'u2', displayName: 'Mara', isAdmin: false },
			{ id: 'u3', displayName: 'Gesperrt', isAdmin: false, status: 'disabled' as const },
			{ id: 'u4', displayName: 'Lino', isAdmin: true }
		];
		const out = grantableUsers(users, [{ userID: 'u2', name: 'Mara' }]);
		expect(out.map((u) => u.id)).toEqual(['u4', U]);
	});
});

describe('no promise the server does not keep', () => {
	it('only the line added when a notification can arrive names one', async () => {
		const { assistantChat } = await import('../src/lib/i18n/de-assistant-chat.js').then((m) => ({ assistantChat: Object.values(m)[0] as Record<string, string> }));
		expect(Object.keys(assistantChat).filter((k) => /Mitteilung|benachrichtigt/.test(assistantChat[k]))).toEqual(['assistantChat.notifyThen']);
	});
});

describe('runner box (B1, B5)', () => {
	it('promises a notification only when one can arrive', () => {
		expect(runnerBox(status({ runner: 'offline' }), false)).toEqual({ title: 'Runner nicht erreichbar.', body: 'Deine Frage ist gespeichert. Sie wird beantwortet, sobald der Runner wieder da ist.' });
		expect(runnerBox(status({ runner: 'offline', notify: true }), false).body).toContain('Du bekommst dann eine Mitteilung.');
	});
	it('says what is missing when no runner answers this account at all', () => {
		expect(runnerBox(status({ runner: 'offline', paired: false }), false)).toEqual({ title: 'Noch kein Runner für dein Konto.', body: 'Deine Frage ist gespeichert. Sie wird beantwortet, sobald Lino seinen Runner für dich freigibt.' });
		expect(runnerBox(status({ runner: 'offline', paired: false }), true).body).toContain('Einstellungen › Agenten & Runner');
	});
});

describe('comment and order to the brain (chat 10c, concept 10.4/10.12)', () => {
	const action = (o: Partial<AssistantChatAction> = {}): AssistantChatAction => ({ kind: 'comment', state: 'proposed', text: 'Ich prüfe die Farben am Montag.', taskID: T1, taskTitle: 'Akzentfarbe', projectName: 'Todolino', canSend: true, ...o });
	const order = (o: Partial<AssistantChatAction> = {}) => action({ kind: 'brain_order', text: 'Mockups ergänzen', ...o });

	it('says what is not sent yet, where it goes and in whose name', () => {
		const c = actionView(action());
		expect(c.title).toBe('Kommentar · noch nicht gesendet');
		expect(c.wording).toBe('„Ich prüfe die Farben am Montag.“');
		expect(c.where).toBe('Sichtbar für alle Beteiligten · in deinem Namen');
		expect(c.target).toEqual({ card: 'Akzentfarbe', project: 'Projekt Todolino' });
		expect(c.sendLabel).toBe('Kommentar senden');
		const o = actionView(order());
		expect(o.title).toBe('Auftrag ans Brain · noch nicht gesendet');
		expect(o.wording).toBe('Mockups ergänzen');
		expect(o.where).toBe('In deinem Namen');
		expect(o.sendLabel).toBe('An das Brain senden');
	});
	it('after the tap it names the success and where the brain answers', () => {
		expect(actionView(order({ state: 'sent' }))).toMatchObject({ title: '✓ Auftrag ans Brain gesendet', where: 'Karte „Akzentfarbe“ · Das Brain meldet sich im Gespräch an der Karte.' });
		expect(actionView(action({ state: 'sent' }))).toMatchObject({ title: '✓ Kommentar gesendet', where: 'Karte „Akzentfarbe“ · sichtbar für alle Beteiligten.' });
	});
	it('names discarded, withdrawn and missing rights', () => {
		expect(actionView(action({ state: 'discarded' }))).toMatchObject({ title: 'Verworfen', where: 'Nichts wurde gesendet.' });
		expect(actionView(action({ state: 'withdrawn' })).where).toBe('Der Kommentar steht nicht mehr an der Karte „Akzentfarbe“.');
		expect(actionView(order({ state: 'withdrawn' })).where).toBe('An der Karte „Akzentfarbe“ steht jetzt, dass du den Auftrag zurückziehst.');
		// without the right the title must not promise a send
		expect(actionView(action({ canSend: false }))).toMatchObject({ title: 'Kommentar · du darfst dort nicht schreiben', where: '' });
		expect(actionView(order({ canSend: false })).title).toBe('Auftrag ans Brain · du darfst dort nicht schreiben');
		expect(actionView(action({ state: 'sent' })).target).toBeNull();
	});
	it('sends, discards and withdraws with POST on the answer', async () => {
		const { calls, api } = recorder(Response.json(msg({ role: 'assistant' })));
		await api.assistantAction('m1', 'send', 'Neu');
		await api.assistantAction('m1', 'discard');
		await api.assistantAction('m1', 'withdraw');
		expect(calls.map((c) => [c.url, c.init?.method, c.init?.body])).toEqual([
			['/v1/assistant/messages/m1/action/send', 'POST', '{"text":"Neu"}'],
			['/v1/assistant/messages/m1/action/discard', 'POST', '{}'],
			['/v1/assistant/messages/m1/action/withdraw', 'POST', '{}']
		]);
	});
});

describe('10c: a proposal that was already handled elsewhere', () => {
	it('says so instead of the generic error', async () => {
		const { errorMessage } = await import('#lib/i18n/index.js');
		expect(errorMessage('action_not_open')).toBe('Das wurde schon an anderer Stelle erledigt.');
	});
});

describe('a paired runner that cannot answer (ECBA4F15)', () => {
	const device = (o: Record<string, unknown> = {}) => ({ id: '1', label: 'Linos MacBook Pro', paired: true, revokedAt: null, activeRunCount: 0, bindings: [], capabilities: ['sprache'], disabledCapabilities: [], lastSeenAt: '2026-12-08T14:00:00Z', ...o });

	it('names the device and what it does not report; the newest one wins', () => {
		expect(runnerGap([device({ label: 'Wächter', capabilities: [], lastSeenAt: null }), device()])).toEqual({ name: 'Linos MacBook Pro', disabled: false });
	});
	it('says "switched off" when the capability is disabled for a device', () => {
		expect(runnerGap([device(), device({ label: 'Mini', capabilities: ['assistent'], disabledCapabilities: ['assistent'], lastSeenAt: null })])).toEqual({ name: 'Mini', disabled: true });
	});
	it('is null without an own paired device', () => {
		expect(runnerGap([device({ paired: false }), device({ revokedAt: '2026-12-01T00:00:00Z' })])).toBeNull();
	});
	it('says what is missing and where to change it, instead of "no runner"', () => {
		const s = status({ runner: 'offline', paired: false, gap: { name: 'Linos MacBook Pro', disabled: false } });
		expect(composerHint(s, false)).toBe('Dein Mac kann den Assistenten noch nicht · Fragen warten. Bitte den Runner auf dem Mac aktualisieren');
		expect(runnerBox(s, true)).toEqual({
			title: 'Dein Runner kann den Assistenten noch nicht.',
			body: 'Deine Frage ist gespeichert. „Linos MacBook Pro“ ist gekoppelt, meldet den Assistenten aber nicht. Aktualisiere den Runner auf diesem Mac und starte ihn neu; „todo-runner doctor“ im Terminal sagt, was fehlt.'
		});
		const off = status({ runner: 'offline', paired: false, gap: { name: 'Mini', disabled: true } });
		expect(composerHint(off, false)).toBe('Assistent auf deinem Mac abgeschaltet · Fragen warten. Einschalten: Runner neu koppeln');
		expect(runnerBox(off, false)).toEqual({
			title: 'Der Assistent ist für „Mini“ abgeschaltet.',
			body: 'Deine Frage ist gespeichert. Koppel den Runner unter Einstellungen › Agenten & Runner neu, dann ist er wieder an.'
		});
	});
});

describe('answer route: API or runner (card 152C59C9)', () => {
	const api = (o: Partial<AssistantChatStatus> = {}) => status({ route: 'api', api: { reason: null }, ...o });

	it('takes the stored choice and falls back to the runner', () => {
		expect(routeOf(status())).toBe('runner');
		expect(routeOf(api())).toBe('api');
		expect(routeLabel('api')).toBe('Assistent · API');
		expect(routeLabel(undefined)).toBe('Assistent · Runner');
	});
	it('names every reason in plain German', () => {
		expect(apiReason(api())).toBeNull();
		for (const reason of ['no_account_right', 'no_key', 'limit_reached', 'project_not_released'] as const) {
			expect(apiReason(api({ api: { reason } }))).toMatch(/\.$/);
			expect(apiReason(api({ api: { reason } }))).not.toContain('_');
		}
		expect(runnerReason(status())).toBeNull();
		expect(runnerReason(status({ runner: 'offline' }))).toBe('Dein Mac ist gerade aus.');
		expect(runnerReason(status({ runner: 'offline', paired: false }))).toBe('Kein Mac verbunden.');
	});
	it('blocks sending only for an unusable API, never for an offline runner', () => {
		expect(sendBlocked(api())).toBe(false);
		expect(sendBlocked(api({ api: { reason: 'no_key' } }))).toBe(true);
		expect(sendBlocked(status({ route: 'runner', runner: 'offline', api: { reason: 'no_key' } }))).toBe(false);
	});
	it('says at the field why, without switching by itself', () => {
		expect(fieldNotice(api())).toBeNull();
		expect(fieldNotice(api({ api: { reason: 'limit_reached' } }))).toMatchObject({ kind: 'apiBlocked', title: 'Monatslimit für die API erreicht.' });
		expect(fieldNotice(status({ route: 'runner', runner: 'offline', api: { reason: 'limit_reached' } }))).toMatchObject({ kind: 'nobody' });
		expect(routeOf(api({ api: { reason: 'no_key' } }))).toBe('api');
	});
	it('lets hint and placeholder follow the route', () => {
		expect(composerHint(api({ runner: 'offline' }), false)).toContain('API');
		expect(composerHint(api({ runner: 'offline' }), false)).not.toContain('Mac ist nicht erreichbar');
		expect(composerPlaceholder(false, true)).toBe('API geht gerade nicht');
	});
	it('never shows the runner boxes for an API question', () => {
		expect(messageNotice(msg({ route: 'api', state: 'waiting' }))).toMatchObject({ kind: 'working' });
		expect(messageNotice(msg({ route: 'api', state: 'answering' }))).toMatchObject({ kind: 'working', text: 'schreibt …' });
		for (const error of ['api_error', 'api_limit', 'api_unavailable'] as const)
			expect(messageNotice(msg({ route: 'api', state: 'failed', error }))).toMatchObject({ kind: 'apiFailed' });
	});
	it('names what the API has cost this month against the limit', () => {
		expect(apiUsage(api({ api: { reason: null, spentUSD: 12, limitUSD: 200 } }))).toBe('Diesen Monat 12 $ von 200 $.');
		expect(apiUsage(api({ api: { reason: null, spentUSD: 0.034, limitUSD: 200 } }))).toBe('Diesen Monat 0,03 $ von 200 $.');
		expect(apiUsage(api())).toBeNull();
		expect(apiReason(api({ api: { reason: 'limit_reached', spentUSD: 200.4, limitUSD: 200 } }))).toBe('Monatslimit erreicht (200,4 $ von 200 $).');
	});
	it('keeps the reason at the field after a failed or waiting question', () => {
		const closed = api({ api: { reason: 'project_not_released' } });
		const failed = { role: 'user', route: 'api', state: 'failed' } as AssistantChatMessage;
		const waiting = { role: 'user', route: 'runner', state: 'waiting' } as AssistantChatMessage;
		expect(noticeAtField(closed, failed)).toMatchObject({ kind: 'apiBlocked' });
		expect(noticeAtField(closed, waiting)).toMatchObject({ kind: 'apiBlocked' });
		expect(noticeAtField(closed, { ...failed, state: 'answering' })).toBeNull();
		expect(noticeAtField(status({ route: 'runner', runner: 'offline', api: { reason: 'no_key' } }), waiting)).toBeNull();
	});
	it('says who releases the account and offers that to administrators', () => {
		const none = api({ api: { reason: 'no_account_right' } });
		expect(fieldNotice(none, true)).toMatchObject({ body: 'Du gibst Konten unter Verwaltung › Claude-API frei.', settings: 'Konto freigeben' });
		expect(fieldNotice(none, false)).toMatchObject({ body: 'Ein Administrator gibt dein Konto unter Verwaltung › Claude-API frei.', settings: null });
	});
	it('says when the limit is over and offers the settings to administrators only', () => {
		const limit = api({ api: { reason: 'limit_reached', spentUSD: 200, limitUSD: 200 } });
		const now = new Date('2026-12-31T23:30:00Z');
		expect(fieldNotice(limit, true, now)).toMatchObject({ body: 'Ab 1. Januar geht es wieder. Du kannst auf Runner wechseln oder das Limit ändern.', settings: 'Limit ändern' });
		expect(fieldNotice(limit, false, now)).toMatchObject({ body: 'Ab 1. Januar geht es wieder. Du kannst auf Runner wechseln.', settings: null });
		const closed = api({ api: { reason: 'project_not_released' } });
		expect(fieldNotice(closed, true)).toMatchObject({ body: 'Nichts davon geht an die API.', settings: 'Freigabe öffnen' });
		expect(fieldNotice(closed, false)).toMatchObject({ settings: null });
		expect(fieldNotice(api({ api: { reason: 'no_key' } }), true)).toMatchObject({ settings: null });
	});
	it('offers to ask over the API only while the API can answer', () => {
		expect(canAskOverApi(status({ api: { reason: null } }))).toBe(true);
		expect(canAskOverApi(status({ api: { reason: 'no_key' } }))).toBe(false);
		expect(canAskOverApi(status())).toBe(false);
	});
	it('sends the route the person sees', () => {
		expect(sendBody({ text: 'Hallo', conversationID: null, clientUUID: 'u', context: { kind: 'none' }, route: 'api' })).toEqual({ text: 'Hallo', clientUUID: 'u', route: 'api' });
	});
});
