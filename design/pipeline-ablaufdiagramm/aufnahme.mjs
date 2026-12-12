// Skizzen „Pipeline als Ablaufdiagramm“ (Karte A7E53D50, Auftrag f-36cdba03). Nur Gestaltung, nichts davon ist gebaut.
//   node design/pipeline-ablaufdiagramm/aufnahme.mjs      (über tools/sparsam, Playwright aus PW_ROOT oder dem Hauptrepository)
// Schreibt bilder/*.png. Zahlen: Brain-Status vom 12.12.2026 gegen 9 Uhr; Kartentitel teils Beispiele.
import { createRequire } from 'node:module';
import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const pw = process.env.PW_ROOT ?? (existsSync(resolve(here, '../../web/node_modules')) ? resolve(here, '../../web') : '/Users/linolaske/Development/PhpstormProjects/todo/web');
const { chromium } = createRequire(resolve(pw, 'package.json'))('playwright');
const out = resolve(here, 'bilder');
const html = mkdtempSync(resolve(tmpdir(), 'pipeline-skizzen-'));
mkdirSync(out, { recursive: true });
const css = pathToFileURL(resolve(here, 'pipeline.css')).href;

const P = {
	radio: '<path d="M4.9 19.1C1 15.2 1 8.8 4.9 4.9"/><path d="M7.8 16.2c-2.3-2.3-2.3-6.1 0-8.5"/><circle cx="12" cy="12" r="2"/><path d="M16.2 7.8c2.3 2.3 2.3 6.1 0 8.5"/><path d="M19.1 4.9C23 8.8 23 15.1 19.1 19"/>',
	activity: '<path d="M22 12h-2.48a2 2 0 0 0-1.93 1.46l-2.35 8.36a.25.25 0 0 1-.48 0L9.24 2.18a.25.25 0 0 0-.48 0l-2.35 8.36A2 2 0 0 1 4.49 12H2"/>',
	alert: '<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"/><path d="M12 9v4"/><path d="M12 17h.01"/>',
	ask: '<path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z"/><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"/><path d="M12 17h.01"/>',
	bell: '<path d="M10.268 21a2 2 0 0 0 3.464 0"/><path d="M3.262 15.326A1 1 0 0 0 4 17h16a1 1 0 0 0 .74-1.673C19.41 13.956 18 12.499 18 8A6 6 0 0 0 6 8c0 4.499-1.411 5.956-2.738 7.326"/>',
	plus: '<circle cx="12" cy="12" r="10"/><path d="M8 12h8M12 8v8"/>',
	search: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
	spark: '<path d="m12 3 1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z"/>',
	list: '<path d="M3 12h.01M3 18h.01M3 6h.01M8 12h13M8 18h13M8 6h13"/>',
	folder: '<path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z"/>',
	chev: '<path d="m6 9 6 6 6-6"/>',
	arrow: '<path d="M5 12h14"/><path d="m12 5 7 7-7 7"/>',
	user: '<path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
	lock: '<rect width="18" height="11" x="3" y="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
	zap: '<path d="M4 14a1 1 0 0 1-.78-1.63l9.9-10.2a.5.5 0 0 1 .86.46l-1.92 6.02A1 1 0 0 0 13 10h7a1 1 0 0 1 .78 1.63l-9.9 10.2a.5.5 0 0 1-.86-.46l1.92-6.02A1 1 0 0 0 11 14z"/>',
	play: '<polygon points="6 3 20 12 6 21 6 3"/>',
	refresh: '<path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16"/><path d="M8 16H3v5"/>'
};
const I = (n, c = '') => `<svg class="i ${c}" viewBox="0 0 24 24" aria-hidden="true">${P[n]}</svg>`;
const pin = (n) => `<span class="mk pin" aria-hidden="true">${n}</span>`;
const jam = (t) => `<span class="badge b-bad jam">${I('alert', 's')}${t}</span>`;

