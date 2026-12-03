// Baut die statischen Mockups (HTML) für das Kapitel „Zugriff“ und nimmt sie als PNG auf.
//   node design/berechtigungskonzept/mockups/aufnahme.mjs [Szene-Nummer oder Namensteil]
// Schreibt mockups/<nr>-<name>.html und bilder/zugriff/<nr>-<name>-<390|1280>-<hell|dunkel>.png.
// Playwright kommt aus PW_ROOT (Ordner mit node_modules, Standard: ../../../web, sonst Hauptrepository).
import { createRequire } from 'node:module';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const pw = process.env.PW_ROOT ?? (existsSync(resolve(here, '../../../web/node_modules')) ? resolve(here, '../../../web') : '/Users/linolaske/Development/PhpstormProjects/todo/web');
const { chromium } = createRequire(resolve(pw, 'package.json'))('playwright');
const out = resolve(here, '../bilder/zugriff');
mkdirSync(out, { recursive: true });

// ---------- Bausteine ----------
const P = {
	lock: '<rect width="18" height="11" x="3" y="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
	clock: '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',
	shield: '<path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"/>',
	eye: '<path d="M2.06 12.35a1 1 0 0 1 0-.7 10.75 10.75 0 0 1 19.88 0 1 1 0 0 1 0 .7 10.75 10.75 0 0 1-19.88 0"/><circle cx="12" cy="12" r="3"/>',
	ban: '<circle cx="12" cy="12" r="10"/><path d="m4.9 4.9 14.2 14.2"/>',
	info: '<circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/>',
	plus: '<path d="M5 12h14M12 5v14"/>',
	pencil: '<path d="M21.17 6.81a1 1 0 0 0-3.99-3.99L3.84 16.17a2 2 0 0 0-.5.83l-1.32 4.35a.5.5 0 0 0 .62.62l4.35-1.32a2 2 0 0 0 .83-.5z"/>',
	users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/>',
	user: '<path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
	plug: '<path d="M12 22v-5M9 8V2M15 8V2"/><path d="M18 8v5a4 4 0 0 1-4 4h-4a4 4 0 0 1-4-4V8z"/>',
	monitor: '<rect width="20" height="14" x="2" y="3" rx="2"/><path d="M8 21h8M12 17v4"/>',
	mic: '<path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2M12 19v3"/>',
	server: '<rect width="20" height="8" x="2" y="2" rx="2"/><rect width="20" height="8" x="2" y="14" rx="2"/><path d="M6 6h.01M6 18h.01"/>',
	folder: '<path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2z"/>',
	key: '<circle cx="7.5" cy="15.5" r="5.5"/><path d="m21 2-9.6 9.6M15.5 7.5l3 3"/>',
	chev: '<path d="m6 9 6 6 6-6"/>',
	right: '<path d="m9 18 6-6-6-6"/>',
	sparkle: '<path d="m12 3 1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z"/>',
	check: '<path d="M20 6 9 17l-5-5"/>',
	today: '<rect width="18" height="18" x="3" y="4" rx="2"/><path d="M8 2v4M16 2v4M3 10h18M9 16l2 2 4-4"/>',
	soon: '<rect width="18" height="18" x="3" y="4" rx="2"/><path d="M8 2v4M16 2v4M3 10h18"/>',
	search: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
	menu: '<rect width="7" height="7" x="3" y="3" rx="1"/><rect width="7" height="7" x="3" y="14" rx="1"/><path d="M14 4h7M14 9h7M14 15h7M14 20h7"/>',
	arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
};
const I = (n) => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${P[n]}</svg>`;
const av = (k) => `<span class="av ${k.toLowerCase()}" aria-hidden="true">${k}</span>`;
const btn = (t, c = '', ic = '') => `<span class="btn ${c}" role="button">${ic ? I(ic) : ''}${t}</span>`;
const chip = (t, c = '', ic = '') => `<span class="chip ${c}">${ic ? I(ic) : ''}${t}</span>`;
const sel = (t) => `<span class="sel">${t}${I('chev')}</span>`;
const tab = (n, t, on) => `<span class="${on ? 'on' : ''}">${I(n)}${t}</span>`;

function mshell(who, active) {
	const tabs = [['sparkle', 'Für dich'], ['today', 'Heute'], ['soon', 'Anstehend'], ['search', 'Suche'], ['menu', 'Menü']];
	return {
		top: `<div class="mtop">${I('menu')}<span class="plus">${I('plus')}</span>${av(who)}</div>`,
		bottom: `<nav class="mtab">${tabs.map(([n, t]) => tab(n, t, t === active)).join('')}</nav>`,
	};
}

function doc(titel, inner, { fix = false, tall = false, who = 'V', active = 'Menü', band = '', extra = '' } = {}) {
	const m = mshell(who, active);
	return `<!doctype html><html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${titel}</title><link rel="stylesheet" href="mockup.css"></head>
