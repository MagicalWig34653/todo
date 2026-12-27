import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// Card AC2D6402: no key waits until lists are read again; the answer is taken over, the rest runs in the background
// (`instant.run({ refresh })` or `instant.refresh([...])`). Allowed are only reads that are no press of a key.
const ROOT = new URL('../src/lib/components/', import.meta.url).pathname;
const ALLOWED: Record<string, string> = {
	'Responsibility.svelte': 'decision stack (own card)',
	'dashboard/ForYouWidget.svelte': 'decision stack (own card)',
	'AccessOverview.svelte': 'the page loading its own data',
	'Sidebar.svelte': 'joining a team is a right',
	'ProjectPage.svelte': 'loadAll fetches the finished cards that were asked for',
	'card/CardDetailBody.svelte': '`changed` is itself the background read'
};
describe('keys do not wait for lists', () => {
	// A section's own `load()` is fine on mount; after a write it makes the key wait.
	it('no component awaits its own reload after a write', () => {
		const files = (readdirSync(ROOT, { recursive: true }) as string[]).filter((f) => f.endsWith('.svelte'));
		const after = /await api\.(create|assign|unassign|update|add|remove|set|put)\w*\([^;]*\);\s*([\w.]+ = [^;\n]+;\s*)?await load\(/;
		// Forms with a save key and rights wait on purpose (docs/ENTSCHEIDUNGEN.md, card AC2D6402).
		const waiting = ['AccessOverview.svelte', 'EmailSettings.svelte', 'OAuthGrants.svelte', 'SharingPanel.svelte', 'TeamsView.svelte', 'settings/PasskeysPage.svelte', 'settings/ProjectGroupsPage.svelte'];
		expect(files.filter((f) => after.test(readFileSync(ROOT + f, 'utf8'))).sort()).toEqual(waiting.sort());
	});
	it('no component awaits a reload of lists', () => {
		const files = (readdirSync(ROOT, { recursive: true }) as string[]).filter((f) => f.endsWith('.svelte'));
		const found = files.filter((f) => /await (workspace\.(reload|refresh)|onchanged|onsaved|reload\(|changed\(|Promise\.all\(\[\s*workspace\.reload)/.test(readFileSync(ROOT + f, 'utf8')));
		expect(found.filter((f) => !(f in ALLOWED))).toEqual([]);
		expect(Object.keys(ALLOWED).filter((f) => !found.includes(f))).toEqual([]);
	});
});
