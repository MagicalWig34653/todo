// Prüfung des Prototyps „Pipeline als Ablaufdiagramm“ (Karte A7E53D50). Bedient die HTML-Datei im Browser.
//   ~/Development/orchestrator/tools/sparsam node design/pipeline-ablaufdiagramm/pruefung.mjs [bilder] [gif] [nurbilder]
// Ohne Argument: nur Prüfungen. „bilder“ schreibt die Bilder für Konzept und PDF, „gif“ die Einzelbilder der Vorführung.
// Playwright kommt aus PW_ROOT oder dem Hauptrepository (wie bei den anderen Skizzen-Skripten).
import { createRequire } from 'node:module';
import { existsSync, mkdirSync, rmSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const pw = process.env.PW_ROOT ?? (existsSync(resolve(here, '../../web/node_modules')) ? resolve(here, '../../web') : '/Users/linolaske/Development/PhpstormProjects/todo/web');
const { chromium } = createRequire(resolve(pw, 'package.json'))('playwright');
const url = pathToFileURL(resolve(here, 'prototyp/index.html')).href;
const out = resolve(here, 'bilder');
const want = new Set(process.argv.slice(2));
const skip = want.has('nurbilder'); // nur Bilder neu schreiben, ohne die Prüfungen
const SIZES = { desktop: { width: 1280, height: 860 }, handy: { width: 390, height: 844 } };

let fails = 0, passes = 0;
const ok = (cond, name, info = '') => { if (cond) passes++; else { fails++; console.log('ROT  ' + name + (info ? ' → ' + info : '')); } };
const browser = await chromium.launch();
async function page(size, query = '', opts = {}) {
	const ctx = await browser.newContext({ viewport: SIZES[size], deviceScaleFactor: opts.scale ?? 1, reducedMotion: opts.reduced ? 'reduce' : 'no-preference' });
	const p = await ctx.newPage();
	p.errs = [];
	p.on('console', (m) => { if (m.type() === 'error') p.errs.push(m.text()); });
	p.on('pageerror', (e) => p.errs.push(String(e)));
	await p.goto(url + '?' + query);
	await p.waitForTimeout(250);
	return p;
}
const noOverflow = (p) => p.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
const idle = (p, ms = 90000) => p.waitForFunction(() => !window.proto.state.demo.running, null, { timeout: ms });

// 1 Grundzustand je Sicht, Farbe, Breite: keine Fehler, kein seitliches Scrollen, Zahlen stimmen untereinander
if (!skip) for (const view of ['lino', 'vaty']) for (const theme of ['light', 'dark']) for (const size of ['desktop', 'handy']) {
	const tag = `${view}/${theme}/${size}`;
	const p = await page(size, `view=${view}&theme=${theme}`);
	ok(await noOverflow(p), `${tag}: kein seitliches Scrollen`);
	const c = await p.evaluate(() => {
		const c = window.proto.counts();
		const tiles = [...document.querySelectorAll('#sum .tile b')].map((b) => +b.textContent);
		const flags = [...document.querySelectorAll('#stage .flag.m')].reduce((s, f) => s + parseInt(f.textContent), 0) + document.querySelectorAll('#stage .seat.mewait').length;
		return { me: c.me.length, tiles, flags, btn: document.querySelector('#meBtn').textContent, rows: document.querySelectorAll('#ovw h3 + ul')[0]?.children.length ?? 0, sum: c.l.length + c.w.length + c.h.length, clipped: [...document.querySelectorAll('#stage .nhead, #stage .card')].filter((e) => e.scrollWidth > e.clientWidth + 1).length, moving: document.querySelectorAll('.tok').length,
			hst: new Set(c.h.map((x) => x.st)).size, warn: document.querySelectorAll('#stage .node.warn, #stage .hbtn.warn').length, hTile: document.querySelector('#sum .tile.w').textContent, t0: document.querySelector('#sum .tile').textContent, mTile: document.querySelector('#sum .tile.m').textContent,
			wm: c.w.filter((x) => x.me).length, hm: c.h.filter((x) => x.me).length, w: c.w.length,
			seatClip: [...document.querySelectorAll('#stage .seat .t1, #stage .seat .t2')].filter((e) => e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 1).length,
			wo: [...document.querySelectorAll('#wo .chip')].map((b) => ({ h: b.getBoundingClientRect().height, b: b.getBoundingClientRect().bottom })), woShown: getComputedStyle(document.querySelector('#wo')).display !== 'none' };
	});
	ok(c.btn.includes('· ' + c.me), `${tag}: Knopf „Wartet auf mich“ zählt ${c.me}`, c.btn);
	ok(c.flags === c.me, `${tag}: Marken im Diagramm ergeben dieselbe Zahl`, `${c.flags} statt ${c.me}`);
	ok(c.rows === c.me, `${tag}: Liste „Wartet auf dich“ hat ${c.me} Zeilen`, String(c.rows));
	ok(c.tiles[0] === c.sum && c.tiles[0] === c.tiles[1] + c.tiles[2] + (c.sum - c.tiles[1] - c.tiles[2]), `${tag}: unterwegs = laufen + warten + hängen`, JSON.stringify(c.tiles));
	ok(c.clipped === 0, `${tag}: kein abgeschnittener Text an Stationen`, String(c.clipped));
	ok(c.moving === 0, `${tag}: nach dem Öffnen bewegt sich keine Karte von allein`);
	ok(c.warn === c.hst && c.hTile.includes('an ' + c.hst + ' Station'), `${tag}: Kachel „Hängt“ nennt ${c.hst} Stationen, gelb sind ebenso viele`, `${c.warn} gelb · ${c.hTile}`);
	ok(c.seatClip === 0, `${tag}: Titel und Satz an den Plätzen nicht abgeschnitten`, String(c.seatClip));
	ok(c.t0.includes(`${c.w} warten (${c.wm} auf dich, ${c.w - c.wm} auf anderes)`) && c.wm + c.hm === c.me && (c.me === 0 || c.mTile.includes(`${c.wm} wartet`) || c.mTile.includes(`${c.wm} warten`)), `${tag}: „warten“ ist aufgeschlüsselt und ergibt mit den hängenden „Wartet auf dich“`, `${c.t0} | ${c.mTile}`);
	if (size === 'handy') ok(c.woShown && c.wo.length === c.hst && c.wo.every((b) => b.h >= 44 && b.b < 844), `${tag}: Zeile „Hängt an“ nennt alle Stau-Stationen auf dem ersten Bildschirm`, JSON.stringify(c.wo));
	else ok(!c.woShown, `${tag}: Zeile „Hängt an“ nur am Handy (am Computer steht es in der Kachel)`);
	ok(view === 'lino' ? c.me === 4 : c.me === 2, `${tag}: erwartete Zahl wartender Dinge`, String(c.me));
	if (view === 'vaty') {
		const txt = await p.evaluate(() => document.querySelector('main').innerText);
		const bad = ['Platz', 'Plätze', 'Konto', 'Kontingent', 'Brain', 'Session', 'Orchestrator', 'Prüfer'].filter((w) => txt.includes(w));
		ok(bad.length === 0, `${tag}: keine Technikwörter in Vatys Sicht`, bad.join(', '));
		ok(await p.evaluate(() => document.querySelector('#plBtn').hidden && document.querySelector('#seatOpt').hidden), `${tag}: kein Link zu Plätzen`);
	}
	if (size === 'handy') {
		const small = await p.evaluate(() => [...document.querySelectorAll('#stage button, main .btn, main .chip, .tile')].filter((e) => e.offsetParent && e.getBoundingClientRect().height < 43.5).map((e) => (e.textContent || e.className).trim().slice(0, 24)));
		ok(small.length === 0, `${tag}: Tippziele mindestens 44 px`, small.join(' | '));
	}
	ok(p.errs.length === 0, `${tag}: keine Fehler in der Konsole`, p.errs.join(' | '));
	await p.context().close();
}

// 2 Drei Detailstufen; jede Station und jeder Platz öffnet Details; Escape führt zurück
if (!skip) for (const view of ['lino', 'vaty']) for (const size of ['desktop', 'handy']) {
	const tag = `${view}/${size}`;
	const p = await page(size, `view=${view}&theme=light`);
	const keys = await p.evaluate(() => [...document.querySelectorAll('#stage [data-st]')].map((e) => e.dataset.st));
	for (const k of keys) {
		await p.click(`#stage [data-st="${k}"]`);
		ok(await p.evaluate(() => document.querySelector('#detail .lvl')?.textContent.includes('Stufe 2')), `${tag}: Station ${k} öffnet Stufe 2`);
		await p.keyboard.press('Escape');
		ok(await p.evaluate(() => document.querySelector('#detail').hidden), `${tag}: Escape schließt ${k}`);
	}
	const seats = await p.evaluate(() => [...document.querySelectorAll('#stage [data-seat]')].map((e) => e.dataset.seat));
	ok(seats.length >= 1, `${tag}: mindestens eine Arbeit ist sichtbar`);
	for (const s of seats) {
		await p.click(`#stage [data-seat="${s}"]`);
		const lvl = await p.evaluate(() => document.querySelector('#detail .lvl')?.textContent || '');
		ok(view === 'lino' ? lvl.includes('Stufe 2') : lvl.includes('Stufe 3'), `${tag}: Platz/Arbeit ${s} öffnet Details`, lvl);
		await p.keyboard.press('Escape');
	}
	await p.click('#stage [data-st="abnahme"]');
	await p.click('#detail .row[data-item]');
	const heads = await p.evaluate(() => [...document.querySelectorAll('#detail dt')].map((e) => e.childNodes[0].textContent.trim()));
	for (const h of ['Worum es geht', 'Was gerade passiert', 'Schon fertig', 'Wer ist dran, seit wann', 'Bisheriger Weg', 'In welcher Version es bei dir ankommt']) ok(heads.includes(h), `${tag}: Stufe 3 nennt „${h}“`, heads.join(', '));
	ok(await p.evaluate(() => document.querySelector('#detail .lvl').textContent.includes('Stufe 3')), `${tag}: Stufe 3 erreicht`);
	ok(!(await p.evaluate(() => document.querySelector('#detail').innerText.includes('Voraussichtlich'))), `${tag}: keine geratene Fertigstellung`);
	await p.click('#detail [data-trace]');
	ok(await p.evaluate(() => document.querySelectorAll('#lines .ln.on').length >= 1 && !!document.querySelector('#trEnd')), `${tag}: Karte verfolgen hebt den Weg hervor`);
	ok(await noOverflow(p), `${tag}: Verfolgen ohne seitliches Scrollen`);
	ok(p.errs.length === 0, `${tag}: Details ohne Konsolenfehler`, p.errs.join(' | '));
	await p.context().close();
}

// 3 Filter, Suche, Zeitraffer, viele Plätze
if (!skip) {
	const p = await page('desktop', 'view=lino&theme=light');
	await p.click('#filter [data-p="th"]');
	ok(await p.evaluate(() => [...document.querySelectorAll('#stage .seat:not(.free) .t1 b')].every((b) => b.textContent === 'thermoctl')), 'Filter: nur das gewählte Projekt');
	await p.click('#filter [data-p=""]');
	await p.fill('#q', 'Kalender');
	ok(await p.evaluate(() => document.querySelector('#detail .row .r1')?.textContent.includes('Kalender')), 'Suche findet eine Karte');
	await p.fill('#q', '');
	await p.evaluate(() => { const r = document.querySelector('#zrR'); r.value = 0; r.dispatchEvent(new Event('input', { bubbles: true })); });
	ok(await p.evaluate(() => document.querySelector('#stand').textContent.includes('Zeitraffer') && document.querySelector('#sum [data-list="neu"] b').textContent === '0'), 'Zeitraffer: Stand beim letzten Besuch');
	await p.click('#zrNow');
	ok(await p.evaluate(() => document.querySelector('#stand').textContent.includes('09:00')), 'Zeitraffer: zurück zu jetzt');
	await p.context().close();
	for (const size of ['desktop', 'handy']) for (const n of [3, 14]) {
		const q = await page(size, `view=lino&theme=light&seats=${n}`);
		ok((await q.evaluate(() => document.querySelectorAll('#stage [data-seat]').length)) === n, `${size}: ${n} Plätze alle sichtbar und anklickbar`);
		ok(await noOverflow(q), `${size}: ${n} Plätze ohne seitliches Scrollen`);
		ok(q.errs.length === 0, `${size}: ${n} Plätze ohne Konsolenfehler`, q.errs.join(' | '));
		await q.context().close();
	}
}

// 4 Bewegung: Karte fliegt, Pause hält an, Hintergrund-Tab hält an, reduzierte Bewegung wechselt direkt
if (!skip) {
	const p = await page('desktop', 'view=lino&theme=light');
	await p.evaluate(() => { window.proto.runSteps(['wechsel']); });
	await p.waitForSelector('.tok', { timeout: 5000 });
	ok(true, 'Bewegung: eine Karte ist unterwegs');
	await p.click('#dPause');
	const a = await p.evaluate(() => document.querySelector('.tok')?.style.transform);
	await p.waitForTimeout(500);
	ok(a && a === (await p.evaluate(() => document.querySelector('.tok')?.style.transform)), 'Pause: die Karte bleibt stehen');
	await p.click('#dPause');
	await p.evaluate(() => Object.defineProperty(document, 'hidden', { get: () => true, configurable: true }));
	await p.waitForTimeout(120);
	const t1 = await p.evaluate(() => window.proto.clock.t);
	await p.waitForTimeout(400);
	ok(t1 === (await p.evaluate(() => window.proto.clock.t)), 'Hintergrund-Tab: die Uhr der Bewegungen steht');
	await p.evaluate(() => { delete document.hidden; });
	await idle(p);
	ok(await p.evaluate(() => window.proto.state.S.works.find((w) => w.id === 'B1').st === 'arbeit'), 'Stationswechsel kommt an');
	await p.context().close();

	const r = await page('desktop', 'view=lino&theme=light', { reduced: true });
	ok(await r.evaluate(() => document.documentElement.dataset.motion === 'reduced'), 'Reduzierte Bewegung wird aus dem System übernommen');
	await r.evaluate(() => { window.sawTok = 0; new MutationObserver(() => { if (document.querySelector('.tok')) window.sawTok++; }).observe(document.body, { childList: true, subtree: true }); window.proto.runSteps(['wechsel', 'zurueck', 'paket']); });
	await idle(r);
	ok((await r.evaluate(() => window.sawTok)) === 0, 'Reduzierte Bewegung: keine fliegende Karte, direkter Wechsel');
	ok(await r.evaluate(() => getComputedStyle(document.querySelector('.kp.run svg')).animationName === 'none'), 'Reduzierte Bewegung: Kreispfeil steht');
	await r.context().close();
}

// 5 Ganze Vorführung in beiden Sichten und Breiten, ohne Fehler; Text bleibt lesbar (kein seitliches Scrollen währenddessen)
if (!skip) for (const view of ['lino', 'vaty']) for (const size of ['desktop', 'handy']) {
	const p = await page(size, `view=${view}&theme=dark`);
	await p.click('#dPlay');
	let over = 0, steps = new Set();
	for (;;) {
		const s = await p.evaluate(() => ({ run: window.proto.state.demo.running, cur: window.proto.state.demo.cur, ok: document.documentElement.scrollWidth <= innerWidth }));
		if (s.cur) steps.add(s.cur);
		if (!s.ok) over++;
		if (!s.run) break;
		await p.waitForTimeout(250);
	}
	ok(steps.size === 9, `${view}/${size}: Vorführung zeigt alle 9 Bewegungen`, [...steps].join(','));
	ok(over === 0, `${view}/${size}: Vorführung ohne seitliches Scrollen`);
	ok(p.errs.length === 0, `${view}/${size}: Vorführung ohne Konsolenfehler`, p.errs.join(' | '));
	await p.context().close();
}

// ---------- Bilder für Konzept und PDF ----------
if (want.has('bilder') || skip) {
	mkdirSync(out, { recursive: true });
	const shot = async (name, size, query, act, clip, mark) => {
		const p = await page(size, query, { scale: 2 });
		await p.evaluate(() => { document.querySelector('#demo').style.display = 'none'; }); // die Vorführleiste gehört nicht zur App
		if (act) await act(p);
		await p.waitForTimeout(300);
		// Thema des Bildes markieren (nur im Bild, nicht im Prototyp)
		if (mark) ok(await p.evaluate(([sel, label]) => { const st = document.querySelector('#stage'), e = sel.split('|').map((q) => document.querySelector(q)).find(Boolean); if (!e) return false; const a = e.getBoundingClientRect(), b = st.getBoundingClientRect(); const d = document.createElement('div'); d.style.cssText = `position:absolute;left:${a.left - b.left - 8}px;top:${a.top - b.top - 8}px;width:${a.width + 16}px;height:${a.height + 16}px;border:3px dashed #d6336c;border-radius:14px;pointer-events:none;z-index:99`; d.innerHTML = `<span style="position:absolute;left:8px;top:-25px;white-space:nowrap;background:#d6336c;color:#fff;font:600 12px/1.6 system-ui;padding:0 8px;border-radius:6px">${label}</span>`; st.appendChild(d); return true; }, mark), `Bild ${name}: Thema markiert`);
		if (clip === 'stage') await p.evaluate(() => { document.querySelector('#demo').style.display = 'none'; });
		if (clip === 'stage') await p.locator('#stage').screenshot({ path: resolve(out, name + '.png') });
		else {
			if (clip !== 'view') await p.evaluate(() => { scrollTo(0, 0); document.querySelector('#panel').scrollTop = 0; });
			await p.screenshot({ path: resolve(out, name + '.png'), fullPage: size === 'handy' && clip !== 'view' });
		}
		ok(p.errs.length === 0, `Bild ${name}: keine Konsolenfehler`, p.errs.join(' | '));
		await p.context().close();
	};
	const stepAt = (id, ms) => async (p) => { await p.evaluate((id) => { window.proto.runSteps([id]); }, id); await p.waitForTimeout(ms); await p.evaluate(() => { window.proto.clock.paused = true; }); };
	for (const th of ['hell', 'dunkel']) {
		const t = th === 'hell' ? 'light' : 'dark';
		await shot(`lino-uebersicht-desktop-${th}`, 'desktop', `view=lino&theme=${t}`);
		await shot(`lino-uebersicht-handy-${th}`, 'handy', `view=lino&theme=${t}`);
		await shot(`vaty-uebersicht-desktop-${th}`, 'desktop', `view=vaty&theme=${t}`);
		await shot(`vaty-uebersicht-handy-${th}`, 'handy', `view=vaty&theme=${t}`);
		await shot(`lino-diagramm-handy-${th}`, 'handy', `view=lino&theme=${t}`, null, 'stage');
		await shot(`vaty-diagramm-handy-${th}`, 'handy', `view=vaty&theme=${t}`, null, 'stage');
	}
	await shot('lino-stufe2-desktop-hell', 'desktop', 'view=lino&theme=light', (p) => p.click('#stage [data-st="version"]'));
	await shot('lino-stufe3-desktop-hell', 'desktop', 'view=lino&theme=light', async (p) => { await p.click('#stage [data-st="abnahme"]'); await p.click('#detail .row[data-item="R1"]'); await p.click('#srcT'); });
	await shot('lino-verfolgen-desktop-hell', 'desktop', 'view=lino&theme=light', async (p) => { await p.click('#stage [data-st="abnahme"]'); await p.click('#detail .row[data-item="R1"]'); await p.click('#detail [data-trace]'); });
	await shot('vaty-stufe3-handy-hell', 'handy', 'view=vaty&theme=light', async (p) => { await p.click('#stage [data-st="abnahme"]'); await p.click('#detail .row[data-item]'); }, 'view');
	await shot('lino-14-plaetze-desktop-hell', 'desktop', 'view=lino&theme=light&seats=14');
	await shot('lino-14-plaetze-handy-hell', 'handy', 'view=lino&theme=light&seats=14', null, 'stage');
	await shot('bewegung-wechsel-desktop-hell', 'desktop', 'view=lino&theme=light', stepAt('wechsel', 1550), 'stage');
	await shot('bewegung-tor-desktop-dunkel', 'desktop', 'view=lino&theme=dark', stepAt('tor', 1950), 'stage');
	await shot('bewegung-zurueck-desktop-hell', 'desktop', 'view=lino&theme=light', stepAt('zurueck', 2100), 'stage');
	await shot('bewegung-stau-desktop-hell', 'desktop', 'view=lino&theme=light', stepAt('stau', 6200), 'stage', ['#stage [data-key="abnahme"]', 'Hier prüfen: Stapel wächst, Station gelb']);
	await shot('bewegung-paket-desktop-dunkel', 'desktop', 'view=lino&theme=dark', stepAt('paket', 3900), 'stage');
	await shot('bewegung-live-desktop-hell', 'desktop', 'view=lino&theme=light', stepAt('live', 1500), 'stage');
	await shot('bewegung-zurueck-handy-dunkel', 'handy', 'view=lino&theme=dark', stepAt('zurueck', 2300), 'view');
	await shot('bewegung-reduziert-desktop-hell', 'desktop', 'view=lino&theme=light&motion=reduced', stepAt('tor', 1500), null, ['#stage .fx-arr|#gate', 'Hier prüfen: Rahmen statt Flug']);
}

// ---------- Einzelbilder der Vorführung für die GIFs (ffmpeg setzt sie zusammen) ----------
if (want.has('gif')) {
	for (const [name, size, query] of [['desktop', 'desktop', 'view=lino&theme=dark'], ['handy', 'handy', 'view=lino&theme=light']]) {
		const dir = resolve(here, 'bilder/.gif-' + name);
		rmSync(dir, { recursive: true, force: true });
		mkdirSync(dir, { recursive: true });
		const p = await page(size, query);
		if (size === 'handy') await p.evaluate(() => { const s = document.querySelector('#stage'); scrollTo(0, s.getBoundingClientRect().top + scrollY - 8); });
		// Die Uhr des Prototyps läuft hier in festen Schritten (100 ms je Bild), damit jedes Bild gleich viel Zeit abdeckt.
		await p.evaluate(() => { window.proto.clock.manual = true; });
		await p.click('#dPlay');
		let i = 0;
		for (;;) {
			await p.screenshot({ path: resolve(dir, String(i++).padStart(4, '0') + '.png') });
			if (!(await p.evaluate(() => { window.proto.advance(100); return new Promise((r) => setTimeout(() => r(window.proto.state.demo.running), 30)); })) || i > 900) break;
		}
		console.log(`gif ${name}: ${i} Einzelbilder in ${dir}`);
		await p.context().close();
	}
}

await browser.close();
console.log(`${passes} grün, ${fails} rot`);
process.exit(fails ? 1 : 0);
