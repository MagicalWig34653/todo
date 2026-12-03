// Gestaltungsvorschläge „Plätze-Ansicht mit Warteschlange rechts“ (Karte 15E7AF83, Auftrag f-266f6c13), Runde 4 nach Abnahme R3.
//   node design/plaetze-warteschlange/aufnahme.mjs
// Schreibt je Variante (a, b, c):
//   bilder/r4-<v>-<390|1280>-<hell|dunkel>.png            Seite mit gefüllter Warteschlange
//   bilder/r4-zustaende-<v>-<390|1280>-<hell|dunkel>.png  leer, Laden, Fehler, Erfolg (gestartet), Mitglied mit Kopf
//   bilder/r4-sofort-<v>-<390|1280>-<hell|dunkel>.png     ein Ablauf: 7C21D0E4 auf den freien Sofort-Platz ziehen, belegt, 9B04E7C5 auf belegt ziehen, danach
//   bilder/r4-kubus-a-<390|1280>-<hell|dunkel>.png        Kubus wartet, Sofort-Platz belegt: „Auf Nr. 2 setzen“, Kubus bleibt Nr. 1
// und daraus die Entscheidungsvorlage r4-plaetze-warteschlange-vorschlaege.pdf (Vergleich, Empfehlung, alle Bilder).
// Nur Gestaltung: nichts davon ist gebaut. Daten: Plätze-Meldung 3.12. ~20:40, gekürzt; Karten-IDs, Fristen, Prio und Modell als Beispiel.
// Playwright kommt aus PW_ROOT (Ordner mit node_modules), sonst aus web/ oder dem Hauptrepository.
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
mkdirSync(resolve(html, 'jpg'), { recursive: true });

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
	check: '<path d="M20 6 9 17l-5-5"/>',
	clip: '<rect width="8" height="4" x="8" y="2" rx="1" ry="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><path d="m9 14 2 2 4-4"/>',
	ask: '<path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z"/><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"/><path d="M12 17h.01"/>',
	zap: '<path d="M4 14a1 1 0 0 1-.78-1.63l9.9-10.2a.5.5 0 0 1 .86.46l-1.92 6.02A1 1 0 0 0 13 10h7a1 1 0 0 1 .78 1.63l-9.9 10.2a.5.5 0 0 1-.86-.46l1.92-6.02A1 1 0 0 0 11 14z"/>',
	ban: '<circle cx="12" cy="12" r="10"/><path d="m4.9 4.9 14.2 14.2"/>',
	chev: '<path d="m6 9 6 6 6-6"/>',
	chevr: '<path d="m9 18 6-6-6-6"/>',
	chevu: '<path d="m18 15-6-6-6 6"/>',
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
	lock: '<rect width="18" height="11" x="3" y="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
	star: '<path d="M11.525 2.295a.53.53 0 0 1 .95 0l2.31 4.679a2.123 2.123 0 0 0 1.595 1.16l5.166.756a.53.53 0 0 1 .294.904l-3.736 3.638a2.123 2.123 0 0 0-.611 1.878l.882 5.14a.53.53 0 0 1-.771.56l-4.618-2.428a2.122 2.122 0 0 0-1.973 0L6.396 21.01a.53.53 0 0 1-.77-.56l.881-5.139a2.122 2.122 0 0 0-.611-1.879L2.16 9.795a.53.53 0 0 1 .294-.906l5.165-.755a2.122 2.122 0 0 0 1.597-1.16z"/>',
	cpu: '<rect width="16" height="16" x="4" y="4" rx="2"/><rect width="6" height="6" x="9" y="9" rx="1"/><path d="M15 2v2M15 20v2M2 15h2M2 9h2M20 15h2M20 9h2M9 2v2M9 20v2"/>',
	ext: '<path d="M15 3h6v6"/><path d="M10 14 21 3"/><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>',
	eye: '<path d="M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0"/><circle cx="12" cy="12" r="3"/>'
};
const I = (n, c = '') => `<svg class="i ${c}" viewBox="0 0 24 24" aria-hidden="true">${P[n]}</svg>`;
const pin = (n) => `<span class="mk pin" aria-hidden="true">${n}</span>`;
const pinR = (n) => `<span class="mk pin" style="left:auto;right:-9px" aria-hidden="true">${n}</span>`;
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');

