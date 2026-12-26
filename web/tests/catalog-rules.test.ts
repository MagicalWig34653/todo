import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const src = new URL('../src/', import.meta.url);
const read = (path: string) => readFileSync(new URL(path, src), 'utf8');

/*
 * Pages rebuilt on the component catalog (lib/components/ui). Add a page here in the same change that rebuilds it: from then
 * on it may not draw its own controls or bring its own colours.
 */
/** "Für dich" with its questions and reviews (card 5ED46CE1); the answer controls are shared with card detail and overview; chat/ and assistant/ are listed below. */
const FOR_YOU = [
	'ForYouView',
	'ForYouMore',
	...['AccessRequestCard', 'ConfirmationCard', 'DeletionBundleCard', 'QuestionAnswer', 'ReviewActions', 'ReviewDecision', 'ReviewFiles', 'ReviewVariants', 'VariantFile'].map(
		(name) => `overview/${name}`
	)
].map((name) => `lib/components/${name}.svelte`);
const files = (dir: string) => (readdirSync(new URL(dir, src)) as string[]).filter((f) => f.endsWith('.svelte')).map((f) => dir + f);
// Settings, teams, sharing and access (card D4415A81). AppearanceSettings follows once the overview branch is merged.
const SETTINGS_PAGES = [
	'SettingsView', 'AccessOverview', 'TeamsView', 'SharingPanel', 'NotificationSettings', 'EmailSettings', 'OAuthGrants', 'AppearanceSettings'
]
	.map((name) => `lib/components/${name}.svelte`)
	.concat(
		(readdirSync(new URL('lib/components/settings/', src)) as string[]).filter((f) => f.endsWith('.svelte')).map((f) => `lib/components/settings/${f}`)
	);
