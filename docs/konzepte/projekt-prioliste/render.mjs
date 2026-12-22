// Renders the mockups (PNG) and a PDF of the concept.
// Usage: node render.mjs <node_modules dir> <out dir> [names.json] [concept.md]
// names.json replaces the example project names (the repository is public).
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const [modules, out, namesFile, conceptFile] = process.argv.slice(2);
const { chromium } = createRequire(join(resolve(modules), 'x.js'))('@playwright/test');
const here = dirname(fileURLToPath(import.meta.url));
mkdirSync(out, { recursive: true });
const font = readFileSync(join(modules, '@fontsource-variable/inter/files/inter-latin-wght-normal.woff2')).toString('base64');

const names = namesFile ? JSON.parse(readFileSync(namesFile, 'utf8')) : {
	first: ['Kundenwebsite', 'Newsletter', 'Zugangskontrolle'],
	important: ['Heizungssteuerung', 'Todolino', 'Laborverwaltung', 'Karriereseite'],
	background: ['Formular-Dienst', 'Wetter-App', 'Medikamenten-App'],
	paused: ['Code-Prüfer']
};
const GROUPS = [
	['first', 'Zuerst', 'Hat Vorrang vor allem anderen.'],
	['important', 'Wichtig', 'Wird laufend bearbeitet.'],
	['background', 'Nebenbei', 'Nur, wenn gerade Zeit frei ist.'],
	['paused', 'Pausiert', 'Ruht.']
];
const COLORS = ['#e5484d', '#f76b15', '#ffb224', '#30a46c', '#0090ff', '#8e4ec6', '#12a594'];
const all = GROUPS.flatMap(([k]) => names[k]);
const colorOf = (n) => COLORS[all.indexOf(n) % COLORS.length];

const css = `
@font-face{font-family:Inter;src:url(data:font/woff2;base64,${font}) format('woff2');font-weight:100 900}
:root{--bg:#fff;--fg:#09090b;--card:#fff;--muted:#f4f4f5;--soft:#5b5b66;--line:#e4e4e7;--side:#fafafa;--accent:#2563eb}
.dark{--bg:#09090b;--fg:#fafafa;--card:#121215;--muted:#232327;--soft:#a1a1aa;--line:#ffffff1f;--side:#0f0f11;--accent:#60a5fa}
*{box-sizing:border-box;margin:0;padding:0}
body{font:14px/1.45 Inter,sans-serif;background:var(--bg);color:var(--fg)}
.caption{background:#fde68a;color:#1c1917;padding:8px 14px;font-size:13px;line-height:1.35}
.caption b{display:block}
.app{display:flex}
aside{width:232px;background:var(--side);border-right:1px solid var(--line);padding:14px 10px;flex:none}
aside div{padding:6px 10px;border-radius:8px;white-space:nowrap}
aside .on{background:var(--muted);font-weight:600}
aside h4{font-size:12px;color:var(--soft);padding:14px 10px 4px}
main{flex:1;padding:18px 24px;min-width:0}
.col{max-width:640px;margin:0 auto}
h1{font-size:22px;margin-bottom:2px}
.help{color:var(--soft);font-size:13px}
h2{font-size:13px;margin:14px 0 4px;display:flex;gap:8px;align-items:baseline}
h2 span{font-weight:400;color:var(--soft);font-size:12px}
.list{border:1px solid var(--line);border-radius:12px;background:var(--card)}
.row{display:flex;align-items:center;gap:8px;min-height:38px;padding:0 6px 0 8px;border-top:1px solid var(--line)}
.row:first-child{border-top:0}
.grip{color:var(--soft);width:18px;text-align:center;letter-spacing:-2px}
.num{width:20px;text-align:right;color:var(--soft);font-variant-numeric:tabular-nums}
.hash{font-weight:700}
.name{flex:1;min-width:0;font-weight:500;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.btn{width:30px;height:30px;display:grid;place-items:center;border:1px solid var(--line);border-radius:8px;font-size:10px}
.off{opacity:.3}
.slot{height:38px;border-top:1px solid var(--line);position:relative}
.slot .lift{position:absolute;left:34%;width:70%;top:-62px;min-height:38px;box-shadow:0 8px 24px #0006;border:1px solid var(--accent);border-radius:10px;background:var(--card);z-index:1}
.phone .slot{height:52px}
.phone .slot .lift{left:56%;width:47%;top:-80px;min-height:52px}
.phone .slot .lift .btn{display:none}
.drop{height:3px;background:var(--accent);border-radius:2px;margin:0 8px}
.foot{margin-top:12px;color:var(--soft);font-size:12px}
.toast{display:flex;justify-content:space-between;gap:12px;align-items:center;background:var(--fg);color:var(--bg);border-radius:10px;padding:10px 14px;margin-top:12px;font-size:13px}
.toast b{white-space:nowrap}
.phone{width:390px}
.phone main{padding:10px 12px}
.phone .btn{width:44px;height:44px}
.phone .row{min-height:52px;gap:6px;padding:0 4px 0 6px}
.phone .row .btn+.btn{margin-left:-2px}
.top{display:flex;justify-content:space-between;align-items:center}
.seg{display:flex;background:var(--muted);border-radius:10px;padding:3px;margin:8px 0 6px}
.seg div{flex:1;text-align:center;padding:7px;border-radius:8px;font-weight:500}
.seg .on{background:var(--bg);box-shadow:0 1px 3px #0003}
.tabs{display:flex;border-top:1px solid var(--line);margin-top:12px}
.tabs div{flex:1;text-align:center;padding:14px 0;font-size:12px;color:var(--soft)}
.tabs .on{color:var(--fg);font-weight:700}
.panels{display:flex;gap:16px;padding:16px;align-items:flex-start}
.panel{width:300px;border:1px solid var(--line);border-radius:12px;padding:14px}
.panel h3{font-size:12px;color:var(--soft);margin-bottom:10px}
.skel{height:14px;background:var(--muted);border-radius:6px;margin:14px 0}
.button{display:inline-block;border:1px solid var(--line);border-radius:8px;padding:7px 12px;margin-top:8px;font-weight:500}
`;