<body class="${fix ? 'fix' : ''}"><div class="stage ${tall ? 'tall' : ''} ${band ? 'withband' : ''}" id="bild">${band}${m.top}<main class="page">${inner}</main>${m.bottom}${extra}</div></body></html>`;
}

// ---------- Sperre-Szenen 01 bis 06 ----------
function projektKopf(tapped = false, popup = '') {
	return `<div class="crumb">${I('folder')} Kubus</div>
<h1>Kubus Website</h1>
<div class="row" style="margin-top:8px">${chip('Du: Lesen', '', 'shield')}${btn('Teilen', '', 'users')}</div>
<div class="tabs"><span class="on">Aufgaben</span><span>Deploy</span></div>
<div class="card task"><span class="cb"></span><span class="tt">Startseite: Team-Bereich</span>
<span class="anchor"><span class="btn lock ${tapped ? 'tapped' : ''}" role="button">${I('lock')}${I('pencil')}Bearbeiten</span>${popup}</span></div>
<div class="addrow"><span class="btn lock" role="button">${I('lock')}${I('plus')}Aufgabe hinzufügen</span></div>`;
}
const sheet = (inner, cls = '') => `<div class="pop ${cls}" role="dialog" aria-modal="true"><div class="grab"></div>${inner}</div>`;
const scrim = '<div class="scrim"></div>';
const kopf = `<h3>${I('lock')}Bearbeiten ist für dich gesperrt</h3>`;
const satz = '<p>Dafür brauchst du Bearbeiten. Du hast Lesen. Lino verwaltet das Projekt.</p>';

const szenen = [];
const add = (nr, name, html, opt = {}) => szenen.push({ nr, name, html, ...opt });

add('01', 'sperre-ruhe', doc('Sperre in Ruhe', `<div>${projektKopf()}</div>`, { fix: true, tall: true }), { fix: true });
add('02', 'sperre-satz', doc('Sperre mit Satz', projektKopf(true, sheet(`${kopf}${satz}<label class="l">Wofür? (freiwillig)</label><span class="input">z. B. für die neue Startseite</span><div class="acts">${btn('Zugriff anfragen', 'primary')}${btn('Schließen', 'plain')}</div>`)), { fix: true, tall: true, extra: scrim }), { fix: true });
add('03', 'sperre-angefragt', doc('Sperre angefragt', projektKopf(true, sheet(`${kopf}${satz}<div class="st">${I('clock')}<b>Angefragt bei Lino, heute 14:02</b></div><div class="acts">${btn('Anfrage zurückziehen')}${btn('Schließen', 'plain')}</div>`)), { fix: true, tall: true, extra: scrim }), { fix: true });
add('04', 'sperre-abgelehnt', doc('Sperre abgelehnt', projektKopf(true, sheet(`${kopf}<div class="st">${I('ban')}<span>Lino hat deine Anfrage am 3.12. abgelehnt.</span></div><p>Du kannst ab 10.12. erneut anfragen.</p><div class="acts">${btn('Zugriff anfragen', 'off')}<span class="muted row" style="gap:6px">${I('clock')}ab 10.12.</span></div><div class="acts" style="margin-top:6px">${btn('Schließen', 'plain')}</div>`)), { fix: true, tall: true, extra: scrim }), { fix: true });
add('05', 'sperre-abgelaufen', doc('Sperre abgelaufen', projektKopf(true, sheet(`${kopf}<div class="st">${I('clock')}<span>Deine Anfrage vom 26.11. ist nach 7 Tagen ohne Antwort abgelaufen.</span></div><div class="acts">${btn('Zugriff anfragen', 'primary')}${btn('Schließen', 'plain')}</div>`)), { fix: true, tall: true, extra: scrim }), { fix: true });

const platzKopf = `<h1>Plätze</h1><p class="sub">Plätze von Lino · du siehst sie als Mitglied von Team LAB.</p>
<p style="font-weight:650;font-size:16px;margin-bottom:8px">2 von 5 Plätzen frei · 2 belegt · 1 gesperrt</p>
<div class="anchor"><span class="btn lock tapped" role="button" style="white-space:normal;text-align:left">${I('lock')}Ampel, Kontingent, Codex</span>
${sheet(`<h3>${I('lock')}Nur Lino sieht das</h3><p>Ampel, Kontingent und Codex sieht nur Lino.</p><p class="small">Das lässt sich nicht anfragen: Es geht um Geld und Kontingent von Linos Konto.</p><div class="acts">${btn('Schließen')}</div>`, 'left')}</div>
<h3 style="margin:28px 0 10px;font-size:15px">Claude-Plätze <span class="muted" style="font-weight:400">(4)</span></h3>
<div class="card" style="padding:14px 16px;margin-bottom:10px"><b>claude-1</b> <span class="chip blue" style="float:right">Belegt</span><div class="meta" style="margin-top:4px">Kubus Website · Startseite: Team-Bereich</div></div>
<div class="card" style="padding:14px 16px"><b>claude-3</b> <span class="chip" style="float:right">Frei</span><div class="meta" style="margin-top:4px">Bereit für den nächsten Auftrag.</div></div>`;
add('06', 'sperre-ohne-knopf', doc('Sperre ohne Knopf', platzKopf, { fix: true, tall: true, active: 'Menü', extra: scrim }), { fix: true });

// ---------- Wer hat Zugriff 07 und 08 ----------
const person = (k, name, src, ctl) => `<div class="prow">${av(k)}<div class="pmain"><div class="pname">${name}</div><div class="psrc">${src}</div></div><div class="pctl">${ctl}</div></div>`;
const verb = (name, src, ctl) => `<div class="prow"><span class="pic">${I('plug')}</span><div class="pmain"><div class="pname">${name}</div><div class="psrc">${src}</div></div><div class="pctl">${ctl}</div></div>`;
const lVaty = '<span class="meta">Quelle: </span>';
void lVaty;
const ctlL = (rolle) => `${sel(rolle)}${btn('Entfernen', 'small')}`;
const projKopf = `<div class="crumb">${I('folder')} Kubus</div><h1>Kubus Website</h1>`;

add('07', 'wer-hat-zugriff-zeile-und-liste-lino', doc('Wer hat Zugriff, Linos Sicht', `${projKopf}
<div class="sect">Wer hat Zugriff?</div>
<div class="card zrow"><span class="avs">${av('L')}${av('V')}<span class="av more">+1</span></span>
<div class="ztxt"><b>3 Personen, 2 Verbindungen</b><div class="muted">Lino (Eigentümer) · Team LAB: Lesen</div></div>${btn('Ansehen', '', 'eye')}</div>
<div class="card list">
${person('L', 'Lino', 'gehört dir', chip('Eigentümer', 'blue'))}
${person('V', 'Vaty', 'über Team LAB · geerbt von „Kubus“', ctlL('Lesen'))}
${person('M', 'Mara', 'direkt freigegeben am 12.11.', ctlL('Lesen'))}
${verb('Brain (Lino)', 'mit Unterprojekten', `${chip('lesen, schreiben')}${btn('Entfernen', 'small')}`)}
${verb('Claude Code Mac (Vaty)', 'nur dieses Projekt', `${chip('lesen, schreiben')}${btn('Entfernen', 'small')}`)}
</div>
<div style="margin-top:14px">${btn('Person oder Team hinzufügen', '', 'plus')}</div>`, { who: 'L', active: 'Menü' }));

add('08', 'wer-hat-zugriff-liste-vaty', doc('Wer hat Zugriff, Vatys Sicht', `${projKopf}
<div class="sect">Wer hat Zugriff?</div>
<div class="note">${I('info')}<span>Du siehst, wer dabei ist. Ändern kann Lino (verwaltet das Projekt).</span></div>
<div class="card list">
${person('L', 'Lino', 'gehört ihm', chip('Eigentümer', 'blue'))}
${person('V', 'Vaty (du)', 'über Team LAB · geerbt von „Kubus“', chip('Lesen'))}
${person('M', 'Mara', 'direkt freigegeben am 12.11.', chip('Lesen'))}
${verb('Brain (Lino)', 'mit Unterprojekten', chip('lesen, schreiben'))}
${verb('Claude Code Mac (Vaty)', 'nur dieses Projekt', chip('lesen, schreiben'))}
</div>
<div style="margin-top:14px">${btn('Jemanden vorschlagen', '', 'plus')}</div>`, { who: 'V', active: 'Menü' }));

// ---------- 09 Anfragen bei Lino ----------
const zeile = 'display:flex;gap:8px;flex-wrap:wrap;margin-top:12px';
add('09', 'anfrage-bei-lino', doc('Anfragen bei Lino', `<h1>Für dich</h1>
<div class="sect" style="margin-top:20px">Braucht dich</div>
<div class="card" style="padding:16px;margin-bottom:12px">
<div class="kind">${I('user')}Zugriffsanfrage · Person</div>
<h3 style="margin-top:6px;font-size:17px">Vaty möchte in Kubus Website bearbeiten</h3>
<div class="meta">heute 14:02 · „für die neue Startseite“</div>
<p class="muted" style="margin:6px 0 0">Vaty hat heute Lesen (über Team LAB).</p>
<div style="${zeile}" class="req">${btn('Bearbeiten freigeben', 'primary')}${btn('Nur Lesen lassen')}${btn('Ablehnen')}</div></div>
<div class="card" style="padding:16px">
<div class="kind">${I('user')}Zugriffsanfrage · Person</div>
<h3 style="margin-top:6px;font-size:17px">Vaty möchte das Projekt auf Platz claude-2 sehen</h3>
<div class="meta">Projekt: Newsletter · Vaty sieht den Namen erst nach der Freigabe</div>
<div style="${zeile}" class="req">${btn('Lesen freigeben', 'primary')}${btn('Ablehnen')}</div></div>`, { who: 'L', active: 'Für dich' }));

// ---------- 10 bis 12 Seite Zugriff ----------
const zr = (cat, icon, tt, more, acts) => `<div class="zr"><div class="zm">${cat ? `<div class="cat">${I(icon)}${cat}</div>` : ''}<div class="tt">${tt}</div>${more ? `<div class="more">${more}</div>` : ''}</div><div class="za">${acts}</div></div>`;
const sec = (h, desc, body) => `<section class="zsec"><h2>${h}</h2>${desc ? `<p class="desc">${desc}</p>` : ''}${body}</section>`;
const crd = (rows) => `<div class="card list" style="margin-top:0">${rows}</div>`;
const aend = btn('Ändern', 'small');
const zugriffKopf = '<h1>Zugriff</h1><p class="sub">Wer etwas von dir sehen oder nutzen darf, was mit dir geteilt ist und womit du verbunden bist.</p>';

add('10', 'seite-zugriff-lino', doc('Seite Zugriff, Linos Sicht', `${zugriffKopf}
${sec('Offene Anfragen <span class="muted" style="font-weight:500">(3)</span>', '', crd(
	zr('', '', 'Vaty möchte in Kubus Website bearbeiten', 'heute 14:02 · „für die neue Startseite“', btn('Bearbeiten freigeben', 'primary small') + btn('Ablehnen', 'small')) +
	zr('', '', 'Vaty möchte das Projekt auf Platz claude-2 sehen', 'Projekt: Newsletter', btn('Lesen freigeben', 'primary small') + btn('Ablehnen', 'small')) +
	zr('', '', 'Verbindung „Brain“ wollte auf „Newsletter“ zugreifen', '', btn('Erlauben', 'primary small') + btn('Ignorieren', 'small'))))}
