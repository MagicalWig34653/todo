// Entscheidungsvorlage als PDF (A4 hoch): Empfehlung zuerst, Vergleich, Vor- und Nachteile, danach alle Bilder.
// Wird von aufnahme.mjs aufgerufen; lange Bilder werden in lesbare Abschnitte geteilt (Handy: drei Spalten je Seite).
const W = 186; // nutzbare Breite in mm (A4 minus 2 × 12 mm)
const H = 246; // höchste Bildhöhe je Abschnitt in mm (Rest: Zeile über dem Bild)

const slices = (s, widthMm) => {
	const k = widthMm / s.width; // mm je CSS-Pixel
	const per = Math.floor(H / k);
	const out = [];
	for (let y = 0; y < s.h; y += per) out.push({ y, h: Math.min(per, s.h - y), k, widthMm });
	return out;
};
const seg = (src, sl) => `<div class="seg" style="width:${sl.widthMm}mm;height:${(sl.h * sl.k).toFixed(2)}mm"><img src="${src}" style="width:${sl.widthMm}mm;margin-top:-${(sl.y * sl.k).toFixed(2)}mm"></div>`;

const KIND = { zustaende: 'Zustände · ', sofort: 'Sofort-Platz frei und belegt, ein Ablauf · ', kubus: 'Kubus wartet, Sofort-Platz belegt · ' };
const label = (v, s) => `${v.name} · ${KIND[s.kind] ?? ''}${s.m ? 'Handy 390 px' : 'Desktop 1280 px'} · ${s.theme}`;

function desktopBlocks(v, s) {
	// Lieber etwas kleiner auf einer Seite als ein kleiner Rest auf der nächsten (ab 140 mm Breite gut lesbar).
	const fit = (H * s.width) / s.h;
	const parts = slices(s, fit < W && fit >= 140 ? fit : W);
	return parts.map((sl, i) => `<div class="blk"><p class="bl">${label(v, s)}${parts.length > 1 ? ` (Teil ${i + 1} von ${parts.length})` : ''}</p>${seg(`jpg/${s.name}.jpg`, sl)}</div>`).join('');
}
function mobileRows(v, list) {
	// Abschnitte aller Handy-Bilder einer Gruppe nacheinander, drei je Zeile.
	const colW = (W - 10) / 3;
	const items = list.flatMap((s) => {
		const parts = slices(s, colW);
		return parts.map((sl, i) => ({ s, sl, t: `${s.theme}${parts.length > 1 ? `, Teil ${i + 1}/${parts.length}` : ''}` }));
	});
	const rows = [];
	for (let i = 0; i < items.length; i += 3) rows.push(items.slice(i, i + 3));
	return rows.map((r) => `<div class="blk"><p class="bl">${v.name} · ${KIND[list[0].kind] ?? ''}Handy 390 px</p><div class="mrow">${r.map((it) => `<div><p class="ml">${it.t}</p>${seg(`jpg/${it.s.name}.jpg`, it.sl)}</div>`).join('')}</div></div>`).join('');
}

// Vorschau der Warteschlange je Variante (rechter Teil des Desktop-Bilds).
const THUMB = { a: 850, b: 772, c: 880 };
const thumb = (key, shots) => {
	const s = shots.find((x) => x.key === key && x.kind === 'seite' && !x.m && x.theme === 'hell');
	const x0 = THUMB[key], y0 = 300, w = 1280 - x0, k = 57 / w;
	return `<div class="th"><img src="jpg/${s.name}.jpg" style="width:${(1280 * k).toFixed(1)}mm;margin-left:-${(x0 * k).toFixed(1)}mm;margin-top:-${(y0 * k).toFixed(1)}mm"></div>`;
};