// ---------- Daten ----------
// Prio: 1 = Kubus (Kundenprojekt, höchster Vorrang laut BRIEFING 1.12.), 2 = Vorrang-Projekt (thermoctl), 3 = übrige.
const SEATS = [
	{ n: 'Platz 1', pj: 'thermoctl-fleet', id: '8EDA97AA', tt: 'Gateway-Snapshots im Fleet-Dashboard anzeigen', z: 'still', seit: 'seit 9 Std.', frist: 'Frist überschritten seit 6 Std.', mo: 'Opus 5.5', prio: 2, still: 'Still seit 2 Std.' },
	{ n: 'Platz 2', pj: 'Todolino', id: 'E3A96243', tt: 'Zuständigkeit Teil 2: Erwähnung in Kommentaren', z: 'spaet', seit: 'seit 3 Std.', frist: 'Frist überschritten seit 20 Min.', mo: 'Sonnet 5.5', prio: 3 },
	{ n: 'Platz 3', pj: 'Todolino', id: 'C10D41E1', tt: 'Konzept Berechtigungen und Sichtbarkeit', z: 'arbeitet', seit: 'seit 43 Min.', frist: 'Frist 21:00', mo: 'Opus 5.5', prio: 3 },
	{ n: 'Platz 4', pj: 'lab-hub', id: '75FEBEE1', tt: 'Rechnungen als E-Rechnung exportieren', z: 'arbeitet', seit: 'seit 1 Std.', frist: 'Frist 22:10', mo: 'Sonnet 5.5', prio: 3 },
	{ n: 'Platz 5', pj: 'Todolino Apple', id: '4B7E21C9', tt: 'Sprach-Worker auf dem Mac (T1-4)', z: 'arbeitet', seit: 'seit 2 Std.', frist: 'Frist 22:15', mo: 'Sonnet 5.5', prio: 3 },
	{ n: 'Platz 6', pj: 'Kubus Website', id: '2D5C8F31', tt: 'Kontaktformular: Pflichtfelder und Fehlermeldungen', z: 'arbeitet', seit: 'seit 25 Min.', frist: 'Frist 23:05', mo: 'Sonnet 5.5', prio: 1 },
	{ n: 'Platz 7', pj: 'Formular-Backend', id: '6A0E3D7F', tt: 'Schlüssel nach dem Umstieg rotieren', z: 'arbeitet', seit: 'seit 50 Min.', frist: 'Frist 22:40', mo: 'Sonnet 5.5', prio: 3 },
	{ n: 'Platz 8', pj: 'CarbStock', id: '91F4C0A2', tt: 'Einkaufsliste: gleiche Zutaten zusammenfassen', z: 'arbeitet', seit: 'seit 1 Std.', frist: 'Frist 22:30', mo: 'Sonnet 5.5', prio: 3 },
	{ n: 'Zusatzplatz', pj: 'Orchestrator', id: 'DA08FF39', tt: 'Plätze-Ansicht: Warteschlange getrennt melden', z: 'arbeitet', seit: 'seit 35 Min.', frist: 'Frist 22:20', mo: 'Sonnet 5.5', prio: 3, konto: 'Konto #1' }
];
const BLOCKED = { n: 2, why: 'Zeitfenster ausgelastet (5 Std.)', until: 'wieder frei ab 22:59' };
// Codex nach runtime/status.json 3.12. 21:20: verbraucht 58 %, erlaubt_bis_jetzt 6,2 % (Anteil der vergangenen Woche), Reset 10.12. 10:59.
const CODEX = { used: 58, plan: 6, until: 'Do 10.12., 10:59' };
const NEXT_RESET = '22:59 (in 2 Std.)';
// In Vergabe-Reihenfolge des Brain: erst Prio, bei gleicher Prio wer länger wartet.
const QUEUE = [
	{ rang: 1, pj: 'Kubus Website', id: '7C21D0E4', tt: 'Impressum: neue Adresse und Öffnungszeiten', prio: 1, frist: 'heute 22:30', mo: 'Sonnet 5.5', seit: 'wartet seit 15 Min.', fid: 'f-71c2a0d4', start: true, when: 'Als Nächstes' },
	{ rang: 2, pj: 'thermoctl', id: '3F9A61B2', tt: 'Zigbee-Netzkarte mit Empfangsstärken', prio: 2, frist: 'Fr 5.12., 12:00', mo: 'Opus 5.5', seit: 'wartet seit 1 Std.', fid: 'f-ce00af9c', start: true, when: 'Danach' },
	{ rang: 3, pj: 'cluster-manager', id: '9B04E7C5', tt: 'Ungeprüfte Bereiche prüfen: SFTP-Kopie, Restore', prio: 3, frist: 'keine', mo: 'Sonnet 5.5', seit: 'wartet seit 40 Min.', fid: 'f-5c98cc22', start: true, when: 'Danach' }
];
// Nur im Kubus-Fall (r4-kubus-a): ein weiterer wartender Auftrag, den Lino vorziehen will.
const EXTRA = { pj: 'lab-hub', id: 'E57A0C13', tt: 'Mahnlauf: Zahlungserinnerung per E-Mail', prio: 3, frist: 'Mo 8.12., 9:00', mo: 'Sonnet 5.5', seit: 'wartet seit 5 Min.', fid: 'f-0b3e7d21', start: true };
// Hängt fest: nicht in der Vergabe, bis der Grund weg ist.
const STUCK = [
	{ art: 'wartet', pj: 'Todolino', id: '5D2E8A10', tt: 'Brain-Vollmacht: Verbindungen verwalten', prio: 3, frist: 'Do 4.12., 12:00', mo: 'Sonnet 5.5', why: 'Deine Antwort auf eine Rückfrage fehlt.', seit: 'seit 2 Std.', fid: 'f-97ce0d65', open: 'Frage öffnen', badge: ['b-warn', 'Wartet auf dich'], ic: 'ask' },
	{ art: 'rechenlauf', pj: 'Todolino', id: 'C4A7B912', tt: 'update.sh zeigt vor dem Update, was neu ist', prio: 3, frist: 'Do 4.12., 18:00', mo: 'Sonnet 5.5', why: 'Wartet auf den Testlauf auf GitHub.', seit: 'seit 12 Min.', fid: 'f-b9ec0d6d', badge: ['b-mut', 'Test läuft'], ic: 'flask' }
];
const CHECKS = [
	{ pj: 'Formular-Backend', id: '0E6B19D3', tt: 'Krypto-Bibliothek verkleinern', seit: 'vor 3 Std.' },
	{ pj: 'Todolino', id: 'A8C3F051', tt: 'Seitenleiste: offene Reviews und Fragen kennzeichnen', seit: 'vor 48 Min.' },
	{ pj: 'Todolino', id: 'F29D6E04', tt: 'Plätze-Ansicht: Karten-ID ohne Projekt anklickbar', seit: 'vor 52 Min.' },
	{ pj: 'db-manager', id: '–', tt: 'Auftrag ohne Karte', seit: 'vor 48 Min.' },
	{ pj: 'Orchestrator', id: 'B6CF674C', tt: 'Nachweise für Abnahmen', seit: 'vor 45 Min.' },
	{ pj: 'Orchestrator', id: '8A043320', tt: 'Platz-Prüfer: tote Plätze erkennen', seit: 'vor 1 Std.' }
];
const nRun = SEATS.length;
// Grund in Klartext aus der Nummer: welcher frei werdende Platz es wird.
const NTH = ['', 'nächsten', 'zweiten', 'dritten', 'vierten'];
const whyOf = (q) => (q.note ? q.note : !q.rang ? q.why : q.manual ? (q.rang === 1 ? 'Von dir auf Nr. 1 gesetzt: bekommt den nächsten freien Platz.' : `Von dir vorgezogen, direkt hinter Kubus: bekommt den ${NTH[q.rang]} Platz, der frei wird.`) : q.rang === 1 ? `${q.prio === 1 ? 'Kubus geht vor: bekommt' : 'Bekommt'} den nächsten freien Platz.` : `Bekommt den ${NTH[q.rang]} Platz, der frei wird (nach Nr. ${q.rang - 1}).`);
const nPl = nRun + BLOCKED.n + 1; // 9 belegt + 2 gesperrt + Codex
const qCount = (w = QUEUE.length, st = STUCK.length) => `(${w} warten${st ? ` · ${st} hängen fest` : ''})`;
const stuckLine = () => `<a class="more">${I('chev', 's')}Hängt fest, nicht in der Reihenfolge (${STUCK.length}) anzeigen</a>`;
const ORDER = '<b>So vergibt das Brain:</b> zuerst nach Prio (Kubus vor allem anderen), bei gleicher Prio, wer länger wartet. Nr. 1 bekommt den nächsten freien Platz.';

// ---------- Gemeinsame Bausteine ----------
const prioBadge = (p) => (p === 1 ? `<span class="badge prio1">${I('star', 's')}Prio 1 · Kubus</span>` : p === 2 ? `<span class="badge b-out">Prio 2</span>` : `<span class="badge b-mut">Prio 3</span>`);
const model = (m) => `<span class="chip">${I('cpu', 's')}${m}</span>`;
const frist = (f, late = false) => (late ? `<span class="late">${I('alert', 's')}${f}</span>` : `<span class="fact">${I('cal', 's')}${f === 'keine' ? 'ohne Frist' : `Frist ${f}`}</span>`);
const cid = (id, big = true) => (id === '–' ? '<span class="muted">ohne Karte</span>' : `<a class="cid" ${big ? '' : 'style="font-size:13px"'} href="#">${id}</a>`);

const sidebar = () => `<aside class="side">
	<div class="brand">Todolino <span class="muted" style="display:flex;gap:10px">${I('bell')}</span></div>
	<div class="create">${I('plus')}Aufgabe erstellen</div>
	${[['spark', 'Für dich', 46], ['search', 'Suche'], ['gauge', 'Überblick', 46], ['radio', 'Jetzt'], ['chair', 'Plätze', '', 'on'], ['chart', 'Kosteneffizienz'], ['inbox', 'Eingang', 509], ['cal', 'Heute', 1], ['users', 'Teams']]
		.map(([ic, t, n, on]) => `<div class="nav ${on ?? ''}">${I(ic)}${t}${n ? `<span class="n">${n}</span>` : ''}</div>`).join('')}
</aside>`;

const pageHead = () => `<div class="ph">
	<div><h1>Plätze</h1><p class="sub">Was gerade läuft und was als Nächstes kommt.</p></div>
	<span class="live" role="status"><span class="badge b-ok">${I('radio', 's')}Live</span>Letzte Meldung vor 2 Min.</span>
</div>`;

const strip = ({ reset = true } = {}) => `<div class="strip">
	<span class="it"><span class="lb">Kontingent</span><span class="badge b-ok">Grün</span></span>
	<span class="it"><span class="lb">Frei für das Brain</span><span class="v">8,77 Konten</span></span>
	${reset ? `<span class="it"><span class="lb">Nächster Reset</span><span class="v">${NEXT_RESET}</span></span>` : ''}
</div>`;

const countLine = () => `<p class="count">${nPl} Plätze: ${nRun} belegt · 0 frei · ${BLOCKED.n} gesperrt · Codex pausiert <span class="muted">· ${QUEUE.length} warten auf einen Platz · ${STUCK.length} hängen fest · ${CHECKS.length} fertig, in Prüfung</span></p>`;

const seatState = (s) =>
	s.z === 'still' ? `<span class="badge b-warn">${I('pause', 's')}${s.still}</span>` : s.z === 'spaet' ? `<span class="badge b-bad">${I('alert', 's')}Überfällig</span>` : `<span class="badge b-ok">${I('activity', 's')}Arbeitet</span>`;

// Platz-Kachel: Karten-ID als Link bleibt (Lino), Titel darunter klein.
const seatTile = (s) => `<div class="tile ${s.prio === 1 ? 'kubus' : s.z === 'still' ? 'still' : s.z === 'spaet' ? 'late-t' : ''}">
	<div class="top"><span class="pr">${esc(s.n)} · <span class="nowrap"><span class="hash">#</span>${esc(s.pj)}</span></span>${seatState(s)}</div>
	<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">${cid(s.id)}${s.prio === 1 ? prioBadge(1) : ''}</div>
	<span class="ttl">${esc(s.tt)}</span>
	<div class="facts" style="margin-top:3px"><span>${s.seit}</span>${s.z === 'arbeitet' ? frist(s.frist.replace('Frist ', '')) : `<span class="late">${I('alert', 's')}${s.frist}</span>`}${model(s.mo)}${s.konto ? `<span class="badge b-mut">${s.konto}</span>` : ''}</div>
</div>`;

