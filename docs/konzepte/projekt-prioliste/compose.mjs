// Puts the screenshots of mockup.spec.ts into captioned review sheets and prints the concept as PDF.
// Usage: node compose.mjs <node_modules dir> <shots dir> <sheet dir> [concept.md]
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const [modules, shots, out, conceptFile] = process.argv.slice(2);
const { chromium } = createRequire(join(resolve(modules), 'x.js'))('@playwright/test');
mkdirSync(out, { recursive: true });
const img = (name, width, label) => `<figure style="width:${width}px"><figcaption>${label}</figcaption><img src="${pathToFileURL(resolve(shots, `${name}.png`))}"></figure>`;
const both = (name, width, label) => img(`${name}-light`, width, `${label} · hell`) + img(`${name}-dark`, width, `${label} · dunkel`);

const states = (s, word) => [2020, `Zustände am Handy, ${word}: lädt, keine Projekte, Fehler, ohne Verbindung, woanders geändert`, 'Sind die Sätze klar?',
	[['loading', 'Lädt'], ['empty', 'Keine Projekte'], ['error', 'Speichern schlägt fehl'], ['offline', 'Ohne Verbindung'], ['conflict', 'Woanders geändert']].map(([n, l]) => img(`${n}-phone-${s}`, 390, l)).join('')];
const sheets = {
	rechner: [1100, 'Rechner · Seite „Projekte“, ein Projekt wird gezogen', 'Ist klar, wie man ein Projekt an seinen Platz bringt?', both('drag-desktop', 1100, 'Rechner, beim Ziehen')],
	tablet: [1100, 'Tablet · Seite „Projekte“', 'Passt die Liste neben die Seitenleiste?', both('drag-tablet', 542, 'Tablet, beim Ziehen')],
	handy: [796, 'Handy · „Projekte“, Umschalter „Vorrang“', 'Passen Griff, Name und Pfeile nebeneinander?', both('list-phone', 390, 'Handy')],
	'handy-ziehen': [796, 'Handy · ein Projekt wird gezogen', 'Ist klar, wo das Projekt landet?', both('drag-phone', 390, 'Beim Ziehen')],
	'lange-liste': [1320, '33 Projekte · ganze Liste', 'Bleibt das bei deiner echten Menge übersichtlich?', img('long-phone-light', 300, 'Handy, hell') + img('long-phone-dark', 300, 'Handy, dunkel') + img('long-tablet-light', 328, 'Tablet, hell') + img('long-tablet-dark', 328, 'Tablet, dunkel')],
	'lange-liste-rechner': [1320, '33 Projekte · ganze Liste am Rechner', 'Bleibt das bei deiner echten Menge übersichtlich?', both('long-desktop', 652, 'Rechner') + both('long-drag-phone', 320, 'Handy: Ziehen am Rand, die Liste rollt mit')],
	abschnitte: [1330, 'Abschnitt wechseln und leerer Abschnitt', 'Sagt die Meldung, was passiert ist, und ist der leere Abschnitt klar?', both('moved-group-phone', 320, 'Nach Pfeil nach oben aus „Wichtig“') + both('empty-section-phone', 320, '„Pausiert“ ist leer')],
	'zustaende-hell': states('light', 'hell'),
	'zustaende-dunkel': states('dark', 'dunkel'),
	'vorschlag-b': [1100, 'Vorschlag B (nicht empfohlen): nur Nummern, keine Abschnitte', 'Fehlen dir die Abschnitte?', both('flat-desktop', 542, 'Rechner')]
};

const browser = await chromium.launch();
const page = await browser.newPage({ deviceScaleFactor: 1.5 });
const tmp = join(resolve(out), 'sheet.html');
for (const [name, [width, title, hint, body]] of Object.entries(sheets)) {
	writeFileSync(tmp, `<!doctype html><meta charset="utf-8"><style>body{margin:0;width:${width + 32}px;font:14px -apple-system,sans-serif;background:#b9b9bd;color:#111}
header{background:#fde68a;padding:10px 16px;font-size:16px}header b{display:block}main{display:flex;flex-wrap:wrap;gap:16px;padding:16px;align-items:flex-start}
figure{margin:0}figcaption{font-weight:700;margin-bottom:4px}img{width:100%;display:block}</style><header><b>${title}</b>Hier prüfen: ${hint}</header><main>${body}</main>`);
	await page.setViewportSize({ width: width + 32, height: 100 });
	await page.goto(pathToFileURL(tmp).href);
	await page.evaluate(() => Promise.all([...document.images].map((i) => i.decode())));
	await page.screenshot({ path: join(out, `${name}.jpg`), fullPage: true, type: 'jpeg', quality: 82 });
}
rmSync(tmp);

