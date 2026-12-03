// Gestaltungsvorschläge „Plätze-Ansicht mit Warteschlange rechts“ (Karte 15E7AF83, Auftrag f-266f6c13).
//   node design/plaetze-warteschlange/aufnahme.mjs
// Schreibt je Variante (a, b, c) statische HTML-Seiten und bilder/<variante>-<390|1280>-<hell|dunkel>.png,
// dazu bilder/zustaende-a-1280-<hell|dunkel>.png (leer, laden, Fehler, Sicht eines Mitglieds).
// Nur Gestaltung: nichts davon ist gebaut. Daten: Stand der Plätze-Meldung 3.12. ~20:40, gekürzt.
// Playwright kommt aus PW_ROOT (Ordner mit node_modules), sonst aus dem Hauptrepository.
import { createRequire } from 'node:module';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const pw = process.env.PW_ROOT ?? (existsSync(resolve(here, '../../web/node_modules')) ? resolve(here, '../../web') : '/Users/linolaske/Development/PhpstormProjects/todo/web');
const { chromium } = createRequire(resolve(pw, 'package.json'))('playwright');
const out = resolve(here, 'bilder');
const html = resolve(here, 'html');
mkdirSync(out, { recursive: true });
mkdirSync(html, { recursive: true });

// ---------- Symbole (Lucide) ----------
const P = {
	grip: '<circle cx="9" cy="12" r="1"/><circle cx="9" cy="5" r="1"/><circle cx="9" cy="19" r="1"/><circle cx="15" cy="12" r="1"/><circle cx="15" cy="5" r="1"/><circle cx="15" cy="19" r="1"/>',
	play: '<polygon points="6 3 20 12 6 21 6 3"/>',
	radio: '<path d="M4.9 19.1C1 15.2 1 8.8 4.9 4.9"/><path d="M7.8 16.2c-2.3-2.3-2.3-6.1 0-8.5"/><circle cx="12" cy="12" r="2"/><path d="M16.2 7.8c2.3 2.3 2.3 6.1 0 8.5"/><path d="M19.1 4.9C23 8.8 23 15.1 19.1 19"/>',
	activity: '<path d="M22 12h-2.48a2 2 0 0 0-1.93 1.46l-2.35 8.36a.25.25 0 0 1-.48 0L9.24 2.18a.25.25 0 0 0-.48 0l-2.35 8.36A2 2 0 0 1 4.49 12H2"/>',
	alert: '<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"/><path d="M12 9v4"/><path d="M12 17h.01"/>',
	pause: '<rect x="14" y="4" width="4" height="16" rx="1"/><rect x="6" y="4" width="4" height="16" rx="1"/>',
	hourglass: '<path d="M5 22h14"/><path d="M5 2h14"/><path d="M17 22v-4.172a2 2 0 0 0-.586-1.414L12 12l-4.414 4.414A2 2 0 0 0 7 17.828V22"/><path d="M7 2v4.172a2 2 0 0 0 .586 1.414L12 12l4.414-4.414A2 2 0 0 0 17 6.172V2"/>',
	flask: '<path d="M14 2v6a2 2 0 0 0 .245.96l5.51 10.08A2 2 0 0 1 18 22H6a2 2 0 0 1-1.755-2.96l5.51-10.08A2 2 0 0 0 10 8V2"/><path d="M6.453 15h11.094"/><path d="M8.5 2h7"/>',
	check: '<rect width="8" height="4" x="8" y="2" rx="1" ry="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><path d="m9 14 2 2 4-4"/>',
	ask: '<path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z"/><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"/><path d="M12 17h.01"/>',
	zap: '<path d="M4 14a1 1 0 0 1-.78-1.63l9.9-10.2a.5.5 0 0 1 .86.46l-1.92 6.02A1 1 0 0 0 13 10h7a1 1 0 0 1 .78 1.63l-9.9 10.2a.5.5 0 0 1-.86-.46l1.92-6.02A1 1 0 0 0 11 14z"/>',
	ban: '<circle cx="12" cy="12" r="10"/><path d="m4.9 4.9 14.2 14.2"/>',
	clock: '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',
	chev: '<path d="m6 9 6 6 6-6"/>',
	menu: '<path d="M4 12h16M4 6h16M4 18h16"/>',
	bell: '<path d="M10.268 21a2 2 0 0 0 3.464 0"/><path d="M3.262 15.326A1 1 0 0 0 4 17h16a1 1 0 0 0 .74-1.673C19.41 13.956 18 12.499 18 8A6 6 0 0 0 6 8c0 4.499-1.411 5.956-2.738 7.326"/>',
	plus: '<circle cx="12" cy="12" r="10"/><path d="M8 12h8M12 8v8"/>',
	search: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
	spark: '<path d="m12 3 1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z"/>',
	gauge: '<path d="m12 14 4-4"/><path d="M3.34 19a10 10 0 1 1 17.32 0"/>',
	chair: '<path d="M19 9V6a2 2 0 0 0-2-2H7a2 2 0 0 0-2 2v3"/><path d="M3 16a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-5a2 2 0 0 0-4 0v1.5a.5.5 0 0 1-.5.5h-9a.5.5 0 0 1-.5-.5V11a2 2 0 0 0-4 0z"/><path d="M5 18v2"/><path d="M19 18v2"/>',
	chart: '<path d="M3 3v16a2 2 0 0 0 2 2h16"/><path d="M18 17V9M13 17V5M8 17v-3"/>',
	inbox: '<path d="M22 12h-6l-2 3h-4l-2-3H2"/><path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z"/>',
	cal: '<rect width="18" height="18" x="3" y="4" rx="2"/><path d="M8 2v4M16 2v4M3 10h18"/>',
	users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/>',
	refresh: '<path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16"/><path d="M8 16H3v5"/>',
	lock: '<rect width="18" height="11" x="3" y="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>'
};
const I = (n, c = '') => `<svg class="i ${c}" viewBox="0 0 24 24" aria-hidden="true">${P[n]}</svg>`;
const pin = (n) => `<span class="mk pin" aria-hidden="true">${n}</span>`;
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');

