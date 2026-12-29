import { beforeEach, describe, expect, it, vi } from 'vitest';
function fakeDom() {
	const store = new Map<string, string>();
	vi.stubGlobal('localStorage', {
		getItem: (k: string) => store.get(k) ?? null,
		setItem: (k: string, v: string) => void store.set(k, v),
		removeItem: (k: string) => void store.delete(k)
	});
	vi.stubGlobal('window', { addEventListener: () => {} });
	vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: () => {} }));
	const classes = new Set<string>();
	const props = new Map<string, string>();
	vi.stubGlobal('document', {
		documentElement: {
			dataset: {} as Record<string, string>,
			classList: { toggle: (c: string, on: boolean) => (on ? classes.add(c) : classes.delete(c)) },
			style: { setProperty: (k: string, v: string) => props.set(k, v) }
		}
	});
	return { store, classes, props };
}

describe('theme store', () => {
	let calls: { method: string; body?: unknown }[];
	beforeEach(() => {
		vi.resetModules();
		calls = [];
	});

	async function load(remote: unknown, putFails = false) {
		const dom = fakeDom();
		vi.doMock('../src/lib/api', async () => {
			const real = await vi.importActual<typeof import('../src/lib/api')>('../src/lib/api');
			return {
				...real,
				api: {
					writeStamp: () => 0,
					getPreferences: async () => (calls.push({ method: 'GET' }), remote),
					putPreferences: async (body: unknown) => {
						calls.push({ method: 'PUT', body });
						if (putFails) throw new real.ApiError(503, 'x');
						return body;
					}
				}
			};
		});
		const { theme } = await import('../src/lib/theme.svelte');
		return { theme, dom };
	}
	const server = (colorScheme: string, accent: string, glow: string, revision = 3) => ({
		version: 1,
		appearance: { colorScheme, accent, glow },
		revision
	});

	it('persists locally under todo. keys and applies data attributes', async () => {
		const { theme, dom } = await load(server('system', 'blue', 'subtle', 0));
		theme.init();
		theme.setMode('dark');
		theme.setTransparency('reduced');
		expect(dom.store.get('todo.theme')).toBe('dark');
		expect(dom.store.get('todo.transparency')).toBe('reduced');
		expect(dom.classes.has('dark')).toBe(true);
		expect(document.documentElement.dataset.transparency).toBe('reduced');
	});


	it('shows "Für dich" as the stack until the account says otherwise and sends the choice only when it was made here', async () => {
		const { theme, dom } = await load(server('dark', 'orange', 'off'));
		await theme.reconcile('u1');
		expect(theme.decisionStack).toBe(true);
		theme.setMode('light');
		await theme.flush();
		expect(calls.filter((c) => c.method === 'PUT').at(-1)!.body).not.toHaveProperty('forYou');
		theme.setDecisionStack(false);
		expect(dom.store.get('todo.decisionStack')).toBe('off');
		await theme.flush();
		await vi.waitFor(() => expect(calls.filter((c) => c.method === 'PUT').at(-1)!.body).toMatchObject({ forYou: { decisionStack: false } }));
	});

	it('takes the list choice of the account, for example one set through MCP', async () => {
		const { theme } = await load({ ...server('dark', 'orange', 'off'), forYou: { decisionStack: false } });
		await theme.reconcile('u1');
		expect(theme.decisionStack).toBe(false);
	});

	it('takes the gauge of the device rail from the account and sends it only when it was chosen here', async () => {
		const { theme, dom } = await load({ ...server('dark', 'orange', 'off'), rail: { gauge: 'agents' } });
		await theme.reconcile('u1');
		expect(theme.gauge).toBe('agents');
		expect(dom.store.get('todo.railGauge')).toBe('agents');
		theme.setMode('light');
		await theme.flush();
		expect(calls.filter((c) => c.method === 'PUT').at(-1)!.body).not.toHaveProperty('rail');
		theme.setGauge('load');
		await theme.flush();
		await vi.waitFor(() => expect(calls.filter((c) => c.method === 'PUT').at(-1)!.body).toMatchObject({ rail: { gauge: 'load' } }));
	});

	it('offers cream as a light design of its own', async () => {
		const { theme, dom } = await load(server('cream', 'blue', 'subtle'));
		await theme.reconcile('u1');
		expect(theme.mode).toBe('cream');
		expect(theme.dark).toBe(false);
		expect(dom.classes.has('cream')).toBe(true);
		expect(dom.classes.has('dark')).toBe(false);
		expect(dom.store.get('todo.theme')).toBe('cream');
		theme.setMode('light'); // the former "light" choice is the grey design
		expect(dom.classes.has('cream')).toBe(false);
	});

	it('ignores an accent or glow stored in the account: both are fixed', async () => {
		const { theme, dom } = await load(server('dark', 'teal', 'strong'));
		await theme.reconcile('u1');
		expect(theme.mode).toBe('dark');
		expect(dom.props.size).toBe(0);
		expect(document.documentElement.dataset.glow).toBeUndefined();
		expect(theme.sync).toBe('saved');
		expect(calls.some((c) => c.method === 'PUT')).toBe(false);
		theme.setMode('light');
		await vi.waitFor(() => expect(calls.some((c) => c.method === 'PUT')).toBe(true));
		expect(calls.find((c) => c.method === 'PUT')!.body).toEqual({ version: 1, appearance: { colorScheme: 'light', accent: 'orange', glow: 'off' } });
	});

	it('pushes a customised local cache to an account that never stored anything', async () => {
		const { theme } = await load(server('system', 'blue', 'subtle', 0));
		theme.init();
		theme.setMode('light');
		await theme.reconcile('u1');
		await vi.waitFor(() => expect(calls.some((c) => c.method === 'PUT')).toBe(true));
		expect((calls.find((c) => c.method === 'PUT')!.body as { appearance: { colorScheme: string } }).appearance.colorScheme).toBe('light');
	});

	it('does not leak another account\'s cache into a fresh account', async () => {
		const { theme, dom } = await load(server('system', 'blue', 'subtle', 0));
		theme.init();
		dom.store.set('todo.prefsOwner', 'someone-else');
		theme.setMode('dark'); // signed out: no account, so owner stays
		await theme.reconcile('u2');
		expect(calls.some((c) => c.method === 'PUT')).toBe(false);
		expect(theme.mode).toBe('system');
	});

	it('keeps an unsent change pending when the write fails and wins over the server', async () => {
		const { theme, dom } = await load(server('light', 'blue', 'subtle'), true);
		await theme.reconcile('u1');
		theme.setMode('dark');
		await vi.waitFor(() => expect(theme.sync).toBe('pending'));
		expect(dom.store.get('todo.prefsPending')).toBe('u1');
		await theme.reconcile('u1');
		expect(theme.mode).toBe('dark');
	});

	it('survives unavailable storage', async () => {
		const { theme } = await load(server('system', 'blue', 'subtle', 0));
		vi.stubGlobal('localStorage', {
			getItem: () => { throw new Error('blocked'); },
			setItem: () => { throw new Error('blocked'); },
			removeItem: () => { throw new Error('blocked'); }
		});
		expect(() => { theme.init(); theme.setMode('dark'); }).not.toThrow();
		expect(theme.mode).toBe('dark');
	});
});
