/**
 * Conversation "Fragen klären per Gespräch" (Telefon T2 first stage, contracts/voice.yaml 1.6.0, card C40D42B2).
 * The server owns the conversation: it chooses the route (only OpenAI for now), walks the agenda, decides and saves. The PWA
 * shows what the server reports and sends audio and buttons; it sorts and interprets nothing (same rule as the Apple app, 48BD0E19).
 * Pure state: `reduce` folds the server's WebSocket messages into what the screen shows.
 */

export type PhoneState = 'Z0' | 'Z1' | 'Z2' | 'Z3' | 'Z4' | 'Z5' | 'Z6' | 'Z7' | 'Z8' | 'Z9' | 'Z10' | 'Z11';
/** What the middle of the screen says (concept 3.2, status lines). */
export type PhonePhase = 'connecting' | 'listening' | 'speaking' | 'waiting' | 'reconnecting' | 'ended';

export interface PhoneUsage {
	usedCents: number;
	limitCents: number;
	warning: boolean;
	reached: boolean;
	/** „1,20 € von 5 €“, formatted by the server. */
	label: string;
}
export interface PhoneOption {
	key: string;
	label: string;
}
export interface PhoneItem {
	kind: 'question' | 'review';
	id: string;
	position: number;
	total: number;
	project: string;
	task: string;
	text: string;
	options: PhoneOption[];
	recommended?: string;
}
export interface PhoneAgendaCounts {
	total: number;
	open: number;
	localOnlySkipped: number;
}
/** Answer of POST /v1/voice/conversations. */
export interface PhoneConversation {
	id: string;
	state: PhoneState;
	route: 'openai' | 'text';
	usage?: PhoneUsage;
	agenda?: PhoneAgendaCounts;
	streamPath?: string;
	localOnlyNotice: boolean;
	localOnlyNoticeText?: string;
}

/** Which question or review a conversation is about (card 18ADA170: "Mit dem Brain sprechen" on a card). */
export interface PhoneFocus {
	kind: 'question' | 'review';
	id: string;
}

/** `GET /v1/me/voice-conversation`: what the entry needs to say before anything is started. */
export interface PhoneSettings {
	allowed: boolean;
	/** The server has the OpenAI key. */
	routeConfigured: boolean;
	/** A Mac runner with the capability "sprache" beat in the last 90 s: the Brain reads the answers soon. */
	brainReachable: boolean;
	usage?: PhoneUsage;
	limitManagedBy?: string;
}

export type EntryState = 'ready' | 'notAllowed' | 'noRoute' | 'limitReached';

/** Order as the server checks it on start (right, key, limit). Unknown settings count as ready: the start answers with the reason. */
export function entryState(s: PhoneSettings | null): EntryState {
	if (!s) return 'ready';
	if (!s.allowed) return 'notAllowed';
	if (!s.routeConfigured) return 'noRoute';
	if (s.usage?.reached) return 'limitReached';
	return 'ready';
}

export type PhoneFailure =
	| 'notAllowed'
	| 'noRoute'
	| 'serverTooOld'
	| 'microphone'
	/** The network does not reach the server at all. */
	| 'unreachable'
	/** The server answered 401: the sign-in is gone, which the person fixes themselves. */
	| 'signedOut'
	/** The server answered the start with an error (401, 5xx, a proxy page …); the status goes with it (`failureDetail`). */
	| 'refused'
	/** The call began, but the call channel (WebSocket) never came up: a proxy refuses the upgrade or the server closes it at once. */
	| 'streamBlocked'
	/** The server ended the call with `fehler`: it could not reach OpenAI. */
	| 'provider'
	| 'disconnected';

export interface PhoneView {
	state: PhoneState;
	/** The phone's socket is down and being re-opened (Z10 seen from the phone). */
	reconnecting: boolean;
	muted: boolean;
	usage: PhoneUsage | null;
	item: PhoneItem | null;
	/** Sentence to repeat after a proposal („Also A, Blau, richtig?“), until saved or rejected. */
	proposal: string | null;
	saved: boolean;
	savedCount: number;
	laterCount: number;
	summary: string | null;
	/** Text of the last answer to a free question (concept Z5), until the next entry. */
	answer: string | null;
	/** What was asked for that answer, as the server heard it. */
	question: string;
	/** The answer asks whether something should go to the brain: buttons for yes and no. */
	orderPending: boolean;
	endReason: string | null;
	/** The server asked to drop playback (barge-in); a counter so every `stop` is a new event. */
	stops: number;
	failure: PhoneFailure | null;
	/** Short technical addition („Code 502“), never text of a server answer. */
	failureDetail: string | null;
}