if (conceptFile) {
	// The review sheets are too wide for paper: the PDF shows fewer, larger screenshots (all others are at the card).
	const shot = (name, mm, label) => `<figure style="width:${mm}mm"><figcaption>${label}</figcaption><img src="${pathToFileURL(resolve(shots, `${name}.png`))}"></figure>`;
	const row = (...figures) => `<div class="row">${figures.join('')}</div>`;
	// The long phone list in two columns, with a little overlap.
	const half = (top, label) => `<figure style="width:88mm"><figcaption>${label}</figcaption><div class="half"><img style="${top ? 'top:0' : 'bottom:0'}" src="${pathToFileURL(resolve(shots, 'long-phone-light.png'))}"></div></figure>`;
	const printed = {
		rechner: row(shot('drag-desktop-light', 180, 'Rechner, ein Projekt wird gezogen')),
		tablet: row(shot('drag-tablet-light', 112, 'Tablet, beim Ziehen'), shot('list-phone-light', 66, 'Handy')),
		'handy-ziehen': row(shot('drag-phone-light', 88, 'Handy, beim Ziehen, hell'), shot('drag-phone-dark', 88, 'dunkel')),
		'lange-liste': row(half(true, '33 Projekte am Handy, oben'), half(false, 'und unten')),
		'vorschlag-b': row(shot('flat-desktop-light', 105, 'Vorschlag B am Rechner')),
		abschnitte: row(shot('moved-group-phone-light', 88, 'Nach Pfeil nach oben aus „Wichtig“'), shot('empty-section-phone-light', 88, '„Pausiert“ ist leer')),
		'zustaende-hell': row(...[['loading', 'Lädt'], ['empty', 'Keine Projekte'], ['error', 'Speichern schlägt fehl'], ['offline', 'Ohne Verbindung'], ['conflict', 'Woanders geändert']].map(([n, l]) => shot(`${n}-phone-light`, 55, l).replace('<img', '<img class="top"')))
	};
	// Just enough Markdown for this one document: headings, lists, tables, images, bold, code.
	const inline = (s) => s.replace(/[▲▼▸]/g, '<code>$&</code>').replace(/`([^`]+)`/g, '<code>$1</code>').replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>')
		.replace(/!\[[^\]]*\]\(projekt-prioliste\/([\w-]+)\.jpg\)/g, (_, n) => printed[n] ?? '');
	const body = readFileSync(conceptFile, 'utf8').trim().split(/\n\n+/).map((block) => {
		const lines = block.split('\n');
		if (block.startsWith('#')) return lines.map((l) => { const [, h, t] = l.match(/^(#+) (.*)/); return `<h${h.length}>${inline(t)}</h${h.length}>`; }).join('');
		if (block.startsWith('|')) return `<table>${lines.filter((l) => !/^\|-/.test(l)).map((l, i) => `<tr>${l.slice(1, -1).split('|').map((c) => `<${i ? 'td' : 'th'}>${inline(c.trim())}</${i ? 'td' : 'th'}>`).join('')}</tr>`).join('')}</table>`;
		if (/^(- |\d+\. )/.test(block)) {
			const tag = block.startsWith('-') ? 'ul' : 'ol';
			return `<${tag}>${lines.map((l) => `<li class="${l.startsWith('  ') ? 'sub' : ''}">${inline(l.trim().replace(/^(-|\d+\.) /, ''))}</li>`).join('')}</${tag}>`;
		}
		return block.startsWith('![') ? inline(block) : `<p>${inline(block)}</p>`;
	}).join('\n');
	const file = join(resolve(out), 'concept.html');
	writeFileSync(file, `<!doctype html><meta charset="utf-8"><style>
body{font:10.5pt/1.45 'Helvetica Neue',Helvetica,'Arial Unicode MS',sans-serif;color:#111}h1{font-size:19pt}h2{font-size:13.5pt;margin-top:16pt}h3{font-size:11.5pt}
h1,h2,h3{break-after:avoid}ul,ol{padding-left:16pt}li.sub{margin-left:16pt}table{border-collapse:collapse;width:100%}td,th{border:1px solid #ccc;padding:4pt 6pt;text-align:left;vertical-align:top}
tr,img{break-inside:avoid}code{font:9.5pt Menlo,'Arial Unicode MS',monospace;overflow-wrap:anywhere}img{display:block;max-width:100%;max-height:238mm;margin:0 auto;border:1px solid #ccc}
.row{display:flex;flex-wrap:wrap;gap:4mm;justify-content:center;align-items:flex-start;margin:4pt 0}figure{margin:0;break-inside:avoid}figcaption{font-weight:700;font-size:9pt}
.row img.top{height:108mm;width:100%;object-fit:cover;object-position:top}
.half{position:relative;height:225mm;overflow:hidden}.half img{position:absolute;left:0;width:100%;max-height:none}</style>${body}`);
	const pdf = await browser.newPage();
	await pdf.goto(pathToFileURL(file).href);
	await pdf.pdf({ path: join(out, 'projekt-prioliste.pdf'), format: 'A4', margin: { top: '12mm', bottom: '14mm', left: '12mm', right: '12mm' }, displayHeaderFooter: true, headerTemplate: '<span></span>', footerTemplate: '<div style="font:8px Helvetica;width:100%;text-align:center"><span class="pageNumber"></span> / <span class="totalPages"></span></div>' });
	rmSync(file);
}
await browser.close();