// ---------- Stationen (Stand 12.12.2026, 9 Uhr) ----------
const LEFT = [
	{ k: 'bereit', n: 'Bereit', c: 341, sb: 'Karten warten auf einen Platz · 0 Plätze frei' },
	{ k: 'arbeit', n: 'In Arbeit', c: 3, sb: '3 Plätze arbeiten, keiner hängt' },
	{ k: 'test', n: 'Test', c: 1, sb: '1 Testlauf abgebrochen', warn: 1 },
	{ k: 'abnahme', n: 'Abnahme', c: 12, sb: '11 prüft das Brain · 1 liegt bei dir' },
	{ k: 'einbau', n: 'Einbau', c: 2, sb: 'geprüft, noch nicht im Hauptstand' }
];
const RIGHT = [
	{ k: 'version', n: 'Version', c: 4, sb: 'Projekte mit fälliger Version', jam: 'Stau · 7 Tage' },
	{ k: 'einsatz', n: 'Im Einsatz', c: 1, sb: 'Projekt läuft bei dir veraltet', jam: 'Stau · 6 Tage' }
];
const st = (s, on, p) => `<div class="stn ${s.jam ? 'jammed' : ''} ${s.warn ? 'warned' : ''} ${on === s.k ? 'on' : ''}">${p && p[s.k] ? pin(p[s.k]) : ''}<div class="nm">${s.n}</div><div class="num">${s.c}</div><div class="sb">${s.sb}</div>${s.jam ? jam(s.jam) : ''}</div>`;
const track = (on, p = {}) => `
<p class="sum">18 Aufträge unterwegs <span class="muted">· 341 Karten bereit · 4 Projekte warten auf ihre Version ·</span> <span class="bad">2 Staus</span></p>
<div class="halves">
  <div class="half h1"><div class="hl">Aufträge · je Karte</div><div class="track t5">${LEFT.map((s) => st(s, on, p)).join('')}</div>
    <div class="side-track"><div class="siding rel">${p.siding ? pin(p.siding) : ''}${I('ask')}<span><b>9 warten auf eine Antwort</b> · davon 1 auf dich (seit 3 Tagen)</span></div></div></div>
  <div class="half"><div class="hl">Versionen · je Projekt</div><div class="track t2">${RIGHT.map((s) => st(s, on, p)).join('')}</div></div>
</div>`;

const mini = (a, b, c, here) => `<div class="mini">${[a, b, c].map((x, i) => `<div class="s ${here === i ? 'here' : i < here ? 'ok' : ''}"><b>${x[0]}</b>${x[1]}</div>`).join('')}</div>`;
const VERSION = [
	{ pj: 'thermoctl', jam: 0, d: '23 Karten eingebaut seit Version 0.32.0, darunter 6 neue Funktionen.', next: 'Version 0.33.0 veröffentlichen', who: 'Brain', m: mini(['23 Karten', 'eingebaut'], ['0.33.0', 'fällig'], ['0.30.0', 'bei dir'], 1) },
	{ pj: 'Todolino', jam: 1, d: 'Entwurf der Version 0.1.0 liegt seit 5.12. unveröffentlicht.', next: 'Entwurf veröffentlichen oder mit Grund zurückstellen', who: 'Brain', m: mini(['eingebaut', 'laufend'], ['Entwurf 0.1.0', 'seit 7 Tagen'], ['–', 'noch nie'], 1) },
	{ pj: 'Turaco', jam: 1, d: 'Entwurf der Version 0.1.0 liegt seit 5.12. unveröffentlicht.', next: 'Entwurf veröffentlichen oder mit Grund zurückstellen', who: 'Brain', m: mini(['eingebaut', 'laufend'], ['Entwurf 0.1.0', 'seit 7 Tagen'], ['–', 'noch nie'], 1) },
	{ pj: 'Formular-Backend', jam: 1, d: 'Entwurf der Version 0.1.0 liegt seit 5.12. unveröffentlicht.', next: 'Entwurf veröffentlichen oder mit Grund zurückstellen', who: 'Brain', m: mini(['eingebaut', 'laufend'], ['Entwurf 0.1.0', 'seit 7 Tagen'], ['–', 'noch nie'], 1) }
];
const EINSATZ = { pj: 'thermoctl · Add-on in Home Assistant', jam: 1, d: 'Bei dir läuft 0.30.0. Veröffentlicht ist 0.32.0, also 2 Versionen zurück seit 6.12.', next: 'Add-on auf 0.32.0 nachziehen (Karte DCF8D59D), danach Update in Home Assistant', who: 'Brain, dann du', m: mini(['0.32.0', 'veröffentlicht'], ['Add-on', 'steht auf 0.30.0'], ['0.30.0', 'bei dir'], 1) };
const prow = (r, n) => `<div class="prow ${r.jam ? 'jammed' : ''}">${n ? pin(n) : ''}<div><div class="pt"><span class="hash">#</span>${r.pj}${r.jam ? `<span class="badge b-bad">${I('alert', 's')}Stau</span>` : '<span class="badge b-warn">Fällig</span>'}</div><p class="pd">${r.d}</p><p class="next">Nächster Schritt: <b>${r.next}</b> · dran: <span class="who">${I('user', 's')}<b>${r.who}</b></span></p></div>${r.m}</div>`;

