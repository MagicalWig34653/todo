import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Svelte trims the leading space of a text node that starts a {#if}/{:else if}/{:else} block, so "a{#if x} · b{/if}"
 * renders "a· b". The separator must be written as {' · '} there (findings round 2 and 3 of 330C57F8).
 */
const src = fileURLToPath(new URL('../src', import.meta.url));
const files = (readdirSync(src, { recursive: true }) as string[]).filter((f) => f.endsWith('.svelte'));
const PATTERN = /\{(?:#if|:else if)[^}]*\} · |\{:else\} · /;

describe('separator spacing', () => {
	it('no "·" with a leading space directly after a block tag', () => {
		const hits = files.flatMap((f) =>
			readFileSync(join(src, f), 'utf8').split('\n').flatMap((line, i) => (PATTERN.test(line) ? [`${f}:${i + 1}`] : []))
		);
		expect(files.length).toBeGreaterThan(50);
		expect(hits).toEqual([]);
	});
});
