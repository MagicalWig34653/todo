import { api } from './api.js';
import { auth } from './auth.svelte.js';
import { readJSON, writeJSON } from './localPrefs.js';
import { entryState, type EntryState, type PhoneFocus, type PhoneSettings } from './phoneCall.js';

/**
 * The visible entry "Mit dem Brain sprechen" (card 18ADA170): one state for the sidebar, the phone header, every open question
 * and the head of #brain. It decides what a tap does: consent (once per account and device), the conversation screen, or an
 * explanation of what is missing. The conversation itself is `PhoneCallView`; the server decides everything it shows.
 */
class PhoneEntry {
	settings = $state<PhoneSettings | null>(null);
	calling = $state(false);
	focus = $state<PhoneFocus | undefined>(undefined);
	askConsent = $state(false);
	explaining = $state(false);
	/** Counts finished conversations; #brain reloads its messages when it changes (the summary lands there). */
	ended = $state(0);

	readonly state: EntryState = $derived(entryState(this.settings));
	/** Said next to the button although a conversation can start: the Mac that reads the answers is away. */
	readonly macOffline = $derived(this.settings !== null && !this.settings.brainReachable);
	/** The one short line under the button, or null when everything is fine. */
	readonly note = $derived<string | null>(
		this.state !== 'ready' ? `phone.entry.note.${this.state}` : this.macOffline ? 'phone.entry.note.macOffline' : null
	);

	private consentKey = $derived(`todo.phoneConsent.2.${auth.user?.id ?? ''}`);
	private loading: Promise<void> | null = null;

	/** Fetches the state once; a failure leaves it unknown, which counts as ready (the start itself names the reason). */
	load(): Promise<void> {
		this.loading ??= api
			.voiceConversationSettings()
			.then((s) => void (this.settings = s))
			.catch(() => undefined)
			.finally(() => void (this.loading = null));
		return this.loading;
	}

	/** The button was tapped, on a card with `focus` for exactly that question. */
	open(focus?: PhoneFocus) {
		this.focus = focus;
		void this.load();
		if (this.state !== 'ready') this.explaining = true;
		else if (readJSON<boolean>(this.consentKey, false)) this.calling = true;
		else this.askConsent = true;
	}

	accept() {
		writeJSON(this.consentKey, true);
		this.askConsent = false;
		this.calling = true;
	}

	end() {
		this.calling = false;
		this.focus = undefined;
		this.ended++;
		void this.load();
	}
}

export const phoneEntry = new PhoneEntry();