const tile = (t) => `<div class="tile ${t.cls ?? ''}"><div class="top"><span class="pr">${t.pl} · <span class="hash">#</span> ${t.pj}</span><span class="badge ${t.b[0]}">${t.b[2] ? I(t.b[2], 's') : ''}${t.b[1]}</span></div><div class="tt">${t.tt}</div><div class="meta">${t.meta}</div>${t.act ? `<div class="meta" style="margin-top:4px">${t.act}</div>` : ''}</div>`;
const ARBEIT = [
	{ pl: 'Platz 1 · Konto 3', pj: 'Todolino', tt: 'Konzept: Pipeline als Ablaufdiagramm', b: ['b-ok', 'Arbeitet', 'activity'], meta: '<span>seit 08:34</span><span>Frist 11:34</span><span>gerade: zeichnet die Skizzen</span>' },
	{ pl: 'Zusatzplatz', pj: 'thermoctl', tt: 'Add-on auf die veröffentlichte Version bringen', b: ['b-ok', 'Arbeitet', 'activity'], meta: '<span>seit 08:50</span><span>Frist 10:50</span><span>gerade: prüft den Nachzug</span>' },
	{ pl: 'Zusatzplatz', pj: 'lab-hub', tt: 'Rechnungen als E-Rechnung exportieren', b: ['b-ok', 'Arbeitet', 'activity'], meta: '<span>seit 08:12</span><span>Frist 10:40</span><span>gerade: Tests laufen lokal</span>' }
];
const ABNAHME = [
	{ pl: 'Abnahme', pj: 'Todolino', tt: 'Vollmacht nimmt neue Projekte automatisch auf', b: ['b-warn', 'Liegt bei dir', 'user'], meta: '<span>seit gestern</span><span>dein Review fehlt</span>', act: '<span class="btn acc">Review öffnen</span>', cls: 'still' },
	{ pl: 'Abnahme', pj: 'thermoctl', tt: 'Fleet: Nachbesserung zum Upload', b: ['b-bad', 'Hängt', 'alert'], meta: '<span class="late">Nachweis seit 8,5 Std. unverändert</span><span>dran: Brain</span>', cls: 'late-t' },
	{ pl: 'Abnahme', pj: 'Todolino', tt: 'Deploy-Vorlage: Schlüssel im Terminal einfügen', b: ['b-mut', 'Brain prüft'], meta: '<span>Runde 2</span><span>fertig gemeldet vor 40 Min.</span>' }
];