const REBUILT = [
	'routes/catalog/+page.svelte',
	// Compute devices on the machine view (card 6C6FC1E0).
	...['AddDeviceDialog', 'DeviceDialog', 'DeviceLimitsForm', 'DeviceMatrix', 'DevicesSection'].map((name) => `lib/components/devices/${name}.svelte`),
	// Settings, appearance (card 0CD494CB).
	'lib/components/AppearanceSettings.svelte',
	'lib/components/LoginView.svelte',
	'lib/components/app/AuthShell.svelte',
	'lib/components/app/AuthNote.svelte',
	'lib/components/app/GitHubReturnPage.svelte',
	'routes/setup/+page.svelte',
	'routes/recover/+page.svelte',
	'routes/consent/+page.svelte',
	'routes/confirm-email/+page.svelte',
	'lib/components/help/AboutPage.svelte',
	'lib/components/help/ClaudeConnect.svelte',
	'lib/components/help/KeysPage.svelte',
	'lib/components/help/ManualPage.svelte',
	'lib/components/help/ShortcutList.svelte',
	'lib/components/help/StartPage.svelte',
	'lib/components/deploy/DeployComparison.svelte',
	'lib/components/deploy/DeployDiffPanel.svelte',
	'lib/components/deploy/DeployFileStatus.svelte',
	'lib/components/deploy/DeployLockBox.svelte',
	'lib/components/deploy/DeployPhpStorm.svelte',
	'lib/components/deploy/DeployPlans.svelte',
	'lib/components/deploy/DeployTab.svelte',
	'lib/components/deploy/DeployTakenOver.svelte',
	'lib/components/deploy/DeployTargets.svelte',
	'lib/components/deploy/GitHubRepositories.svelte',
	'lib/components/ProjectBoard.svelte',
	'lib/components/ProjectPage.svelte',
	...SETTINGS_PAGES,
	...FOR_YOU,
	'lib/components/dashboard/DashboardView.svelte',
	'lib/components/dashboard/DashboardWidget.svelte',
	...['AssigneeField', 'CardConversation', 'CardDetailBody', 'CardDetailDialog', 'CardDraft', 'CardExecution', 'CardHeader', 'CardPipeline', 'CardReport', 'CardSubtasks', 'CardTabEmpty', 'CardTabs', 'ChatField', 'ImageGallery', 'InlineEdit', 'Markdown', 'MarkdownInline', 'MarkdownTable', 'ReactionMarks', 'SideSection', 'TaskLive', 'TaskMilestone'].map((n) => `lib/components/card/${n}.svelte`),
	...['FileViewer', 'FoldToggle', 'ZoomPane'].map((n) => `lib/components/files/${n}.svelte`),
	...['TaskActivity', 'TaskAttachments', 'TaskComments', 'TaskCriteria', 'TaskDependencies', 'TaskLabels', 'TaskPanel', 'TaskPlanning'].map((n) => `lib/components/${n}.svelte`),
	'lib/components/TasksView.svelte',
	'lib/components/InboxView.svelte',
	'lib/components/ProjectsView.svelte',
	'lib/components/SearchView.svelte',
	...['ActivityView', 'CalendarScheduleDialog', 'CalendarView', 'CostsView', 'MilestonesPanel', 'PlanningView', 'TaskGraph', 'costs/Breakdown', 'costs/DayChart', 'costs/Settings', 'costs/Tiles', 'costs/Verdict'].map(
		(name) => `lib/components/${name}.svelte`
	),
	// Seats, agents, Brain, "Now" and the flow view (card 6C4D0654).
	'lib/components/AgentsView.svelte',
	'lib/components/BrainView.svelte',
	'lib/components/BrainAudio.svelte',
	'lib/components/NowView.svelte',
	'lib/components/now/NowActiveItem.svelte',
	'lib/components/now/NowBlock.svelte',
	'lib/components/now/NowProject.svelte',
	'lib/components/now/NowTiles.svelte',
	'lib/components/now/NowWaitingList.svelte',
	'lib/components/now/ProjectMark.svelte',
	...files('lib/components/machines/'),
	'lib/components/pipeline/PipelineDeployments.svelte',
	'lib/components/pipeline/PipelineEntryFacts.svelte',
	'lib/components/pipeline/PipelineVersions.svelte',
	'lib/components/seats/BrainOrders.svelte',
	'lib/components/seats/InstantSeatTile.svelte',
	'lib/components/seats/QueueTile.svelte',
	'lib/components/seats/SeatGroups.svelte',
	'lib/components/seats/SeatTile.svelte',
	'lib/components/seats/SeatsHeader.svelte',
	'lib/components/seats/SeatsQueue.svelte',
	'lib/components/seats/SeatsSection.svelte',
	'lib/components/seats/SeatsVisibility.svelte',
	'lib/components/seats/SharedSeatsBlock.svelte',
	// Project page: head, project list, project chat and assistant (card BAF8C338).
	'lib/components/ProjectPage.svelte',
	'lib/components/ProjectSections.svelte',
	'lib/components/ProjectChat.svelte',
	...files('lib/components/timeline/'),
	...files('lib/components/chat/'),
	...files('lib/components/assistant/')
];
/** A module drawn by hand instead of `Card`. */
const OWN_CARD = /\bbg-card\b/;
const OWN_CONTROL = /<(button|input|select|textarea|dialog)\b/;
/* The flat box of the old look: a rebuilt page takes Card or a surface class instead. */
const FLAT_BOX = /\bbg-card\b|\brounded-(?:md|lg|xl) border(?![-\w])/;
const FIXED_COLOUR = /#[0-9a-f]{3}(?:[0-9a-f]{3}(?:[0-9a-f]{2})?)?\b(?![\w-])|\b(?:rgba?|hsla?|oklch|oklab)\(|\b(?:bg|text|border|ring|fill|stroke|from|to)-(?:white|black|(?:slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)-\d{2,3})\b/i;

describe('rebuilt pages use the catalog only', () => {
	// The accent is orange: not readable as small text on a light surface (HITL 22.12.).
	it.each(REBUILT.filter((p) => /Project(Page|Sections|Chat)\.svelte$|\/(chat|assistant)\//.test(p)))('%s writes no text in the accent colour', (page) => {
		expect(read(page)).not.toContain('text-ui-accent-ink');
	});
	it.each(REBUILT)('%s has no controls of its own', (page) => {
		expect(read(page)).not.toMatch(OWN_CONTROL);
	});
	it.each(REBUILT.slice(1))('%s draws no flat boxes of its own', (page) => {
		expect(read(page)).not.toMatch(FLAT_BOX);
	});
	it.each(REBUILT.slice(1))('%s keeps every text at 12 px or more', (page) => {
		expect(read(page)).not.toMatch(/\btext-\[(?:\d|1[01])px\]/);
	});
	it.each(REBUILT)('%s has no fixed colours', (page) => {
		expect(read(page)).not.toMatch(FIXED_COLOUR);
	});
	it.each(FOR_YOU)('%s draws no cards of its own', (page) => {
		expect(read(page)).not.toMatch(OWN_CARD);
	});
});

// Modules, wells and section labels come from the catalog and the surface utilities, not from a page's own box.
it.each(SETTINGS_PAGES)('%s draws no card of its own and no orange text link', (page) => {
	expect(read(page)).not.toMatch(/\bbg-card\b|\bshadow-card\b|\btext-ui-accent-ink\b/);
});

