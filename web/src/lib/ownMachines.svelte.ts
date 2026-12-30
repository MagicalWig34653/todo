import { api } from './api.js';

/**
 * Whether this account reports no machine of its own (card 9584F344). Then "Rechner" is called "Läuft gerade" everywhere.
 * Unknown counts as "has machines", so the label only changes once the server said so.
 */
export const ownMachines = $state({ none: false });

export function noteMachines(count: number) {
	ownMachines.none = count === 0;
}

export function checkOwnMachines() {
	void api.machines(new Date().toISOString()).then((answer) => noteMachines(answer.machines.length)).catch(() => {});
}