// ---------- Rahmen ----------
const cap = (title, points) => `<div class="cap"><b>${title}</b> · Skizze, nicht gebaut · Zahlen vom 12.12., 9 Uhr${points.length ? `<ol>${points.map((p, i) => `<li><span class="mk">${i + 1}</span>${p}</li>`).join('')}</ol>` : ''}</div>`;
const side = `<aside class="side"><div class="brand"><span>Todolino</span>${I('bell')}</div><div class="create">${I('plus')}Aufgabe erstellen</div>
<div class="nav on">${I('spark')}Für dich<span class="n">46</span></div><div class="nav">${I('list')}Aufgaben</div><div class="nav">${I('folder')}Projekte</div><div class="nav">${I('search')}Suche</div></aside>`;
const head = (m) => `<div class="crumb">Für dich › Pipeline</div><div class="ph"><div><h1>Pipeline</h1><p class="sub">Was gerade unterwegs ist und wo es steht.</p></div><span class="live"><span class="badge b-ok">${I('radio', 's')}Live</span>${m ? '' : 'Letzte Meldung vor 2 Min.'}</span></div>`;
const desk = (c, body) => `${c}<div class="app">${side}<main class="main">${body}</main></div>`;
const tabs = `<div class="tabs"><div class="on">${I('spark')}Für dich</div><div>${I('list')}Aufgaben</div><div>${I('folder')}Projekte</div><div>${I('search')}Suche</div></div>`;
const phone = (c, body) => `${c}<div class="m"><div class="topbar"><span>Todolino</span><span class="sp"></span>${I('bell')}</div><main class="main">${body}</main>${tabs}</div>`;

// ---------- Seiten ----------
const pages = {};

pages['a-version-1280'] = desk(
	cap('Empfehlung A · Strecke oben, Liste darunter · Computer 1280 px', ['Jede Station mit Zahl', 'Stau ist rot und nennt die Dauer', 'Abstellgleis: wartet auf Antwort', 'Angetippte Station zeigt ihre Liste', 'Je Projekt: wo es steht, wer dran ist']),
	`${head()}${track('version', { bereit: 1, version: 2, siding: 3 })}
<section class="detail"><div class="dh rel">${pin(4)}<h2>Version <span class="n">4 Projekte · 3 im Stau</span></h2><span class="hint">Eingebaute Karten werden je Projekt zu einer Version gebündelt.</span></div>
<div class="plist">${VERSION.map((r, i) => prow(r, i === 0 ? 5 : 0)).join('')}</div></section>`
);

pages['a-arbeit-1280'] = desk(
	cap('Empfehlung A · Station „In Arbeit“ und „Abnahme“ · Computer 1280 px', ['Die Kacheln kommen aus der Plätze-Ansicht', 'Platz und Konto stehen klein dabei', 'Was bei dir liegt, hat einen Knopf', 'Was hängt, ist rot und nennt den Grund']),
	`${head()}${track('arbeit')}
<section class="detail"><div class="dh rel">${pin(1)}<h2>In Arbeit <span class="n">3 Aufträge</span></h2><span class="hint">9 weitere warten auf eine Antwort · <span class="hash">anzeigen</span></span></div>
<div class="grid2" style="margin-top:12px">${ARBEIT.map((t, i) => `<div class="rel">${i === 0 ? pin(2) : ''}${tile(t)}</div>`).join('')}</div></section>
<section class="detail"><div class="dh"><h2>Abnahme <span class="n">12 Aufträge · 3 gezeigt</span></h2><span class="hint">Zum Vergleich: so sieht die Liste der nächsten Station aus.</span></div>
<div class="grid2" style="margin-top:12px">${ABNAHME.map((t, i) => `<div class="rel">${i === 0 ? pin(3) : i === 1 ? pin(4) : ''}${tile(t)}</div>`).join('')}</div><span class="more">${I('chev', 's')}9 weitere anzeigen</span></section>`
);

const vs = (s, i, arr, on, extra = '') => `<div class="vs ${s.jam ? 'jammed' : ''} ${on === s.k ? 'on' : ''} ${i === 0 ? extra : ''} ${i === arr.length - 1 && extra === 'last' ? 'last' : ''}"><span class="dot"></span><div><div class="nm">${s.n}</div><div class="sb">${s.jam ? `<span class="late">${s.jam}</span> · ` : ''}${s.sb}</div></div><div class="num">${s.c}${I('chev', 's')}</div></div>`;
const vtrack = (on, open) => `<p class="sum">18 Aufträge unterwegs · <span class="bad">2 Staus</span></p><div class="vt">
<div class="vh">Aufträge · je Karte</div>
${LEFT.map((s, i, a) => vs(s, i, a, on, i === 0 ? 'first' : '') + (s.k === 'arbeit' ? `<div class="vopen" style="padding-bottom:4px"><div class="vsid" style="margin-left:0">${I('ask', 's')} <b style="color:var(--foreground)">9 warten auf eine Antwort</b> · 1 auf dich</div></div>` : '')).join('')}
<div class="vh">Versionen · je Projekt</div>
${RIGHT.map((s, i, a) => `<div class="vs ${s.jam ? 'jammed' : ''} ${on === s.k ? 'on' : ''} ${i === a.length - 1 && on !== s.k ? 'last' : ''}"><span class="dot"></span><div><div class="nm">${s.n}</div><div class="sb"><span class="late">${s.jam}</span> · ${s.sb}</div></div><div class="num">${s.c}${I('chev', 's')}</div></div>${on === s.k ? open : ''}`).join('')}
</div>`;

