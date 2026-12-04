// Renders chat/png/<view>-<desktop|handy>-<hell|dunkel>-<revision>.png and reports layout and contrast problems.
// Run from a web/ folder with installed dependencies (uses its Playwright): node ../design/ux-konzept/chat/render.mjs
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const { chromium } = createRequire(join(process.cwd(), 'x.js'))('@playwright/test');
const dir = fileURLToPath(new URL('.', import.meta.url));
mkdirSync(join(dir, 'png'), { recursive: true });
const VIEWS = ['assistent', 'assistent-erfolg', 'assistent-kommentar', 'assistent-leer', 'assistent-laden', 'assistent-runner-aus', 'assistent-abo-limit', 'assistent-fehler', 'assistent-nicht-frei',
	'assistent-gespraeche',
	'projekt-chat', 'projekt-chat-karte', 'projekt-chat-leer', 'projekt-chat-nur-lesen', 'projekt-chat-nur-lesen-karte', 'projekt-chat-kommentieren-karte', 'projekt-chat-kommentieren-projekt', 'projekt-chat-fehler', 'projekt-chat-offline', 'projekt-chat-laden', 'neues-fuer-dich'];
// Views that exist for one size only: the variants board, the phone's "Projekte" tab and the Apple app (own device sizes).
const ONLY = { desktop: ['varianten'], handy: ['neues-projekte'], iphone: ['apple-iphone-chat', 'apple-iphone-assistent'], ipad: ['apple-ipad-chat'], mac: ['apple-mac-assistent'] };
// Revision suffix: the card holds older attachments, so every file name says which round it belongs to.
const REV = 'r3';
// Views (and the PDF) that changed after r3 carry their own revision.
const REV_OF = { 'assistent-nicht-frei': 'r4', 'projekt-chat-kommentieren-karte': 'r7', 'projekt-chat-kommentieren-projekt': 'r7', 'projekt-chat-nur-lesen': 'r7', 'projekt-chat-nur-lesen-karte': 'r7' }, PDF_REV = 'r7';
const browser = await chromium.launch();
let problems = 0;
for (const [device, viewport] of [['desktop', { width: 1280, height: 860 }], ['handy', { width: 390, height: 920 }], ['iphone', { width: 393, height: 940 }], ['ipad', { width: 1180, height: 880 }], ['mac', { width: 1280, height: 870 }]]) {
	const page = await browser.newPage({ viewport, deviceScaleFactor: viewport.width < 600 ? 2 : 1 });
	page.on('pageerror', (e) => { problems++; console.log('error', e.message); });
	for (const view of [...(['desktop', 'handy'].includes(device) ? VIEWS : []), ...ONLY[device]])
		for (const theme of ['hell', 'dunkel']) {
			await page.goto(`${pathToFileURL(join(dir, 'mockups.html'))}?view=${view}&theme=${theme}`);
			await page.locator('body').screenshot({ path: join(dir, 'png', view.startsWith('apple-') ? `${view}-${theme}-${REV}.png` : `${view}-${device}-${theme}-${REV_OF[view] || REV}.png`) });
			const found = await page.evaluate(() => {
				const out = [];
				const app = document.getElementById('app').getBoundingClientRect();
				const rgb = (s) => s.match(/[\d.]+/g).map(Number);
				const lum = ([r, g, b]) => [r, g, b].map((c) => ((c /= 255) <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)).reduce((a, c, i) => a + c * [0.2126, 0.7152, 0.0722][i], 0);
				const bgOf = (e) => { for (; e; e = e.parentElement) { const c = rgb(getComputedStyle(e).backgroundColor); if (c.length < 4 || c[3] > 0) return c; } return rgb(getComputedStyle(document.body).backgroundColor); };
				for (const e of document.querySelectorAll('#app *')) {
					const own = [...e.childNodes].filter((n) => n.nodeType === 3 && n.textContent.trim()).map((n) => n.textContent.trim()).join(' ');
					if (!own || !e.getClientRects().length || e.closest('.lights')) continue;
					const r = e.getBoundingClientRect();
					if (!r.width) continue;
					const s = getComputedStyle(e);
					const a = lum(rgb(s.color)), b = lum(bgOf(e)), ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
					if (ratio < 4.5) out.push(`contrast ${ratio.toFixed(2)} "${own}"`);
					if (r.right > app.right + 1 || r.bottom > app.bottom + 1) out.push(`offscreen "${own}" ${Math.round(r.right)}/${Math.round(r.bottom)}`);
					if (e.scrollWidth > e.clientWidth + 1 && s.display !== 'inline') out.push(`clipped "${own}"`);
					const hit = document.elementFromPoint(r.left + Math.min(r.width - 1, 4), r.top + r.height / 2);
					if (hit && hit !== e && !e.contains(hit) && !hit.contains(e)) out.push(`covered "${own}" by ${hit.className || hit.tagName}`);
				}
				return out;
			});
			if (found.length) { problems += found.length; console.log(`${view} ${device} ${theme}:\n  ${found.slice(0, 8).join('\n  ')}`); }
		}
	await page.close();
}
// Short version for Lino as PDF (at most 10 pages).
const doc = await browser.newPage();
await doc.goto(String(pathToFileURL(join(dir, 'kurzfassung.html'))));
await doc.pdf({ path: join(dir, `kurzfassung-${PDF_REV}.pdf`), format: 'A4', printBackground: true, displayHeaderFooter: true, headerTemplate: '<span></span>',
	footerTemplate: '<div style="font-size:8px;width:100%;text-align:center;color:#555">Todolino · Chat sichtbarer machen · Seite <span class="pageNumber"></span> von <span class="totalPages"></span></div>' });
await browser.close();
console.log(`problems: ${problems}`);
process.exitCode = problems ? 1 : 0;