export function pdfHtml(shots, { VARIANTS }) {
	const vbild = Object.entries(VARIANTS).map(([key, v]) => {
		const mine = shots.filter((s) => s.key === key);
		const d = (kind) => mine.filter((s) => s.kind === kind && !s.m).map((s) => desktopBlocks(v, s)).join('');
		const mo = (kind) => { const l = mine.filter((s) => s.kind === kind && s.m); return l.length ? mobileRows(v, l) : ''; };
		return `<h2 class="pb">${v.name}: Bilder</h2>${d('seite')}${mo('seite')}${d('sofort')}${mo('sofort')}${d('kubus')}${mo('kubus')}${d('zustaende')}${mo('zustaende')}`;
	}).join('');

	return `<!doctype html><html lang="de"><head><meta charset="utf-8"><title>Plätze-Warteschlange: Vorschläge</title>
<style>
@font-face { font-family: 'Inter Variable'; src: url(../inter.woff2) format('woff2'); font-weight: 100 900; }
body { font-family: 'Inter Variable', sans-serif; font-size: 10pt; line-height: 1.42; color: #18181b; margin: 0; }
h1 { font-size: 19pt; margin: 0 0 2mm; line-height: 1.15; }
h2 { font-size: 13pt; margin: 6mm 0 2mm; }
h3 { font-size: 10.5pt; margin: 4mm 0 1mm; }
p { margin: 0 0 2mm; }
ul { margin: 0 0 2mm; padding-left: 5mm; }
li { margin-bottom: 0.8mm; }
.meta { color: #52525b; font-size: 9pt; margin-bottom: 4mm; }
.dec { border: 1.5px solid #c2410c; background: #fff7ed; border-radius: 3mm; padding: 3.5mm 4.5mm; margin-bottom: 4mm; }
.dec b.big { font-size: 12pt; }
table { width: 100%; border-collapse: collapse; font-size: 8.5pt; margin: 1mm 0 3mm; }
th, td { border: 0.3mm solid #e4e4e7; padding: 1.4mm 2mm; text-align: left; vertical-align: top; }
th { background: #f4f4f5; font-weight: 650; }
td.rec, th.rec { background: #fff7ed; }
.thumbs { display: flex; gap: 7.5mm; margin: 2mm 0 1mm; }
.thumbs figure { margin: 0; width: 57mm; }
.thumbs figcaption { font-size: 8.5pt; font-weight: 650; margin-top: 1mm; }
.th { width: 57mm; height: 44mm; overflow: hidden; border: 0.3mm solid #d4d4d8; border-radius: 2mm; }
.th img { display: block; }
.pros { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 4mm; }
.pros div { border: 0.3mm solid #e4e4e7; border-radius: 2mm; padding: 2.5mm 3mm; font-size: 9pt; }
.pros div.rec { border-color: #c2410c; }
.pros h3 { margin-top: 0; }
.plus { color: #15803d; font-weight: 650; } .minus { color: #b91c1c; font-weight: 650; }
.pb { break-before: page; }
.blk { break-inside: avoid; margin-bottom: 4mm; }
.bl { font-size: 9pt; font-weight: 650; margin-bottom: 1.2mm; }
.seg { overflow: hidden; border: 0.3mm solid #d4d4d8; }
.seg img { display: block; }
.mrow { display: flex; gap: 5mm; align-items: flex-start; }
.ml { font-size: 8pt; color: #52525b; margin-bottom: 1mm; }
code { font-size: 8.8pt; }
</style></head><body>

<h1>Plätze-Ansicht: Warteschlange rechts</h1>
<p class="meta">Karte 15E7AF83 · Auftrag f-266f6c13 · Stand 3.12.2026, Runde 4 nach der Abnahme R3 · nur Gestaltung, noch nichts gebaut, Beispieldaten</p>

<div class="dec">
<p><b class="big">Bitte wählen: A, B oder C. Empfehlung: A · Rangliste.</b></p>
<ul>
<li>A setzt deine Skizze („Que: Task 1, Task 2 … als Kacheln“) wörtlich um: große Nummer pro Kachel, Kubus orange und oben.</li>
<li>Ohne Aufklappen auf der Kachel: Karten-ID als Link, Frist, Prio, geplantes Modell, Grund in Klartext.</li>
<li>Starten: Kachel auf den Kasten „Sofort-Platz“ ziehen oder „Sofort starten“ klicken. Ist er belegt, heißt der Knopf „Auf Nr. 1 setzen“; Kubus bleibt vorn.</li>
</ul>
<p style="margin:0">Zwei Fragen stehen an der Karte 15E7AF83: welche Variante, und was Knopf und Ziehen bei belegtem Sofort-Platz tun. Es gilt nur Build f-266f6c13-r4 (Bilder „r4-“); r1 bis r3 sind überholt.</p>
</div>

<div class="thumbs">
<figure>${thumb('a', shots)}<figcaption>A · Rangliste (Empfehlung)</figcaption></figure>
<figure>${thumb('b', shots)}<figcaption>B · Tabelle</figcaption></figure>
<figure>${thumb('c', shots)}<figcaption>C · Zeitleiste</figcaption></figure>
</div>

<h2>Vergleich</h2>
<table>
<tr><th></th><th class="rec">A · Rangliste</th><th>B · Tabelle</th><th>C · Zeitleiste</th></tr>
<tr><th>Kachel der Warteschlange</th><td class="rec">Karte mit großer Nummer, alle Angaben sichtbar</td><td>eine Tabellenzeile, Titel einzeilig gekürzt, Grund klein darunter</td><td>Karte auf einer Zeitleiste, Grund und Knöpfe erst nach dem Aufklappen</td></tr>
<tr><th>Reihenfolge der Vergabe</th><td class="rec">Nummer 1, 2, 3 im Kreis</td><td>Spalte #</td><td>Punkte auf der Linie, „Als Nächstes“, „Danach“</td></tr>
<tr><th>Zieh-Ziel</th><td class="rec">Kasten „Sofort-Platz“ über der Liste (kurzer Weg)</td><td>Zeile „Sofort-Platz“ links bei den Plätzen (Weg quer über die Seite)</td><td>Linie „Jetzt“ oben in der Zeitleiste</td></tr>
<tr><th>Knopf</th><td class="rec">„Sofort starten“ mit Text in jeder startbaren Kachel; 1 Klick (Handy 2 mit Sprung)</td><td>kleiner Knopf „▶ Start“ am Zeilenende; 1 Klick (Handy 2 mit Reiter)</td><td>„Jetzt starten“ nach dem Aufklappen, dazu „Karte öffnen“; 2 Klicks</td></tr>
<tr><th>Sofort-Platz schon belegt</th><td class="rec">Knopf heißt „Auf Nr. 1 setzen“ (wartet Kubus: „Auf Nr. 2 setzen“); Ziehen auf den Kasten tut dasselbe</td><td>Knopf heißt „Nr. 1“; Ziehen auf die Zeile tut dasselbe</td><td>nach dem Aufklappen „Auf Nr. 1 setzen“; Ziehen auf die Linie tut dasselbe</td></tr>
<tr><th>Handy 390 px</th><td class="rec">Auffällige Plätze, dann Warteschlange darunter; Sprunglink</td><td>Reiter „Plätze | Warteschlange“, nur eins sichtbar</td><td>Plätze als eine Übersicht, darunter die Zeitleiste</td></tr>
<tr><th>Bei 20 und mehr Aufträgen</th><td class="rec">mittel: lange Spalte</td><td><b>am besten</b>: dicht</td><td>schwächer: Zeitleiste wird lang</td></tr>
<tr><th>Bauaufwand PWA</th><td class="rec">klein: bekannte Kachel, neue Nummer und Kasten</td><td>mittel: Tabelle und Reiter neu</td><td>mittel: Zeitleiste und Aufklappen neu</td></tr>
</table>

<h2 class="pb">Vor- und Nachteile</h2>
<div class="pros">
<div class="rec"><h3>A · Rangliste (Empfehlung)</h3>
<p><span class="plus">+</span> deine Skizze wörtlich, Nummer sofort lesbar</p>
<p><span class="plus">+</span> Zieh-Ziel direkt über der Liste, kurzer Weg</p>
<p><span class="plus">+</span> Knopf mit Text, auch per Tastatur und Bildschirmleser klar</p>
<p><span class="plus">+</span> gleiche Kachelform wie die Plätze</p>
<p><span class="minus">−</span> braucht viel Höhe, bei vielen Aufträgen lange Spalte</p>
<p><span class="minus">−</span> mehrere gleiche Knöpfe untereinander</p></div>
<div><h3>B · Tabelle</h3>
<p><span class="plus">+</span> am dichtesten, gut bei vielen Aufträgen</p>
<p><span class="plus">+</span> Sofort-Platz steht bei den anderen Plätzen, wo er hingehört</p>
<p><span class="plus">+</span> Handy: Reiter, keine lange Seite</p>
<p><span class="minus">−</span> Titel wird gekürzt</p>
<p><span class="minus">−</span> langer Zieh-Weg von rechts nach links</p>
<p><span class="minus">−</span> kleiner Knopf, leichter zu übersehen; Handy zeigt Plätze und Warteschlange nie zusammen (weicht von „unter den Plätzen“ ab)</p></div>
<div><h3>C · Zeitleiste</h3>
<p><span class="plus">+</span> zeigt am klarsten „was kommt wann“</p>
<p><span class="plus">+</span> großes Zieh-Ziel „Jetzt“, gut zu treffen</p>
<p><span class="plus">+</span> ruhig: nur ein Hauptknopf sichtbar</p>
<p><span class="minus">−</span> Starten braucht 2 Klicks (aufklappen, starten)</p>
<p><span class="minus">−</span> Grund steht erst nach dem Aufklappen</p>
<p><span class="minus">−</span> neue Form, die es sonst in der App nicht gibt</p></div>
</div>

<h2>In allen drei Varianten gleich</h2>
<ul>
<li><b>Kachelinhalt nach deinem Wortlaut:</b> Karten-ID als Link (wie bisher, unterstrichen), darunter klein der Titel, Projekt, <b>Frist</b>, <b>Prio</b> (Kubus als „Prio 1 · Kubus“ orange gefüllt mit Stern und orangem Rand, Prio 2 umrandet, Prio 3 grau), <b>geplantes Modell</b> (z. B. Sonnet 5.5, Opus 5.5) und der Grund in Klartext (A und B immer sichtbar, C nach dem Aufklappen; z. B. „Bekommt den zweiten Platz, der frei wird (nach Nr. 1).“). Auch die belegten Plätze zeigen wieder die Karten-ID als Link; der Kubus-Platz ist ebenfalls orange markiert.</li>
<li><b>Zahlen stimmen überein:</b> „12 Plätze: 9 belegt · 0 frei · 2 gesperrt · Codex pausiert“ und „3 warten auf einen Platz · 2 hängen fest“; die Überschrift der Warteschlange zählt genauso.</li>
<li><b>Sofort-Platz schon belegt:</b> Er arbeitet einen Auftrag nach dem anderen ab. Knopf und Ziehen starten dann nichts zusätzlich, sondern setzen den Auftrag auf Nr. 1; er bekommt den nächsten freien Platz. Das Ziel heißt dann „Sofort-Platz belegt“, beim Ziehen „Ablegen: auf Nr. 1 setzen“. Nr. 1 selbst hat keinen Knopf. <b>Wartet ein Kubus-Auftrag, bleibt er vorn:</b> der Knopf heißt dann „Auf Nr. 2 setzen“ und setzt direkt dahinter (Bilder „Kubus wartet“).</li>
<li><b>Reihenfolge der Vergabe</b> steht als Satz über der Liste: „Zuerst nach Prio (Kubus vor allem anderen), bei gleicher Prio, wer länger wartet. Nr. 1 bekommt den nächsten freien Platz.“ Aufträge, die auf dich oder einen Testlauf warten, stehen getrennt unter „Hängt fest“ ohne Nummer.</li>
<li><b>Codex-Platz eindeutig:</b> „Pausiert bis Do 10.12., 10:59: diese Woche 58 % verbraucht, nach Plan wären es erst 6 %.“ Dazu ein Balken mit Strich bei „Plan“.</li>
<li><b>Zustände</b> je Variante, Desktop und Handy: leer, Laden, Fehler beim Start mit Ursache (Mac-Runner antwortet nicht; Auftrag bleibt an seiner Stelle, ein Knopf „Erneut versuchen“), Erfolg (Sofort-Platz arbeitet, die übrigen rücken auf, Meldung als Status).</li>
<li><b>Mitglieder (z. B. Vaty), nach Berechtigungskonzept C10D41E1 Kap. 3:</b> Kopf ohne Ampel, Kontingent und Codex. Stattdessen „Plätze von Lino. Du siehst sie, weil du im Team … bist.“, die Zählzeile „0 von 11 Plätzen frei · 9 belegt · 2 gesperrt“ und der Satz „Kontingent, Codex und Sofort-Platz sieht nur Lino.“ In der Warteschlange: Nummer, Karte, Frist und Prio, kein Modell, kein Grund in Brain-Worten, kein Start, kein Ziehen. Nicht lesbare Projekte stehen als „Anderes Projekt“.</li>
</ul>

<h2>Folgen für den Bau (erst nach deiner Wahl)</h2>
<ul>
<li>Vertrag <code>contracts/seats.yaml</code>: <code>queue</code>-Einträge brauchen zusätzlich <code>rank</code> (Reihenfolge des Brain), <code>priority</code>, <code>due</code> (Frist) und <code>model</code>; die Karten-ID kommt aus <code>taskID</code>. Die PWA rechnet die Reihenfolge nicht selbst nach.</li>
<li>„Sofort starten“ braucht den Weg zum Sofort-Platz (Karten 0812C8D9, 2E48429F); bis dahin ist die Warteschlange nur Anzeige. Der Server filtert für Mitglieder (Modell, Grund, Sofort-Platz nur für Lino).</li>
</ul>

${vbild}
</body></html>`;
}