pages['a-390'] = phone(
	cap('Empfehlung A · Handy 390 px', ['Stationen untereinander, von oben nach unten', 'Stau rot mit Dauer', 'Antippen klappt die Station auf']),
	`${head(true)}${vtrack('', '')}`
);
pages['a-offen-390'] = phone(
	cap('Empfehlung A · Handy 390 px · Station aufgeklappt', ['„Im Einsatz“ ist aufgeklappt', 'Wo es steht und wer dran ist']),
	`${head(true)}${vtrack('einsatz', `<div class="vopen">${prow(EINSATZ)}</div>`)}`
);

// Variante B
const bq = (t, m, cls = '') => `<div class="q ${cls}"><div class="b"><div class="tt">${t}</div><div class="meta">${m}</div></div></div>`;
const B = [
	['Bereit', 341, [['Zigbee-Netzkarte mit Empfangsstärken', '#thermoctl'], ['Zeitleiste in der PWA', '#Todolino'], ['Kontaktformular: Pflichtfelder', '#Kubus'], ['+ 338 weitere', '']]],
	['In Arbeit', 3, ARBEIT.map((t) => [t.tt, '#' + t.pj])],
	['Test', 1, [['Erster Besuch von „Für dich“ vorgeladen', '#Todolino · abgebrochen']]],
	['Abnahme', 12, [...ABNAHME.map((t) => [t.tt, '#' + t.pj]), ['+ 9 weitere', '']]],
	['Einbau', 2, [['Krypto-Bibliothek verkleinern', '#Formular-Backend'], ['Storno-Titel kürzen', '#Chronolog']]],
	['Version', 4, VERSION.map((r) => [r.pj, r.jam ? 'Entwurf seit 7 Tagen' : '23 Karten fällig']), 1],
	['Im Einsatz', 1, [['thermoctl Add-on', '0.30.0 statt 0.32.0']], 1]
];
pages['b-1280'] = desk(
	cap('Variante B · Spalten je Station (wie ein Board) · Computer 1280 px', ['Sieben schmale Spalten: Titel brechen oft um', 'Lange Spalten schieben alles nach unten', 'Am Handy nur seitlich wischbar']),
	`${head()}<div class="bboard">${B.map((l, i) => `<div class="lane ${l[3] ? 'jammed' : ''} rel">${i === 0 ? pin(1) : i === 3 ? pin(2) : ''}<h2>${l[0]} <span class="n">${l[1]}</span></h2>${l[2].map((x) => bq(x[0], x[1], 'flat')).join('')}</div>`).join('')}</div>`
);

