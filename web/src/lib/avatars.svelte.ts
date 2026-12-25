import { api } from './api.js';
import { sameList, startLiveRefresh } from './liveRefresh.js';

/**
 * Who has a profile picture (card B03E21B4): one small map of versions for the whole app, so that no list carries or
 * waits for pictures. Loaded on first use, refetched by the live refresh; the browser caches each picture by version.
 */
class Avatars {
	versions = $state.raw<Record<string, string>>({});
	private started = false;
	private sequence = 0;

	/** Address of the person's picture, or null (then the initials are shown). Safe to call while rendering. */
	url(userID: string | null | undefined): string | null {
		this.start();
		const version = userID ? this.versions[userID] : undefined;
		return version ? `/v1/users/${userID}/avatar?v=${version}` : null;
	}

	/** Refetches the versions; only the newest answer counts. A failure (or an old server) keeps what is shown. */
	async load(): Promise<void> {
		const sequence = ++this.sequence;
		try {
			const next = (await api.listAvatars()).avatars;
			if (sequence === this.sequence && !sameList(Object.entries(this.versions), Object.entries(next))) this.versions = next;
		} catch {
			/* initials stay */
		}
	}

	/** After signing out: the next account starts with nothing. */
	reset(): void {
		this.sequence++;
		this.versions = {};
		if (this.started) queueMicrotask(() => void this.load());
	}

	private start(): void {
		if (this.started || typeof window === 'undefined') return;
		this.started = true;
		// Outside the render that asked: state must not change while a component reads it.
		queueMicrotask(() => {
			startLiveRefresh(() => this.load(), { allowInDialog: true });
			void this.load();
		});
	}
}

export const avatars = new Avatars();