export const initialView = (): PhoneView => ({
	state: 'Z1',
	reconnecting: false,
	muted: false,
	usage: null,
	item: null,
	proposal: null,
	saved: false,
	savedCount: 0,
	laterCount: 0,
	summary: null,
	answer: null,
	question: '',
	orderPending: false,
	endReason: null,
	stops: 0,
	failure: null,
	failureDetail: null
});

const STATES = new Set(['Z0', 'Z1', 'Z2', 'Z3', 'Z4', 'Z5', 'Z6', 'Z7', 'Z8', 'Z9', 'Z10', 'Z11']);
export const isEnded = (s: PhoneState) => s === 'Z8' || s === 'Z11';

/** Server message (WebSocket …/stream) → new view. Unknown or malformed messages change nothing. */
export function reduce(view: PhoneView, msg: Record<string, unknown>): PhoneView {
	switch (msg.type) {
		case 'state':
			if (typeof msg.state !== 'string' || !STATES.has(msg.state)) return view;
			return { ...view, state: msg.state as PhoneState, reconnecting: false };
		case 'stop':
			return { ...view, stops: view.stops + 1 };
		case 'usage':
			return typeof msg.usedCents === 'number' && typeof msg.limitCents === 'number' && typeof msg.label === 'string'
				? { ...view, usage: { usedCents: msg.usedCents, limitCents: msg.limitCents, warning: msg.warning === true, reached: msg.reached === true, label: msg.label } }
				: view;
		case 'item': {
			if ((msg.kind !== 'question' && msg.kind !== 'review') || typeof msg.id !== 'string' || typeof msg.text !== 'string') return view;
			const item: PhoneItem = {
				kind: msg.kind,
				id: msg.id,
				position: Number(msg.position) || 0,
				total: Number(msg.total) || 0,
				project: String(msg.project ?? ''),
				task: String(msg.task ?? ''),
				text: msg.text,
				options: Array.isArray(msg.options) ? (msg.options as PhoneOption[]).filter((o) => typeof o?.key === 'string') : [],
				recommended: typeof msg.recommended === 'string' ? msg.recommended : undefined
			};
			return { ...view, item, proposal: null, saved: false, answer: null };
		}
		case 'proposed':
			return view.item && msg.id === view.item.id && typeof msg.confirm === 'string' ? { ...view, proposal: msg.confirm, answer: null } : view;
		case 'saved':
			return savedLocally(view, String(msg.id));
		case 'later':
			return { ...view, laterCount: view.laterCount + 1 };
		case 'answer':
			return typeof msg.text === 'string' ? { ...view, answer: msg.text, question: typeof msg.question === 'string' ? msg.question : '', orderPending: msg.order === true } : view;
		case 'order_closed':
			return { ...view, orderPending: false };
		case 'summary':
			return typeof msg.text === 'string' ? { ...view, summary: msg.text } : view;
		case 'ended': {
			const reason = typeof msg.reason === 'string' ? msg.reason : null;
			// Only the server knows why it ended with `fehler`: it could not reach OpenAI. Without a failure the call just looked „beendet“.
			const failure = reason === 'fehler' && !view.failure ? 'provider' : view.failure;
			return { ...view, state: isEnded(view.state) ? view.state : 'Z11', endReason: reason, reconnecting: false, failure };
		}
		default:
			return view;
	}
}

/** A save (from the WebSocket or the REST answer of a button) counts once per entry. */
export function savedLocally(view: PhoneView, id: string): PhoneView {
	if (!view.item || view.item.id !== id || view.saved) return view;
	return { ...view, saved: true, proposal: null, savedCount: view.savedCount + 1 };
}