// ---------- Daten (Plätze-Meldung 3.12. ~20:40, Klartext so, wie die PWA ihn zeigen soll) ----------
// zustand: arbeitet | still | spaet ; text der Frist bereits als Klartext
const SEATS = [
	{ n: 'Platz 1', pj: 'thermoctl-fleet', tt: 'Gateway-Snapshots im Fleet-Dashboard anzeigen', z: 'still', seit: 'seit 9 Std.', frist: 'Frist überschritten seit 6 Std.', fid: 'f-6590ecfe', still: 'Still seit 2 Std.' },
	{ n: 'Platz 2', pj: 'Todolino', tt: 'Zuständigkeit Teil 2: Erwähnung in Kommentaren', z: 'spaet', seit: 'seit 3 Std.', frist: 'Frist überschritten seit 20 Min.', fid: 'f-b9ea9a80' },
	{ n: 'Platz 3', pj: 'Todolino', tt: 'Konzept Berechtigungen und Sichtbarkeit', z: 'arbeitet', seit: 'seit 43 Min.', frist: 'Frist 21:00', fid: 'f-d46211c8' },
	{ n: 'Platz 4', pj: 'lab-hub', tt: 'Rechnungen als E-Rechnung exportieren', z: 'arbeitet', seit: 'seit 1 Std.', frist: 'Frist 22:10', fid: 'f-b8be906a' },
	{ n: 'Platz 5', pj: 'Todolino Apple', tt: 'Sprach-Worker auf dem Mac (T1-4)', z: 'arbeitet', seit: 'seit 2 Std.', frist: 'Frist 22:15', fid: 'f-034eb903' },
	{ n: 'Platz 6', pj: 'Kubus Website', tt: 'Kontaktformular: Pflichtfelder und Fehlermeldungen', z: 'arbeitet', seit: 'seit 25 Min.', frist: 'Frist 23:05', fid: 'f-d292a484' },
	{ n: 'Platz 7', pj: 'Formular-Backend', tt: 'Schlüssel nach dem Umstieg rotieren', z: 'arbeitet', seit: 'seit 50 Min.', frist: 'Frist 22:40', fid: 'f-0a21e19f' },
	{ n: 'Platz 8', pj: 'CarbStock', tt: 'Einkaufsliste: gleiche Zutaten zusammenfassen', z: 'arbeitet', seit: 'seit 1 Std.', frist: 'Frist 22:30', fid: 'f-fed6ade5' },
	{ n: 'Zusatzplatz', pj: 'Orchestrator', tt: 'Plätze-Ansicht: Warteschlange getrennt melden', z: 'arbeitet', seit: 'seit 35 Min.', frist: 'Frist 22:20', fid: 'f-079be8dc', konto: 'Konto #1' }
];
const BLOCKED = { n: 2, why: 'Zeitfenster ausgelastet (5 Std.)', until: 'wieder frei ab 22:59' };
const CODEX = { why: 'Gesperrt', text: 'Woche zu 56\u00a0% verbraucht, erlaubt sind 6\u00a0%.', until: 'Reset Mo 08:00' };
const NEXT_RESET = 'Nächster Reset 22:59 (in 2 Std.)';
// Warteschlange: art folge | wartet | rechenlauf | pruefung
const QUEUE = [
	{ art: 'folge', pj: 'thermoctl', tt: 'Zigbee-Netzkarte mit Empfangsstärken', why: 'Startet, sobald Platz 1 (thermoctl) fertig ist.', seit: 'seit 1 Std.', fid: 'f-ce00af9c', start: true },
	{ art: 'folge', pj: 'cluster-manager', tt: 'Ungeprüfte Bereiche prüfen: SFTP-Kopie, Restore', why: 'Startet beim nächsten freien Platz.', seit: 'seit 40 Min.', fid: 'f-5c98cc22', start: true },
	{ art: 'wartet', pj: 'Todolino', tt: 'Brain-Vollmacht: Verbindungen verwalten', why: 'Deine Antwort auf eine Rückfrage fehlt.', seit: 'seit 2 Std.', fid: 'f-97ce0d65', konto: 'Konto #1', open: 'Frage öffnen' },
	{ art: 'rechenlauf', pj: 'Todolino', tt: 'update.sh zeigt vor dem Update, was neu ist', why: 'Wartet auf den Testlauf auf GitHub.', seit: 'seit 12 Min.', fid: 'f-b9ec0d6d' },
	{ art: 'pruefung', pj: 'Formular-Backend', tt: 'Krypto-Bibliothek verkleinern', seit: 'seit 3 Std.', fid: 'f-c8d778cb' },
	{ art: 'pruefung', pj: 'Todolino', tt: 'Seitenleiste: offene Reviews und Fragen kennzeichnen', seit: 'seit 48 Min.', fid: 'f-0354720d' },
	{ art: 'pruefung', pj: 'Todolino', tt: 'Plätze-Ansicht: Karten-ID ohne Projekt anklickbar', seit: 'seit 52 Min.', fid: 'f-a29fcc93' },
	{ art: 'pruefung', pj: 'db-manager', tt: 'Auftrag ohne Karte', seit: 'seit 48 Min.', fid: 'f-b30791bd' },
	{ art: 'pruefung', pj: 'Orchestrator', tt: 'Nachweise für Abnahmen', seit: 'seit 45 Min.', fid: 'f-8a043320' },
	{ art: 'pruefung', pj: 'Orchestrator', tt: 'Platz-Prüfer: tote Plätze erkennen', seit: 'seit 1 Std.', fid: 'f-b6cf674c' }
];
const ART = {
	folge: { h: 'Startet als Nächstes', ic: 'hourglass', badge: ['b-acc', 'Bereit'] },
	wartet: { h: 'Wartet auf dich', ic: 'ask', badge: ['b-warn', 'Wartet auf dich'] },
	rechenlauf: { h: 'Test läuft', ic: 'flask', badge: ['b-mut', 'Test läuft'] },
	pruefung: { h: 'Fertig, Prüfung durch das Brain', ic: 'check', badge: ['b-mut', 'Prüfung'] }
};
const nRun = SEATS.length;
const nQueue = QUEUE.filter((q) => q.art !== 'pruefung').length;
const nCheck = QUEUE.length - nQueue;

