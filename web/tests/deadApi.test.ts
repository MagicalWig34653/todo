import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Karte A9CE47CF: Der Wächter sucht selbst, statt eine feste Namensliste zu führen.
 * Jede Methode des API-Objekts (`createApi` in api.ts) und jede Exportfunktion von chat.ts braucht
 * mindestens einen Aufrufer im Quelltext außerhalb ihrer Definition (Tests zählen nicht).
 */
const SRC = join(__dirname, '..', 'src');

function walk(dir: string): string[] {
	return readdirSync(dir).flatMap((f) => {
		const p = join(dir, f);
		return statSync(p).isDirectory() ? walk(p) : /\.(ts|svelte)$/.test(p) ? [p] : [];
	});
}

const files = walk(SRC);
const read = (p: string) => readFileSync(p, 'utf8');

/** Ein Name lebt, wenn ihn eine andere Quelldatei nennt oder die Definitionsdatei selbst ein zweites Mal (Hilfsfunktion). */
function deadIn(definition: string, names: string[], selfUse = false): string[] {
	const others = files.filter((f) => f !== definition).map(read).join('\n');
	const own = read(definition);
	return names.filter((n) => {
		const re = new RegExp(`\\b${n}\\b`, 'g');
		return !re.test(others) && !(selfUse && (own.match(re) ?? []).length > 1);
	});
}

describe('keine toten API-Aufrufe', () => {
	it('jede Methode von api.ts hat einen Aufrufer', () => {
		const file = join(SRC, 'lib', 'api.ts');
		const text = read(file);
		const body = text.slice(text.lastIndexOf('\n\treturn {'));
		const names = [...body.matchAll(/^\t\t(?:async )?([A-Za-z0-9_]+)\s*[:(]/gm)].map((m) => m[1]);
		expect(names.length).toBeGreaterThan(100);
		expect(deadIn(file, names)).toEqual([]);
	});

	it('jede Exportfunktion von chat.ts hat einen Aufrufer', () => {
		const file = join(SRC, 'lib', 'chat.ts');
		const names = [...read(file).matchAll(/^export (?:async )?function ([A-Za-z0-9_]+)/gm)].map((m) => m[1]);
		expect(deadIn(file, names, true)).toEqual([]);
	});
});
