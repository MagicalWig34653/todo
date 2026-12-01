/** Card 72C56880: share a new project with own connections (Brain, Wächter) right in the "Projekt anlegen" dialog. No DOM. */

import type { OAuthGrant } from './api.js';
import type { BrainMandate } from './brainMandate.js';
import type { Selection } from './projectGroups.js';

export interface AccessChoice { grantID: string; name: string; brain: boolean; automatic: boolean }
export interface SharePlan { connect: string[]; mandates: { grantID: string; selection: Selection }[] }

export function accessChoices(_grants: readonly OAuthGrant[], _mandates: readonly BrainMandate[]): AccessChoice[] { return []; }
export function checkedByDefault(_choices: readonly AccessChoice[], _remembered: readonly string[] | null): string[] { return []; }
export function sharePlan(_projectID: string, _checked: readonly string[], _grants: readonly OAuthGrant[], _mandates: readonly BrainMandate[]): SharePlan {
	return { connect: [], mandates: [] };
}