// Orange belongs to the talk key alone (card 3B035C44). WaitingDeploys belongs to "Für dich" and the overview.
it.each(REBUILT.filter((p) => /\/deploy\//.test(p)))('%s uses no accent colour', (page) => {
	expect(read(page).match(/ui-accent[\w-]*|'accent'|variant="accent"/g) ?? []).toEqual([]);
});

it('no catalog component carries a fixed colour', () => {
	const offenders = (readdirSync(new URL('lib/components/ui/', src), { recursive: true }) as string[])
		.filter((file) => /\.(svelte|ts)$/.test(file))
		.filter((file) => FIXED_COLOUR.test(read(`lib/components/ui/${file}`)));
	expect(offenders).toEqual([]);
});

it.each(SETTINGS_PAGES)('%s never shows loading as a bare text', (page) => {
	expect(read(page)).not.toMatch(/>\s*\{t\('common\.loading'\)\}\s*</);
});

// An option that applies at once is a switch: the catalog checkbox looks like a choice dot at this radius.
it.each(['bm-auto-switch', 'bm-deletions-switch'])('%s is a switch', (id) => {
	expect(read('lib/components/settings/ConnectionsPage.svelte')).toMatch(new RegExp(`<Switch [^\\n]*data-testid="${id}"`));
});

// H11: status colours come from the tokens (text-success, text-destructive), never from Tailwind's palette.
it('no source file uses a colour from the fixed palette', () => {
	const palette = /\b(?:text|bg|border|ring|fill|stroke|outline)-(?:slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)-\d{2,3}\b/;
	const all = (readdirSync(src, { recursive: true }) as string[]).filter((file) => /\.(svelte|ts|css)$/.test(file));
	expect(all.filter((file) => palette.test(readFileSync(new URL(file, src), 'utf8')))).toEqual([]);
});

// H21 (acceptance f-7e01a5b0): the row's completion control is a 20 px mark with a 44 px touch area that overlaps no neighbour.
it('the task row enlarges the hit area of its completion control', () => {
	const line = readFileSync(new URL('lib/components/TaskLine.svelte', src), 'utf8');
	expect(line).toMatch(/<label class="hit-area relative[^"]*">\s*<Checkbox\s+class="relative z-10 size-5"/);
	expect(line).toContain('pointer-coarse:gap-3');
});

// WCAG 1.4.4: with a large font the figure of the phone's day strip wraps instead of running under the talk key.
it('the day strip may break its figure onto a second line', () => {
	const meter = readFileSync(new URL('lib/components/DayMeter.svelte', src), 'utf8');
	const strip = meter.slice(meter.indexOf('{#if strip}'), meter.indexOf('{:else}\n\t<div class="device-well'));
	expect(strip).toContain('flex flex-wrap justify-between');
	expect(strip.match(/whitespace-nowrap/g)).toHaveLength(1);
	expect(readFileSync(new URL('lib/components/PhoneDock.svelte', src), 'utf8')).toContain('flex min-h-[54px]');
});

// WCAG 1.4.4: the long label of the test push wraps with a large font instead of widening the page.
it('the test push button may wrap its label', () => {
	const settings = readFileSync(new URL('lib/components/NotificationSettings.svelte', src), 'utf8');
	expect(settings).toMatch(/<Button size="lg" variant="outline" class="h-auto min-h-11 max-w-full whitespace-normal"[^\n]*data-testid="push-test"/);
});

it('the catalog offers every building block', () => {
	for (const name of ['lock-note', 'button', 'card', 'segmented', 'menu-item', 'input', 'select', 'dialog', 'dot-display', 'ticks', 'talk-key', 'empty-state', 'badge', 'status', 'legend', 'switch', 'dial', 'stat-list', 'page-header', 'avatar', 'explainer', 'dot-text', 'count-screen', 'check-toggle', 'swatch', 'radio', 'dot-glyph', 'stepper', 'toast', 'question', 'tick-slider', 'message', 'image-crop', 'route-mark', 'flow-map'])
		expect(existsSync(new URL(`lib/components/ui/${name}/index.ts`, src)), name).toBe(true);
});

