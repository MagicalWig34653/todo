import { api, ApiError, type Preferences } from './api.js';
import { mergeLayout } from './dashboard.js';
import { asRailGauge, type RailGauge } from './railGauge.js';
import { rememberView, viewStamp } from './viewCache.js';

/** `light` is the grey standard design, `cream` the warm extra one; `system` picks grey by day and dark otherwise. */
export type ThemeMode = 'system' | 'light' | 'cream' | 'dark';
export type TransparencyMode = 'system' | 'reduced';
/** idle: nothing to sync (signed out), pending: unsent local change, saving, saved: the account holds the value. */
export type SyncState = 'idle' | 'pending' | 'saving' | 'saved';

const K = {
	mode: 'todo.theme',
	transparency: 'todo.transparency',
	owner: 'todo.prefsOwner',
	pending: 'todo.prefsPending',
	gauge: 'todo.railGauge',
	gaugePending: 'todo.railGaugePending',
	stack: 'todo.decisionStack',
	stackPending: 'todo.decisionStackPending'
} as const;

function read(key: string): string | null {
	try {
		return localStorage.getItem(key);
	} catch {
		return null;
	}
}
function write(key: string, value: string | null) {
	try {
		if (value === null) localStorage.removeItem(key);
		else localStorage.setItem(key, value);
	} catch {
		/* storage unavailable: the choice then lasts for this tab only */
	}
}

/**
 * Appearance, the gauge of the device rail and the choice of "Für dich" (stack or list). The colour scheme, the gauge and
 * that choice belong to the account (`/v1/me/preferences`) and are cached in localStorage
 * for instant, flash-free start and offline use; reduced transparency stays device-local.
 * Reconcile rule (on every session load): an unsent local change of the same account wins and is pushed; an account
 * that never stored anything adopts a customised local cache once (unless it was written for another account);
 * otherwise the account's values replace the cache.
 */
class Theme {
	mode = $state<ThemeMode>('system');
	transparency = $state<TransparencyMode>('system');
	systemDark = $state(false);
	sync = $state<SyncState>('idle');
	gauge = $state<RailGauge>('day');
	/** "Für dich" shows the decision stack (on by default) or the list. */
	decisionStack = $state(true);
	private started = false;
	private account: string | null = null;
	private flushing = false;

	get dark() {
		return this.mode === 'dark' || (this.mode === 'system' && this.systemDark);
	}

	init() {
		if (this.started || typeof window === 'undefined') return;
		this.started = true;
		const mode = read(K.mode);
		if (mode === 'light' || mode === 'cream' || mode === 'dark') this.mode = mode;
		if (read(K.transparency) === 'reduced') this.transparency = 'reduced';
		this.gauge = asRailGauge(read(K.gauge));
		this.decisionStack = read(K.stack) !== 'off';
		const query = matchMedia('(prefers-color-scheme: dark)');
		this.systemDark = query.matches;
		query.addEventListener('change', (e) => {
			this.systemDark = e.matches;
			this.apply();
		});
		window.addEventListener('online', () => void this.flush());
		this.apply();
	}

	setMode(mode: ThemeMode) {
		this.mode = mode;
		if (mode === 'system') write(K.mode, null);
		else write(K.mode, mode);
		this.apply();
		this.changed();
	}
	cycle() {
		const order: ThemeMode[] = ['system', 'light', 'cream', 'dark'];
		this.setMode(order[(order.indexOf(this.mode) + 1) % order.length]);
	}
	setTransparency(mode: TransparencyMode) {
		this.transparency = mode;
		write(K.transparency, mode === 'reduced' ? 'reduced' : null);
		this.apply();
	}
	/** What the device rail shows. Sent with the preferences only while it was chosen here, so another computer's choice survives. */
	setGauge(gauge: RailGauge) {
		this.gauge = gauge;
		write(K.gauge, gauge);
		if (this.account) write(K.gaugePending, this.account);
		this.changed();
	}
	/** Like the gauge: sent only while it was chosen here, so a choice made elsewhere (other device, MCP) survives. */
	setDecisionStack(on: boolean) {
		this.decisionStack = on;
		write(K.stack, on ? null : 'off');
		if (this.account) write(K.stackPending, this.account);
		this.changed();
	}
	resetAll() {
		this.mode = 'system';
		write(K.mode, null);
		this.gauge = 'day';
		write(K.gauge, null);
		write(K.gaugePending, null);
	}

	// account sync

