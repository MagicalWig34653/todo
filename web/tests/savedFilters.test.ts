import { beforeEach, describe, expect, it, vi } from 'vitest';

const saved = (id: string, name: string) => ({ id, name, criteria: { q: name } }) as never;

describe('saved filters: one save and one delete path on the workspace', () => {
	const calls: string[] = [];
	beforeEach(() => {
		vi.resetModules();
		calls.length = 0;
	});

	async function load() {
		vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => undefined, removeItem: () => undefined });
		vi.doMock('../src/lib/api', async () => {
			const real = await vi.importActual<typeof import('../src/lib/api')>('../src/lib/api');
			return {
				...real,
				api: {
					...real.api,
					createFilter: async (name: string) => (calls.push(`create:${name}`), saved('f1', name)),
					updateFilter: async (f: { id: string }, c: { name?: string }) => (calls.push(`update:${f.id}`), saved(f.id, c.name ?? 'x')),
					deleteFilter: async (id: string) => void calls.push(`delete:${id}`)
				}
			};
		});
		return (await import('../src/lib/workspace.svelte')).workspace;
	}

	it('a filter saved in the search appears in the workspace without reloading', async () => {
		const workspace = await load();
		await workspace.saveFilter('Offen', { q: 'Offen' });
		expect(workspace.filters.map((f) => f.name)).toEqual(['Offen']);
		expect(calls).toEqual(['create:Offen']);
	});

	it('deleting removes it from the workspace', async () => {
		const workspace = await load();
		const f = await workspace.saveFilter('Offen', { q: 'Offen' });
		await workspace.removeFilter(f.id);
		expect(workspace.filters).toEqual([]);
		expect(calls).toEqual(['create:Offen', 'delete:f1']);
	});

	it('rename or overwrite replaces the entry in place', async () => {
		const workspace = await load();
		const f = await workspace.saveFilter('Offen', { q: 'Offen' });
		await workspace.changeFilter(f, { name: 'Neu' });
		expect(workspace.filters.map((x) => x.name)).toEqual(['Neu']);
	});
});
