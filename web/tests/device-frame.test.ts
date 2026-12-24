import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const read = (path: string) => readFileSync(new URL(`../src/${path}`, import.meta.url), 'utf8');
const parts = 'lib/components';

// Acceptance of the board and the frame around every page (card 3B035C44, Lino 23.12. 16:10).
describe('rail and phone bar', () => {
	it('the rail shows the two-row logo, not the simplified tab icon', () => {
		expect(read(`${parts}/Sidebar.svelte`)).toContain('src="/logo.svg?v=3"');
		expect(read(`${parts}/Sidebar.svelte`)).not.toContain('favicon.svg');
	});
	it('the phone has no bar at the top (Lino 23.12. 10:27)', () => {
		expect(read(`${parts}/Workspace.svelte`)).not.toContain('<header');
	});
	it('a new task starts right below the talk key, and nowhere else on a wide screen', () => {
		expect(read(`${parts}/Sidebar.svelte`)).toMatch(/<PhoneEntryButton variant="rail" \/>\s*<NewTaskKey \/>/);
		for (const page of ['ProjectPage.svelte', 'app/PageHeader.svelte']) expect(read(`${parts}/${page}`), page).not.toContain('NewTaskKey');
	});
	it('the talk key says in a word what is missing, not only with a dot', () => {
		expect(read(`${parts}/PhoneEntryButton.svelte`)).toMatch(/short=\{hasNote \? t\(`phone\.button\.short\.\$\{/);
	});
	it('the assistant has one place on the phone: the bottom bar, on every page', () => {
		for (const page of ['ProjectPage.svelte', 'Workspace.svelte']) expect(read(`${parts}/${page}`), page).not.toContain('assistant-open-phone');
		expect(read(`${parts}/PhoneDock.svelte`)).toContain('assistant-open-phone');
	});
	it('the search key shows that it is the chosen place, like a tab does', () => {
		expect(read(`${parts}/PhoneDock.svelte`)).toContain('group-aria-[current=page]:bg-dot-off');
	});
});

it('a card that waits says so in words on the phone too', () => {
	expect(read(`${parts}/ProjectBoard.svelte`)).not.toMatch(/sr-only" data-testid="card-question"/);
});

it('nothing on "Jetzt" has a coloured stripe at its side', () => {
	for (const dir of ['now', 'seats'])
		for (const file of readdirSync(new URL(`../src/${parts}/${dir}/`, import.meta.url)).filter((f) => f.endsWith('.svelte')))
			expect(read(`${parts}/${dir}/${file}`), `${dir}/${file}`).not.toMatch(/border-l-(4|signal|warning|destructive)/);
});

it('settings mark the chosen section and links without the accent', () => {
	expect(read(`${parts}/SettingsView.svelte`)).not.toContain('ui-accent');
	expect(read(`${parts}/help/ClaudeConnect.svelte`)).not.toContain('ui-accent');
});

it('the page is fully covered from the upper edge of the phone bar on, so no text shows below or beside it', () => {
	const fade = read('routes/layout.css').match(/\.phone-dock::before \{[^}]*\}/)?.[0] ?? '';
	expect(fade).toContain('linear-gradient(transparent, var(--device-bottom) 1.625rem)');
});
