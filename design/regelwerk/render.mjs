// Renders the mockup PNGs and the concept PDF. PW_ROOT = repository root whose web/ and docs-site/ have node_modules.
//   PW_ROOT=/path/to/todo node design/regelwerk/render.mjs
import { createRequire } from 'node:module';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = process.env.PW_ROOT ?? resolve(here, '../..');
const { chromium } = createRequire(resolve(root, 'web/package.json'))('playwright');
const { Marked } = await import(pathToFileURL(resolve(root, 'docs-site/node_modules/marked/lib/marked.esm.js')).href);

// id: [file name, title, what the reviewer should judge]
const screens = {
	list: ['regelliste', 'Variante A (empfohlen): Reiter „Regeln“ im Projekt „Server-Projekte“', 'Findest du den Reiter, und siehst du, wo MARIADB nicht gilt?'],
	'variant-b-menu': ['variante-b-menue', 'Variante B, Schritt 1: Menü „…“ mit „Regeln (35)“', 'Würdest du die Regeln hier suchen?'],
	'variant-b': ['variante-b-fenster', 'Variante B, Schritt 2: Fenster „Regeln“ über den Aufgaben', 'Fenster (B) oder Reiter (A, Bild „regelliste“)?'],
	edit: ['regel-bearbeiten', 'Regel ENV-WURZEL bearbeiten', 'Fehlt beim Bearbeiten ein Feld?'],
	saved: ['regel-gespeichert', 'Nach dem Speichern der Regel', 'Ist klar, dass und wo die Änderung gilt?'],
	create: ['regel-anlegen', 'Regel anlegen, Kennung schon vergeben', 'Weißt du, wie es nach der Fehlermeldung weitergeht?'],
	exception: ['ausnahme-eintragen', 'Ausnahme in „lab-hub“ eintragen, ADR fehlt', 'Sind Grund und ADR die richtigen Pflichtangaben?'],
	project: ['projekt-ausnahme', 'Projekt „lab-hub“ nach dem Speichern der Ausnahme', 'Siehst du sofort, was hier nicht gilt und warum?'],
	confirm: ['rueckfrage-stilllegen', 'Rückfrage vor „Stilllegen“', 'Sind Folge und Rückweg verständlich?'],
	'confirm-lift': ['rueckfrage-aufheben', 'Rückfrage vor „Ausnahme aufheben“ in „lab-hub“', 'Ist die Folge verständlich?'],
	empty: ['leer', 'Projekt ohne Regeln', 'Ist klar, womit man anfängt?'],
	error: ['ladefehler', 'Regeln lassen sich nicht laden', 'Ist klar, was zu tun ist?'],
	readonly: ['ohne-recht', 'Ohne Verwaltungsrecht (nur lesen)', 'Reicht diese Ansicht für Mitglieder?']
};
const sizes = { '390': { width: 390, height: 844 }, desktop: { width: 1280, height: 800 } };
const themes = { hell: 'light', dunkel: 'dark' };

// Desktop crops (content column only) for the PDF, so the text stays readable there.
const crops = mkdtempSync(resolve(tmpdir(), 'regeln-pdf-'));

const browser = await chromium.launch();
for (const [screen, [name, title, check]] of Object.entries(screens)) {
	for (const [size, viewport] of Object.entries(sizes)) {
		for (const [theme, value] of Object.entries(themes)) {
			const page = await browser.newPage({ viewport, deviceScaleFactor: 2 });
			await page.goto(`${pathToFileURL(resolve(here, 'mockups/index.html')).href}?screen=${screen}&theme=${value}&caption=${encodeURIComponent(`Mockup, ${size === 'desktop' ? 'Desktop' : '390 px'}: ${title}. Hier prüfen: ${check}`)}`);
			await page.evaluate(() => document.fonts.ready);
			const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
			if (overflow > 0) throw new Error(`${name} ${size}: horizontal overflow ${overflow}px`);
			await page.screenshot({ path: resolve(here, `bilder/${name}-${size}-${theme}.png`), fullPage: true });
			if (size === 'desktop' && theme === 'hell') {
				const height = await page.evaluate(() => {
					document.getElementById('cap').hidden = true;
					const scrim = document.querySelector('section:not([hidden]) .scrim');
					if (scrim) { scrim.style.top = '0px'; return innerHeight; }
					return Math.ceil(document.querySelector('main').getBoundingClientRect().bottom);
				});
				await page.screenshot({ path: resolve(crops, `${name}.png`), fullPage: true, clip: { x: 272, y: 0, width: 736, height } });
			}
			await page.close();
		}
	}
}

// The PDF stays within 10 pages: desktop light two per row, then 390 px dark five per row; all variants are in ./bilder.
const figure = (src, title) => `<figure><figcaption>${title}</figcaption><img src="${src}"></figure>`;
const figures = '<h2 class="break">Mockups am Desktop (hell)</h2><div class="grid d">' + Object.values(screens).map(([name, title]) =>
	figure(pathToFileURL(resolve(crops, `${name}.png`)).href, title)).join('') +
	'</div><h2 class="break">Mockups auf 390 px (dunkel)</h2><div class="grid m">' + Object.values(screens).map(([name, title]) =>
	figure(`bilder/${name}-390-dunkel.png`, title)).join('') + '</div>';
const text = new Marked({ gfm: true }).parse(readFileSync(resolve(here, '../../docs/konzept-regelwerk.md'), 'utf8'));
const css = `body{font:9.5pt/1.4 -apple-system,Helvetica,sans-serif;color:#111;margin:0}h1{font-size:17pt}h2{font-size:12.5pt;margin-top:14px}table{border-collapse:collapse;width:100%;font-size:8.5pt}td,th{border:1px solid #ccc;padding:3px 5px;text-align:left;vertical-align:top}pre{background:#f4f4f5;padding:8px;font-size:7.5pt;white-space:pre-wrap}code{font-size:.92em;overflow-wrap:anywhere}.break{break-before:page}.grid{display:flex;flex-wrap:wrap;gap:3mm;align-items:flex-start}figure{margin:0;break-inside:avoid}figcaption{font-size:7.5pt;margin-bottom:1mm}img{display:block;width:100%;height:auto;border:1px solid #bbb;box-sizing:border-box}.d figure{width:89mm}.m figure{width:34mm}`;
const html = resolve(here, '.konzept.html');
writeFileSync(html, `<!doctype html><html lang="de"><meta charset="utf-8"><style>${css}</style>${text}${figures}</html>`);
const page = await browser.newPage();
await page.goto(pathToFileURL(html).href, { waitUntil: 'load' });
await page.pdf({ path: resolve(here, 'konzept-regelwerk.pdf'), format: 'A4', printBackground: true, margin: { top: '14mm', bottom: '14mm', left: '14mm', right: '14mm' } });
await browser.close();
rmSync(html);
rmSync(crops, { recursive: true });
