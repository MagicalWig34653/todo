import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';

/**
 * Card 999CD341: E2E tests never open a mail, phone or message app. That only holds while every E2E file takes `test` and
 * `expect` from e2e/support/systemprotokolle.ts (the fixture), so a direct import from Playwright fails here.
 */
const FIXTURE = 'support/systemprotokolle.ts';
const PLAYWRIGHT = String.raw`['"](?:@playwright\/test|playwright\/test)['"]`;

function importsPlaywrightTest(source: string): boolean {
	// import/export ... from: `test`, `expect`, a default or a namespace import; type-only imports are fine.
	const statements = source.matchAll(new RegExp(String.raw`\b(?:import|export)\s+(?!type\b)([^;'"]*?)\s*\bfrom\s*${PLAYWRIGHT}`, 'g'));
	for (const [, clause] of statements) {
		const named = clause.match(/\{([^}]*)\}/)?.[1] ?? '';
		if (clause.replace(/\{[^}]*\}/, '').replace(/[\s,]/g, '') !== '') return true;
		if (named.split(',').some((s) => /^(test|expect)\b/.test(s.trim()))) return true;
	}
	return new RegExp(String.raw`\b(?:require|await\s+import)\(\s*${PLAYWRIGHT}`).test(source);
}

it('recognises every way of taking test or expect directly from Playwright', () => {
	for (const direct of [
		"import { expect, test, type Page } from '@playwright/test';",
		"import { test } from 'playwright/test';",
		"import { chromium, expect as playwrightExpect } from \"@playwright/test\";",
		"import {\n\ttest as base,\n\ttype Page\n} from '@playwright/test';",
		"import * as pw from '@playwright/test';",
		"export { test, expect } from '@playwright/test';",
		"export * from '@playwright/test';",
		"const { test } = require('@playwright/test');",
		"const { test } = await import('@playwright/test');"
	]) expect(importsPlaywrightTest(direct), direct).toBe(true);
	for (const fine of [
		"import type { Page } from '@playwright/test';",
		"import { devices, type Locator } from '@playwright/test';",
		"import { expect, test } from './support/systemprotokolle';",
		"let focus: import('@playwright/test').Locator;"
	]) expect(importsPlaywrightTest(fine), fine).toBe(false);
});

it('no E2E file takes test or expect directly from Playwright', () => {
	const e2e = join(__dirname, '../e2e');
	const hits = (readdirSync(e2e, { recursive: true }) as string[])
		.filter((f) => f.endsWith('.ts') && f !== FIXTURE && importsPlaywrightTest(readFileSync(join(e2e, f), 'utf8')));
	expect(hits.sort()).toEqual([]);
});