const row = (name, num, { up = true, down = true, cls = '' } = {}) =>
	`<div class="row ${cls}"><span class="grip">⋮⋮</span><span class="num">${num}</span><span class="hash" style="color:${colorOf(name)}">#</span><span class="name">${name}</span><span class="btn ${up ? '' : 'off'}">▲</span><span class="btn ${down ? '' : 'off'}">▼</span></div>`;

/** `drag` shows the second entry of "Wichtig" lifted above a drop line. */
function list({ drag = false, flat = false, phone = false } = {}) {
	let n = 0;
	const total = all.length;
	const rows = (items) => items.map((name) => {
		n += 1;
		const lifted = drag && name === names.important[1];
		const line = drag && name === names.important[0] ? '<div class="drop"></div>' : '';
		const html = row(name, n, { up: n > 1, down: n < total, cls: lifted ? 'lift' : '' });
		return line + (lifted ? `<div class="slot">${html}</div>` : html);
	}).join('');
	if (flat) return `<div class="list" style="margin-top:12px">${rows(all)}</div>`;
	return GROUPS.map(([key, title, hint]) =>
		`<h2>${title}${phone ? '' : ` <span>${hint}</span>`}</h2>${phone ? `<p class="help" style="font-size:12px;margin:-2px 0 4px">${hint}</p>` : ''}<div class="list">${rows(names[key])}</div>`).join('');
}

const tree = () => `<div>Für dich</div><div>Aufgaben</div><div class="on">Projekte</div><div>Suche</div><h4>Meine Projekte</h4>` +
	all.map((n) => `<div><span style="color:${colorOf(n)};font-weight:700">#</span> ${n}</div>`).join('');
const moved = () => `<div class="toast"><span>„${names.important[1]}“ steht jetzt auf Platz ${names.first.length + 1}.</span><b>Rückgängig</b></div>`;
const history = () => `<p class="foot">▸ Zuletzt geändert: heute 09:14 von dir, „${names.important[1]}“ nach oben</p>`;

const desktop = (flat) => `<div class="app" style="width:1200px"><aside>${tree()}</aside><main><div class="col"><h1>Projekte</h1>
<p class="help">Das Wichtigste steht oben. Zieh am Griff ⋮⋮ oder nutze ▲ ▼. In dieser Reihenfolge arbeiten auch die Agenten.</p>
${list({ drag: !flat, flat })}${history()}</div></main></div>`;
const phone = () => `<div class="phone"><main><h1>Projekte</h1><div class="seg"><div class="on">Vorrang</div><div>Ordner</div></div>
<p class="help">Das Wichtigste steht oben.</p>${list({ phone: true, drag: true })}${history()}</main>
<div class="tabs"><div>Für dich</div><div>Aufgaben</div><div class="on">Projekte</div><div>Suche</div></div></div>`;
const states = () => `<div class="panels" style="width:996px;flex-wrap:wrap">
<div class="panel" style="width:616px"><h3>Nach dem Loslassen</h3>${moved()}</div>
<div class="panel"><h3>Lädt</h3>${'<div class="skel"></div>'.repeat(5)}</div>
<div class="panel"><h3>Noch keine Projekte</h3><p><b>Noch keine Projekte</b></p><p class="help">Leg eins an, dann kannst du es hier einordnen.</p><span class="button">+ Projekt hinzufügen</span></div>
<div class="panel"><h3>Speichern schlägt fehl / ohne Verbindung</h3><div class="toast" style="margin-top:0"><span>Nicht gespeichert.</span><b>Noch einmal</b></div>
<p class="help" style="margin-top:14px">Ohne Verbindung. Verschieben geht gleich wieder.</p><div class="list off" style="margin-top:6px">${row(names.first[0], 1)}</div></div></div>`;

