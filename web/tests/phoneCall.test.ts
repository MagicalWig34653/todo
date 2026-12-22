import { describe, expect, it } from 'vitest';
import {
	capsuleTone,
	entryState,
	euro,
	euroSpoken,
	failureDetail,
	failureOf,
	fromPCM16Base64,
	initialView,
	lostFailure,
	phase,
	reduce,
	resample,
	routeName,
	savedLocally,
	streamURL,
	toPCM16Base64
} from '../src/lib/phoneCall';

const item = (id = 'q1') => ({
	type: 'item', kind: 'question', id, position: 1, total: 2, project: 'Website', task: 'Startseite', text: 'Welche Farbe?',
	options: [{ key: 'A', label: 'Blau (Empfehlung)' }, { key: 'B', label: 'Grün' }], recommended: 'A'
});

describe('phone call state (card C40D42B2)', () => {
	it('maps the server states Z0 to Z11 to what the middle of the screen says', () => {
		const at = (state: string) => phase(reduce(initialView(), { type: 'state', state }));
		expect(at('Z1')).toBe('connecting');
		expect(at('Z2')).toBe('listening');
		expect(at('Z3')).toBe('speaking');
		expect(at('Z4')).toBe('waiting');
		expect(at('Z5')).toBe('speaking');
		expect(at('Z6')).toBe('listening');
		expect(at('Z9')).toBe('listening');
		expect(at('Z10')).toBe('reconnecting');
		expect(at('Z8')).toBe('ended');
		expect(at('Z11')).toBe('ended');
	});

	it('shows the text of a free answer until the next entry', () => {
		const v = reduce(initialView(), { type: 'answer', text: 'Zwei Karten laufen.' });
		expect(v.answer).toBe('Zwei Karten laufen.');
		expect(reduce(v, { type: 'answer', text: 7 })).toBe(v);
		expect(reduce(v, { type: 'item', kind: 'question', id: '1', text: 'Welche?' }).answer).toBeNull();
	});

	it('keeps the question next to its answer and makes room for a proposal', () => {
		const item = reduce(initialView(), { type: 'item', kind: 'question', id: '1', text: 'Welche?' });
		const v = reduce(item, { type: 'answer', text: 'Zwei Karten laufen.', question: 'Wie steht es?' });
		expect(v.question).toBe('Wie steht es?');
		expect(reduce(v, { type: 'proposed', id: '1', confirm: 'A, richtig?' }).answer).toBeNull();
	});

	it('ignores unknown states and messages', () => {
		const v = initialView();
		expect(reduce(v, { type: 'state', state: 'Z12' })).toBe(v);
		expect(reduce(v, { type: 'whatever' })).toBe(v);
		expect(reduce(v, { type: 'usage', usedCents: 'x' })).toBe(v);
	});

	it('a socket reconnect shows "reconnecting" until the server reports a state again', () => {
		const v = { ...reduce(initialView(), { type: 'state', state: 'Z2' }), reconnecting: true };
		expect(phase(v)).toBe('reconnecting');
		expect(phase(reduce(v, { type: 'state', state: 'Z2' }))).toBe('listening');
	});

	it('every stop is a new event for the playback (barge-in)', () => {
		const v = reduce(reduce(initialView(), { type: 'stop' }), { type: 'stop' });
		expect(v.stops).toBe(2);
	});

	it('item, proposal and save: one count per entry, a new item clears the proposal', () => {
		let v = reduce(initialView(), item());
		expect(v.item?.recommended).toBe('A');
		v = reduce(v, { type: 'proposed', id: 'q1', confirm: 'Also A, Blau, richtig?' });
		expect(v.proposal).toBe('Also A, Blau, richtig?');
		v = reduce(v, { type: 'saved', id: 'q1' });
		v = savedLocally(v, 'q1');
		expect(v.saved).toBe(true);
		expect(v.savedCount).toBe(1);
		v = reduce(v, item('q2'));
		expect(v.saved).toBe(false);
		expect(v.proposal).toBeNull();
		expect(reduce(v, { type: 'proposed', id: 'other', confirm: 'x' }).proposal).toBeNull();
	});

	it('ended keeps Z8 (text only) and the reason; later and summary are counted', () => {
		let v = reduce(initialView(), { type: 'state', state: 'Z8' });
		v = reduce(v, { type: 'later', id: 'q1' });
		v = reduce(v, { type: 'summary', text: 'Fragen per Telefon: 1 beantwortet.' });
		v = reduce(v, { type: 'ended', reason: 'grenze' });
		expect(v).toMatchObject({ state: 'Z8', endReason: 'grenze', laterCount: 1, summary: 'Fragen per Telefon: 1 beantwortet.' });
	});

	it('capsule: purple normally, orange from 80 % (warning) and at the limit', () => {
		const u = (warning: boolean, reached = false) => ({ usedCents: 1, limitCents: 500, warning, reached, label: '' });
		expect(capsuleTone(null)).toBe('normal');
		expect(capsuleTone(u(false))).toBe('normal');
		expect(capsuleTone(u(true))).toBe('warning');
		expect(capsuleTone(u(false, true))).toBe('warning');
	});

	it('the capsule names the route the server reports, nothing fixed', () => {
		expect(routeName('openai')).toBe('OpenAI');
		expect(routeName(undefined)).toBe('');
	});

	it('amounts in euro with a comma; spoken for screen readers', () => {
		expect(euro(90).replace(/\s/g, ' ')).toBe('0,90 €');
		expect(euroSpoken(90)).toBe('90 Cent');
		expect(euroSpoken(410)).toBe('4,10 Euro');
		expect(euroSpoken(500)).toBe('5 Euro');
	});

	it('start errors: 403 not allowed, 409 no_route, missing route = server too old', () => {
		expect(failureOf(403, 'voice_not_allowed')).toBe('notAllowed');
		expect(failureOf(409, 'no_route')).toBe('noRoute');
		expect(failureOf(404)).toBe('serverTooOld');
		// 0612 (AB95EE20): an answer with an error is not „Server nicht erreichbar“; the status goes with it.
		expect(failureOf(500)).toBe('refused');
		expect(failureOf(502)).toBe('refused');
		expect(failureOf(401)).toBe('signedOut');
		expect(failureOf(0)).toBe('unreachable');
		expect(failureDetail(503)).toBe('Code 503');
		expect(failureDetail(0)).toBeNull();
		expect(failureDetail(401)).toBeNull();
	});

	it('a server that could not reach OpenAI ends the call with a failure the person sees', () => {
		const ended = reduce(initialView(), { type: 'ended', reason: 'fehler' });
		expect(ended.failure).toBe('provider');
		expect(ended.state).toBe('Z11');
		expect(reduce(initialView(), { type: 'ended', reason: 'person' }).failure).toBeNull();
		expect(reduce(initialView(), { type: 'ended', reason: 'grenze' }).failure).toBeNull();
	});

	it('a channel that never said anything is a blocked channel, one that talked and dropped is a disconnect', () => {
		expect(lostFailure(false)).toBe('streamBlocked');
		expect(lostFailure(true)).toBe('disconnected');
	});

	it('stream URL follows the page scheme', () => {
		expect(streamURL('/v1/voice/conversations/x/stream', { protocol: 'https:', host: 'todo.example' })).toBe('wss://todo.example/v1/voice/conversations/x/stream');
		expect(streamURL('v1/x', { protocol: 'http:', host: 'localhost:1' })).toBe('ws://localhost:1/v1/x');
	});

	it('PCM16 24 kHz round trip and resampling from 48 kHz', () => {
		const input = new Float32Array([0, 0.5, -0.5, 1, -1]);
		const back = fromPCM16Base64(toPCM16Base64(input, 24000));
		expect(back.length).toBe(5);
		back.forEach((v, i) => expect(v).toBeCloseTo(input[i], 3));
		expect(resample(new Float32Array(4800), 48000, 24000).length).toBe(2400);
		expect(fromPCM16Base64(toPCM16Base64(new Float32Array(960), 48000)).length).toBe(480);
	});
});

describe('entryState (entry "Mit dem Brain sprechen", card 18ADA170)', () => {
	const ok = { allowed: true, routeConfigured: true, brainReachable: true, usage: { usedCents: 0, limitCents: 500, warning: false, reached: false, label: '0 € von 5 €' } };
	it('is ready while loading or unknown: the start names the reason', () => expect(entryState(null)).toBe('ready'));
	it('is ready with the right, the key and room left', () => expect(entryState(ok)).toBe('ready'));
	it('says notAllowed first, then noRoute, then limitReached', () => {
		expect(entryState({ ...ok, allowed: false, routeConfigured: false })).toBe('notAllowed');
		expect(entryState({ ...ok, routeConfigured: false })).toBe('noRoute');
		expect(entryState({ ...ok, usage: { ...ok.usage, reached: true } })).toBe('limitReached');
	});
	it('does not block when only the Mac is away', () => expect(entryState({ ...ok, brainReachable: false })).toBe('ready'));
});
