import { describe, expect, it } from 'vitest';
import { createApi } from '../src/lib/api';

/** Card 0192C7E4: two parts of one card ask for the same list one after the other; it is read once. */
describe('a read handed on to the next reader', () => {
	const counting = () => {
		let reads = 0;
		const api = createApi(async () => {
			reads++;
			return new Response('[]', { status: 200, headers: { 'Content-Type': 'application/json' } });
		});
		return { api, reads: () => reads };
	};

	it('gives the second reader the answer of the first, the third reads again', async () => {
		const { api, reads } = counting();
		await api.shareNext(api.listDevices);
		await api.shareNext(api.listDevices);
		expect(reads()).toBe(1);
		await api.listDevices();
		expect(reads()).toBe(2);
	});

	it('is dropped by a write, and a plain read never keeps its answer', async () => {
		const { api, reads } = counting();
		await api.shareNext(api.listDevices);
		await api.createLabel('x');
		await api.listDevices();
		await api.listDevices();
		expect(reads()).toBe(4);
	});
});
