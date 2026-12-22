import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/* The movement values come word for word from the approved motion draft (docs/GESTALTUNG.md, "Bewegung"). */
const css = readFileSync(new URL('../src/lib/theme/motion.css', import.meta.url), 'utf8');
/* Compared without white space and without the leading zero of decimals. */
const squash = (s: string) => s.replace(/\s+/g, '').replace(/(?<![\d.])0(?=\.)/g, '');
const flat = squash(css);

describe('shared motion', () => {
	it.each([
		['key rests 4 px above the casing', '--h:4px'],
		['key rises to 6 px on hover', '--h:6px'],
		['key sinks to 1 px when pressed', '--h:1px'],
		['pressing takes 50 ms', 'transition-duration:.05s'],
		['springing back takes 220 ms', 'transform.22scubic-bezier(.2,1.7,.4,1),box-shadow.22scubic-bezier(.2,1.7,.4,1),filter.2s'],
		['key height moves the key', 'transform:translateY(calc(4px-var(--h)))'],
		['card lifts on hover', 'transform:translateY(-3px)scale(1.006)'],
		['card gives way when pressed', 'transform:translateY(1px)scale(.992)'],
		['card springs back', 'transform.28scubic-bezier(.2,1.5,.4,1),box-shadow.28s'],
		['switch thumb slides', 'transform.34scubic-bezier(.3,1.4,.5,1)'],
		['ticks pop one after another', 'calc(var(--i)*28ms)']
	])('%s', (_what, value) => {
		expect(flat).toContain(squash(value));
	});

	it('hover only exists for pointers that can hover', () => {
		const outside = css.replace(/@media \(hover: hover\) \{(?:[^{}]*\{[^{}]*\})*\s*\}/g, '');
		expect(outside).not.toContain(':hover');
	});

	it('reduced motion switches every transition and animation off', () => {
		expect(flat).toMatch(/@media\(prefers-reduced-motion:reduce\)\{.*transition:none.*animation:none/);
	});

	it('nothing runs forever except while something is loading', () => {
		for (const rule of css.split('}').filter((r) => r.includes('infinite'))) expect(rule).toMatch(/busy|pending/);
	});
});