// ---------- Bausteine ----------
const sidebar = () => `<aside class="side">
	<div class="brand">Todolino <span class="muted" style="display:flex;gap:10px">${I('bell')}</span></div>
	<div class="create">${I('plus')}Aufgabe erstellen</div>
	${[['spark', 'Für dich', 46], ['search', 'Suche'], ['gauge', 'Überblick', 46], ['radio', 'Jetzt'], ['chair', 'Plätze', '', 'on'], ['chart', 'Kosteneffizienz'], ['inbox', 'Eingang', 509], ['cal', 'Heute', 1], ['users', 'Teams']]
		.map(([ic, t, n, on]) => `<div class="nav ${on ?? ''}">${I(ic)}${t}${n ? `<span class="n">${n}</span>` : ''}</div>`).join('')}
</aside>`;

const pageHead = (sub = 'Was gerade läuft und was als Nächstes kommt.') => `<div class="ph">
	<div><h1>Plätze</h1><p class="sub">${sub}</p></div>
	<span class="live" role="status"><span class="badge b-ok">${I('radio', 's')}Live</span>Letzte Meldung vor 2 Min.</span>
</div>`;

const strip = ({ reset = true, codex = false, mk = true } = {}) => `<div class="strip rel">${mk ? pin(1) : ''}
	<span class="it"><span class="lb">Kontingent</span><span class="badge b-ok">Grün</span></span>
	<span class="it"><span class="lb">Frei für das Brain</span><span class="v">8,77 Konten</span></span>
	${codex ? `<span class="it"><span class="lb">Codex</span><span class="v">gesperrt bis Mo 08:00</span></span>` : ''}
	${reset ? `<span class="it"><span class="lb">${NEXT_RESET.split(' ').slice(0, 2).join(' ')}</span><span class="v">${NEXT_RESET.split(' ').slice(2).join(' ')}</span></span>` : ''}
</div>`;

