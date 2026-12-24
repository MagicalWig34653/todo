import { writeFileSync, mkdirSync } from 'node:fs';
import { test, type Page } from './support/systemprotokolle';
import { signedInPage } from './support/session';

// Evidence only (card 898EC4D4, branch brain/hig-audit-todolino, never merged): pictures and simple measurements of every
// page for the HIG review. It asserts nothing; a view that cannot be opened is recorded and skipped.
test.describe.configure({ mode: 'serial' });
test.setTimeout(30 * 60_000);

const OUT = `${process.env.E2E_PICTURES ?? '/tmp/hig'}/hig`;
const SIZES = { phone: { width: 390, height: 844 }, tablet: { width: 820, height: 1180 }, desktop: { width: 1280, height: 860 } } as const;
const SCHEMES = ['light', 'dark'] as const;
const findings: Record<string, unknown> = {};
const problems: string[] = [];
let page: Page;
let projectID = '';
let taskID = '';

async function api<T>(method: 'post' | 'put' | 'patch', path: string, data: unknown): Promise<T | undefined> {
	const r = await page.request[method](path, { headers: { 'Content-Type': 'application/json' }, data });
	if (r.status() >= 300) problems.push(`${method} ${path}: ${r.status()} ${(await r.text()).slice(0, 200)}`);
	return (await r.json().catch(() => undefined)) as T | undefined;
}

/** Targets, font sizes, contrast (only over plain backgrounds), names and overflow of what is on screen. */
const measure = () =>
	page.evaluate(() => {
		const vis = (e: Element) => {
			const r = e.getBoundingClientRect();
			const s = getComputedStyle(e);
			return r.width > 1 && r.height > 1 && s.visibility !== 'hidden' && s.opacity !== '0' && r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth;
		};
		const tag = (e: Element) => `${e.tagName.toLowerCase()}[${e.getAttribute('data-testid') ?? ''}] "${(e.getAttribute('aria-label') ?? e.textContent ?? '').trim().slice(0, 40)}"`;
		const small: string[] = [];
		const unnamed: string[] = [];
		for (const e of document.querySelectorAll('a[href],button,input,select,textarea,[role=button],[role=tab],[role=switch],[role=checkbox]')) {
			if (!vis(e)) continue;
			const r = e.getBoundingClientRect();
			const min = innerWidth < 1024 ? 28 : 20;
			if (r.width < min || r.height < min) small.push(`${tag(e)} ${Math.round(r.width)}x${Math.round(r.height)}`);
			const field = e as HTMLInputElement;
			const name = e.getAttribute('aria-label') || e.getAttribute('aria-labelledby') || e.getAttribute('title') || field.labels?.length || (e.textContent ?? '').trim() || field.placeholder;
			if (!name) unnamed.push(e.outerHTML.slice(0, 160));
		}
		const canvas = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!;
		const rgba = (c: string) => {
			canvas.clearRect(0, 0, 1, 1);
			canvas.fillStyle = c;
			canvas.fillRect(0, 0, 1, 1);
			return canvas.getImageData(0, 0, 1, 1).data;
		};
		const lum = (c: Uint8ClampedArray) => {
			const f = (v: number) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4);
			return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]);
		};
		const tiny: string[] = [];
		const weak: string[] = [];
		const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
		for (let n = walker.nextNode(); n; n = walker.nextNode()) {
			const e = n.parentElement!;
			const text = n.textContent!.trim();
			if (!text || !vis(e) || e.closest('[aria-hidden=true],.sr-only,[disabled]')) continue;
			const s = getComputedStyle(e);
			const size = parseFloat(s.fontSize);
			if (size < (innerWidth < 1024 ? 11 : 10)) tiny.push(`${tag(e)} ${size}px`);
			let bg: Uint8ClampedArray | undefined;
			for (let p: Element | null = e; p; p = p.parentElement) {
				const ps = getComputedStyle(p);
				if (ps.backgroundImage !== 'none') break;
				const c = rgba(ps.backgroundColor);
				if (c[3] > 250) { bg = c; break; }
			}
			if (!bg) continue;
			const a = lum(rgba(s.color));
			const b = lum(bg);
			const ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
			const large = size >= 24 || (size >= 19 && Number(s.fontWeight) >= 700);
			if (ratio < (large ? 3 : 4.5) && rgba(s.color)[3] > 250) weak.push(`${tag(e)} ${ratio.toFixed(2)}:1 ${size}px`);
		}
		return {
			small: [...new Set(small)].slice(0, 25),
			unnamed: [...new Set(unnamed)].slice(0, 10),
			tiny: [...new Set(tiny)].slice(0, 10),
			weak: [...new Set(weak)].slice(0, 15),
			overflowX: document.documentElement.scrollWidth - innerWidth,
			headings: [...document.querySelectorAll('h1,h2')].filter(vis).map((h) => h.textContent?.trim()).slice(0, 6),
			title: document.title
		};
	});

