import { describe, expect, it } from 'vitest';
import { t } from '../src/lib/i18n';
import { searchSettings, visibleGroups } from '../src/lib/settingsNav';

describe('settings search', () => {
	it.each(['lokal', 'nur lokal', 'Kubus', 'Projekte nur lokal'])('finds the local-only choice with "%s"', (query) => {
		expect(searchSettings(visibleGroups(true), query, t).map((s) => s.id)).toContain('verwaltung-stimme');
	});

	it('keeps it hidden from people without the administration', () => {
		expect(searchSettings(visibleGroups(false), 'nur lokal', t).map((s) => s.id)).not.toContain('verwaltung-stimme');
	});
});