const countLine = () => `<p class="count">${nRun} belegt · 0 frei · ${BLOCKED.n} gesperrt <span class="muted">· ${nQueue} warten auf einen Platz · ${nCheck} fertig, in Prüfung</span></p>`;

const seatState = (s) =>
	s.z === 'still' ? `<span class="badge b-warn">${I('pause', 's')}${s.still}</span>` : s.z === 'spaet' ? `<span class="badge b-bad">${I('alert', 's')}Überfällig</span>` : `<span class="badge b-ok">${I('activity', 's')}Arbeitet</span>`;

const seatTile = (s, mk = '') => `<div class="tile ${s.z === 'still' ? 'still' : s.z === 'spaet' ? 'late-t' : ''}">${mk}
	<div class="top"><span class="pr">${esc(s.n)} · <span class="hash">#</span>${esc(s.pj)}</span>${seatState(s)}</div>
	<span class="tt">${esc(s.tt)}</span>
	<div class="meta"><span>${s.seit}</span>${s.z === 'arbeitet' ? `<span>${s.frist}</span>` : `<span class="late">${I('alert', 's')}${s.frist}</span>`}${s.konto ? `<span class="badge b-mut">${s.konto}</span>` : ''}<span class="fid">${s.fid}</span></div>
</div>`;

const okSeats = SEATS.filter((s) => s.z === 'arbeitet');
const seatList = (m) => m
	? `${SEATS.filter((s) => s.z !== 'arbeitet').map((s, i) => seatTile(s, i === 0 ? pin(4) : '')).join('')}
		<div class="tile fold"><div class="top"><span class="pr" style="color:var(--foreground);font-weight:600;font-size:14px">${I('activity', 's')}${okSeats.length} Plätze arbeiten normal</span><span class="more" style="padding:0">${I('chev', 's')}Aufklappen</span></div><p class="muted" style="font-size:13px">${okSeats.map((s) => s.pj).filter((x, i, a) => a.indexOf(x) === i).join(', ')}</p></div>`
	: SEATS.map((s, i) => seatTile(s, i === 0 ? pin(4) : '')).join('');
const jump = (m) => (m ? `<a class="more" style="text-decoration:none">${I('chev', 's')}Zur Warteschlange (${QUEUE.length})</a>` : '');

const blockedTile = () => `<div class="tile blk"><div class="top"><span class="pr">${I('ban', 's')}${BLOCKED.n} Plätze gesperrt</span><span class="badge b-mut">Gesperrt</span></div><p>${BLOCKED.why}, ${BLOCKED.until}.</p></div>`;

const codexTile = (mk = '') => `<div class="tile codex">${mk}<div class="top"><span class="pr" style="color:var(--foreground);font-weight:600;font-size:14px">Codex</span><span class="badge b-mut">${I('lock', 's')}${CODEX.why}</span></div><p class="muted" style="font-size:13px">${CODEX.text} ${CODEX.until}.</p></div>`;

