// Rule E2E-SYSTEMPROTOKOLLE: E2E tests never hand mailto:, tel:, sms: or other addresses to another program (a test once
// opened Mail with a message to a customer). Such navigations are caught in the browser before the operating system sees
// them, and the test fails. From the orchestrator template vorlagen/e2e-ts/systemprotokolle.ts; unlike the template it
// guards every context, also those a spec opens itself (browser.newContext/newPage, mostly in beforeAll).
//
// Every E2E file takes test/expect from here, never from '@playwright/test' (guard: web/tests/e2eSystemProtocols.test.ts).
// A test that wants to check a produced address reads it from `systemprotokolle` and takes it out of the list:
//   await page.click('a.mail'); expect(systemprotokolle.shift()).toMatch(/^mailto:info@/);
import { expect, test as base, type BrowserContext, type Page } from '@playwright/test';

export * from '@playwright/test';
export { expect };

/** Everything the browser passes on to another program. http(s), data:, blob: and about: stay allowed. */
export const SYSTEMPROTOKOLLE =
	/^(mailto|tel|sms|mms|callto|facetime|facetime-audio|skype|whatsapp|tg|maps|geo|webcal|itms-apps|message|file|x-apple[\w.-]*):/i;

// Per worker, which runs one test at a time: caught and not yet taken by a test, everything ever caught, and what a
// later line saw without the first one having caught it.
const caught: string[] = [];
const seen = new Set<string>();
const slipped = new Set<string>();
const guarded = new WeakSet<BrowserContext>();

/** Also for contexts from a browser a helper launches itself; contexts of the test's `browser` are guarded already. */
export async function guardContext(context: BrowserContext): Promise<void> {
	if (guarded.has(context)) return;
	guarded.add(context);
	await context.exposeBinding('__systemprotokollAbgefangen', (_source, url: string) => {
		seen.add(url);
		caught.push(url);
	});
	// First line: in the page.
	await context.addInitScript((pattern: string) => {
		const forbidden = new RegExp(pattern, 'i');
		const report = (url: string) => (window as any).__systemprotokollAbgefangen(String(url));
		const absolute = (url: unknown) => {
			try { return new URL(String(url), location.href).href; } catch { return String(url); }
		};
		// Clicks on links (also by keyboard), before any handler of the page.
		document.addEventListener('click', (e) => {
			const a = (e.target as Element | null)?.closest?.('a[href], area[href]') as HTMLAnchorElement | null;
			if (a && forbidden.test(a.href)) { e.preventDefault(); report(a.href); }
		}, true);
		// Forms with action="mailto:…".
		document.addEventListener('submit', (e) => {
			const f = e.target as HTMLFormElement;
			if (f && forbidden.test(absolute(f.action))) { e.preventDefault(); report(f.action); }
		}, true);
		const open = window.open.bind(window);
		window.open = (url?: string | URL, ...rest: any[]) => {
			if (url !== undefined && forbidden.test(absolute(url))) { report(absolute(url)); return null; }
			return open(url as any, ...rest);
		};
		// location.href = 'mailto:…', location.assign/replace: Navigation API (Chromium), before the system call.
		(window as any).navigation?.addEventListener('navigate', (e: any) => {
			if (forbidden.test(e.destination?.url ?? '')) { e.preventDefault(); report(e.destination.url); }
		});
		for (const name of ['assign', 'replace'] as const) {
			const original = Location.prototype[name];
			try {
				Location.prototype[name] = function (this: Location, url: string | URL) {
					if (forbidden.test(absolute(url))) { report(absolute(url)); return; }
					return original.call(this, url);
				};
			} catch { /* not writable in some engines: the Navigation API above applies */ }
		}
	}, SYSTEMPROTOKOLLE.source);
	// Second and third line report what got past the first one.
	const notice = (url: string) => {
		if (SYSTEMPROTOKOLLE.test(url)) slipped.add(url);
	};
	context.on('request', (r) => notice(r.url()));
	// Chromium only: DevTools report every requested navigation and window.open, also without a request.
	const watch = async (page: Page) => {
		try {
			const cdp = await context.newCDPSession(page);
			await cdp.send('Page.enable');
			cdp.on('Page.frameRequestedNavigation', (e) => notice(e.url));
			cdp.on('Page.windowOpen', (e) => notice(e.url));
		} catch { /* Firefox/WebKit: no DevTools, the first two lines remain */ }
	};
	context.on('page', (page) => { void watch(page); });
	for (const page of context.pages()) await watch(page);
}

function expectNothingOpen(): void {
	const open = [...caught, ...[...slipped].filter((url) => !seen.has(url))];
	caught.length = 0;
	seen.clear();
	slipped.clear();
	expect(open, 'E2E-Test hat ein Systemprotokoll ausgelöst (Regel E2E-SYSTEMPROTOKOLLE): '
		+ 'Adresse prüfen statt sie auszuführen').toEqual([]);
}

export const test = base.extend<{ systemprotokolle: string[] }, { protocolGuard: void }>({
	protocolGuard: [
		async ({ browser }, use) => {
			const newContext = browser.newContext;
			// newPage() goes through newContext() as well.
			browser.newContext = async (options) => {
				const context = await newContext.call(browser, options);
				await guardContext(context);
				return context;
			};
			await use();
			browser.newContext = newContext;
			expectNothingOpen(); // what an afterAll hook caused
		},
		{ scope: 'worker', auto: true }
	],
	// A headed debugging session may reuse a context that did not come from newContext().
	context: async ({ context }, use) => {
		await guardContext(context);
		await use(context);
	},
	systemprotokolle: [
		async ({}, use) => {
			await use(caught);
			expectNothingOpen();
		},
		{ auto: true }
	]
});