${sec('Das teile ich', '', crd(
	zr('Projekte', 'folder', 'Kubus → Team LAB: Lesen', 'gilt für 4 Unterprojekte', aend) +
	zr('Projekte', 'folder', 'Todolino → niemand', '', aend) +
	zr('Plätze', 'server', 'sehen: Team LAB', '', aend) +
	zr('Mac „Studio“', 'monitor', 'sehen: Team LAB', 'nutzen für Sprache: Vaty · nutzen für Agentenläufe: niemand', aend) +
	zr('Sprache', 'mic', 'nutzen: Vaty', 'Deckel 5 € im Monat, verbraucht 1,20 €', aend) +
	zr('Server-KI', 'key', 'nutzen: nur ich', 'erlaubt in: Todolino, Showers', aend)))}
${sec('Das ist mit mir geteilt', '', crd(zr('Projekt', 'folder', 'Projekt „Praxis-Website“ von Vaty: Bearbeiten', 'über Team LAB', '')))}
${sec('Meine Verbindungen und Geräte', '', crd(
	zr('Verbindung', 'plug', 'Brain', 'lesen, schreiben, kommentieren · alle meine Projekte außer 2, mit Unterprojekten · Vollmacht: Reviews entscheiden · zuletzt genutzt vor 3 Min.', aend + btn('Trennen', 'small')) +
	zr('Dauerfreigaben', 'shield', 'Kubus Website: Push, Merge', 'Showers: Build-Upload', aend)))}