// Variante C
const SN = ['Bereit', 'In Arbeit', 'Test', 'Abnahme', 'Einbau', 'Version', 'Im Einsatz'];
const cell = (v) => (v == null ? '<div><span class="x">·</span></div>' : `<div class="${v[2] ?? ''}"><span class="n">${v[0]}</span><span class="z">${v[1]}</span></div>`);
const C = [
	['Todolino', [58, 'Karten'], [1, 'arbeitet'], [1, 'abgebrochen'], [6, '1 bei dir'], [1, 'wartet'], ['0.1.0', 'Entwurf, 7 Tage', 'c-jam'], ['–', 'noch nie']],
	['thermoctl', [41, 'Karten'], [1, 'arbeitet'], null, [2, '1 hängt'], null, ['0.33.0', '23 Karten fällig'], ['0.30.0', '2 zurück, 6 Tage', 'c-jam']],
	['Turaco', [12, 'Karten'], null, null, [1, 'Brain prüft'], null, ['0.1.0', 'Entwurf, 7 Tage', 'c-jam'], ['–', 'noch nie']],
	['Formular-Backend', [9, 'Karten'], null, null, [1, 'Brain prüft'], [1, 'wartet'], ['0.1.0', 'Entwurf, 7 Tage', 'c-jam'], ['–', 'noch nie']],
	['lab-hub', [17, 'Karten'], [1, 'arbeitet'], null, [2, 'Brain prüft'], null, ['0.4.0', 'aktuell', 'c-ok'], ['0.4.0', 'aktuell', 'c-ok']],
	['Kubus Website', [6, 'Karten'], null, null, null, null, null, ['Test', 'aktuell', 'c-ok']]
];
pages['c-1280'] = desk(
	cap('Variante C · Eine Zeile je Projekt · Computer 1280 px', ['Je Projekt sofort sichtbar, wo es steht', 'Rote Zelle = Stau', 'Einzelne Karten sieht man erst nach einem Klick']),
	`${head()}<p class="sum">6 von 14 Projekten gezeigt <span class="muted">· Zahlen je Projekt als Beispiel</span></p><div class="matrix rel">${pin(1)}<div class="mrow"><div>Projekt</div>${SN.map((s) => `<div>${s}</div>`).join('')}</div>${C.map((r) => `<div class="mrow"><div>${r[0]}</div>${r.slice(1).map(cell).join('')}</div>`).join('')}</div>`
);

// Plätze danach
const srow = (a, b, c, d, mut) => `<div class="row ${mut ? 'mut' : ''}"><div class="nm">${a}</div><div class="c"><div class="tt">${b}</div><div class="pj">${c}</div></div><div class="r">${d}</div></div>`;
pages['plaetze-danach-1280'] = desk(
	cap('Plätze-Ansicht danach · nur noch Kapazität · Computer 1280 px', ['Kontingent und Konten bleiben hier', 'Je Platz eine Zeile statt einer Kachel', 'Sofort-Platz bleibt', 'Die Aufträge selbst stehen in der Pipeline']),
	`<div class="crumb">Für dich › Plätze</div><div class="ph"><div><h1>Plätze</h1><p class="sub">Wie viel gerade gleichzeitig laufen kann.</p></div><span class="live"><span class="badge b-ok">${I('radio', 's')}Live</span>Letzte Meldung vor 2 Min.</span></div>
<div class="strip rel">${pin(1)}<span class="it"><span class="lb">Kontingent</span><span class="badge b-warn">Gelb</span></span><span class="it"><span class="lb">Frei für das Brain</span><span class="v">0 Plätze</span></span><span class="it"><span class="lb">Gesperrt</span><span class="v">Wochenziel erreicht</span></span><span class="it"><span class="lb">Nächster Reset</span><span class="v">Mo 08:00</span></span></div>
<p class="count">3 belegt · 0 frei · 17 gesperrt <span class="muted">· 20 Plätze insgesamt</span></p>
<div class="rows seatrows rel" style="margin-top:12px">${pin(2)}
${srow('Platz 1 · Konto 3', 'Konzept: Pipeline als Ablaufdiagramm', '#Todolino', '<span class="badge b-ok">Arbeitet</span>')}
${srow('Zusatzplatz', 'Add-on auf die veröffentlichte Version bringen', '#thermoctl', '<span class="badge b-ok">Arbeitet</span>')}
${srow('Zusatzplatz', 'Rechnungen als E-Rechnung exportieren', '#lab-hub', '<span class="badge b-ok">Arbeitet</span>')}
${srow('17 Plätze', 'Gesperrt: Wochenziel erreicht', 'wieder frei ab Mo 08:00', '<span class="badge b-mut">Gesperrt</span>', 1)}
${srow('Codex', 'Gesperrt: Woche zu 56 % verbraucht, erlaubt sind 6 %', 'Reset Mo 08:00', '<span class="badge b-mut">Gesperrt</span>', 1)}</div>
<div class="drop rel" style="margin-top:14px">${pin(3)}<div class="h"><span>${I('zap')} Sofort-Platz</span><span class="badge b-ok">Frei</span></div><p>Karte hierher geben: sie startet ohne Warten, auch wenn alle Plätze belegt sind.</p></div>
<div class="linkrow rel">${pin(4)}<span><b>18 Aufträge unterwegs, 2 Staus.</b> Was läuft, wartet oder hängt, steht in der Pipeline.</span><span class="btn acc">Zur Pipeline ${I('arrow', 's')}</span></div>
<div class="gone">Nicht mehr hier: Warteschlange, „Fertig, Prüfung durch das Brain“, die Zahlen arbeitet / wartet / hängt und die großen Auftrags-Kacheln. Sie stehen jetzt an ihrer Station in der Pipeline.</div>`
);

