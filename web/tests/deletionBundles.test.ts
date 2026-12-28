import { describe, expect, it } from 'vitest';
import { createApi, type FetchLike } from '../src/lib/api';
import { bundleOutcome, bundleTitle, decidedBundle, leftOpenText, openRestText, selectionLabels, type DeletionBundle } from '../src/lib/deletionBundles';

const bundle = (tool: string, count = 42) => ({ tool, count, taskTitle: 'Startseite' }) as DeletionBundle;

describe('bundled deletion requests', () => {
	it('names the count, the kind and the card', () => {
		expect(bundleTitle(bundle('delete_attachment'))).toBe('42 Anhänge an „Startseite“ löschen');
		expect(bundleTitle(bundle('delete_comment', 3))).toBe('3 Kommentare an „Startseite“ löschen');
		expect(bundleTitle(bundle('delete_criterion', 2))).toBe('2 Abnahmekriterien an „Startseite“ löschen');
	});
	it('after a partial decision the card names only what was decided and where the rest is', () => {
		const b = { ...bundle('delete_attachment', 5), items: ['a', 'b', 'c', 'd', 'e'].map((id) => ({ id, name: id })) } as DeletionBundle;
		const three = ['a', 'b', 'c'].map((id) => ({ id, state: 'executed', code: 'deleted' }));
		expect(bundleTitle(decidedBundle(b, three))).toBe('3 Anhänge an „Startseite“ löschen');
		expect(leftOpenText(b, three)).toBe('2 weitere sind noch offen und folgen im Stapel.');
		expect(bundleTitle(decidedBundle(b, three.slice(0, 1)))).toBe('1 Anhang an „Startseite“ löschen');
		expect(leftOpenText(b, [...three, ...three.slice(0, 1)])).toBe('1 weiterer ist noch offen und folgt im Stapel.');
		expect(leftOpenText({ ...b, count: 3 }, three)).toBeNull();
	});
	it('labels the buttons with what a tap decides', () => {
		expect(selectionLabels(42, 42)).toEqual({ confirm: '42 löschen', reject: 'Ablehnen' });
		expect(selectionLabels(40, 42)).toEqual({ confirm: '40 löschen', reject: '40 ablehnen' });
		expect(openRestText(40, 42)).toBe('2 bleiben offen.');
		expect(openRestText(41, 42)).toBe('1 bleibt offen.');
		expect(openRestText(42, 42)).toBeNull();
	});
	it('reports the outcome of every request', () => {
		const ok = { id: 'a', state: 'executed', code: 'deleted' };
		expect(bundleOutcome('confirm', [ok, ok])).toEqual({ tone: 'success', text: '2 gelöscht. Das ist nicht rückgängig zu machen.' });
		expect(bundleOutcome('reject', [{ id: 'a', state: 'rejected', code: 'rejected' }])).toEqual({ tone: 'neutral', text: '1 abgelehnt. Es hat sich nichts geändert.' });
		const mixed = bundleOutcome('confirm', [ok, { id: 'b', state: 'failed', code: 'forbidden' }]);
		expect(mixed.tone).toBe('error');
		expect(mixed.text).toMatch(/^1 gelöscht, 1 nicht ausgeführt: Dir fehlen/);
		expect(bundleOutcome('reject', [{ id: 'b', state: null, code: 'already_decided' }]).text).toBe('Schon entschieden. Du musst nichts weiter tun.');
	});
	it('asks the feed for bundles and decides them in one call', async () => {
		const seen: { url: string; body?: string }[] = [];
		const fetcher: FetchLike = async (input, init) => {
			seen.push({ url: String(input), body: init?.body as string | undefined });
			return new Response(JSON.stringify({ results: [] }), { status: 200, headers: { 'Content-Type': 'application/json' } });
		};
		const api = createApi(fetcher);
		await api.forYou({ limit: 30 });
		await api.decideActionRequests('confirm', ['a', 'b']);
		expect(seen[0].url).toContain('bundled=true');
		expect(seen[1].url).toContain('/action-requests/decide');
		expect(JSON.parse(seen[1].body!)).toEqual({ decision: 'confirm', ids: ['a', 'b'] });
	});
});
