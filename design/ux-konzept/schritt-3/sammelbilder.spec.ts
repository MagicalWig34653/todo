// Contact sheets of UX step 3 (card BF97A6C6): per view the four variants (Computer/Handy × hell/dunkel) or a before/after pair,
// with the line "Hier prüfen: …" from sammelbilder/ansichten.json. Not part of the test suite; needs no backend.
// Run (from web/): copy to e2e/zz-schritt3-sammel.spec.ts, then E2E_BASE_URL=http://localhost:1 npx playwright test zz-schritt3-sammel --project=chromium
import { test } from '@playwright/test';
import { existsSync, readFileSync } from 'node:fs';

const DIR = '../design/ux-konzept/schritt-3';
const CODE = process.env.CODE ?? '';
interface View {
	id: string;
	title: string;
	check: string;
	/** Before/after pair (phone, light) instead of the four variants. */
	pair?: string;
	/** Picture name after the change for a pair (defaults to the before name). */
	after?: string;
	/** Only phone pictures exist (e.g. the account menu). */
	phoneOnly?: boolean;
}
const views: View[] = JSON.parse(readFileSync(`${DIR}/sammelbilder/ansichten.json`, 'utf8'));
const img = (path: string) => (existsSync(path) ? `data:image/jpeg;base64,${readFileSync(path).toString('base64')}` : '');
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');

test('Schritt 3 Sammelbilder', async ({ page }) => {
	test.setTimeout(300_000);
	for (const v of views) {
		const cells = v.pair
			? [
					['Vorher (Handy, hell)', `${DIR}/vorher/${v.pair}-handy-hell.jpg`],
					['Nachher (Handy, hell)', `${DIR}/nachher/${v.after ?? v.pair}-handy-hell.jpg`],
					['Vorher (Handy, dunkel)', `${DIR}/vorher/${v.pair}-handy-dunkel.jpg`],
					['Nachher (Handy, dunkel)', `${DIR}/nachher/${v.after ?? v.pair}-handy-dunkel.jpg`]
				]
			: [
					...(v.phoneOnly ? [] : [['Computer, hell', `${DIR}/nachher/${v.id}-desktop-hell.jpg`], ['Computer, dunkel', `${DIR}/nachher/${v.id}-desktop-dunkel.jpg`]]),
					['Handy, hell', `${DIR}/nachher/${v.id}-handy-hell.jpg`],
					['Handy, dunkel', `${DIR}/nachher/${v.id}-handy-dunkel.jpg`]
				];
		const html = `<!doctype html><meta charset="utf-8"><style>
			body{margin:0;padding:24px;background:#f4f4f5;font:16px/1.4 -apple-system,system-ui,sans-serif;color:#18181b;width:1800px}
			h1{font-size:26px;margin:0 0 6px} .check{font-size:20px;background:#fef3c7;border-left:6px solid #d97706;padding:10px 14px;margin:0 0 6px}
			.stand{color:#52525b;font-size:14px;margin:0 0 16px} .grid{display:flex;gap:16px;align-items:flex-start;flex-wrap:wrap}
			figure{margin:0;background:#fff;border:1px solid #d4d4d8;border-radius:10px;padding:8px} figcaption{font-weight:600;margin:0 0 6px}
			img{display:block;border-radius:6px} img.d{width:${v.pair ? 400 : 860}px} img.h{width:${v.pair ? 400 : 390}px}
		</style><h1>${esc(v.title)}</h1><p class="check"><b>Hier prüfen:</b> ${esc(v.check)}</p>
		<p class="stand">Todolino-PWA, UX-Schritt 3 „Navigation + Aufgaben“${CODE ? `, gültiger Stand: Code ${esc(CODE)}` : ''}</p>
		<div class="grid">${cells
			.map(([cap, path]) => `<figure><figcaption>${esc(cap)}</figcaption><img class="${path.includes('-desktop-') ? 'd' : 'h'}" src="${img(path)}"></figure>`)
			.join('')}</div>`;
		await page.setViewportSize({ width: 1848, height: 600 });
		await page.setContent(html);
		await page.screenshot({ path: `${DIR}/sammelbilder/${v.id}.jpg`, type: 'jpeg', quality: 72, fullPage: true });
	}
});
