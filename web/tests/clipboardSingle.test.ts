import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';

/** Card 1EA8F580: one way to the clipboard (copyText), so the fallback for blocked or missing Clipboard API applies everywhere. */
it('only lib/clipboard.ts touches navigator.clipboard', () => {
	const src = join(__dirname, '../src');
	const hits = (readdirSync(src, { recursive: true }) as string[])
		.filter((f) => /\.(ts|svelte)$/.test(f) && readFileSync(join(src, f), 'utf8').includes('navigator.clipboard'));
	expect(hits).toEqual(['lib/clipboard.ts']);
});
