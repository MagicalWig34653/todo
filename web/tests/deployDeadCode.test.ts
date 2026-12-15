import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import * as deploy from '../src/lib/deploy.js';
import { de } from '../src/lib/i18n/de';

/** Card F3B8C445: the old sync tree view (EABB035C) is gone; no second copy of its helpers or texts stays behind. */
const walk = (dir: string): string[] =>
	readdirSync(dir).flatMap((f) => (statSync(join(dir, f)).isDirectory() ? walk(join(dir, f)) : [join(dir, f)]));

describe('old sync tree view stays removed', () => {
	it('deploy.ts exports none of its helpers', () => {
		const dead = ['uploadLabel', 'sourceText', 'summaryOf', 'treeFiles', 'folderChoice', 'OPEN_FOLDER_LIMIT', 'statusKey', 'countKey', 'SYNC_KINDS', 'syncActions',
			'defaultSyncAction', 'chosenAction', 'nextSyncAction', 'syncSelection', 'syncVisible', 'COMPARE_MODES', 'eolLabel'];
		expect(dead.filter((n) => n in deploy)).toEqual([]);
	});
	it('BoardView.svelte is gone', () => {
		expect(existsSync(join(__dirname, '../src/lib/components/BoardView.svelte'))).toBe(false);
	});
	it('every deploy.sync.* text is used by a component or module', () => {
		const src = walk(join(__dirname, '../src')).filter((f) => /\.(ts|svelte)$/.test(f) && !f.includes('/i18n/')).map((f) => readFileSync(f, 'utf8')).join('\n');
		const unused = Object.keys(de).filter((k) => k.startsWith('deploy.sync.') && !src.includes(`'${k}'`));
		expect(unused).toEqual([]);
	});
});