// Zustände
pages['zustaende-1280'] = `${cap('Zustände der Pipeline-Ansicht', [])}<div class="states states5">
<div class="st"><span class="lbl">Leer</span><div class="empty"><b>Gerade ist nichts unterwegs.</b>Neue Aufträge erscheinen hier, sobald das Brain sie vergibt.</div></div>
<div class="st"><span class="lbl">Laden</span><p class="muted" style="font-size:13px">Pipeline wird geladen …</p><div class="skel"></div><div class="skel"></div></div>
<div class="st"><span class="lbl">Meldung veraltet</span><div class="err" style="background:var(--warning-soft);border-color:color-mix(in oklch,var(--warning) 40%,transparent)"><span><b>Letzte Meldung vor 42 Min.</b> Das Brain hat seitdem nichts gemeldet. Die Zahlen können überholt sein.</span></div></div>
<div class="st"><span class="lbl">Fehler</span><div class="err"><span><b>Die Pipeline konnte nicht geladen werden.</b> Der letzte Stand bleibt stehen.</span><span class="btn">${I('refresh', 's')}Erneut versuchen</span></div></div>
<div class="st"><span class="lbl">Mitglied (z. B. Vaty)</span><div class="tile"><div class="top"><span class="pr"><span class="hash">#</span> Kubus Website</span><span class="badge b-ok">Arbeitet</span></div><div class="tt">Kontaktformular: Pflichtfelder</div><div class="meta">seit 25 Min.</div></div><div class="tile fold"><div class="top"><span class="pr">${I('lock', 's')} Anderes Projekt</span><span class="badge b-mut">Belegt</span></div><div class="meta">Du darfst dieses Projekt nicht lesen.</div></div><p class="muted" style="font-size:12.5px">Kein Konto, kein Kontingent, keine Knöpfe. Zahlen der Stationen nur für lesbare Projekte.</p></div>
</div>`;

// ---------- Aufnahme ----------
const doc = (body, dark) => `<!doctype html><html lang="de" class="${dark ? 'dark' : ''}"><head><meta charset="utf-8"><link rel="stylesheet" href="${css}"></head><body>${body}</body></html>`;
const browser = await chromium.launch();
const problems = [];
for (const [name, body] of Object.entries(pages)) {
	const width = Number(name.match(/-(\d+)$/)[1]);
	const themes = /^a-/.test(name) ? ['hell', 'dunkel'] : ['hell'];
	for (const theme of themes) {
		const file = resolve(html, `${name}-${theme}.html`);
		writeFileSync(file, doc(body, theme === 'dunkel'));
		const page = await browser.newPage({ viewport: { width, height: 300 }, deviceScaleFactor: 2 });
		await page.goto(pathToFileURL(file).href);
		await page.evaluate(() => document.fonts.ready);
		const wide = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
		if (wide > 0) problems.push(`${name}-${theme}: ${wide}px zu breit`);
		await page.screenshot({ path: resolve(out, `${name}-${theme}.png`), fullPage: true });
		await page.close();
	}
}
await browser.close();
if (problems.length) { console.error(problems.join('\n')); process.exit(1); }
console.log('ok', Object.keys(pages).length, 'Seiten →', out);
