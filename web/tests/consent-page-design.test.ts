import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// Card C6A0549B: the one consent page is the server page. It has no stylesheet of the app, so it repeats the design
// tokens it uses; they must stay the values of lib/theme/tokens.css.
const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');
const swift = read('../../Sources/TodoKit/OAuth/ConsentPage.swift');
const tokens = read('../src/lib/theme/tokens.css');

function block(css: string, selector: string): Map<string, string> {
	const start = css.indexOf(`\n${selector} {`) >= 0 ? css.indexOf(`\n${selector} {`) : css.indexOf(`\n    ${selector}{`);
	expect(start, `${selector} is there`).toBeGreaterThanOrEqual(0);
	const body = css.slice(css.indexOf('{', start) + 1, css.indexOf('}', start));
	return new Map([...body.matchAll(/(--[\w-]+)\s*:\s*([^;]+?)\s*(?:;|$)/g)].map((m) => [m[1], m[2]]));
}

describe('server consent page in the device design', () => {
	it.each([':root', ':root.cream', '.dark'])('uses the app tokens in %s', (selector) => {
		const own = block(swift, selector);
		const app = block(tokens, selector);
		expect(own.size).toBeGreaterThan(5);
		for (const [name, value] of own) if (app.has(name)) expect(value, `${selector} ${name}`).toBe(app.get(name));
	});

	it('serves its fonts from the web build', () => {
		for (const font of ['geist-latin.woff2', 'geist-mono-latin.woff2']) {
			expect(swift).toContain(`/fonts/${font}`);
			expect(existsSync(new URL(`../static/fonts/${font}`, import.meta.url)), font).toBe(true);
		}
	});

	it('is the only consent page', () => {
		expect(existsSync(new URL('../src/routes/consent', import.meta.url))).toBe(false);
	});
});