const dropZone = (mk = '', m = false) => `<div class="drop">${mk}
	<div class="h"><span style="display:inline-flex;gap:6px;align-items:center">${I('zap')}Sofort-Platz</span><span class="badge b-ok">Frei</span></div>
	<p>${m ? 'Bei einem Auftrag unten „Sofort starten“ tippen.' : 'Auftrag hierher ziehen oder bei einem Auftrag „Sofort starten“ wählen.'} Startet ohne Warten, auch wenn alle Plätze belegt sind.</p>
</div>`;

const qTile = (q, { m = false, mk = '', drag = false } = {}) => {
	const a = ART[q.art];
	const actions = q.start ? `<div class="act"><span class="btn acc" role="button">${I('play', 's')}Sofort starten</span></div>` : q.open ? `<div class="act"><span class="btn" role="button">${I('ask', 's')}${q.open}</span></div>` : '';
	return `<div class="q ${drag ? 'dragging' : ''}">${mk}${q.start && !m ? `<span class="grip" title="Ziehen">${I('grip')}</span>` : `<span style="width:4px"></span>`}
	<div class="b">
		<div class="meta"><span class="badge ${a.badge[0]}">${a.badge[1]}</span><span><span class="hash">#</span>${esc(q.pj)}</span><span>${q.seit}</span>${q.konto ? `<span class="badge b-mut">${q.konto}</span>` : ''}</div>
		<span class="tt">${esc(q.tt)}</span>
		${q.why ? `<p class="why">${esc(q.why)}</p>` : ''}
		${actions}
	</div>
</div>`;
};

