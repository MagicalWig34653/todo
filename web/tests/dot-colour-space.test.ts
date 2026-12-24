import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';

// A 2d canvas is sRGB unless asked otherwise and would clip the Display P3 yellow and red of the dot screen.
// The painted pixels are checked in e2e/component-catalog.spec.ts.
test('the dot screen asks for a wide gamut canvas in its only context call', () => {
	const source = readFileSync('src/lib/components/ui/dot-display/dot-display.svelte', 'utf8');
	const calls = source.match(/getContext\('2d'[^)]*\)/g);
	expect(calls).toEqual(["getContext('2d', { colorSpace: 'display-p3' })"]);
});