${sec('Ansehen als …', '', `<div class="card" style="padding:14px 16px"><div class="who">${sel(`<span class="row" style="gap:8px">${av('V')}Vaty</span>`)}${btn('Ansehen', '', 'eye')}</div><p class="muted" style="margin:10px 0 0">Zeigt Projekte, Plätze und Macs so, wie Vaty sie sieht.</p></div>`)}`, { who: 'L', active: 'Menü' }));

add('11', 'seite-zugriff-vaty', doc('Seite Zugriff, Vatys Sicht', `${zugriffKopf}
${sec('Meine Anfragen <span class="muted" style="font-weight:500">(1)</span>', '', crd(
	zr('Offen', 'clock', 'Kubus Website: Bearbeiten', 'angefragt bei Lino, heute 14:02', btn('Zurückziehen', 'small')) +
	zr('Erledigt', 'ban', 'Platz claude-2 sehen', 'abgelehnt am 3.12. · erneut möglich ab 10.12.', '')))}
${sec('Das teile ich', '', crd(zr('Projekt', 'folder', 'Projekt „Praxis-Website“ → Team LAB: Bearbeiten', '', aend)))}
${sec('Das ist mit mir geteilt', '', crd(
	zr('Projekt', 'folder', 'Kubus Website von Lino: Lesen', 'über Team LAB', '') +
	zr('Plätze', 'server', 'Plätze von Lino: sehen', 'über Team LAB', '') +
	zr('Sprache', 'mic', 'Sprache von Lino: nutzen', 'Deckel 5 € im Monat', '')))}