async function settle() {
	await page.waitForLoadState('networkidle', { timeout: 4000 }).catch(() => {});
	await page.waitForTimeout(400);
}

async function shoot(name: string, path: string, opts: { sizes?: (keyof typeof SIZES)[]; open?: () => Promise<unknown>; wait?: boolean } = {}) {
	for (const size of opts.sizes ?? (Object.keys(SIZES) as (keyof typeof SIZES)[])) {
		for (const scheme of SCHEMES) {
			const key = `${name}--${size}-${scheme}`;
			try {
				await page.setViewportSize(SIZES[size]);
				await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' });
				await page.goto(path);
				if (opts.wait === false) await page.waitForTimeout(1200);
				else await settle();
				if (opts.open) { await opts.open(); await settle(); }
				await page.screenshot({ path: `${OUT}/${key}.png`, animations: 'disabled' });
				findings[key] = await measure();
				// What lies below the first screen, once per page.
				if (scheme === 'light') {
					const more = await page.evaluate(() => {
						const all = [document.scrollingElement!, ...document.querySelectorAll('main, main *, dialog *, [role=dialog] *')];
						const box = all.find((e) => e.scrollHeight - e.clientHeight > 80 && (e === document.scrollingElement || /auto|scroll/.test(getComputedStyle(e).overflowY)));
						if (!box) return false;
						box.scrollTop = box.scrollHeight;
						return true;
					});
					if (more) {
						await page.waitForTimeout(300);
						await page.screenshot({ path: `${OUT}/${name}--${size}-${scheme}-end.png`, animations: 'disabled' });
					}
				}
			} catch (e) {
				problems.push(`${key}: ${String(e).slice(0, 200)}`);
			}
		}
	}
}

const TOP: [string, string][] = [
	['home', '/'], ['for-you', '/for-you'], ['today', '/tasks'], ['upcoming', '/tasks/upcoming'], ['up-next', '/tasks/up-next'], ['inbox', '/tasks/inbox'],
	['calendar', '/tasks/calendar'], ['projects', '/projects'], ['search', '/search'], ['now', '/now'], ['activity', '/activity'], ['costs', '/costs'],
	['pipeline', '/pipeline'], ['brain', '/brain'], ['settings', '/settings']
];
const SETTINGS = ['profil', 'passkeys', 'darstellung', 'teams', 'berechtigungen', 'verbindungen', 'mcp', 'projektgruppen', 'webhook', 'github', 'agenten', 'erste-schritte', 'verwaltung-konten', 'verwaltung-server', 'verwaltung-zustellung', 'verwaltung-regeln'];

test.beforeAll(async ({ browser }) => {
	mkdirSync(OUT, { recursive: true });
	page = await signedInPage(browser, 'Jonas Berger');
});
test.afterAll(async () => {
	writeFileSync(`${OUT}/measurements.json`, JSON.stringify({ findings, problems }, null, 1));
	await page?.context().close();
});

test('empty account', async () => {
	for (const [name, path] of TOP) await shoot(`empty-${name}`, path);
});

