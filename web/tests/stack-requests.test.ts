import { describe, expect, it } from 'vitest';
import { requestRefs } from '../src/lib/stackRequests.js';

const none = { confirmations: [], bundles: [], access: [], roles: [] };
const impact = { targetType: 'attachment', targetID: 'a', targetName: 'alt.png', subprojects: 0, tasks: 0, destructive: true };

describe('what "Danach" calls a request', () => {
	it('says what a confirmation would do, not only the file name', () => {
		const item = { id: 'c1', tool: 'delete_attachment', summary: 'Anhang „alt.png“ der Aufgabe „Alte Entwürfe“ löschen', impact, expiresAt: '', confirmPath: '', rejectPath: '' };
		const [ref] = requestRefs({ ...none, confirmations: [{ item, done: false }] });
		expect(ref.label).toBe('Anhang „alt.png“ der Aufgabe „Alte Entwürfe“ löschen');
		expect(ref.project).toBe('Bestätigung nötig');
	});

	it('names what a deletion bundle would delete', () => {
		const item = { key: 'b', tool: 'delete_comment', projectID: 'p', projectName: 'Café', taskID: 't', taskTitle: 'Karte', count: 2, expiresAt: '', items: [] };
		const [ref] = requestRefs({ ...none, bundles: [{ id: 'b', item, done: false }] });
		expect(ref.label).toBe('2 Kommentare an „Karte“ löschen');
		expect(ref.project).toBe('Café');
	});
});