${sec('Meine Verbindungen und Geräte', '', crd(zr('Verbindung', 'plug', 'Claude Code Mac', 'lesen, schreiben · nur Kubus Website', aend + btn('Trennen', 'small'))))}
${sec('Ansehen als …', 'Für Personen, mit denen du etwas teilst.', `<div class="card list" style="margin-top:0">
${zr('', '', `<span class="row" style="gap:8px">${av('L')}Lino <span class="muted" style="font-weight:400">· Team LAB</span></span>`, '', btn('Ansehen', 'small', 'eye'))}
${zr('', '', `<span class="row" style="gap:8px">${av('M')}Mara</span>`, 'Erst möglich, wenn du selbst etwas teilst.', btn('Ansehen', 'small off', 'lock'))}</div>`)}`, { who: 'V', active: 'Menü' }));

const leer = (tx, b = '') => `<div class="empty"><span class="tx">${tx}</span>${b}</div>`;
add('12', 'seite-zugriff-leer', doc('Seite Zugriff, neues Konto', `${zugriffKopf}
${sec('Offene Anfragen', '', leer('Keine offenen Anfragen.'))}
${sec('Das teile ich', '', leer('Du teilst noch nichts.', btn('Projekt teilen', 'primary', 'users')))}
${sec('Das ist mit mir geteilt', '', leer('Noch niemand hat etwas mit dir geteilt.'))}
${sec('Meine Verbindungen und Geräte', '', leer('Noch keine Verbindung.', btn('Claude Code verbinden', 'primary', 'plug')))}
${sec('Ansehen als …', '', leer('Ansehen als … wird möglich, sobald du etwas teilst.'))}`, { who: 'L', active: 'Menü' }));

// ---------- 13 Ansehen als Vaty ----------
const band = `<div class="band">${I('eye')}<span class="tx">Du siehst Todolino wie Vaty. Du kannst nichts in seinem Namen tun.</span>${btn('Beenden', '')}</div>`;
add('13', 'ansehen-als-vaty', doc('Ansehen als Vaty', `<h1>Projekte</h1>
<div class="card list" style="margin-top:14px"><div class="prow"><span class="pic">${I('folder')}</span><div class="pmain"><div class="pname">Kubus Website</div><div class="psrc">über Team LAB</div></div><div class="pctl">${chip('Lesen', '', 'eye')}</div></div></div>
<div class="sect">Plätze</div>
<div class="card list" style="margin-top:0"><div class="prow"><span class="pic">${I('server')}</span><div class="pmain"><div class="pname">Plätze von Lino</div><div class="psrc">2 von 5 Plätzen frei · 2 belegt · 1 gesperrt</div></div></div></div>
<p class="meta" style="margin-top:14px">Vatys eigene Projekte sind hier nicht zu sehen.</p>`, { who: 'L', active: 'Menü', band }));

// ---------- Aufnahme ----------
const only = process.argv[2];
const wahl = szenen.filter((s) => !only || s.nr === only || s.name.includes(only));
const browser = await chromium.launch();
const report = [];
for (const s of wahl) {
	const file = resolve(here, `${s.nr}-${s.name}.html`);
	writeFileSync(file, s.html);
	for (const breite of [390, 1280]) {
		for (const modus of ['hell', 'dunkel']) {
			const ctx = await browser.newContext({ viewport: { width: breite, height: breite === 390 ? 844 : 900 }, deviceScaleFactor: breite === 390 ? 2 : 1, locale: 'de-DE' });
			const page = await ctx.newPage();
			await page.goto(pathToFileURL(file).href, { waitUntil: 'load' });
			await page.evaluate(async (dark) => { document.documentElement.classList.toggle('dark', dark); await document.fonts.ready; }, modus === 'dunkel');
			const png = resolve(out, `${s.nr}-${s.name}-${breite}-${modus}.png`);
			if (breite === 390) {
				const w = await page.evaluate(() => document.documentElement.scrollWidth);
				if (w > 390) report.push(`UEBERLAUF ${s.nr} ${w}px`);
				await page.screenshot({ path: png, fullPage: !s.fix });
			} else {
				await page.locator('#bild').screenshot({ path: png });
			}
			await ctx.close();
		}
	}
}
await browser.close();
console.log(`${wahl.length} Szenen aufgenommen`, report.join('\n'));