test('full account', async () => {
	projectID = (await api<{ id: string }>('post', '/v1/projects', { name: 'Hofladen-Webshop' }))!.id;
	await api('post', '/v1/projects', { name: 'Vereinsfest mit einem ziemlich langen Projektnamen für schmale Seiten' });
	const titles = ['Sortiment erfassen', 'Warenkorb bauen', 'Bezahlseite mit Rechnung, Lastschrift und Vorkasse einrichten und gründlich prüfen', 'Testbestellungen', 'Freischaltung', 'Produktfotos machen', 'Versandkosten festlegen'];
	const ids: string[] = [];
	for (const title of titles) ids.push((await api<{ id: string }>('post', '/v1/tasks', { projectID, title, description: 'Kurz beschrieben, was zu tun ist und woran man erkennt, dass es fertig ist.' }))!.id);
	taskID = ids[1];
	const day = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().replace(/\.\d+Z$/, 'Z');
	for (const [i, due] of [[0, -3], [1, 0], [2, 2], [3, 9]]) await api('put', `/v1/planning/tasks/${ids[i]}`, { priority: 2, reminders: [], dueAt: day(due), plannedAt: null });
	await api('put', `/v1/planning/tasks/${ids[3]}/dependencies`, { prerequisiteID: ids[2] });
	await api('post', `/v1/tasks/${taskID}/claim`, { agentName: 'Claude Code' });
	await api('post', `/v1/tasks/${taskID}/progress-notes`, { note: 'Warenkorb rechnet Summen richtig, Gutscheine fehlen noch.', percent: 60 });
	await api('post', `/v1/tasks/${taskID}/questions`, { prompt: 'Soll der Warenkorb ohne Anmeldung nutzbar sein?', options: ['Ja, ohne Konto', 'Nein, nur mit Konto'], blocking: true, agentName: 'Claude Code' });
	await api('post', `/v1/tasks/${ids[4]}/review`, { summary: 'Freischaltung vorbereitet, bitte die Texte ansehen.', agentName: 'Claude Code' });
	for (const [name, path] of TOP) await shoot(`full-${name}`, path);
	for (const sub of ['board', 'list', 'overview', 'chat', 'graph', 'deploy']) await shoot(`full-project-${sub}`, `/project/${projectID}/${sub}`);
	await shoot('full-card', `/project/${projectID}/list?card=task:${taskID}`);
});

test('settings pages', async () => {
	for (const id of SETTINGS) await shoot(`settings-${id}`, `/settings/${id}`);
});

test('windows and menus', async () => {
	const list = `/project/${projectID}/list`;
	await shoot('window-quickadd', list, { open: async () => { await page.keyboard.press('q'); } });
	await shoot('window-project-menu', list, { open: () => page.getByTestId('project-more').click({ timeout: 4000 }) });
	await shoot('window-account-menu', '/', { open: () => page.getByTestId('account-menu').first().click({ timeout: 4000 }) });
	await shoot('window-search', '/', { sizes: ['desktop'], open: async () => { await page.keyboard.press('Control+k'); } });
});

test('loading and failing', async () => {
	const views: [string, string][] = [['home', '/'], ['for-you', '/for-you'], ['today', '/tasks'], ['calendar', '/tasks/calendar'], ['projects', '/projects'], ['now', '/now'], ['activity', '/activity'], ['costs', '/costs'], ['pipeline', '/pipeline'], ['board', `/project/${projectID}/board`], ['list', `/project/${projectID}/list`], ['card', `/project/${projectID}/list?card=task:${taskID}`], ['settings-teams', '/settings/teams'], ['settings-verbindungen', '/settings/verbindungen']];
	const data = (url: URL) => url.pathname.startsWith('/v1/') && !/\/v1\/(me|auth|instance)/.test(url.pathname);
	const sizes: (keyof typeof SIZES)[] = ['phone', 'desktop'];
	await page.route(data, () => new Promise(() => {}));
	for (const [name, path] of views) await shoot(`loading-${name}`, path, { sizes, wait: false });
	await page.unrouteAll({ behavior: 'ignoreErrors' });
	await page.route(data, (route) => route.fulfill({ status: 500, json: {} }));
	for (const [name, path] of views) await shoot(`error-${name}`, path, { sizes });
	await page.unrouteAll({ behavior: 'ignoreErrors' });
});

test('large text', async () => {
	await page.addInitScript(() => addEventListener('DOMContentLoaded', () => (document.documentElement.style.fontSize = '200%')));
	for (const [name, path] of [['home', '/'], ['today', '/tasks'], ['board', `/project/${projectID}/board`], ['card', `/project/${projectID}/list?card=task:${taskID}`], ['settings', '/settings/profil']]) await shoot(`large-${name}`, path, { sizes: ['phone'] });
});

test('signed out', async ({ browser }) => {
	const own = page;
	page = await (await browser.newContext()).newPage();
	for (const [name, path] of [['login', '/'], ['setup', '/setup'], ['recover', '/recover'], ['confirm-email', '/confirm-email'], ['consent', '/consent'], ['notfound', '/gibt/es/nicht']]) await shoot(`out-${name}`, path);
	await page.context().close();
	page = own;
});