const blockedTile = () => `<div class="tile soft blk"><div class="top"><span class="pr" style="color:var(--foreground);font-weight:600;font-size:14px">${I('ban', 's')}${BLOCKED.n} Plätze gesperrt</span><span class="badge b-mut">Gesperrt</span></div><p class="muted" style="font-size:13px">${BLOCKED.why}, ${BLOCKED.until}.</p></div>`;

// Codex eindeutig: was verbraucht ist, wie viel nach Plan dran wäre, was daraus folgt.
const codexBody = () => `<p style="font-size:13px"><b>Pausiert bis ${CODEX.until}:</b> diese Woche ${CODEX.used} % verbraucht, nach Plan wären es erst ${CODEX.plan} %.</p>
	<div class="bar" aria-hidden="true"><span class="fill" style="width:${CODEX.used}%"></span><span class="plan" style="left:${CODEX.plan}%"></span></div>
	<div class="barlbl"><span>Strich = Plan bis jetzt</span><span>${CODEX.used} % verbraucht</span></div>`;
const codexTile = (mk = '') => `<div class="tile soft">${mk}<div class="top"><span class="pr" style="color:var(--foreground);font-weight:600;font-size:14px">Codex-Platz</span><span class="badge b-mut">${I('lock', 's')}Pausiert</span></div>${codexBody()}</div>`;

const caption = (title, where, check, items) => `<div class="cap"><b>${title}</b> · ${where}<span class="chk">Hier prüfen: ${check}</span>${items.length ? `<ol>${items.map((t, i) => `<li><span class="mk">${i + 1}</span>${t}</li>`).join('')}</ol>` : ''}</div>`;
const shell = (theme, m, body) => `<!doctype html><html lang="de" class="${theme === 'dunkel' ? 'dark' : ''}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Plätze-Warteschlange</title><link rel="stylesheet" href="../mockup.css"></head><body class="${m ? 'm' : ''}">${body}</body></html>`;
const frame = (m, content) => (m ? `<div class="topbar">${I('menu')}<span>Plätze</span><span class="sp"></span>${I('bell')}</div><main class="main">${content}</main>` : `<div class="app">${sidebar()}<main class="main">${content}</main></div>`);

const okSeats = SEATS.filter((s) => s.z === 'arbeitet' && s.prio !== 1);
const foldTile = () => `<div class="tile soft"><div class="top"><span class="pr" style="color:var(--foreground);font-weight:600;font-size:14px">${I('activity', 's')}${okSeats.length} weitere Plätze arbeiten normal</span><span class="more" style="padding:0">${I('chev', 's')}Aufklappen</span></div><p class="muted" style="font-size:13px">${okSeats.map((s) => s.id).join(', ')}</p></div>`;
// Handy: Auffälliges und Kubus zuerst, normal arbeitende Plätze in einer Zeile.
const seatsFor = (m) => (m ? SEATS.filter((s) => s.z !== 'arbeitet' || s.prio === 1) : SEATS);

