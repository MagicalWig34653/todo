// Rendert die Klickdummies nach screenshots/<screen>-<iphone|desktop>-<hell|dunkel>.png (+ verkleinerte JPEGs fuer das PDF
// unter screenshots/pdf/) und erzeugt konzept.pdf aus konzept.html. Meldet Kontrast- und Ueberlaufprobleme.
// Aufruf (nutzt Playwright des Hauptrepos):
//   cd /Users/linolaske/Development/PhpstormProjects/todo/web && node <worktree>/design/bedienkonzept-opus/render.mjs [shots|pdf]
import { createRequire } from 'node:module';
import { mkdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const { chromium } = createRequire(join(process.cwd(), 'x.js'))('@playwright/test');
const dir = fileURLToPath(new URL('.', import.meta.url));
const only = process.argv[2];
const SCREENS = {
	iphone: ['eingang', 'projekte', 'projekt', 'karte', 'verbindung', 'einstellungen', 'neu', 'suche', 'agenten', 'planen'],
	desktop: ['eingang', 'projekt', 'karte', 'verbindung', 'einstellungen', 'neu', 'suche', 'agenten', 'planen']
};
const DEVICES = { iphone: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 }, desktop: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 } };
const browser = await chromium.launch();
let problems = 0;

if (only !== 'pdf') {
	mkdirSync(join(dir, 'screenshots', 'pdf'), { recursive: true });
	for (const [device, opts] of Object.entries(DEVICES)) {
		const page = await browser.newPage(opts);
		page.on('pageerror', (e) => { problems++; console.log('Fehler', device, e.message); });
		for (const screen of SCREENS[device])
			for (const theme of ['hell', 'dunkel']) {
				await page.goto(`${pathToFileURL(join(dir, 'dummies', `${device}.html`))}?theme=${theme}#${screen}`);
				await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
				const name = `${screen}-${device}-${theme}`;
				await page.screenshot({ path: join(dir, 'screenshots', `${name}.png`) });
				await page.screenshot({ path: join(dir, 'screenshots', 'pdf', `${name}.jpg`), type: 'jpeg', quality: 62, scale: 'css' });
				const found = await page.evaluate(() => {
					const out = [];
					const rgb = (s) => (s.match(/[\d.]+/g) ?? []).map(Number);
					const lum = ([r, g, b]) => [r, g, b].map((c) => ((c /= 255) <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)).reduce((a, c, i) => a + c * [0.2126, 0.7152, 0.0722][i], 0);
					const bgOf = (e) => { for (; e; e = e.parentElement) { const c = rgb(getComputedStyle(e).backgroundColor); if (c.length === 3 || (c.length === 4 && c[3] > 0.5)) return c; } return rgb(getComputedStyle(document.body).backgroundColor); };
					const root = document.querySelector('.screen.on');
					for (const e of root.querySelectorAll('*')) {
						const own = [...e.childNodes].filter((n) => n.nodeType === 3 && n.textContent.trim()).map((n) => n.textContent.trim()).join(' ');
						if (!own || !e.getClientRects().length) continue;
						// Inhalte hinter einer Abdunkelung (Sheet/Dialog offen) und bewusst abgeblendete Inhalte zaehlen nicht.
						const dimmed = root.querySelector('.dim, .ov, .insp');
						if (dimmed && !e.closest('.sheet, .dlg, .insp') && root.querySelector('.dim, .ov')) continue;
						if (e.closest('[style*="opacity"]')) continue;
						const s = getComputedStyle(e);
						const r = e.getBoundingClientRect();
						const ratio = ((a, b) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05))(lum(rgb(s.color)), lum(bgOf(e)));
						if (ratio < 4.5) out.push(`Kontrast ${ratio.toFixed(2)} "${own.slice(0, 40)}"`);
						if (e.closest('.lane')) continue; // iPhone-Board: zweite Spalte bewusst angeschnitten (Wischen)
						if (r.right > innerWidth + 1 || r.left < -1) out.push(`seitlich ausserhalb "${own.slice(0, 40)}" ${Math.round(r.left)}..${Math.round(r.right)}`);
						if (r.bottom > innerHeight + 1 && !e.closest('.tabs')) out.push(`unten abgeschnitten "${own.slice(0, 40)}" ${Math.round(r.bottom)}`);
						if (e.scrollWidth > e.clientWidth + 1 && s.overflow !== 'visible' && !s.textOverflow.includes('ellipsis')) out.push(`abgeschnitten "${own.slice(0, 40)}"`);
					}
					// Sichtbare Inhalte, die unter der Tab-Leiste verschwinden.
					const tabs = root.querySelector('.tabs');
					if (tabs) {
						const top = tabs.getBoundingClientRect().top;
						for (const c of root.querySelectorAll('.body > *')) if (c.getBoundingClientRect().bottom > top + 1) out.push(`unter Tab-Leiste: ${c.className || c.tagName} ${Math.round(c.getBoundingClientRect().bottom)}`);
					}
					return [...new Set(out)];
				});
				for (const f of found) { problems++; console.log(name, f); }
			}
		await page.close();
	}
	console.log('Screenshots fertig');
}

if (only !== 'shots') {
	const page = await browser.newPage();
	await page.goto(pathToFileURL(join(dir, 'konzept.html')).href, { waitUntil: 'load' });
	await page.emulateMedia({ media: 'print', colorScheme: 'light' });
	await page.pdf({ path: join(dir, 'konzept.pdf'), format: 'A4', printBackground: true, preferCSSPageSize: true, displayHeaderFooter: true,
		headerTemplate: '<span></span>',
		footerTemplate: '<div style="font:8px -apple-system,Helvetica,Arial;color:#666;width:100%;padding:0 14mm;display:flex;justify-content:space-between"><span>Todolino · Bedienkonzept (Opus-Entwurf) · 01.12.2026</span><span>Seite <span class="pageNumber"></span> von <span class="totalPages"></span></span></div>',
		margin: { top: '14mm', bottom: '16mm', left: '14mm', right: '14mm' } });
	const broken = await page.evaluate(() => [...document.images].filter((i) => !i.complete || i.naturalWidth === 0).map((i) => i.getAttribute('src')));
	if (broken.length) { problems += broken.length; console.log('Bilder fehlen:', broken); }
	console.log(`konzept.pdf ${(statSync(join(dir, 'konzept.pdf')).size / 1048576).toFixed(2)} MiB, ${await page.evaluate(() => document.images.length)} Bilder`);
}
await browser.close();
console.log(problems ? `${problems} Probleme` : 'Keine Probleme gefunden');
process.exitCode = problems ? 1 : 0;