export function phase(view: PhoneView): PhonePhase {
	if (view.failure || isEnded(view.state)) return 'ended';
	if (view.reconnecting || view.state === 'Z10') return 'reconnecting';
	switch (view.state) {
		case 'Z0':
		case 'Z1':
			return 'connecting';
		case 'Z3':
		case 'Z5':
			return 'speaking';
		case 'Z4':
			return 'waiting';
		default:
			return 'listening';
	}
}

/** Capsule tone (concept 3.10): purple normal, orange from 80 %. At the limit the call ends, so there is no red capsule. */
export const capsuleTone = (usage: PhoneUsage | null): 'normal' | 'warning' => (usage?.warning || usage?.reached ? 'warning' : 'normal');

/**
 * Name of the route in the capsule, from the server's `route` (concept 3.10: „Lokal“ or „OpenAI“). Only `openai` exists in the
 * first stage; the local route (runner card 7F1575D3) will bring its own value and the Mac's name, shown at the same place.
 */
export const routeName = (route: string | undefined): string => (route === 'openai' ? 'OpenAI' : '');

/** „0,90 €“ with a protected space, like the server's label. */
export const euro = (cents: number): string =>
	new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR' }).format(Math.max(0, cents) / 100);

/** Spoken euro amount for screen readers: „4,10 Euro“, „90 Cent“. */
export function euroSpoken(cents: number): string {
	const c = Math.max(0, Math.round(cents));
	if (c < 100) return `${c} Cent`;
	const e = c / 100;
	return `${Number.isInteger(e) ? e : e.toFixed(2).replace('.', ',')} Euro`;
}

/** WebSocket URL of `streamPath` on the page's own origin (ws or wss like the page). */
export function streamURL(streamPath: string, location: { protocol: string; host: string }): string {
	const path = streamPath.startsWith('/') ? streamPath : `/${streamPath}`;
	return `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}${path}`;
}

/** HTTP error of the start → what the screen explains (same cases as the Apple app). */
export function failureOf(status: number, reason?: string): PhoneFailure {
	if (status === 401) return 'signedOut';
	if (status === 403) return 'notAllowed';
	if (status === 409 && reason === 'no_route') return 'noRoute';
	if (status === 404 || status === 405) return 'serverTooOld';
	// Karte AB95EE20: an answer with an error is not „Server nicht erreichbar“. Status 0 is the browser's „no answer at all“.
	return status === 0 ? 'unreachable' : 'refused';
}

/** Status as the short addition on the failure screen; nothing when there was no answer. */
export const failureDetail = (status: number): string | null => (status > 0 && status !== 401 ? `Code ${status}` : null);

/** The channel is gone for good: before the first message of the server it never came up, afterwards it dropped. */
export const lostFailure = (heard: boolean): PhoneFailure => (heard ? 'disconnected' : 'streamBlocked');

/** Microphone samples (any rate, mono float) → base64 PCM16 24 kHz, the input format of the route OpenAI. */
export function toPCM16Base64(samples: Float32Array, rate: number): string {
	const out = resample(samples, rate, 24000);
	const bytes = new Uint8Array(out.length * 2);
	const dv = new DataView(bytes.buffer);
	for (let i = 0; i < out.length; i++) {
		const s = Math.max(-1, Math.min(1, out[i]));
		dv.setInt16(i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
	}
	let bin = '';
	for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
	return btoa(bin);
}

/** base64 PCM16 24 kHz (server `audio`) → float samples for an AudioBuffer of rate 24000. */
export function fromPCM16Base64(b64: string): Float32Array {
	const bin = atob(b64);
	const n = Math.floor(bin.length / 2);
	const out = new Float32Array(n);
	for (let i = 0; i < n; i++) {
		let v = bin.charCodeAt(i * 2) | (bin.charCodeAt(i * 2 + 1) << 8);
		if (v >= 0x8000) v -= 0x10000;
		out[i] = v / 0x8000;
	}
	return out;
}

/** Linear resampling; enough for speech recognition. */
export function resample(input: Float32Array, from: number, to: number): Float32Array {
	if (from === to) return input;
	const n = Math.floor((input.length * to) / from);
	const out = new Float32Array(n);
	const step = from / to;
	for (let i = 0; i < n; i++) {
		const x = i * step;
		const j = Math.floor(x);
		const a = input[j] ?? 0;
		const b = input[j + 1] ?? a;
		out[i] = a + (b - a) * (x - j);
	}
	return out;
}
