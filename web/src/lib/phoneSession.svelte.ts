import { api, ApiError } from './api.js';
import { PhoneAudio } from './phoneAudio.js';
import {
	failureDetail,
	failureOf,
	initialView,
	isEnded,
	lostFailure,
	reduce,
	savedLocally,
	streamURL,
	type PhoneConversation,
	type PhoneFailure,
	type PhoneFocus,
	type PhoneView
} from './phoneCall.js';

/** Concept 1.2, Z10: the phone tries again for 10 s, then the call ends. */
const RECONNECT_WINDOW_MS = 10_000;
const RECONNECT_PAUSE_MS = 1_500;

/**
 * One conversation: start (REST), WebSocket to the server, microphone and voice, buttons. The server decides everything;
 * this only carries messages and shows the result (`view`). Created when the person taps "Gespräch", closed with the screen.
 */
export class PhoneSession {
	view = $state<PhoneView>(initialView());
	conversation = $state<PhoneConversation | null>(null);
	playing = $state(false);
	/** A REST action of a button failed (concept: „Das kam nicht beim Server an.“). */
	actionFailed = $state(false);

	private ws: WebSocket | null = null;
	private audio = new PhoneAudio((p) => (this.playing = p));
	private lostAt = 0;
	private closed = false;
	/** The server has said something on the channel; before that, a lost channel means it never came up. */
	private heard = false;
	private endTimer: ReturnType<typeof setTimeout> | null = null;

	async start(focus?: PhoneFocus) {
		try {
			this.conversation = await api.startConversation(focus);
		} catch (e) {
			const err = e instanceof ApiError ? e : new ApiError(0);
			return this.fail(failureOf(err.status, err.reason), failureDetail(err.status));
		}
		if (this.conversation.usage) this.view = { ...this.view, usage: this.conversation.usage };
		try {
			await this.audio.start((chunk) => this.send({ type: 'audio', audio: chunk }));
		} catch {
			await api.endConversation(this.conversation.id, 'fehler').catch(() => undefined);
			return this.fail('microphone');
		}
		if (this.closed) return;
		if (!this.conversation.streamPath) return this.fail('unreachable');
		this.connect();
	}

	private connect() {
		const path = this.conversation?.streamPath;
		if (!path || this.closed) return;
		const ws = new WebSocket(streamURL(path, location));
		this.ws = ws;
		ws.onmessage = (e) => this.receive(e.data);
		ws.onclose = () => {
			if (this.ws !== ws) return;
			this.ws = null;
			this.lost();
		};
	}

	private lost() {
		if (this.closed || isEnded(this.view.state) || this.view.failure) return;
		const now = Date.now();
		if (!this.view.reconnecting) {
			this.lostAt = now;
			this.audio.stop();
			this.view = { ...this.view, reconnecting: true };
		}
		if (now - this.lostAt >= RECONNECT_WINDOW_MS) return this.fail(lostFailure(this.heard));
		setTimeout(() => this.connect(), RECONNECT_PAUSE_MS);
	}

	private receive(data: unknown) {
		let msg: Record<string, unknown>;
		try {
			msg = JSON.parse(String(data));
		} catch {
			return;
		}
		this.heard = true;
		if (msg.type === 'audio' && typeof msg.audio === 'string') return this.audio.play(msg.audio);
		if (msg.type === 'stop') this.audio.stop();
		this.view = reduce(this.view, msg);
		if (isEnded(this.view.state) && msg.type === 'ended') this.finishLocally();
	}

	private send(msg: Record<string, unknown>) {
		if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(msg));
	}

	private fail(failure: PhoneFailure, detail: string | null = null) {
		this.view = { ...this.view, failure, failureDetail: detail, state: 'Z11', reconnecting: false };
		this.finishLocally();
	}

	private finishLocally() {
		if (this.endTimer) clearTimeout(this.endTimer);
		this.endTimer = null;
		this.audio.close();
		const ws = this.ws;
		this.ws = null;
		ws?.close();
	}

	// MARK: Buttons

	private async act<T>(run: (id: string) => Promise<T>): Promise<T | undefined> {
		const id = this.conversation?.id;
		if (!id) return undefined;
		try {
			const result = await run(id);
			this.actionFailed = false;
			return result;
		} catch {
			this.actionFailed = true;
			return undefined;
		}
	}

	/** Option button: the server remembers the proposal and returns the sentence to repeat; nothing is saved yet. */
	async choose(option: string) {
		const item = this.view.item;
		if (!item) return;
		const r = await this.act((id) => api.conversationPropose(id, item.kind, item.id, { option }));
		if (r && this.view.item?.id === item.id) this.view = { ...this.view, proposal: r.confirm };
	}

	/** Typed answer (keyboard): free text of a question or note of a review, then the same confirmation. */
	/** Back from a free answer to the entry underneath. */
	closeAnswer() {
		this.view = { ...this.view, answer: null };
	}

	async answer(text: string) {
		const item = this.view.item;
		const trimmed = text.trim();
		if (!item || !trimmed) return;
		const r = await this.act((id) => api.conversationPropose(id, item.kind, item.id, { text: trimmed }));
		if (r && this.view.item?.id === item.id) this.view = { ...this.view, proposal: r.confirm };
	}

	async confirm() {
		const item = this.view.item;
		if (!item || !this.view.proposal) return;
		const r = await this.act((id) => api.conversationConfirm(id, item.kind, item.id));
		if (r) this.view = savedLocally(this.view, item.id);
	}

	reject() {
		this.view = { ...this.view, proposal: null };
	}

	control(action: 'next' | 'later' | 'explain' | 'confirm_order' | 'reject_order') {
		this.send({ type: 'control', action });
	}

	toggleMute() {
		const on = !this.view.muted;
		this.audio.muted = on;
		this.view = { ...this.view, muted: on };
		this.send({ type: 'mute', on });
	}

	/** "Beenden": the server ends (summary in #brain) and answers `ended`; without a socket the REST route does the same. */
	async end() {
		if (isEnded(this.view.state) || this.view.failure) return;
		const id = this.conversation?.id;
		if (this.ws?.readyState === WebSocket.OPEN) {
			this.send({ type: 'end' });
			this.endTimer = setTimeout(() => void this.endByREST(id), 3_000);
		} else await this.endByREST(id);
	}

	private async endByREST(id: string | undefined) {
		if (isEnded(this.view.state)) return;
		if (id) await api.endConversation(id, 'person').catch(() => undefined);
		this.view = { ...this.view, state: 'Z11', endReason: 'person', reconnecting: false };
		this.finishLocally();
	}

	/** The screen closes: end a running call, release microphone and socket. */
	close() {
		if (!isEnded(this.view.state) && !this.view.failure && this.conversation) {
			const id = this.conversation.id;
			if (this.ws?.readyState === WebSocket.OPEN) this.send({ type: 'end' });
			else void api.endConversation(id, 'person').catch(() => undefined);
		}
		this.closed = true;
		this.finishLocally();
	}
}