	private body(): Preferences {
		// The contract still carries accent and glow; both are fixed (Lino 23.12.2026).
		const body: Preferences = { version: 1, appearance: { colorScheme: this.mode, accent: 'orange', glow: 'off' } };
		if (read(K.gaugePending) === this.account) body.rail = { gauge: this.gauge };
		if (read(K.stackPending) === this.account) body.forYou = { decisionStack: this.decisionStack };
		return body;
	}
	private changed() {
		if (!this.account) return;
		write(K.pending, this.account);
		write(K.owner, this.account);
		this.sync = 'pending';
		void this.flush();
	}
	async flush() {
		const account = this.account;
		if (!account || this.flushing || read(K.pending) !== account) return;
		this.flushing = true;
		try {
			while (read(K.pending) === account && this.account === account) {
				const body = this.body();
				const sent = JSON.stringify(body);
				this.sync = 'saving';
				try {
					await api.putPreferences(body);
				} catch (e) {
					if (e instanceof ApiError && e.status >= 400 && e.status < 500 && e.status !== 401 && e.status !== 429) {
						// a refused document would fail forever: drop it, the next session load shows the account's values
						write(K.pending, null);
						write(K.gaugePending, null);
						write(K.stackPending, null);
						this.sync = 'idle';
					} else this.sync = 'pending';
					return;
				}
				if (JSON.stringify(this.body()) === sent) {
					write(K.pending, null);
					write(K.gaugePending, null);
					write(K.stackPending, null);
					this.sync = 'saved';
				}
			}
		} finally {
			this.flushing = false;
		}
	}
	private isDefault() {
		return this.mode === 'system';
	}
	/** Called when a session is known. Never throws; offline keeps the cache. */
	async reconcile(accountID: string) {
		this.init();
		this.account = accountID;
		let remote: Preferences;
		const stamp = viewStamp();
		try {
			remote = await api.getPreferences();
		} catch {
			this.sync = read(K.pending) === accountID ? 'pending' : 'idle';
			return;
		}
		if (this.account !== accountID) return;
		// The overview's arrangement comes with the same answer, so reading the pages ahead does not ask a second time.
		rememberView('dashboard:layout', mergeLayout(remote.dashboard?.widgets), stamp);
		const owner = read(K.owner);
		const pending = read(K.pending) === accountID;
		const neverSet = !remote.revision;
		if (pending || (neverSet && !this.isDefault() && (owner === null || owner === accountID))) {
			this.adoptGauge(remote);
			this.adoptStack(remote);
			this.changed();
			return;
		}
		this.adopt(remote);
		write(K.owner, accountID);
		write(K.pending, null);
		this.sync = 'saved';
	}
	/** Re-reads the account's values (another device may have changed them). */
	async refresh() {
		const account = this.account;
		if (!account) return;
		await this.flush();
		if (read(K.pending) === account) return;
		try {
			const remote = await api.getPreferences();
			if (this.account === account && read(K.pending) !== account) {
				this.adopt(remote);
				this.sync = 'saved';
			}
		} catch {
			/* offline */
		}
	}
	detach() {
		this.account = null;
		this.sync = 'idle';
	}
	private adopt(remote: Preferences) {
		const a = remote.appearance;
		this.mode = a.colorScheme;
		write(K.mode, a.colorScheme === 'system' ? null : a.colorScheme);
		this.apply();
		this.adoptGauge(remote);
		this.adoptStack(remote);
	}
	private adoptStack(remote: Preferences) {
		if (this.account && read(K.stackPending) === this.account) return;
		this.decisionStack = remote.forYou?.decisionStack ?? true;
		write(K.stack, this.decisionStack ? null : 'off');
	}
	private adoptGauge(remote: Preferences) {
		if (this.account && read(K.gaugePending) === this.account) return;
		this.gauge = asRailGauge(remote.rail?.gauge);
		write(K.gauge, this.gauge);
	}

	apply() {
		if (typeof document === 'undefined') return;
		const root = document.documentElement;
		root.classList.toggle('dark', this.dark);
		root.classList.toggle('cream', this.mode === 'cream');
		// the browser bar follows the light design (the dark one has its own tag in app.html)
		document.querySelector?.('meta[name="theme-color"][media*="light"]')?.setAttribute('content', this.mode === 'cream' ? '#e2e1dd' : '#e9eaed');
		if (this.transparency === 'reduced') root.dataset.transparency = 'reduced';
		else delete root.dataset.transparency;
	}
}

export const theme = new Theme();
