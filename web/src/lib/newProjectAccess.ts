/** Card 72C56880: share a new project with own connections (Brain, Wächter) right in the "Projekt anlegen" dialog. No DOM. */

import type { OAuthGrant } from './api.js';
import { mandateStatus, type BrainMandate } from './brainMandate.js';
import { connectionName } from './oauth.js';
import { hasID, selectionFrom, type Selection } from './projectGroups.js';

/** One checkbox of the dialog. `brain`: holds an active mandate (the project joins it too). `automatic`: the connection reaches
 *  "all my projects except …", so a new project is in anyway. */
export interface AccessChoice { grantID: string; name: string; brain: boolean; automatic: boolean }
/** What creating the project still has to do: add it to these connections and save these mandates. */
export interface SharePlan { connect: string[]; mandates: { grantID: string; selection: Selection }[] }

const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
const allExcept = (s: { mode: string } | null | undefined) => s?.mode === 'all_except';
const activeMandate = (mandates: readonly BrainMandate[], grantID: string) =>
	mandates.find((m) => same(m.grantID, grantID) && mandateStatus(m) === 'active');

/** The person's living connections, by name. */
export function accessChoices(grants: readonly OAuthGrant[], mandates: readonly BrainMandate[]): AccessChoice[] {
	return grants
		.filter((g) => !g.revoked)
		.map((g) => ({ grantID: g.id, name: connectionName(g), brain: !!activeMandate(mandates, g.id), automatic: allExcept(g.selection) }))
		.sort((a, b) => a.name.localeCompare(b.name, 'de'));
}

/** The last choice of this browser: which connections were offered and which of them were checked. */
export interface RememberedAccess { known: string[]; checked: string[] }

/** The last choice for every connection offered then; the others (all of them the first time, or a brain that signed in again
 *  under a new id) are checked if they hold a brain mandate. */
export function checkedByDefault(choices: readonly AccessChoice[], remembered: RememberedAccess | null): string[] {
	return choices
		.filter((c) => (remembered && hasID(remembered.known, c.grantID) ? hasID(remembered.checked, c.grantID) : c.brain))
		.map((c) => c.grantID);
}

/** Checked connections get the project; a checked brain also gets it in its mandate (its rule stays). What covers the project
 *  anyway ("alle außer …") and inactive mandates are left alone. `readable`: the person's projects now; the server refuses a
 *  mandate that still names a deleted or withdrawn one, so those drop out (as on the settings page). */
export function sharePlan(
	projectID: string,
	checked: readonly string[],
	grants: readonly OAuthGrant[],
	mandates: readonly BrainMandate[],
	readable: readonly string[]
): SharePlan {
	const plan: SharePlan = { connect: [], mandates: [] };
	for (const g of grants) {
		if (g.revoked || !hasID(checked, g.id)) continue;
		if (!allExcept(g.selection)) plan.connect.push(g.id);
		const m = activeMandate(mandates, g.id);
		if (!m || allExcept(m.selection)) continue;
		const selection = selectionFrom(m.explicitProjectIDs ?? m.projectIDs, m.selection);
		selection.projectIDs = selection.projectIDs.filter((id) => id.toLowerCase() !== projectID.toLowerCase() && hasID(readable, id));
		selection.projectIDs.push(projectID);
		plan.mandates.push({ grantID: g.id, selection });
	}
	return plan;
}
