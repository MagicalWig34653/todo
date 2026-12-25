import { describe, expect, it } from 'vitest';
import { ApiError } from '#lib/api.js';
import { describeError } from '#lib/errors.js';
import { managerOf, needSentence } from '#lib/lockSentences.js';

const project = { role: 'read' as const, ownerType: 'person' as const, ownerName: 'Lino' };

describe('plain denial sentences', () => {
	it('names the needed role, the own role and who manages the project', () => {
		expect(needSentence(project, 'edit')).toBe('Dafür brauchst du Bearbeiten. Du hast Lesen. Lino verwaltet das Projekt.');
	});
	it('names the team administration for team projects and falls back without a name', () => {
		expect(managerOf({ ownerType: 'team', ownerName: 'LAB' })).toBe('die Administration des Teams „LAB“');
		expect(needSentence({ role: 'comment', ownerType: 'team', ownerName: 'LAB' }, 'manage')).toBe(
			'Dafür brauchst du Verwalten. Du hast Kommentieren. Die Administration des Teams „LAB“ verwaltet das Projekt.'
		);
		expect(managerOf({})).toBe('der Eigentümer des Projekts');
	});
	it('shows the server sentence for a refused request instead of the generic text', () => {
		expect(describeError(new ApiError(403, 'Forbidden', 'Dafür brauchst du Bearbeiten.'))).toBe('Dafür brauchst du Bearbeiten.');
		expect(describeError(new ApiError(403, 'not_comment_author'))).toBe('Dafür fehlt dir die Berechtigung.');
	});
});
