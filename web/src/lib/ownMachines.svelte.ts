import { api } from './api.js';
import { auth } from './auth.svelte.js';

/**
 * Whether this account reports a machine of its own (card 9584F344). "Rechner" is only shown once the server said so;
 * until then and without one the page is called "Läuft gerade". The last answer is kept per account on this device.
 */
const said = $state<Record<string, boolean>>({});
const key = (account: string) => `todolino.ownMachines.${account}`;

/** true or false as the server last answered, null while this device has never heard an answer. */
export function ownsMachines(): boolean | null {
	const account = auth.user?.id;
	if (!account) return null;
	if (account in said) return said[account];
	try {
		const kept = localStorage.getItem(key(account));
		return kept === null ? null : kept === '1';
	} catch {
		return null;
	}
}

export function noteMachines(count: number) {
	const account = auth.user?.id;
	if (!account) return;
	said[account] = count > 0;
	try {
		localStorage.setItem(key(account), count > 0 ? '1' : '0');
	} catch {
		// Storage blocked: asked again on the next visit.
	}
}

export function checkOwnMachines() {
	void api.machines(new Date().toISOString()).then((answer) => noteMachines(answer.machines.length)).catch(() => {});
}