const shot = (body, caption, hint, dark, width) => ({ width, html: `<!doctype html><meta charset="utf-8"><html class="${dark ? 'dark' : ''}"><style>${css}</style><body><div style="width:${width}px"><div class="caption"><b>${caption}</b>Hier prüfen: ${hint}</div>${body}</div>` });
const shots = {
	'desktop-light': shot(desktop(false), 'Rechner, hell · Seite „Projekte“', 'Findest du dein wichtigstes Projekt, und ist klar, wie man eines beim Ziehen an seinen Platz bringt?', false, 1200),
	'desktop-dark': shot(desktop(false), 'Rechner, dunkel · Seite „Projekte“', 'Sind die vier Abschnitte und die Knöpfe gut zu erkennen?', true, 1200),
	'phone-light': shot(phone(), 'Handy, hell · „Projekte“', 'Passen Griff, Name und ▲ ▼ nebeneinander?', false, 390),
	'phone-dark': shot(phone(), 'Handy, dunkel · „Projekte“', 'Lesbar, und ist „Vorrang / Ordner“ verständlich?', true, 390),
	'variant-b': shot(desktop(true), 'Vorschlag B · Rechner, nur Nummern (nicht empfohlen)', 'Fehlen dir die Abschnitte?', false, 1200),
	states: shot(states(), 'Zustände der Liste', 'Sind die Sätze klar?', false, 996)
};

const browser = await chromium.launch();
for (const [name, { width, html }] of Object.entries(shots)) {
	const page = await browser.newPage({ viewport: { width, height: 100 }, deviceScaleFactor: 2 });
	await page.setContent(html);
	await page.evaluate(() => document.fonts.ready);
	await page.screenshot({ path: join(out, `${name}.png`), fullPage: true });
	await page.close();
}

if (conceptFile) {
	// Just enough Markdown for this one document: headings, lists, tables, images, bold, code.
	const inline = (s) => s.replace(/`([^`]+)`/g, '<code>$1</code>').replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>')
		.replace(/!\[[^\]]*\]\(projekt-prioliste\/([\w-]+)\.png\)/g, (_, n) => `<img class="${n}" src="${pathToFileURL(resolve(out, `${n}.png`))}">`);
	const html = readFileSync(conceptFile, 'utf8').trim().split(/\n\n+/).map((block) => {
		const lines = block.split('\n');
		if (block.startsWith('#')) return lines.map((l) => { const [, h, t] = l.match(/^(#+) (.*)/); return `<h${h.length}>${inline(t)}</h${h.length}>`; }).join('');
		if (block.startsWith('|')) return `<table>${lines.filter((l) => !/^\|-/.test(l)).map((l, i) => `<tr>${l.slice(1, -1).split('|').map((c) => `<${i ? 'td' : 'th'}>${inline(c.trim())}</${i ? 'td' : 'th'}>`).join('')}</tr>`).join('')}</table>`;
		if (/^(- |\d+\. )/.test(block)) {
			const tag = block.startsWith('-') ? 'ul' : 'ol';
			return `<${tag}>${lines.map((l) => `<li class="${l.startsWith('  ') ? 'sub' : ''}">${inline(l.trim().replace(/^(-|\d+\.) /, ''))}</li>`).join('')}</${tag}>`;
		}
		return `<p>${inline(block)}</p>`;
	}).join('\n');
	const file = join(out, 'concept.html');
	writeFileSync(file, `<!doctype html><meta charset="utf-8"><style>
body{font:10.5pt/1.45 'Helvetica Neue',Helvetica,'Arial Unicode MS',sans-serif;color:#111}h1{font-size:19pt}h2{font-size:13.5pt;margin-top:16pt}h3{font-size:11.5pt}
h1,h2,h3{break-after:avoid}ul,ol{padding-left:16pt}li.sub{margin-left:16pt}table{border-collapse:collapse;width:100%}td,th{border:1px solid #ccc;padding:4pt 6pt;text-align:left;vertical-align:top}
tr,img{break-inside:avoid}code{font:9.5pt Menlo,'Arial Unicode MS',monospace;overflow-wrap:anywhere}img{max-width:100%;max-height:235mm;border:1px solid #ccc;vertical-align:top;margin:3pt 0}
img.phone-light,img.phone-dark{width:47%;margin-right:2%}</style>${html}`);
	const page = await browser.newPage();
	await page.goto(pathToFileURL(file).href);
	await page.pdf({ path: join(out, 'projekt-prioliste.pdf'), format: 'A4', margin: { top: '14mm', bottom: '14mm', left: '14mm', right: '14mm' }, displayHeaderFooter: true, headerTemplate: '<span></span>', footerTemplate: '<div style="font:8px Helvetica;width:100%;text-align:center"><span class="pageNumber"></span> / <span class="totalPages"></span></div>' });
}
await browser.close();