const checkList = (m, limit = 3) => {
	const items = QUEUE.filter((q) => q.art === 'pruefung');
	return `${items.slice(0, limit).map((q) => `<div class="q flat"><div class="b"><span class="tt">${esc(q.tt)}</span><div class="meta"><span><span class="hash">#</span>${esc(q.pj)}</span><span>fertig ${q.seit.replace('seit ', 'vor ')}</span></div></div></div>`).join('')}
	${items.length > limit ? `<span class="more">${I('chev', 's')}${items.length - limit} weitere anzeigen</span>` : ''}`;
};

const queueGroups = ({ m = false, pins = true, checkLimit = 3 } = {}) => {
	const by = (art) => QUEUE.filter((q) => q.art === art);
	const g = (art, body) => `<h3 class="g">${I(ART[art].ic, 's')}${ART[art].h} <span>(${by(art).length})</span></h3>${body}`;
	return [
		g('folge', by('folge').map((q) => qTile(q, { m })).join('')),
		g('wartet', by('wartet').map((q) => qTile(q, { m, mk: pins ? pin(5) : '' })).join('')),
		g('rechenlauf', by('rechenlauf').map((q) => qTile(q, { m })).join('')),
		g('pruefung', checkList(m, checkLimit))
	].join('');
};

const caption = (title, where, items) => `<div class="cap"><b>${title}</b> · ${where}<ol>${items.map((t, i) => `<li><span class="mk">${i + 1}</span>${t}</li>`).join('')}</ol></div>`;

const shell = (theme, m, body) => `<!doctype html><html lang="de" class="${theme === 'dunkel' ? 'dark' : ''}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Plätze-Warteschlange</title><link rel="stylesheet" href="../mockup.css"></head><body class="${m ? 'm' : ''}">${body}</body></html>`;

const frame = (m, content) => m
	? `<div class="topbar">${I('menu')}<span>Plätze</span><span class="sp"></span>${I('bell')}</div><main class="main">${content}</main>`
	: `<div class="app">${sidebar()}<main class="main">${content}</main></div>`;

// ---------- Varianten ----------
const LEG = ['Kopfleiste statt vier Kacheln', 'Codex als knappe Kachel', 'Sofort-Platz: hierher ziehen oder Knopf', 'Klartext statt Rohwörter', 'Was du tun musst'];

const variantA = (m) => {
	const seats = `<section>
		<h2>Plätze <span class="n">(${nRun + BLOCKED.n + 1})</span></h2>
		<div class="${m ? 'grid1' : 'grid2'}" style="margin-top:8px">
			${seatList(m)}
			${blockedTile()}${codexTile(pin(2))}
		</div>
	</section>`;
	const queue = `<section class="${m ? '' : 'qcol'}" ${m ? 'style="margin-top:24px"' : ''}>
		<h2>Warteschlange <span class="n">(${QUEUE.length})</span></h2>
		<p class="hint">Aufträge ohne Platz. ${m ? '„Sofort starten“' : 'Ziehen oder „Sofort starten“'} legt einen Auftrag auf den Sofort-Platz.</p>
		<div class="rel" style="margin-top:8px">${dropZone(pin(3), m)}</div>
		${queueGroups({ m })}
	</section>`;
	return `${pageHead()}${strip()}${countLine()}${jump(m)}<div class="${m ? '' : 'cols'}" ${m ? 'style="margin-top:16px"' : ''}>${seats}${queue}</div>`;
};

const seatRow = (s) => `<div class="row">
	<span class="nm">${esc(s.n)}${'' /* mobil: Zustand rechts */}</span>
	<div class="c"><div class="tt">${esc(s.tt)}</div><div class="pj"><span class="hash">#</span>${esc(s.pj)} · ${s.seit}${s.konto ? ` · ${s.konto}` : ''}</div></div>
	<div class="r">${seatState(s)}<span class="${s.z === 'arbeitet' ? '' : 'late'}">${s.frist.replace(/Frist überschritten seit (.*)/, 'Frist vor $1 abgelaufen')}</span></div>
</div>`;

const variantB = (m) => {
	const rows = `<section>
		<h2>Plätze <span class="n">(${nRun + BLOCKED.n + 1})</span></h2>
		<div class="rows rel" style="margin-top:8px">${pin(4)}
			${SEATS.map(seatRow).join('')}
			<div class="row mut"><span class="nm">${I('ban', 's')} ${BLOCKED.n} Plätze</span><div class="c"><div class="tt">Gesperrt: ${BLOCKED.why}</div><div class="pj">${BLOCKED.until}</div></div><div class="r"><span class="badge b-mut">Gesperrt</span></div></div>
			<div class="row mut rel">${pin(2)}<span class="nm">Codex</span><div class="c"><div class="tt">${CODEX.text}</div><div class="pj">${CODEX.until}</div></div><div class="r"><span class="badge b-mut">${I('lock', 's')}Gesperrt</span></div></div>
		</div>
	</section>`;
	const queue = `<section class="${m ? '' : 'qcol'}" ${m ? 'style="margin-top:24px"' : ''}>
		<h2>Warteschlange <span class="n">(${QUEUE.length})</span></h2>
		<div class="rel" style="margin-top:8px">${dropZone(pin(3), m)}</div>
		${queueGroups({ m })}
	</section>`;
	return `${pageHead()}${strip({ reset: false })}${countLine()}${jump(m)}<div class="${m ? '' : 'cols'}" ${m ? 'style="margin-top:16px"' : ''}>${rows}${queue}</div>`;
};

const variantC = (m) => {
	const by = (art) => QUEUE.filter((q) => q.art === art);
	const lane1 = `<div class="lane"><h2>${I('activity', 's')}Läuft <span class="n">(${nRun})</span></h2>
		${seatList(m)}${blockedTile()}${codexTile(pin(2))}</div>`;
	const lane2 = `<div class="lane"><h2>${I('hourglass', 's')}Wartet auf einen Platz <span class="n">(${nQueue})</span></h2>
		<div class="rel">${dropZone(pin(3), m)}</div>
		${by('folge').map((q, i) => qTile(q, { m, drag: !m && i === 0 })).join('')}
		${by('wartet').map((q) => qTile(q, { m, mk: pin(5) })).join('')}
		${by('rechenlauf').map((q) => qTile(q, { m })).join('')}</div>`;
	const lane3 = `<div class="lane"><h2>${I('check', 's')}Fertig, in Prüfung <span class="n">(${nCheck})</span></h2>
		<p class="hint" style="margin:0">Belegt keinen Platz. Das Brain prüft der Reihe nach.</p>${checkList(m, m ? 3 : 6)}</div>`;
	return `${pageHead()}${strip()}${countLine()}${jump(m)}<div class="board">${m ? lane1 + lane2 + lane3 : lane1 + lane2 + lane3}</div>`;
};

const VARIANTS = {
	a: { title: 'Variante A · Spalte rechts', fn: variantA, legend: LEG },
	b: { title: 'Variante B · Liste und Spalte rechts', fn: variantB, legend: ['Kopfleiste; „Nächster Reset“ fehlt hier, weil leer', ...LEG.slice(1)] },
	c: { title: 'Variante C · Drei Spalten nach Zustand', fn: variantC, legend: LEG }
};

// ---------- Zustände der Warteschlange (Variante A, Spalte rechts) ----------
const states = () => `<div class="states">
	<div class="st"><span class="lbl">Leer</span><h2>Warteschlange <span class="n">(0)</span></h2>${dropZone()}
		<div class="empty"><b>Nichts wartet.</b>Alle Aufträge haben einen Platz. Neue Aufträge ohne Platz erscheinen hier.</div></div>
	<div class="st"><span class="lbl">Laden</span><h2>Warteschlange</h2><p class="hint" role="status">Warteschlange wird geladen …</p><div class="skel"></div><div class="skel"></div><div class="skel"></div></div>
	<div class="st"><span class="lbl">Fehler</span><h2>Warteschlange <span class="n">(10)</span></h2>
		<div class="err" role="alert"><p><b>Sofort starten hat nicht geklappt.</b> Das Brain hat den Auftrag nicht angenommen, er steht weiter in der Warteschlange. Später erneut versuchen.</p><span class="btn">${I('refresh', 's')}Erneut versuchen</span></div>
		${qTile(QUEUE[0])}</div>
	<div class="st"><span class="lbl">Mitglied (z. B. Vaty)</span><h2>Warteschlange <span class="n">(10)</span></h2>
		<p class="hint">Starten kann nur Lino. Projekte, die du nicht lesen darfst, stehen als „Anderes Projekt“.</p>
		<div class="q"><span style="width:4px"></span><div class="b"><div class="meta"><span class="badge b-acc">Bereit</span><span><span class="hash">#</span>cluster-manager</span></div><span class="tt">Ungeprüfte Bereiche prüfen: SFTP-Kopie, Restore</span></div></div>
		<div class="q"><span style="width:4px"></span><div class="b"><div class="meta"><span class="badge b-warn">Wartet auf Lino</span></div><span class="tt muted" style="font-weight:500">Anderes Projekt</span><p class="why muted">Du darfst dieses Projekt nicht lesen.</p></div></div>
		<div class="q flat"><div class="b"><span class="tt">${nCheck} Aufträge fertig, in Prüfung</span></div></div></div>
</div>`;

// ---------- Aufnahme ----------
const browser = await chromium.launch();
const shots = [];
for (const [key, v] of Object.entries(VARIANTS)) {
	for (const width of [1280, 390]) {
		const m = width === 390;
		for (const theme of ['hell', 'dunkel']) {
			const where = `Plätze-Ansicht der PWA · ${m ? 'Handy 390 px' : 'Desktop 1280 px'} · ${theme} · Entwurf, nicht gebaut`;
			const body = caption(v.title, where, v.legend) + frame(m, v.fn(m));
			const name = `${key}-${width}-${theme}`;
			const file = resolve(html, `${name}.html`);
			writeFileSync(file, shell(theme, m, body));
			shots.push({ file, width, png: resolve(out, `${name}.png`) });
		}
	}
}
for (const theme of ['hell', 'dunkel']) {
	const body = caption('Zustände der Warteschlange (Variante A)', `Spalte rechts · Desktop · ${theme} · Hier prüfen: leer, Laden, Fehler und Sicht eines Team-Mitglieds`, []) + states();
	const file = resolve(html, `zustaende-a-1280-${theme}.html`);
	writeFileSync(file, shell(theme, false, body));
	shots.push({ file, width: 1280, png: resolve(out, `zustaende-a-1280-${theme}.png`) });
}
for (const s of shots) {
	const page = await browser.newPage({ viewport: { width: s.width, height: 800 }, deviceScaleFactor: s.width === 390 ? 2 : 1.5 });
	await page.goto(pathToFileURL(s.file).href, { waitUntil: 'load' });
	await page.evaluate(() => document.fonts.ready);
	const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
	if (overflow > 0) console.warn(`horizontal overflow ${overflow}px: ${s.file}`);
	await page.screenshot({ path: s.png, fullPage: true });
	await page.close();
	console.log(s.png);
}
await browser.close();
