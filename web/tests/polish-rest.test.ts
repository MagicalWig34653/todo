import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// Polish round over the pages besides the board (card 3B035C44).
const src = new URL('../src/', import.meta.url);
const read = (path: string) => readFileSync(new URL(path, src), 'utf8');
const files = (dir: string, ending: RegExp) =>
	(readdirSync(new URL(dir, src), { recursive: true }) as string[]).filter((f) => ending.test(f)).map((f) => `${dir}${f}`);

describe('orange belongs to the talk keys (Lino 23.12.2026)', () => {
	it('gives the control accent the neutral colours in every theme', () => {
		const declarations = read('routes/layout.css').match(/^\t--ui-accent[\w-]*: [^;]+;/gm)!;
		expect(declarations.length).toBeGreaterThan(0);
		for (const d of declarations) expect(d).toMatch(/var\(--(text|raised|hover)\)/);
	});
	it('keeps the key that plays a spoken message in the talk colours', () => {
		expect(read('lib/components/BrainAudio.svelte')).toContain('var(--talk-bottom)');
	});
});

it('says "Label" everywhere, never "Etikett"', () => {
	expect(files('lib/i18n/', /\.ts$/).filter((f) => read(f).includes('Etikett'))).toEqual([]);
});

it('draws every check box and choice dot with the catalog', () => {
	const own = files('lib/components/', /\.svelte$/)
		.filter((f) => !f.startsWith('lib/components/ui/'))
		.filter((f) => /<input\b[^>]*?type="(checkbox|radio)"/s.test(read(f)));
	expect(own).toEqual([]);
});

/* The card: loading shows a placeholder in the shape of the content, never a bare text (GESTALTUNG.md, "Laden"). */
it('never shows a loading sentence on its own', () => {
	const bare = /<(p|span)\b(?![^>]*\bsr-only\b)[^<]*>\s*(\{notice\.text \? '' : )?\{?t\('[\w.]*[lL]oading'\)\}\s*<\/\1>/;
	expect(files('lib/components/', /\.svelte$/).filter((f) => bare.test(read(f)))).toEqual([]);
});

// The phone call covers the whole screen and has its own dark look.
it('draws boxes as modules or wells, not as flat cards', () => {
	const flat = /\bbg-card\b|\bshadow-card\b/;
	expect(files('lib/components/', /\.svelte$/).filter((f) => !/\/(ui|PhoneCallView)\b/.test(f) && flat.test(read(f)))).toEqual([]);
});

it('uses the switch for settings that are on or off', () => {
	for (const [file, key] of [['settings/ServerSettingField', 'srv-input-'], ['AppearanceSettings', 'transparency-toggle'], ['NotificationSettings', 'pref-showContent'], ['NotificationSettings', 'pref-badge'], ['settings/WebhookPage', 'wh-enabled-hint']])
		expect(readFileSync(`src/lib/components/${file}.svelte`, 'utf8'), `${file} ${key}`).toMatch(new RegExp(`<Switch\\b(?:=>|[^>])*${key}`));
});

it('gives the machines page the same page title as the other pages', () => {
	expect(readFileSync('src/lib/components/machines/MachinesView.svelte', 'utf8')).toMatch(/<h2 class="type-dot[^>]*data-testid="view-heading"><DotText/);
});

it('names no agent tools and no page that does not exist in the page texts', () => {
	const texts = readFileSync('src/lib/i18n/de-usage.ts', 'utf8') + readFileSync('src/lib/i18n/de.ts', 'utf8');
	expect(texts.match(/'usage\.[\w.]*hint':\s*'[^']*(MCP|report_usage)[^']*'/gi) ?? []).toEqual([]);
	expect(texts).not.toMatch(/gehe zu „Heute“/);
});

it('keeps the picture tour out of the full end-to-end run, which has a time limit', () => {
	expect(readFileSync('../scripts/e2e-ci.sh', 'utf8').match(/^SKIP="([^"]*)"/m)![1]!.split(' ')).toContain('polish-pages');
});
