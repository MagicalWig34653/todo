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
