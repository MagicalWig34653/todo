import { describe, expect, it } from 'vitest';
import { deSettings } from '#lib/i18n/de-settings.js';

describe('help texts', () => {
	it('leaves numbering to the step tiles', () => {
		for (const i of [1, 2, 3, 4] as const) expect(deSettings[`help.start.s${i}.title`]).not.toMatch(/^\d/);
	});
	it('names no API paths to people', () => {
		for (const key of ['manual.intro', 'about.servernote'] as const) expect(deSettings[key]).not.toMatch(/\/(v1|health)\b/);
	});
});
