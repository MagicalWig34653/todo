import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/** Card 5D150E0E: a person using the app has no repository; no interface text may point to a file in it. */
const DIR = join(__dirname, '..', 'src', 'lib', 'i18n');

describe('interface texts', () => {
	it('name no path in the repository', () => {
		const files = readdirSync(DIR).filter((f) => f.endsWith('.ts'));
		expect(files.length).toBeGreaterThan(5);
		const hits = files.flatMap((f) =>
			readFileSync(join(DIR, f), 'utf8')
				.split('\n')
				.flatMap((line, i) => (/^\s*(\/\/|\/?\*)/.test(line) || !/\bdocs\//.test(line) ? [] : [`${f}:${i + 1}`]))
		);
		expect(hits).toEqual([]);
	});
});
