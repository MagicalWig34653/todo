import { avatars } from './avatars.svelte.js';
import { api, ApiError, type User } from './api.js';
import { cardDetail } from './cardDetail.svelte.js';
import { reviewUndo } from './reviewUndo.svelte.js';
import { instant } from './instant.svelte.js';
import { openViews, wipeViews } from './viewCache.js';
import { workspace } from './workspace.svelte.js';
import {
	passkeysSupported,
	serializeAuthentication,
	serializeRegistration,
	toCreationOptions,
	toRequestOptions
} from './webauthn.js';

/** Raised for passkey ceremony problems that are not backend errors. */
export class PasskeyError extends Error {
	constructor(readonly reason: 'passkey_cancelled' | 'passkey_unsupported') {
		super(reason);
	}
}

const SESSION_HINT = 'todo.hadSession';
function hadSession(): boolean {
	try {
		return localStorage.getItem(SESSION_HINT) === '1';
	} catch {
		return false;
	}
}
function markSession(on: boolean): void {
	try {
		if (on) localStorage.setItem(SESSION_HINT, '1');
		else localStorage.removeItem(SESSION_HINT);
	} catch {
		/* storage blocked: no early start next time */
	}
}

/** Who used this browser last: their device copy is shown while the session is still being checked (card 2ECC9F8C). */
const LAST_USER = 'todo.lastUser';
function lastUser(): User | null {
	try {
		return JSON.parse(localStorage.getItem(LAST_USER) ?? 'null') as User | null;
	} catch {
		return null;
	}
}
function rememberUser(user: User | null): void {
	try {
		if (user) localStorage.setItem(LAST_USER, JSON.stringify(user));
		else localStorage.removeItem(LAST_USER);
	} catch {
		/* storage blocked: no instant start next time */
	}
}

class AuthState {
	#user = $state<User | null>(null);
	/** Every change of the signed-in account (sign-out, switch, expiry) drops the previous account's client data. */
	get user(): User | null {
		return this.#user;
	}
	set user(next: User | null) {
		if ((this.#user?.id ?? null) !== (next?.id ?? null)) {
			workspace.reset();
			reviewUndo.clear();
			cardDetail.reset();
			if (!next && this.#user) void wipeViews();
			if (next) instant.open(next.id);
		}
		this.#user = next;
	}
	ready = $state(false);

	/** Signed in (again): from here on the pages are kept on the device for this account. */
	private async signedIn(user: User) {
		this.user = user;
		markSession(true);
		rememberUser(user);
		await openViews(user.id);
		avatars.reset();
	}

	async restore() {
		// A returning browser starts the workspace reads together with the session check instead of one round trip later.
		const hint = hadSession();
		// The session check goes out first (a browser may only run a few requests per host at once), the reads follow in the same tick.
		const session = api.me();
		if (hint) workspace.prime();
		const known = hint ? lastUser() : null;
		if (known) {
			// The pages of last time are on screen before the server has said anything; a refused session removes them.
			this.user = known;
			await openViews(known.id);
			workspace.restore();
			this.ready = true;
		}
		try {
			const user = await session;
			if (known?.id !== user.id) await this.signedIn(user);
			else {
				// Unchanged: keep the object, or everything keyed on the account would read a second time.
				if (JSON.stringify(user) !== JSON.stringify(known)) this.user = user;
				markSession(true);
				rememberUser(user);
			}
			if (this.user && hint) workspace.primeTasks();
		} catch (e) {
			if (!(e instanceof ApiError)) throw e;
			// No network: the pages of last time stay.
			if (!(known && e.status === 0)) {
				this.user = null;
				markSession(false);
				rememberUser(null);
				await wipeViews();
			}
		}
		this.ready = true;
	}

	async loginWithPasskey() {
		if (!passkeysSupported()) throw new PasskeyError('passkey_unsupported');
		const { challengeID, options } = await api.loginBegin();
		let credential: Credential | null;
		try {
			credential = await navigator.credentials.get({ publicKey: toRequestOptions(options) });
		} catch {
			throw new PasskeyError('passkey_cancelled');
		}
		if (!credential) throw new PasskeyError('passkey_cancelled');
		const session = await api.loginFinish(challengeID, serializeAuthentication(credential as PublicKeyCredential));
		await this.signedIn(session.user);
	}

	async loginWithPassword(username: string, password: string) {
		await this.signedIn((await api.passwordLogin(username, password)).user);
	}

	async registerWithPasskey(token: string, displayName: string, passkeyName?: string) {
		if (!passkeysSupported()) throw new PasskeyError('passkey_unsupported');
		const { challengeID, options } = await api.registerBegin(token, displayName);
		let credential: Credential | null;
		try {
			credential = await navigator.credentials.create({ publicKey: toCreationOptions(options) });
		} catch {
			throw new PasskeyError('passkey_cancelled');
		}
		if (!credential) throw new PasskeyError('passkey_cancelled');
		const session = await api.registerFinish(
			challengeID,
			serializeRegistration(credential as PublicKeyCredential),
			passkeyName || undefined
		);
		await this.signedIn(session.user);
	}

	async logout() {
		try {
			await api.logout();
		} finally {
			instant.forget();
			this.user = null;
			markSession(false);
			rememberUser(null);
			avatars.reset();
			await wipeViews();
		}
	}
}

export const auth = new AuthState();
