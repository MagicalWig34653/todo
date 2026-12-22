import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const src = new URL('../src/', import.meta.url);
const read = (path: string) => readFileSync(new URL(path, src), 'utf8');

/*
 * Pages rebuilt on the component catalog (lib/components/ui). Add a page here in the same change that rebuilds it: from then
 * on it may not draw its own controls or bring its own colours.
 */
const files = (dir: string) => (readdirSync(new URL(dir, src)) as string[]).filter((f) => f.endsWith('.svelte')).map((f) => dir + f);
const REBUILT = [
	'routes/catalog/+page.svelte',
	// Project page: head, project list, project chat and assistant (card BAF8C338).
	'lib/components/ProjectPage.svelte',
	'lib/components/ProjectSections.svelte',
	'lib/components/ProjectChat.svelte',
	...files('lib/components/chat/'),
	...files('lib/components/assistant/')
];
const OWN_CONTROL = /<(button|input|select|textarea|dialog)\b/;
const FIXED_COLOUR = /#[0-9a-f]{3}(?:[0-9a-f]{3}(?:[0-9a-f]{2})?)?\b(?![\w-])|\b(?:rgba?|hsla?|oklch|oklab)\(|\b(?:bg|text|border|ring|fill|stroke|from|to)-(?:white|black|(?:slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)-\d{2,3})\b/i;

describe('rebuilt pages use the catalog only', () => {
	// The accent is orange: not readable as small text on a light surface (HITL 22.12.).
	it.each(REBUILT.slice(1))('%s writes no text in the accent colour', (page) => {
		expect(read(page)).not.toContain('text-ui-accent-ink');
	});
	it.each(REBUILT)('%s has no controls of its own', (page) => {
		expect(read(page)).not.toMatch(OWN_CONTROL);
	});
	it.each(REBUILT)('%s has no fixed colours', (page) => {
		expect(read(page)).not.toMatch(FIXED_COLOUR);
	});
});

it('no catalog component carries a fixed colour', () => {
	const offenders = (readdirSync(new URL('lib/components/ui/', src), { recursive: true }) as string[])
		.filter((file) => /\.(svelte|ts)$/.test(file))
		.filter((file) => FIXED_COLOUR.test(read(`lib/components/ui/${file}`)));
	expect(offenders).toEqual([]);
});

it('the catalog offers every building block', () => {
	for (const name of ['button', 'card', 'segmented', 'menu-item', 'input', 'select', 'dialog', 'dot-display', 'ticks', 'empty-state', 'badge', 'status', 'legend', 'switch', 'dial', 'stat-list', 'page-header', 'avatar'])
		expect(existsSync(new URL(`lib/components/ui/${name}/index.ts`, src)), name).toBe(true);
});

it('the dot font is gone', () => {
	const pkg = readFileSync(new URL('../package.json', import.meta.url), 'utf8');
	expect(pkg).not.toContain('doto');
	expect(read('routes/layout.css')).not.toMatch(/doto|--font-dot/i);
});

it.each(['docs/GESTALTUNG.md', 'CLAUDE.md'])('%s states the catalog rule', (file) => {
	const text = readFileSync(new URL(`../../${file}`, import.meta.url), 'utf8');
	expect(text).toContain('Seiten nutzen nur Bausteine aus dem Katalog');
});