// Dot font for large numbers and page titles (HITL 22.12. 22:36, docs/ENTSCHEIDUNGEN.md).
describe('dot font', () => {
	const css = () => read('routes/layout.css');

	it('is one swappable variable that falls back to Geist, with round dots at weight 800', () => {
		expect(css()).toMatch(/--font-dot: 'Doto Variable', 'Geist Variable'/);
		expect(css()).toMatch(/@utility type-dot \{[^}]*font-family: var\(--font-dot\);[^}]*font-weight: 800;[^}]*'ROND' 100/);
	});

	it('is served by us, with latin-ext and its licence, and nothing is fetched from a font service', () => {
		expect(css()).toContain("@import '@fontsource-variable/doto/full.css';");
		const faces = readFileSync(new URL('../node_modules/@fontsource-variable/doto/full.css', import.meta.url), 'utf8');
		expect(faces).toContain('doto-latin-ext-full-normal.woff2');
		expect(readFileSync(new URL('../static/licenses/LICENSE-doto-OFL.txt', import.meta.url), 'utf8')).toContain('SIL Open Font License');
		const files = (readdirSync(src, { recursive: true }) as string[]).filter((file) => /\.(svelte|ts|css|html)$/.test(file));
		expect(files.filter((file) => /fonts\.(googleapis|gstatic)\.com|fonts\.bunny|use\.typekit/.test(read(file)))).toEqual([]);
	});

	it.each(['app/PageHeader.svelte', 'ui/dot-display/dot-display.svelte', 'ui/dial/dial.svelte'])('%s sets its large text in it', (file) => {
		expect(read(`lib/components/${file}`)).toContain('type-dot');
	});
});

it.each(['docs/GESTALTUNG.md', 'CLAUDE.md'])('%s states the catalog rule', (file) => {
	const text = readFileSync(new URL(`../../${file}`, import.meta.url), 'utf8');
	expect(text).toContain('Seiten nutzen nur Bausteine aus dem Katalog');
});

it('the calendar names a deadline by its date, not as an age (a deadline ahead read "just now")', () => {
	expect(read('lib/components/CalendarView.svelte')).not.toMatch(/<Timestamp value=\{e\.dueAt\}/);
});

it('the calendar week has room for its all-day label at 12 px ("Ganztägig" was cut off)', () => {
	expect(read('lib/components/CalendarView.svelte')).toContain("'4.25rem repeat(7,");
});

it.each(['CostsView', 'ActivityView'])('%s gives the heading the full width below 1024 px (a tablet broke it mid-word)', (name) => {
	expect(read(`lib/components/${name}.svelte`)).toContain('sm:max-lg:[&_header]:flex-col');
});

// Card BAF8C338 (Lino 23.12.: the pill in the buttons has to be square): anything that holds text takes the one corner
// radius `rounded-tag`; `rounded-full` is left to dots, round keys and bars. The phone dock follows its own draft.
describe('no pills', () => {
	const all = (readdirSync(src, { recursive: true }) as string[]).filter((f) => /\.(svelte|ts)$/.test(f) && !f.endsWith('PhoneDock.svelte'));
	it('no element with text padding is fully round', () => {
		const pills = all.flatMap((f) =>
			read(f)
				.split('\n')
				.flatMap((line, i) => (/(?<![:\w-])rounded-full(?![\w-])/.test(line) && /(?<![\w-])p[xylr]-/.test(line) ? [`${f}:${i + 1}`] : []))
		);
		expect(pills).toEqual([]);
	});
	// A button gets its padding from the component, so the line rule above cannot see it: read the whole tag.
	const tags = (source: string, name: string) =>
		[...source.matchAll(new RegExp(`<${name}(?![\\w-])`, 'g'))].map((match) => {
			let depth = 0;
			let quote = '';
			let end = match.index + match[0].length;
			for (; end < source.length; end++) {
				const c = source[end];
				if (quote) quote = c === quote ? '' : quote;
				else if (c === '"' || c === "'" || c === '`') quote = c;
				else if (c === '{') depth++;
				else if (c === '}') depth--;
				else if (c === '>' && !depth) break;
			}
			return { text: source.slice(match.index, end + 1), line: source.slice(0, match.index).split('\n').length };
		});
	it('no button with a label overrides the corner radius into a pill', () => {
		// Round keys (icon sizes) may be circles. A grown key (h-auto) is tall enough for a large radius, never for a full one.
		const pills = all.flatMap((f) =>
			tags(read(f), 'Button')
				.filter(({ text }) => !/\ssize="icon[\w-]*"/.test(text))
				.filter(({ text }) => (/\bh-auto\b/.test(text) ? /rounded-(full|3xl|4xl)\b/ : /rounded-(full|xl|2xl|3xl|4xl)\b/).test(text))
				.map(({ line }) => `${f}:${line}`)
		);
		expect(pills).toEqual([]);
	});
	it('the select has the radius of the keys', () => {
		const select = read('lib/components/ui/select/select.svelte');
		expect(select).toContain('rounded-[0.75rem]');
		expect(select).not.toContain('rounded-xl');
	});
	// secondary and outline look the same: a filter pair built from them does not show which one is chosen.
	it('the review filters fill the chosen key', () => {
		const list = read('lib/components/overview/ReviewList.svelte');
		for (const key of ['all', 'brain']) expect(list).toContain(`variant={filter === '${key}' ? 'default' : 'outline'}`);
	});
	it('the badge takes the shared radius', () => {
		const badge = read('lib/components/ui/badge/badge.svelte');
		expect(badge).toContain('rounded-tag');
		expect(badge).not.toContain('rounded-full');
		expect(read('routes/layout.css')).toMatch(/--radius-tag:\s*0\.5rem/);
	});
	// rounded-xl is 19.6 px: on a 42 px row that is a pill. Rows that act as keys take the radius of the keys.
	it.each(['lib/components/Sidebar.svelte', 'lib/components/ProjectItem.svelte'])('%s: rows have the radius of the keys', (path) => {
		const rows = read(path).split('\n').filter((line) => line.includes('tactile-row'));
		expect(rows.length).toBeGreaterThan(0);
		for (const row of rows) expect(row).toContain('rounded-[0.75rem]');
	});
});