// ========== Variante A · Rangliste, Sofort-Platz-Kasten oben, Knopf in jeder Kachel ==========
const A = {};
// hot = ID der Kachel, die gerade über dem Kasten gezogen wird. Belegt: Knopf und Ziehen setzen auf Nr. 1 (startet am nächsten freien Platz).
A.drop = ({ m = false, busy = false, hot = '', mk = '', run = QUEUE[0], top = 1 } = {}) => {
	const head = (t, badge) => `<div class="h"><span style="display:inline-flex;gap:6px;align-items:center">${I(t.ic)}${t.tx}</span>${badge}</div>`;
	// Belegt: das Ziel heißt, was Loslassen tut (N5). top > 1, wenn Kubus wartet: Kubus bleibt vorn.
	const kub = top > 1 ? ` Kubus ${QUEUE[0].id} bleibt Nr. 1.` : '';
	if (busy) return `<div class="drop busy ${hot ? 'hot' : ''}">${mk}${head(hot ? { ic: 'chevu', tx: `Ablegen: auf Nr. ${top} setzen` } : { ic: 'zap', tx: 'Sofort-Platz belegt' }, `<span class="badge b-ok">${I('activity', 's')}Arbeitet</span>`)}
		<div style="display:flex;gap:8px;align-items:center">${cid(run.id)}${run.prio === 1 ? prioBadge(1) : `<span class="muted" style="font-size:12.5px"><span class="hash">#</span>${esc(run.pj)}</span>`}</div><span class="ttl">${esc(run.tt)}</span><div class="facts"><span>seit gerade eben</span>${frist(run.frist)}${model(run.mo)}</div>
		${hot ? `<p class="dropmsg"><b>Loslassen: ${hot} wird Nr. ${top}</b>${top > 1 ? `, direkt hinter dem Kubus-Auftrag ${QUEUE[0].id},` : ''} und bekommt ${top > 1 ? `den ${NTH[top]} Platz, der frei wird` : 'den nächsten freien Platz'}. ${run.id} läuft weiter.${kub}</p>` : `<p class="dropmsg">Belegt, bis ${run.id} fertig ist. ${m ? `„Auf Nr. ${top} setzen“` : `Hierher ziehen oder „Auf Nr. ${top} setzen“`} bringt einen Auftrag ${top > 1 ? 'direkt hinter Kubus' : 'an die Spitze der Reihenfolge'}.${kub}</p>`}</div>`;
	if (hot) return `<div class="drop hot">${mk}${head({ ic: 'zap', tx: 'Sofort-Platz' }, '<span class="badge b-ok">Frei</span>')}<p><b>Loslassen: ${hot} startet jetzt</b> auf dem Sofort-Platz, ohne zu warten.</p></div>`;
	return `<div class="drop">${mk}${head({ ic: 'zap', tx: 'Sofort-Platz' }, '<span class="badge b-ok">Frei</span>')}
		<p>${m ? 'Bei einem Auftrag „Sofort starten“ tippen.' : 'Kachel hierher ziehen oder „Sofort starten“ klicken.'} Er startet dann gleich, auch wenn alle Plätze belegt sind.</p></div>`;
};
// Kopie der gezogenen Kachel (Zieh-Zustand).
const dragCopy = (q) => `<div class="dragcopy" aria-hidden="true"><span>${cid(q.id, false)} <span class="muted" style="font-size:12px"><span class="hash">#</span>${esc(q.pj)}</span></span><span class="ttl">${esc(q.tt)}</span></div>`;
A.tile = (q, { m = false, member = false, mkRank = '', mkTile = '', mkBtn = '', ghost = false, anon = false, busy = false, top = 1 } = {}) => {
	if (anon) return `<div class="qa"><span class="rank">${q.rang}</span><div class="b"><span class="muted" style="font-weight:600">Anderes Projekt</span><span class="ttl">Du darfst dieses Projekt nicht lesen.</span></div></div>`;
	const stuck = !q.rang;
	return `<div class="qa ${q.prio === 1 ? 'kubus' : ''} ${ghost ? 'ghost' : ''}">${mkTile}
	<span class="rank rel ${stuck ? 'off' : ''}">${mkRank}${stuck ? I(q.ic, 's') : q.rang}</span>
	<div class="b">
		<div class="l1"><span style="display:inline-flex;gap:8px;align-items:center;flex-wrap:wrap">${cid(q.id)}<span class="muted" style="font-size:12.5px"><span class="hash">#</span>${esc(q.pj)}</span></span>${q.start && !m && !member ? `<span class="grip" title="Zum Sofort-Platz ziehen">${I('grip')}</span>` : ''}</div>
		<span class="ttl">${esc(q.tt)}</span>
		<div class="facts">${frist(q.frist)}${prioBadge(q.prio)}${member ? '' : model(q.mo)}</div>
		${stuck ? `<div><span class="badge ${q.badge[0]}">${q.badge[1]}</span></div>` : ''}
		${member ? '' : `<p class="why">${esc(whyOf(q))}</p>`}
		${member ? '' : q.start && busy ? (q.rang <= top ? '' : `<div class="act"><span class="btn" role="button">${I('chevu', 's')}Auf Nr. ${top} setzen</span></div>`) : q.start ? `<div class="act rel">${mkBtn}<span class="btn acc" role="button">${I('play', 's')}Sofort starten</span></div>` : q.open ? `<div class="act"><span class="btn" role="button">${I('ask', 's')}${q.open}</span></div>` : ''}
	</div>
</div>`;
};
A.checks = (n = 3) => `<h3 class="g">${I('clip', 's')}Fertig, Prüfung durch das Brain <span>(${CHECKS.length})</span></h3>
	${CHECKS.slice(0, n).map((c) => `<div class="flat"><span>${cid(c.id, false)} <span class="muted">· <span class="hash">#</span>${esc(c.pj)} · fertig ${c.seit}</span></span><span class="ttl">${esc(c.tt)}</span></div>`).join('')}
	<a class="more">${I('chev', 's')}${CHECKS.length - n} weitere anzeigen</a>`;
A.queue = (m, pins = true) => `<h2>Warteschlange <span class="n">${qCount()}</span></h2>
	<div class="rel" style="margin-top:4px">${A.drop({ m, mk: pins ? pin(2) : '' })}</div>
	<h3 class="g">${I('hourglass', 's')}Reihenfolge der Vergabe <span>(${QUEUE.length})</span></h3>
	<p class="order rel">${pins ? pin(4) : ''}${ORDER}</p>
	${QUEUE.map((q, i) => A.tile(q, { m, mkTile: pins && i === 0 ? pin(3) : '', mkBtn: pins && i === 1 ? pin(5) : '' })).join('')}
	<h3 class="g">${I('pause', 's')}Hängt fest, nicht in der Reihenfolge <span>(${STUCK.length})</span></h3>
	${STUCK.map((q) => A.tile(q, { m })).join('')}
	${A.checks()}`;
A.page = (m) => {
	const seats = `<section><h2>Plätze <span class="n">(${nPl})</span></h2>
		<div class="${m ? 'grid1' : 'grid2'}" style="margin-top:8px">${seatsFor(m).map(seatTile).join('')}${m ? foldTile() : ''}${blockedTile()}${codexTile(pin(1))}</div></section>`;
	const queue = `<section class="${m ? '' : 'qcol'}" id="ws" ${m ? 'style="margin-top:24px;display:flex;flex-direction:column;gap:8px"' : ''}>${A.queue(m)}</section>`;
	return `${pageHead()}${strip()}${countLine()}${m ? `<a class="more">${I('chev', 's')}Zur Warteschlange ${qCount()}</a>` : ''}<div class="${m ? '' : 'cols'}" ${m ? 'style="margin-top:12px"' : ''}>${seats}${queue}</div>`;
};
A.states = (m) => {
	const two = QUEUE.slice(1).map((q, i) => ({ ...q, rang: i + 1 }));
	return [
		['Leer', `<h2>Warteschlange <span class="n">(0)</span></h2>${A.drop({ m })}<div class="empty"><b>Nichts wartet.</b>Alle Aufträge haben einen Platz. Neue Aufträge ohne Platz erscheinen hier in der Reihenfolge, in der das Brain sie vergibt.</div>`],
		['Laden', `<h2>Warteschlange</h2><p class="hint" role="status">Warteschlange wird geladen …</p><div class="skel"></div><div class="skel"></div><div class="skel"></div>`],
		['Fehler beim Sofort-Start', `<h2>Warteschlange <span class="n">${qCount()}</span></h2>${A.drop({ m })}
			<div class="err" role="alert"><p><b>Sofort starten hat nicht geklappt.</b> Der Mac-Runner antwortet gerade nicht. 7C21D0E4 bleibt Nr. 1.</p><span class="btn">${I('refresh', 's')}Erneut versuchen</span></div>${A.tile(QUEUE[0], { m })}`],
		['Erfolg: gestartet', `<h2>Warteschlange <span class="n">${qCount(QUEUE.length - 1)}</span></h2>${START_MSG()}${A.drop({ m, busy: true })}
			<h3 class="g">${I('hourglass', 's')}Reihenfolge der Vergabe <span>(2)</span></h3>${two.map((q) => A.tile(q, { m, busy: true })).join('')}${stuckLine()}`],
		['Mitglied (z. B. Vaty), mit Kopf', memberHead(m) + `<h2 style="margin-top:12px">Warteschlange <span class="n">${qCount()}</span></h2><p class="hint">Starten und Ziehen kann nur Lino.</p>
			${A.tile(QUEUE[0], { m, member: true, anon: true })}${A.tile(QUEUE[1], { m, member: true })}${A.tile(QUEUE[2], { m, member: true })}
			<div class="flat"><span>${STUCK.length} hängen fest · ${CHECKS.length} fertig, in Prüfung</span></div>`, true]
	];
};

// Sofort-Platz frei und belegt, ein durchgehender Ablauf (N3): 7C21D0E4 wird auf den freien Sofort-Platz gezogen und arbeitet dort;
// danach wird 9B04E7C5 auf den belegten Sofort-Platz gezogen und ist Nr. 1. Handy ohne Ziehen: dieselben Schritte über den Knopf.
const TWO = QUEUE.slice(1).map((q, i) => ({ ...q, rang: i + 1, when: i === 0 ? 'Als Nächstes' : 'Danach' }));
const MOVED = [{ ...QUEUE[2], rang: 1, manual: true, when: 'Als Nächstes' }, { ...QUEUE[1], rang: 2, when: 'Danach' }];
const okMsg = (b, t) => `<div class="ok" role="status">${I('check')}<span><b>${b}</b> ${t}</span></div>`;
const START_MSG = () => okMsg('7C21D0E4 läuft jetzt auf dem Sofort-Platz.', 'Die übrigen rücken auf.');
const MOVED_MSG = () => okMsg('9B04E7C5 ist jetzt Nr. 1.', 'Er bekommt den nächsten freien Platz. 7C21D0E4 läuft weiter.');
const QH = (w, t = 'Warteschlange') => `<h2>${t} <span class="n">${qCount(w)}</span></h2>`;
// Beschriftung der Teilbilder: Desktop 4 Schritte mit Ziehen, Handy 2 Schritte mit Knopf.
const SO = (m) => m
	? ['', '1 · Nach „Sofort starten“ bei 7C21D0E4: er arbeitet, der Knopf heißt jetzt „Auf Nr. 1 setzen“', '', '2 · Danach, „Auf Nr. 1 setzen“ bei 9B04E7C5: er ist Nr. 1, 7C21D0E4 läuft weiter']
	: ['1 · 7C21D0E4 auf den freien Sofort-Platz ziehen', '2 · Losgelassen: 7C21D0E4 arbeitet, der Knopf heißt jetzt „Auf Nr. 1 setzen“', '3 · Danach 9B04E7C5 auf den belegten Sofort-Platz ziehen', '4 · Losgelassen: 9B04E7C5 ist Nr. 1, 7C21D0E4 läuft weiter'];
const steps = (m, cells) => cells.map((c, i) => [SO(m)[i], c]).filter(([l, c]) => l && c);
A.sofort = (m) => steps(m, [
	m ? '' : `${QH(3)}<div class="rel">${A.drop({ hot: '7C21D0E4' })}${dragCopy(QUEUE[0])}</div>${A.tile(QUEUE[0], { ghost: true })}${A.tile(QUEUE[1])}${A.tile(QUEUE[2])}`,
	`${QH(2)}${START_MSG()}${A.drop({ m, busy: true })}${TWO.map((q) => A.tile(q, { m, busy: true })).join('')}${stuckLine()}`,
	m ? '' : `${QH(2)}<div class="rel">${A.drop({ busy: true, hot: '9B04E7C5' })}${dragCopy(QUEUE[2])}</div>${A.tile(TWO[0], { busy: true })}${A.tile(TWO[1], { busy: true, ghost: true })}${stuckLine()}`,
	`${QH(2)}${MOVED_MSG()}${A.drop({ m, busy: true })}${MOVED.map((q) => A.tile(q, { m, busy: true })).join('')}${stuckLine()}`
]);
// Kubus wartet, der Sofort-Platz ist belegt (N4): Vorschlag „Kubus bleibt vorn“. Der Knopf setzt direkt hinter Kubus und heißt deshalb „Auf Nr. 2 setzen“.
const KRUN = QUEUE[1]; // Lino hat 3F9A61B2 vorher selbst auf den Sofort-Platz gelegt
const KQ = [
	{ ...QUEUE[0], rang: 1, when: 'Als Nächstes', note: 'Kubus geht vor: bekommt den nächsten freien Platz. Bleibt Nr. 1, auch wenn du einen anderen Auftrag vorziehst.' },
	{ ...QUEUE[2], rang: 2, when: 'Danach' },
	{ ...EXTRA, rang: 3, when: 'Danach' }
];
const KMOVED = [KQ[0], { ...EXTRA, rang: 2, manual: true, when: 'Danach' }, { ...QUEUE[2], rang: 3, when: 'Danach' }];
const KH = () => `<h2>Warteschlange <span class="n">${qCount(3)}</span></h2>`;
A.kubus = (m) => [
	[`1 · Kubus 7C21D0E4 wartet als Nr. 1, Sofort-Platz belegt: der Knopf heißt „Auf Nr. 2 setzen“`, `${KH()}${A.drop({ m, busy: true, run: KRUN, top: 2 })}${KQ.map((q) => A.tile(q, { m, busy: true, top: 2 })).join('')}${stuckLine()}`],
	...(m ? [] : [[`2 · E57A0C13 auf den belegten Sofort-Platz ziehen`, `${KH()}<div class="rel">${A.drop({ busy: true, run: KRUN, top: 2, hot: 'E57A0C13' })}${dragCopy(EXTRA)}</div>${KQ.map((q, i) => A.tile(q, { busy: true, top: 2, ghost: i === 2 })).join('')}${stuckLine()}`]]),
	[`${m ? '2 · Danach, „Auf Nr. 2 setzen“ bei E57A0C13' : '3 · Losgelassen'}: E57A0C13 ist Nr. 2, Kubus bleibt Nr. 1`, `${KH()}${okMsg('E57A0C13 ist jetzt Nr. 2.', 'Kubus 7C21D0E4 bleibt Nr. 1 und bekommt den nächsten freien Platz, E57A0C13 den zweiten.')}${A.drop({ m, busy: true, run: KRUN, top: 2 })}${KMOVED.map((q) => A.tile(q, { m, busy: true, top: 2 })).join('')}${stuckLine()}`]
];

// ========== Variante B · Tabelle, Sofort-Platz als Zeile bei den Plätzen, Knopf „Start“ am Zeilenende ==========
const B = {};
B.seatRow = (s) => `<div class="row ${s.prio === 1 ? 'kubus' : ''}">
	<span class="nm">${esc(s.n)}</span>
	<div class="c"><span style="display:flex;gap:6px;align-items:center;flex-wrap:wrap">${cid(s.id, false)}<span class="muted" style="font-size:12.5px"><span class="hash">#</span>${esc(s.pj)}</span>${s.prio === 1 ? prioBadge(1) : ''}</span><span class="ttl">${esc(s.tt)}</span></div>
	<div class="r">${seatState(s)}<span class="${s.z === 'arbeitet' ? '' : 'late'}">${s.frist.replace(/Frist überschritten seit (.*)/, 'Frist vor $1 abgelaufen')}</span></div>
</div>`;
B.dropRow = ({ busy = false, hot = '', mk = '', m = false } = {}) => busy
	? `<div class="row busyrow ${hot ? 'hot' : ''}">${mk}<span class="nm">${hot ? `${I('chevu', 's')}Ablegen: auf Nr. 1` : `${I('zap', 's')}Sofort-Platz belegt`}</span><div class="c"><span style="display:flex;gap:6px;align-items:center">${cid('7C21D0E4', false)}${prioBadge(1)}</span><span class="ttl">läuft seit gerade eben · Sonnet 5.5</span>
		<span class="dropmsg">${hot ? `<b>Loslassen: ${hot} wird Nr. 1</b> und bekommt den nächsten freien Platz.` : 'Belegt, bis 7C21D0E4 fertig ist. Zeile hierher ziehen oder „Nr. 1“ klicken setzt einen Auftrag an die Spitze.'}</span></div><div class="r"><span class="badge b-ok">${I('activity', 's')}Arbeitet</span></div></div>`
	: `<div class="row droprow ${hot ? 'hot' : ''}">${mk}<span class="nm">${I('zap', 's')}Sofort-Platz</span><div class="c"><b style="font-size:13px">Frei</b><span class="ttl" style="white-space:normal;color:var(--foreground)">${hot ? `<b>Loslassen: ${hot} startet jetzt</b> hier, ohne zu warten.` : m ? '„Start“ in der Warteschlange startet einen Auftrag hier.' : 'Zeile aus der Warteschlange hierher ziehen oder „Start“ klicken. Startet sofort, auch wenn alle Plätze belegt sind.'}</span></div><div class="r"></div></div>`;
B.head = (member = false, mk = '') => `<div class="tr th"><span class="rel">${mk}#</span><span>Karte</span><span>Frist</span><span>${member ? 'Prio' : 'Prio · Modell'}</span><span>${member ? '' : 'Start'}</span></div>`;
B.row = (q, { m = false, member = false, anon = false, mkNo = '', mkRow = '', mkBtn = '', err = false, busy = false } = {}) => {
	if (anon) return `<div class="tr"><span class="no">${q.rang}</span><div class="k"><span class="muted" style="font-weight:600">Anderes Projekt</span><span class="ttl">Du darfst dieses Projekt nicht lesen.</span></div><span></span><span></span><span></span></div>`;
	const stuck = !q.rang;
	// Knopf mit kurzem Wort (Handy hat keinen Spaltenkopf): „Start“, bei belegtem Sofort-Platz „Nr. 1“ (setzt an die Spitze).
	const go = q.start && !member && busy ? (q.rang === 1 ? '<span class="go muted" style="font-size:12px">ist Nr. 1</span>' : `<span class="btn go" role="button" aria-label="${q.id} auf Nr. 1 setzen" title="Auf Nr. 1 setzen">${I('chevu', 's')}Nr. 1</span>`)
		: q.start && !member ? `<span class="btn go gostart rel" role="button" aria-label="${q.id} sofort starten" title="Sofort starten">${mkBtn}${I('play', 's')}Start</span>` : q.open && !member ? `<span class="btn go" role="button" aria-label="Frage öffnen" title="Frage öffnen" style="background:var(--warning-soft);color:var(--warning);border-color:transparent">${I('ask', 's')}Frage</span>` : '<span></span>';
	const k = `<div class="k rel">${mkRow}<span class="l1">${cid(q.id, false)}<span class="muted" style="font-size:12px"><span class="hash">#</span>${esc(q.pj)}</span>${stuck ? `<span class="badge ${q.badge[0]}" style="font-size:11.5px">${q.badge[1]}</span>` : ''}</span><span class="ttl">${esc(q.tt)}</span>${member ? '' : `<span class="bwhy">${esc(whyOf(q))}</span>`}</div>`;
	const no = `<span class="no rel">${mkNo}${stuck ? I(q.ic, 's') : q.rang}</span>`;
	const e = err ? `<div class="err" role="alert" style="grid-column:2 / -1"><p><b>Start hat nicht geklappt.</b> Der Mac-Runner antwortet gerade nicht. ${q.id} bleibt Nr. ${q.rang}.</p><span class="btn">${I('refresh', 's')}Erneut versuchen</span></div>` : '';
	if (m) return `<div class="tr ${q.prio === 1 ? 'kubus' : ''} ${stuck ? 'blocked' : ''}">${no}${k}${go}<div class="facts">${frist(q.frist)}${prioBadge(q.prio)}${member ? '' : model(q.mo)}</div>${e}</div>`;
	return `<div class="tr ${q.prio === 1 ? 'kubus' : ''} ${stuck ? 'blocked' : ''}">${no}${k}<span style="font-size:12.5px">${q.frist === 'keine' ? 'ohne Frist' : esc(q.frist)}</span><span class="pm">${prioBadge(q.prio)}${member ? '' : model(q.mo)}</span>${go}${e}</div>`;
};
B.table = (m, { pins = false, rows = QUEUE, stuck = true, member = false, errFirst = false, anonFirst = false, busy = false } = {}) => `<div class="tbl rel">${m ? '' : B.head(member, pins ? pin(4) : '')}
	${rows.map((q, i) => B.row(q, { m, member, busy, anon: anonFirst && i === 0, err: errFirst && i === 0, mkNo: '', mkRow: pins && i === 0 ? pinR(3) : '', mkBtn: pins && i === 1 ? pin(5) : '' })).join('')}
	${stuck ? `<div class="tr sep">Hängt fest, nicht in der Reihenfolge (${STUCK.length})</div>${STUCK.map((q) => B.row(q, { m, member })).join('')}` : ''}
	${stuck ? `<div class="tr sep" style="display:flex;justify-content:space-between;align-items:center">Fertig, Prüfung durch das Brain (${CHECKS.length})<a class="more" style="padding:0">${I('chev', 's')}anzeigen</a></div>` : ''}
</div>`;
B.page = (m) => {
	const seats = `<section><h2>Plätze <span class="n">(${nPl})</span></h2>
		<div class="rows" style="margin-top:8px">${SEATS.map(B.seatRow).join('')}
			<div class="row mut"><span class="nm">${I('ban', 's')} ${BLOCKED.n} Plätze</span><div class="c"><b style="font-size:13px">Gesperrt: ${BLOCKED.why}</b><span class="ttl">${BLOCKED.until}</span></div><div class="r"><span class="badge b-mut">Gesperrt</span></div></div>
			<div class="row mut rel">${pin(1)}<span class="nm">Codex-Platz</span><div class="c">${codexBody()}</div><div class="r"><span class="badge b-mut">${I('lock', 's')}Pausiert</span></div></div>
			${B.dropRow({ mk: pin(2) })}
		</div></section>`;
	const queue = `<section><h2>Warteschlange <span class="n">${qCount()}</span></h2><p class="order rel" style="margin:6px 0 8px">${ORDER}</p>${B.table(m, { pins: true })}</section>`;
	if (m) {
		// Handy: Reiter statt langer Seite. Gezeigt: Reiter „Warteschlange“ ist offen.
		return `${pageHead()}${strip({ reset: false })}${countLine()}
		<div class="tabs" role="tablist"><span role="tab">Plätze (${nPl})</span><span role="tab" class="on">Warteschlange (${QUEUE.length})</span></div>
		<div style="margin-top:14px;display:flex;flex-direction:column;gap:8px">
			<div class="sofortbar rel">${pin(2)}<span style="display:inline-flex;gap:6px;align-items:center">${I('zap', 's')}Sofort-Platz frei</span><span style="font-weight:500;color:var(--foreground)">„Start“ startet dort</span></div>
			<p class="order rel">${pin(4)}${ORDER}</p>${B.table(m, { pins: true })}
			<p class="hint rel" style="margin-top:6px;padding-left:20px">${pin(1)}Codex-Platz, gesperrte Plätze und alle laufenden Aufträge stehen im Reiter „Plätze“.</p>
		</div>`;
	}
	return `${pageHead()}${strip({ reset: false })}${countLine()}<div class="colsb">${seats}${queue}</div>`;
};
// Handy: Leiste oben statt Zeile bei den Plätzen.
B.bar = (busy) => `<div class="sofortbar" ${busy ? 'style="background:var(--success-soft);color:var(--success);flex-direction:column;align-items:flex-start;gap:2px"' : ''}>${busy ? `<span>${I('activity', 's')} Sofort-Platz belegt: 7C21D0E4 arbeitet</span><span style="font-weight:500;color:var(--foreground)">„Nr. 1“ setzt einen Auftrag an die Spitze.</span>` : `<span>${I('zap', 's')} Sofort-Platz frei</span><span style="font-weight:500;color:var(--foreground)">„Start“ startet dort</span>`}</div>`;
B.sofort = (m) => {
	const tgt = (o) => (m ? B.bar(o.busy) : `<div class="rows rel">${B.dropRow(o)}${o.hot ? dragCopy(o.hot === '7C21D0E4' ? QUEUE[0] : QUEUE[2]) : ''}</div>`);
	const sep = `<div class="tbl" style="margin-top:-4px"><div class="tr sep" style="display:flex;justify-content:space-between;align-items:center">Hängt fest, nicht in der Reihenfolge (${STUCK.length})<a class="more" style="padding:0">${I('chev', 's')}anzeigen</a></div></div>`;
	return steps(m, [
		m ? '' : `${QH(3)}${tgt({ hot: '7C21D0E4' })}${B.table(m, { stuck: false })}`,
		`${QH(2)}${START_MSG()}${tgt({ busy: true })}${B.table(m, { stuck: false, rows: TWO, busy: true })}${sep}`,
		m ? '' : `${QH(2)}${tgt({ busy: true, hot: '9B04E7C5' })}${B.table(m, { stuck: false, rows: TWO, busy: true })}${sep}`,
		`${QH(2)}${MOVED_MSG()}${tgt({ busy: true })}${B.table(m, { stuck: false, rows: MOVED, busy: true })}${sep}`
	]);
};
B.states = (m) => {
	const two = TWO;
	const tgt = (busy) => (m ? B.bar(busy) : `<div class="rows">${B.dropRow({ busy, m })}</div>`);
	return [
		['Leer', `<h2>Warteschlange <span class="n">(0)</span></h2>${tgt(false)}<div class="tbl">${m ? '' : B.head()}<div class="tr" style="grid-template-columns:1fr;padding:14px"><span class="muted"><b style="color:var(--foreground)">Nichts wartet.</b> Alle Aufträge haben einen Platz. Neue Aufträge erscheinen hier mit ihrer Nummer in der Reihenfolge.</span></div></div>`],
		['Laden', `<h2>Warteschlange</h2><p class="hint" role="status">Warteschlange wird geladen …</p><div class="tbl">${m ? '' : B.head()}${[1, 2, 3].map(() => `<div class="tr"><span class="no muted">·</span><span style="height:12px;background:var(--muted);border-radius:4px"></span><span></span><span></span><span></span></div>`).join('')}</div>`],
		['Fehler beim Sofort-Start', `<h2>Warteschlange <span class="n">${qCount()}</span></h2>${tgt(false)}${B.table(m, { stuck: false, errFirst: true })}`],
		['Erfolg: gestartet', `${QH(2)}${START_MSG()}${tgt(true)}${B.table(m, { rows: two, busy: true })}`],
		['Mitglied (z. B. Vaty), mit Kopf', memberHead(m) + `<h2 style="margin-top:12px">Warteschlange <span class="n">${qCount()}</span></h2><p class="hint">Starten kann nur Lino.</p>${B.table(m, { stuck: false, member: true, anonFirst: true })}`, true]
	];
};

// ========== Variante C · Zeitleiste ab „Jetzt“, Ziehen auf die Linie, Aufklappen und „Jetzt starten“ ==========
const C = {};
C.now = ({ m = false, hot = '', busy = false, mk = '' } = {}) => busy
	? `<div class="now busy ${hot ? 'hot' : ''}">${mk}<span>${hot ? 'Ablegen: auf Nr. 1 setzen' : 'Jetzt · Sofort-Platz belegt'}</span><small>7C21D0E4 · seit gerade eben · Sonnet 5.5</small>
		<small>${hot ? `<b>Loslassen: ${hot} wird Nr. 1</b> und bekommt den nächsten freien Platz.` : `Belegt, bis 7C21D0E4 fertig ist. ${m ? 'Aufklappen und „Auf Nr. 1 setzen“' : 'Auf diese Linie ziehen oder „Auf Nr. 1 setzen“'} bringt einen Auftrag an die Spitze.`}</small></div>`
	: hot
		? `<div class="now hot">${mk}<span>Loslassen: ${hot} startet jetzt</span><small>auf dem Sofort-Platz, ohne zu warten</small></div>`
		: `<div class="now">${mk}<span>Jetzt · Sofort-Platz frei</span><small>${m ? 'Auftrag antippen, dann „Jetzt starten“.' : 'Auftrag auf diese Linie ziehen oder aufklappen und „Jetzt starten“.'}</small></div>`;
C.item = (q, { m = false, open = false, member = false, anon = false, mkNode = '', mkCard = '', mkBtn = '', placeholder = false, err = false, busy = false } = {}) => {
	const stuck = !q.rang;
	if (anon) return `<div class="ti"><span class="node">${q.rang}</span><div class="when">${q.when}</div><div class="card"><span class="muted" style="font-weight:600">Anderes Projekt</span><span class="ttl">Du darfst dieses Projekt nicht lesen.</span></div></div>`;
	if (placeholder) return `<div class="ti placeholder"><span class="node">${q.rang}</span><div class="when">${q.when}</div><div class="card">${q.id} wird gezogen …</div></div>`;
	return `<div class="ti ${q.prio === 1 ? 'kubus' : ''} ${open ? 'open' : ''}">
	<span class="node rel ${stuck ? 'off' : ''}">${stuck ? I(q.ic, 's') : q.rang}</span>
	<div class="when" style="display:flex;gap:6px;align-items:center">${stuck ? q.badge[1] : q.when}${mkNode}</div>
	<div class="card rel">${mkCard}
		<div class="l1"><span style="display:inline-flex;gap:8px;align-items:center;flex-wrap:wrap">${cid(q.id)}<span class="muted" style="font-size:12.5px"><span class="hash">#</span>${esc(q.pj)}</span></span>${member ? '' : I(open ? 'chevu' : 'chev')}</div>
		<span class="ttl">${esc(q.tt)}</span>
		<div class="facts">${frist(q.frist)}${prioBadge(q.prio)}${member ? '' : model(q.mo)}</div>
		${open ? `<div class="open-area"><p class="why">${esc(whyOf(q))} <span class="muted">(${q.seit})</span></p>
			${err ? `<div class="err" role="alert"><p><b>Jetzt starten hat nicht geklappt.</b> Der Mac-Runner antwortet gerade nicht. ${q.id} bleibt an seiner Stelle.</p><span class="btn">${I('refresh', 's')}Erneut versuchen</span></div>` : ''}
			<div class="act rel">${mkBtn}${q.start && busy ? (q.rang === 1 ? '' : `<span class="btn ${m ? 'full' : ''}" role="button">${I('chevu', 's')}Auf Nr. 1 setzen</span>`) : q.start ? `<span class="btn pri ${m ? 'full' : ''}" role="button">${I('play', 's')}Jetzt starten</span>` : `<span class="btn ${m ? 'full' : ''}" role="button">${I('ask', 's')}${q.open}</span>`}${m && !(busy && q.rang === 1) ? '' : `<span class="btn ${m ? 'full' : ''}" role="button">${I('ext', 's')}Karte öffnen</span>`}</div></div>` : ''}
	</div>
</div>`;
};
C.timeline = (m, { pins = false, drag = false } = {}) => `<div class="tl">
	<div class="rel">${C.now({ m, hot: drag ? '3F9A61B2' : '', mk: pins ? pin(2) : '' })}${drag ? dragCopy(QUEUE[1]) : ''}</div>
	${C.item(QUEUE[0], { m, open: true, mkCard: pins ? pinR(3) : '', mkBtn: pins ? pin(5) : '', mkNode: pins ? '<span class="mk" aria-hidden="true">4</span>' : '' })}
	${drag ? C.item(QUEUE[1], { m, placeholder: true }) : C.item(QUEUE[1], { m })}
	${C.item(QUEUE[2], { m })}
	<div class="ti"><span class="node off">${I('pause', 's')}</span><div class="when">Hängt fest, nicht in der Reihenfolge (${STUCK.length})</div></div>
	${STUCK.map((q) => C.item(q, { m })).join('')}
	<div class="ti"><span class="node off">${I('clip', 's')}</span><div class="when">Fertig, Prüfung durch das Brain (${CHECKS.length})</div><a class="more" style="padding:0">${I('chev', 's')}anzeigen</a></div>
</div>`;
C.page = (m) => {
	const queue = `<section><h2>Als Nächstes <span class="n">${qCount()}</span></h2><p class="order rel" style="margin:6px 0 12px">${ORDER}</p>${C.timeline(m, { pins: true, drag: !m })}</section>`;
	if (m) {
		// Handy: Plätze als eine Übersicht oben, darunter die Zeitleiste.
		const odd = SEATS.filter((s) => s.z !== 'arbeitet');
		const seats = `<section class="seatsum"><h2>Plätze <span class="n">(${nPl})</span></h2>
			<div class="tile soft"><div class="top"><span class="pr" style="color:var(--foreground);font-weight:600;font-size:14px">${nRun} belegt · ${odd.length} brauchen Aufmerksamkeit</span><span class="more" style="padding:0">${I('chev', 's')}Alle</span></div>
			${odd.map((s) => `<div style="display:flex;justify-content:space-between;gap:8px;align-items:center;margin-top:4px"><span>${cid(s.id, false)} <span class="muted" style="font-size:12.5px">${esc(s.n)}</span></span>${seatState(s)}</div>`).join('')}
			<div style="display:flex;justify-content:space-between;gap:8px;align-items:center;margin-top:4px"><span>${cid('2D5C8F31', false)} <span class="muted" style="font-size:12.5px">Platz 6</span></span>${prioBadge(1)}</div></div>
			<div class="tile soft rel">${pin(1)}<div class="top"><span class="pr" style="color:var(--foreground);font-weight:600;font-size:14px">Codex-Platz</span><span class="badge b-mut">${I('lock', 's')}Pausiert</span></div>${codexBody()}</div>
			<p class="hint">${BLOCKED.n} Plätze gesperrt: ${BLOCKED.why}, ${BLOCKED.until}.</p></section>`;
		return `${pageHead()}${strip()}${countLine()}<div style="margin-top:14px;display:flex;flex-direction:column;gap:22px">${seats}${queue}</div>`;
	}
	const seats = `<section><h2>Plätze <span class="n">(${nPl})</span></h2>
		<div class="grid2" style="margin-top:8px">${SEATS.map(seatTile).join('')}${blockedTile()}${codexTile(pin(1))}</div></section>`;
	return `${pageHead()}${strip()}${countLine()}<div class="colsc">${seats}${queue}</div>`;
};
C.stuck = () => `<div class="ti"><span class="node off">${I('pause', 's')}</span><div class="when">Hängt fest, nicht in der Reihenfolge (${STUCK.length})</div><a class="more" style="padding:0">${I('chev', 's')}anzeigen</a></div>`;
C.sofort = (m) => steps(m, [
	m ? '' : `${QH(3, 'Als Nächstes')}<div class="tl"><div class="rel">${C.now({ hot: '7C21D0E4' })}${dragCopy(QUEUE[0])}</div>${C.item(QUEUE[0], { placeholder: true })}${C.item(QUEUE[1])}${C.item(QUEUE[2])}</div>`,
	`${QH(2, 'Als Nächstes')}${START_MSG()}<div class="tl">${C.now({ m, busy: true })}${C.item(TWO[0], { m })}${C.item(TWO[1], { m, open: true, busy: true })}${C.stuck()}</div>`,
	m ? '' : `${QH(2, 'Als Nächstes')}<div class="tl"><div class="rel">${C.now({ busy: true, hot: '9B04E7C5' })}${dragCopy(QUEUE[2])}</div>${C.item(TWO[0])}${C.item(TWO[1], { placeholder: true })}${C.stuck()}</div>`,
	`${QH(2, 'Als Nächstes')}${MOVED_MSG()}<div class="tl">${C.now({ m, busy: true })}${C.item(MOVED[0], { m, open: true, busy: true })}${C.item(MOVED[1], { m })}${C.stuck()}</div>`
]);
C.states = (m) => {
	const two = TWO;
	return [
		['Leer', `<h2>Als Nächstes <span class="n">(0)</span></h2><div class="tl">${C.now({ m })}<div class="ti"><div class="empty"><b>Nichts wartet.</b>Alle Aufträge haben einen Platz. Neue Aufträge reihen sich hier ein, Nr. 1 oben.</div></div></div>`],
		['Laden', `<h2>Als Nächstes</h2><p class="hint" role="status">Warteschlange wird geladen …</p><div class="tl">${[1, 2, 3].map(() => `<div class="ti"><span class="node off"></span><div class="skel"></div></div>`).join('')}</div>`],
		['Fehler beim Jetzt-Start', `<h2>Als Nächstes <span class="n">${qCount()}</span></h2><div class="tl">${C.now({ m })}${C.item(QUEUE[0], { m, open: true, err: true })}</div>`],
		['Erfolg: gestartet', `${QH(2, 'Als Nächstes')}${START_MSG()}<div class="tl">${C.now({ m, busy: true })}${C.item(two[0], { m })}${C.item(two[1], { m, open: true, busy: true })}${C.stuck()}</div>`],
		['Mitglied (z. B. Vaty), mit Kopf', memberHead(m) + `<h2 style="margin-top:12px">Als Nächstes <span class="n">${qCount()}</span></h2><p class="hint">Starten kann nur Lino.</p>
			<div class="tl">${C.item(QUEUE[0], { m, member: true, anon: true })}${C.item(QUEUE[1], { m, member: true })}${C.item(QUEUE[2], { m, member: true })}</div>`, true]
	];
};

// Kopf für Mitglieder nach C10D41E1 Kap. 3 (P3): keine Ampel, kein Kontingent, kein Codex, dafür Zählzeile und Satz.
function memberHead(m) {
	return `<div class="mhead"><div class="ph"><span class="h">Plätze</span><span class="live"><span class="badge b-ok">${I('radio', 's')}Live</span>${m ? '' : 'Letzte Meldung vor 2 Min.'}</span></div>
	<p class="sub" style="margin:0">Plätze von Lino. Du siehst sie, weil du im Team „Familie“ bist.</p>
	<p class="count" style="margin-top:4px">0 von ${nRun + BLOCKED.n} Plätzen frei · ${nRun} belegt · ${BLOCKED.n} gesperrt</p>
	<p class="only">${I('eye', 's')}Kontingent, Codex und Sofort-Platz sieht nur Lino.</p></div>`;
}

const VARIANTS = {
	a: { name: 'Variante A · Rangliste', fn: A.page, st: A.states, so: A.sofort,
		check: 'Nummern 1–3 zeigen, wen das Brain zuerst startet; Kubus ist orange hervorgehoben; Kachel mit Karten-ID, Frist, Prio und Modell.',
		legend: ['Codex-Platz: verbraucht gegen Plan', 'Zieh-Ziel: Kasten „Sofort-Platz“ über der Liste', 'Kachel: Karten-ID, Titel, Frist, Prio, Modell', 'Nummer = Reihenfolge der Vergabe', 'Knopf „Sofort starten“ in jeder Kachel'] },
	b: { name: 'Variante B · Tabelle', fn: B.page, st: B.states, so: B.sofort,
		check: 'Spalte # zeigt die Reihenfolge; Sofort-Platz ist eine Zeile bei den Plätzen; „Start“ am Zeilenende startet; Grund in jeder Zeile. Handy: Reiter statt langer Seite.',
		legend: ['Codex-Platz: verbraucht gegen Plan', 'Zieh-Ziel: Zeile „Sofort-Platz“ bei den Plätzen (Handy: Leiste oben)', 'Tabellenzeile: Karten-ID, Titel, Grund, Frist, Prio, Modell', 'Spalte # = Reihenfolge der Vergabe', 'Knopf „Start“ am Zeilenende'] },
	c: { name: 'Variante C · Zeitleiste', fn: C.page, st: C.states, so: C.sofort,
		check: 'Zeitleiste von „Jetzt“ abwärts; am Desktop wird 3F9A61B2 gerade auf die Linie gezogen; Nr. 1 ist aufgeklappt mit „Jetzt starten“.',
		legend: ['Codex-Platz: verbraucht gegen Plan', 'Zieh-Ziel: Linie „Jetzt“ oben in der Zeitleiste', 'Kachel: Karten-ID, Titel, Frist, Prio, Modell', 'Punkte auf der Linie = Reihenfolge der Vergabe', 'Aufklappen, dann „Jetzt starten“'] }
};

const statesSheet = (m, cells, cls = '') => `<div class="states ${cls}">${cells.map(([lbl, body, wide]) => `<div class="st ${wide ? 'wide' : ''}"><span class="lbl">${lbl}</span>${body}</div>`).join('')}</div>`;

// ---------- Aufnahme ----------
const browser = await chromium.launch();
const shots = [];
for (const [key, v] of Object.entries(VARIANTS)) {
	for (const width of [1280, 390]) {
		const m = width === 390;
		for (const theme of ['hell', 'dunkel']) {
			const where = `Plätze-Ansicht der PWA · ${m ? 'Handy 390 px' : 'Desktop 1280 px'} · ${theme} · Entwurf, nicht gebaut`;
			const name = `r4-${key}-${width}-${theme}`;
			const file = resolve(html, `${name}.html`);
			writeFileSync(file, shell(theme, m, caption(v.name, where, v.check, v.legend) + frame(m, v.fn(m))));
			shots.push({ key, kind: 'seite', m, theme, file, width, name, png: resolve(out, `${name}.png`) });

			const sname = `r4-zustaende-${key}-${width}-${theme}`;
			const sfile = resolve(html, `${sname}.html`);
			const swhere = `Warteschlange · ${m ? 'Handy 390 px' : 'Desktop 1280 px'} · ${theme}`;
			writeFileSync(sfile, shell(theme, m, caption(`${v.name}: Zustände`, swhere, 'leer, Laden, Fehler beim Start, Erfolg nach dem Start (Sofort-Platz belegt) und Sicht eines Mitglieds samt Kopf.', []) + statesSheet(m, v.st(m), key === 'b' ? 'two' : '')));
			shots.push({ key, kind: 'zustaende', m, theme, file: sfile, width, name: sname, png: resolve(out, `${sname}.png`) });

			const oname = `r4-sofort-${key}-${width}-${theme}`;
			const ofile = resolve(html, `${oname}.html`);
			writeFileSync(ofile, shell(theme, m, caption(`${v.name}: Sofort-Platz frei und belegt, ein Ablauf`, swhere, m ? 'Handy ohne Ziehen, ein Ablauf: 7C21D0E4 sofort starten, danach 9B04E7C5 auf Nr. 1 setzen; er startet am nächsten freien Platz.' : 'Ein Ablauf von 1 bis 4: 7C21D0E4 startet sofort. Danach ist der Sofort-Platz belegt; 9B04E7C5 wird gezogen und ist Nr. 1, er startet am nächsten freien Platz.', []) + statesSheet(m, v.so(m), 'two')));
			shots.push({ key, kind: 'sofort', m, theme, file: ofile, width, name: oname, png: resolve(out, `${oname}.png`) });

			if (key === 'a') {
				const kname = `r4-kubus-a-${width}-${theme}`;
				const kfile = resolve(html, `${kname}.html`);
				writeFileSync(kfile, shell(theme, m, caption(`${v.name}: Kubus wartet, Sofort-Platz belegt`, swhere, `Vorschlag „Kubus bleibt vorn“: Wartet ein Kubus-Auftrag, setzt der Knopf${m ? '' : ' (und das Ziehen)'} direkt dahinter. Er heißt deshalb „Auf Nr. 2 setzen“; Kubus bleibt Nr. 1.`, []) + statesSheet(m, A.kubus(m), 'two')));
				shots.push({ key, kind: 'kubus', m, theme, file: kfile, width, name: kname, png: resolve(out, `${kname}.png`) });
			}
		}
	}
}
for (const s of shots) {
	const page = await browser.newPage({ viewport: { width: s.width, height: 800 }, deviceScaleFactor: s.m ? 2 : 1.5 });
	await page.goto(pathToFileURL(s.file).href, { waitUntil: 'load' });
	await page.evaluate(() => document.fonts.ready);
	const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
	if (overflow > 0) console.warn(`WAAGRECHT ZU BREIT ${overflow}px: ${s.file}`);
	s.h = await page.evaluate(() => document.documentElement.scrollHeight);
	await page.screenshot({ path: s.png, fullPage: true });
	// JPEG-Kopie nur für das PDF (hält es unter 10 MiB, der Grenze für Anhänge an der Karte).
	await page.screenshot({ path: resolve(html, 'jpg', `${s.name}.jpg`), fullPage: true, type: 'jpeg', quality: 70, ...(s.m ? {} : { scale: 'css' }) });
	await page.close();
	console.log(`${s.png} (${s.width}×${s.h})`);
}

// ---------- PDF: Entscheidungsvorlage, Empfehlung zuerst, danach alle Bilder ----------
const { pdfHtml } = await import(pathToFileURL(resolve(here, 'vorlage.mjs')).href);
const pdfFile = resolve(html, 'vorlage.html');
writeFileSync(pdfFile, pdfHtml(shots, { here, VARIANTS }));
const page = await browser.newPage();
await page.goto(pathToFileURL(pdfFile).href, { waitUntil: 'load' });
await page.evaluate(() => document.fonts.ready);
const pdfPath = resolve(here, 'r4-plaetze-warteschlange-vorschlaege.pdf');
await page.pdf({ path: pdfPath, format: 'A4', printBackground: true, margin: { top: '12mm', bottom: '12mm', left: '12mm', right: '12mm' } });
await page.close();
console.log(pdfPath);
await browser.close();
