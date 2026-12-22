import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

// Wächter: Jeder Textschlüssel in lib/i18n/de*.ts wird irgendwo verwendet
// (Schlüssel als Zeichenkette im Quelltext) oder liegt unter einem bekannten
// dynamischen Präfix, dessen Schlüssel zur Laufzeit zusammengesetzt werden.
// Neue dynamische Präfixe hier eintragen, tote Schlüssel löschen.
const DYNAMIC: RegExp[] = [
	/^activity\.(kind|project)\./, // activity.kind.${a.kind} mit Punkten im Ereignisnamen
	/^webhook\.kind\./, // webhook.kind.${ereignis} mit Punkten im Ereignisnamen
	/^usage\.why\./, // usage.why.${id}.${rating}
	/^bundle\.(title|error\.nothing)\./, // …${kind}${count === 1 ? '.one' : ''}
	/^settings\.(page|group)\.[^.]+\.description$/, // settingsNav: `${label}.description`
	/^assistantChat\.action\./, // assistantChat.action.${kind}.…
	/^assistantChat\.(admin|disabled|failed|unfit)\./ // assistantChat.${kind}.title|body
];

const lib = join(__dirname, '..', 'src');
const walk = (dir: string): string[] =>
	readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)]));
const files = walk(lib).filter((f) => /\.(ts|svelte|js)$/.test(f));
const catalogs = files.filter((f) => /lib\/i18n\/de[^/]*\.ts$/.test(f));
const code = files.filter((f) => !catalogs.includes(f)).map((f) => readFileSync(f, 'utf8')).join('\n');

const keys = catalogs.flatMap((f) => [...readFileSync(f, 'utf8').matchAll(/^\s*'([^']+)':/gm)].map((m) => m[1]));

// Platzhalter in Vorlagen (`a.${x}.b`) als Muster, damit auch zusammengesetzte Schlüssel zählen.
const templates = [...code.matchAll(/`([^`]*\$\{[^`]*)`/g)]
	.map((m) => m[1])
	.filter((s) => /^[a-zA-Z]+\.[\w.]*\$\{/.test(s))
	.map((s) => new RegExp('^' + s.replace(/[.*+?^()|[\]\\]/g, '\\$&').replace(/\$\{[^}]*\}/g, '[^.]+').replace(/\{/g, '\\{') + '$'));

const isUsed = (key: string): boolean =>
	code.includes(`'${key}'`) || code.includes(`"${key}"`) || code.includes('`' + key + '`') || templates.some((r) => r.test(key)) || DYNAMIC.some((r) => r.test(key));

describe('Textschlüssel ohne Verwendung', () => {
	it('findet Schlüssel in de*.ts', () => {
		expect(keys.length).toBeGreaterThan(1000);
	});
	it('jeder Schlüssel hat eine Verwendung oder liegt unter einem dynamischen Präfix', () => {
		expect(keys.filter((k) => !isUsed(k))).toEqual([]);
	}, 30_000); // scans every key against every source file: over 5 s on a loaded machine
});