// What the app already showed lives in the building block, not a second time beside it (card 92A55DE9).
describe('the app uses the blocks of the element catalog', () => {
	it.each([
		['lib/components/overview/ReviewUndoToast.svelte', 'ui/toast'],
		['lib/components/overview/QuestionAnswer.svelte', 'ui/question'],
		['lib/components/overview/ReviewDecision.svelte', 'ui/question'],
		['lib/components/overview/ConfirmationCard.svelte', 'ui/question'],
		['lib/components/ForYouView.svelte', 'ui/question'],
		['lib/components/dashboard/ForYouWidget.svelte', 'ui/question'],
		['lib/components/card/CardDetailBody.svelte', 'ui/question']
	])('%s takes its part from %s', (file, block) => {
		expect(read(file)).toContain(`#lib/components/${block}/`);
	});
	it('the board takes done, moving, question and drop place from the card block', () => {
		const board = read('lib/components/ProjectBoard.svelte');
		for (const part of ['CardQuestion', 'DropSlot', 'dragging=', '{done}']) expect(board).toContain(part);
	});
	it('the card detail shows a sent answer with the answer block, not with its own markup', () => {
		expect(read('lib/components/card/CardDetailBody.svelte')).not.toContain('data-testid="question-answered"');
	});
	it.each(['lib/components/Workspace.svelte', 'lib/components/app/Dialog.svelte'])('%s shows the error notice with the message block', (file) => {
		expect(read(file)).toMatch(/<Message [^>]*data-testid="notice"/);
	});
	it('the old copies are gone', () => {
		expect(existsSync(new URL('lib/components/overview/OptionButtons.svelte', src))).toBe(false);
	});
});

it('the short message rises from below and sinks back, unless motion is reduced', () => {
	expect(read('lib/components/ui/toast/toast.svelte')).toMatch(/transition:fly\|global=\{\{[^}]*motionMs\(/);
});

// Findings of the independent check (card 92A55DE9); the measured versions run in e2e/component-catalog.spec.ts.
it.each([
	['ui/toast/toast.svelte', '[&_:focus-visible]:outline-(--screen-ink)!'],
	['ui/radio/radio.svelte', 'border-muted-foreground'],
	['ui/tick-slider/tick-slider.svelte', 'inset-x-2'],
	['ui/stepper/stepper.svelte', 'aria-disabled={'],
	['ui/question/answer.svelte', 'hit-area'],
	['overview/ReviewUndoBar.svelte', 'hit-area']
])('%s keeps the fix %s', (file, mark) => {
	expect(read(`lib/components/${file}`)).toContain(mark);
});

// A merge to main must not cancel the run of the merge before it: main needs one complete run per commit.
it('CI cancels superseded runs only outside main', () => {
	const ci = readFileSync(new URL('../../.github/workflows/ci.yml', import.meta.url), 'utf8');
	expect(ci).toContain("cancel-in-progress: ${{ github.ref != 'refs/heads/main' }}");
	// GitHub also drops a *waiting* run of the same group, whatever cancel-in-progress says: one group per commit on main.
	expect(ci).toContain("group: ci-${{ github.ref == 'refs/heads/main' && github.sha || github.ref }}");
});
