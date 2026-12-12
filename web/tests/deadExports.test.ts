import { readFileSync, readdirSync, statSync } from 'node:fs';
import { basename, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { createApi } from '../src/lib/api.js';

/**
 * Cards F3B8C445 and A9CE47CF: nothing in web/src/lib stays behind that only tests use. The guard searches
 * itself: every value export needs a use in its own module or in a source file importing it, every API
 * method needs a call on an `api` object.
 */
const walk = (dir: string): string[] =>
	readdirSync(dir).flatMap((f) => (statSync(join(dir, f)).isDirectory() ? walk(join(dir, f)) : [join(dir, f)]));

const code = (text: string) => text.replace(/\/\*[\s\S]*?\*\/|<!--[\s\S]*?-->|(?<=^|\s)\/\/.*$/gm, '');
const root = join(__dirname, '../src');
const sources = walk(root)
	.filter((f) => /\.(ts|svelte)$/.test(f))
	.map((path) => ({ path, text: code(readFileSync(path, 'utf8')) }));

/** Kept on purpose, see docs/ENTSCHEIDUNGEN.md (05.12.2026, F3B8C445). */
const keep = ['deploy.compareBy'];

/** Known, test-only exports that belong to the card "tote Texte und Test-only-Exporte" (docs/pflege/2026-12-07.md, card 2). Only shrinks. */
const open = ['chat.cardKey', 'deploy.buildTree', 'planning.moveWithin', 'reviewVariants.needsChoice', 'settingsNav.findSection'];

const count = (text: string, name: string) => text.match(new RegExp(`(?<![\\w$])${name}(?![\\w$])`, 'g'))?.length ?? 0;

describe('nothing dead in the PWA', () => {
	it('every export of src/lib is used by the PWA itself', () => {
		const dead = sources
			.filter(({ path }) => path.startsWith(join(root, 'lib/')) && path.endsWith('.ts'))
			.flatMap(({ path, text }) => {
				const module = basename(path, '.ts');
				const importers = sources.filter((s) => s.path !== path && new RegExp(`['"][^'"\\n]*[/.]${module}(\\.js)?['"]`).test(s.text));
				return [...text.matchAll(/^export (?:async )?(?:function\*?|const|let|class) ([\w$]+)/gm)]
					.map((m) => m[1])
					.filter((name) => count(text, name) < 2 && !importers.some((s) => count(s.text, name)))
					.map((name) => `${module}.${name}`);
			});
		expect(dead.filter((n) => !keep.includes(n))).toEqual(open);
	});

	// shortcut: only `api.name` / `deps.api.name` counts as a call; a destructured method would be reported and needs this pattern widened.
	it('every API method is called by the PWA', () => {
		const rest = sources.filter((s) => s.path !== join(root, 'lib/api.ts')).map((s) => s.text).join('\n');
		const dead = Object.keys(createApi()).filter((name) => !new RegExp(`[aA]pi\\w*\\)?\\??\\s*\\.\\s*${name}(?![\\w$])`).test(rest));
		expect(dead).toEqual([]);
	});
});
