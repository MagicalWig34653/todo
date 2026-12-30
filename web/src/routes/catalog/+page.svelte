<script lang="ts">
	let swiped = $state<string | null>(null);
	import { onMount, type Snippet } from 'svelte';
	import { Avatar } from '#lib/components/ui/avatar/index.js';
	import { Badge } from '#lib/components/ui/badge/index.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import { Dial } from '#lib/components/ui/dial/index.js';
	import { ModeTag, ZergButton, ZergFacts, ZergSurface } from '#lib/components/ui/task-mode/index.js';
	import { Legend } from '#lib/components/ui/legend/index.js';
	import { DotText } from '#lib/components/ui/dot-text/index.js';
	import { Radio } from '#lib/components/ui/radio/index.js';
	import { PageHeader } from '#lib/components/ui/page-header/index.js';
	import { StatList } from '#lib/components/ui/stat-list/index.js';
	import { Status } from '#lib/components/ui/status/index.js';
	import { Switch } from '#lib/components/ui/switch/index.js';
	import { Card, CardQuestion, DropSlot } from '#lib/components/ui/card/index.js';
	import { DotGlyph, GLYPHS, type GlyphName } from '#lib/components/ui/dot-glyph/index.js';
	import { Answer, ChoicePicker, Choices, Question } from '#lib/components/ui/question/index.js';
	import { Stepper } from '#lib/components/ui/stepper/index.js';
	import { TickSlider } from '#lib/components/ui/tick-slider/index.js';
	import { SwipeDeck } from '#lib/components/ui/swipe-deck/index.js';
	import { Toast } from '#lib/components/ui/toast/index.js';
	import { CheckToggle } from '#lib/components/ui/check-toggle/index.js';
	import { CountScreen } from '#lib/components/ui/count-screen/index.js';
	import { Swatch } from '#lib/components/ui/swatch/index.js';
	import { Checkbox } from '#lib/components/ui/checkbox/index.js';
	import { Dialog } from '#lib/components/ui/dialog/index.js';
	import { DotDisplay } from '#lib/components/ui/dot-display/index.js';
	import { EmptyState } from '#lib/components/ui/empty-state/index.js';
	import { Explainer } from '#lib/components/ui/explainer/index.js';
	import { Input } from '#lib/components/ui/input/index.js';
	import { ImageCrop } from '#lib/components/ui/image-crop/index.js';
	import { Message } from '#lib/components/ui/message/index.js';
	import { LockNote } from '#lib/components/ui/lock-note/index.js';
	import { RouteMark } from '#lib/components/ui/route-mark/index.js';
	import { FlowMap } from '#lib/components/ui/flow-map/index.js';
	import { MenuItem } from '#lib/components/ui/menu-item/index.js';
	import { ResizeHandle } from '#lib/components/ui/resize-handle/index.js';
	import { Segmented } from '#lib/components/ui/segmented/index.js';
	import { actionSlots, type FileAction } from '#lib/deploy.js';
	import { t } from '#lib/i18n/index.js';
	import { Select } from '#lib/components/ui/select/index.js';
	import { Textarea } from '#lib/components/ui/textarea/index.js';
	import { TalkKey } from '#lib/components/ui/talk-key/index.js';
	import { Ticks } from '#lib/components/ui/ticks/index.js';

	type Look = 'light' | 'cream' | 'dark';
	let crop = $state({ zoom: 1, x: 0, y: 0 });
	// The action slider of the Deploy comparison: one file per kind of difference.
	const signFiles = [
		{ id: 'new', name: 'kontakt.html', state: 'new', serverOnly: false, inPullRequest: false, write: true, fetch: false },
		{ id: 'changed', name: 'index.html', state: 'changed', serverOnly: false, inPullRequest: false, write: true, fetch: true },
		{ id: 'conflict', name: 'styles.css', state: 'conflict', serverOnly: false, inPullRequest: false, write: true, fetch: true },
		{ id: 'server', name: 'info.php', state: 'serverOnly', serverOnly: true, inPullRequest: false, write: true, fetch: true }
	];
	let signChoice = $state<Record<string, FileAction>>({ new: 'upload', changed: 'fetch', conflict: 'skip', server: 'skip' });
	const look = (): Look => (document.documentElement.classList.contains('dark') ? 'dark' : document.documentElement.classList.contains('cream') ? 'cream' : 'light');
	let mode = $state<Look>('light');
	let range = $state<'week' | 'month' | 'year'>('week');
	let view = $state<'board' | 'list'>('board');
	let dialogOpen = $state(false);
	let answered = $state(false);
	let done = $state(false);
	let waiting = $state(false);
	let switched = $state(false);
	let count = $state(1);
	let offline = $state(true);
	let volume = $state(12);
	let message = $state<'short' | 'undo' | null>(null);
	let yesNo = $state<string | null>(null);
	let picked = $state<string | null>(null);
	const choices = ['Als Fenster an der Seite', 'Auf einer eigenen Seite'];
	const glyphNames: Record<GlyphName, string> = { left: 'Links', right: 'Rechts', dash: 'Nichts', bang: 'Achtung', check: 'Erledigt', trash: 'Löschen' };

	const ranges = [
		{ value: 'week', label: 'Woche' },
		{ value: 'month', label: 'Monat' },
		{ value: 'year', label: 'Jahr' }
	] as const;
	const series = {
		week: [3, 5, 2, 6, 8, 4, 7],
		month: Array.from({ length: 22 }, (_, i) => Math.round(2 + i / 3 + 2.5 * Math.sin(i * 0.9))),
		year: [4, 5, 7, 6, 8, 9, 7, 8, 10, 9, 11, 10]
	};
	const total = $derived(series[range].reduce((a, b) => a + b, 0));

	onMount(() => {
		mode = look();
		const observer = new MutationObserver(() => (mode = look()));
		observer.observe(document.documentElement, { attributeFilter: ['class'] });
		return () => observer.disconnect();
	});
	function paint(next: Look) {
		document.documentElement.classList.toggle('dark', next === 'dark');
		document.documentElement.classList.toggle('cream', next === 'cream');
	}

	/** Runs the loading state once, so it can be tried out. */
	function load() {
		waiting = true;
		setTimeout(() => (waiting = false), 1600);
	}
	let columnWidth = $state(220);
</script>

{#snippet decks()}
	<div class="grid gap-4 sm:grid-cols-2">
		<SwipeDeck behind={2} labels={{ yes: 'Ja', no: 'Nein', later: 'Später' }} onswipe={(a) => (swiped = a)}>
			<Card><div data-swipe-handle><span class="font-semibold">Stapel mit zwei Karten dahinter</span></div><p class="text-muted-foreground text-sm" data-testid="swiped">{swiped ?? 'Nach rechts, links oder unten ziehen.'}</p></Card>
		</SwipeDeck>
		<SwipeDeck labels={{ later: 'Später' }} onswipe={() => undefined}>
			<Card><div data-swipe-handle><span class="font-semibold">Letzte Karte, nur „Später“</span></div></Card>
		</SwipeDeck>
	</div>
{/snippet}

{#snippet taskModes()}
	<div class="flex flex-wrap items-center gap-3">
		<ModeTag mode="fast" />
		<ModeTag mode="zerg" />
		<ZergButton label="Zerg it" />
	</div>
	<div class="relative isolate flex flex-col gap-3 rounded-2xl p-4" data-zerg>
		<ZergSurface />
		<ZergSurface strip />
		<ZergFacts agents={7} quotaPercent={12} />
	</div>
{/snippet}

{#snippet block(id: string, title: string, note: string, code: string, body: Snippet)}
	<section class="flex min-w-0 flex-col gap-3" data-testid={`block-${id}`} {id}>
		<div>
			<h2 class="text-lg font-semibold">{title}</h2>
			<p class="text-muted-foreground text-sm">{note}</p>
		</div>
		<Card class="flex flex-col gap-5">{@render body()}</Card>
		<pre class="surface-well overflow-x-auto rounded-xl px-3 py-2 font-mono text-xs leading-relaxed">{code}</pre>
	</section>
{/snippet}

{#snippet state(name: string, content: Snippet)}
	<div class="flex min-w-0 flex-col items-start gap-2">
		<span class="label-mono">{name}</span>
		{@render content()}
	</div>
{/snippet}

<main class="bg-background mx-auto flex max-w-5xl flex-col gap-9 px-4 py-6 sm:px-6">
	<header class="flex flex-wrap items-end justify-between gap-3">
		<div>
			<h1 class="text-3xl font-light tracking-tight">Komponentenkatalog</h1>
			<p class="text-muted-foreground text-sm">Alle Bausteine der Oberfläche mit ihren Zuständen. Nur in der Entwicklung sichtbar.</p>
		</div>
		<Segmented label="Darstellung" value={mode} options={[{ value: 'light', label: 'Hellgrau' }, { value: 'cream', label: 'Creme' }, { value: 'dark', label: 'Dunkel' }]} onchange={paint} />
	</header>

	{#snippet talkKeys()}
		<div class="flex flex-wrap items-start gap-x-6 gap-y-4" data-testid="talk-states">
			{#snippet normal()}<TalkKey label="Mit dem Brain sprechen" short="Sprechen" />{/snippet}
			{#snippet hover()}<TalkKey label="Mit dem Brain sprechen" short="Sprechen" data-state="hover" />{/snippet}
			{#snippet pressed()}<TalkKey label="Mit dem Brain sprechen" short="Sprechen" data-state="pressed" />{/snippet}
			{#snippet focus()}<TalkKey label="Mit dem Brain sprechen" short="Sprechen" data-state="focus" />{/snippet}
			{#snippet warn()}<TalkKey label="Mit dem Brain sprechen: Mac offline" short="Sprechen" warning />{/snippet}
			{#snippet off()}<TalkKey label="Mit dem Brain sprechen" short="Sprechen" disabled />{/snippet}
			{@render state('Normal', normal)}
			{@render state('Überfahren', hover)}
			{@render state('Gedrückt', pressed)}
			{@render state('Fokus', focus)}
			{#snippet small()}<TalkKey label="Mit dem Brain sprechen" small />{/snippet}
			{@render state('Mit Hinweis', warn)}
			{@render state('Gesperrt', off)}
			{@render state('Klein, in der Handy-Leiste', small)}
		</div>
	{/snippet}

	{#snippet keys()}
		<div class="flex flex-wrap items-start gap-x-5 gap-y-4" data-testid="key-states">
			{#snippet normal()}<Button data-testid="key-normal">Neue Aufgabe</Button>{/snippet}
			{#snippet hover()}<Button data-state="hover">Neue Aufgabe</Button>{/snippet}
			{#snippet pressed()}<Button data-state="pressed">Neue Aufgabe</Button>{/snippet}
			{#snippet focus()}<Button data-state="focus">Neue Aufgabe</Button>{/snippet}
			{#snippet off()}<Button disabled>Neue Aufgabe</Button>{/snippet}
			{#snippet busy()}<Button loading>Neue Aufgabe</Button>{/snippet}
			{#snippet failed()}<div class="flex flex-col gap-1"><Button variant="secondary" aria-invalid="true">Erneut senden</Button><span class="text-destructive text-xs" role="alert">Nicht gesendet.</span></div>{/snippet}
			{@render state('Normal', normal)}
			{@render state('Überfahren', hover)}
			{@render state('Gedrückt', pressed)}
			{@render state('Fokus', focus)}
			{@render state('Gesperrt', off)}
			{@render state('Lädt', busy)}
			{@render state('Fehler', failed)}
		</div>
		<div class="flex flex-wrap items-center gap-3">
			<Button onclick={load} loading={waiting} data-testid="key-try">Ausprobieren</Button>
			<Button variant="secondary">Nebentaste</Button>
			<Button variant="talk">Antworten</Button>
			<Button variant="destructive">Löschen</Button>
			<Button variant="ghost">Flach</Button>
			<Button variant="link">Verweis</Button>
			<Button size="sm" variant="secondary">Klein</Button>
			<Button size="lg">Groß</Button>
		</div>
	{/snippet}
	{@render block('button', 'Taste', 'Steht 4 px hoch, hebt sich beim Überfahren auf 6 px, sinkt beim Drücken auf 1 px.', '<Button loading={saving} onclick={save}>Neue Aufgabe</Button>\n<Button variant="secondary">Nebentaste</Button>', keys)}
	{@render block('talk-key', 'Sprechtaste', 'Immer orange.', '<TalkKey label="Mit dem Brain sprechen" short="Sprechen" />', talkKeys)}

	{#snippet taskCards()}
		<div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
			{#snippet normal()}
				<Card data-testid="card-normal" onclick={() => (done = !done)} aria-pressed={done}>
					<span class="block font-semibold">Warenkorb bauen</span>
					<span class="mt-2 flex items-center justify-between gap-2"><span class="text-muted-foreground font-mono text-xs">23. Dez.</span><Ticks percent={done ? 100 : 66} aria-label="Fortschritt" /></span>
				</Card>
			{/snippet}
			{#snippet hover()}<Card data-state="hover" onclick={() => {}}><span class="font-semibold">Produktbilder</span></Card>{/snippet}
			{#snippet pressed()}<Card data-state="pressed" onclick={() => {}}><span class="font-semibold">Impressum</span></Card>{/snippet}
			{#snippet focus()}<Card data-state="focus" onclick={() => {}}><span class="font-semibold">Versandkosten</span></Card>{/snippet}
			{#snippet off()}<Card disabled onclick={() => {}}><span class="font-semibold">Archivierte Karte</span></Card>{/snippet}
			{#snippet busy()}<Card loading data-testid="card-loading" class="w-full" />{/snippet}
			{#snippet empty()}<Card class="w-full"><span class="text-muted-foreground text-sm">Noch keine Beschreibung.</span></Card>{/snippet}
			{#snippet failed()}<Card class="w-full"><span class="text-destructive text-sm" role="alert">Die Karte konnte nicht geladen werden.</span></Card>{/snippet}
			{@render state('Normal (anklickbar)', normal)}
			{@render state('Überfahren', hover)}
			{@render state('Gedrückt', pressed)}
			{@render state('Fokus', focus)}
			{@render state('Gesperrt', off)}
			{@render state('Lädt', busy)}
			{@render state('Leer', empty)}
			{@render state('Fehler', failed)}
		</div>
	{/snippet}
	{@render block('card', 'Karte', 'Als Knopf oder Verweis hebt sie sich beim Überfahren und gibt beim Drücken nach.', '<Card onclick={open} loading={!task}>{task.title}</Card>', taskCards)}

	{#snippet switches()}
		<div class="flex flex-wrap items-start gap-5">
			{#snippet normal()}<Segmented label="Zeitraum" bind:value={range} options={[...ranges]} />{/snippet}
			{#snippet two()}<Segmented label="Ansicht" bind:value={view} options={[{ value: 'board', label: 'Board' }, { value: 'list', label: 'Liste' }]} />{/snippet}
			{#snippet off()}<Segmented label="Zeitraum, gesperrt" value="week" disabled options={[...ranges]} />{/snippet}
			{#snippet busy()}<Segmented label="Zeitraum, lädt" value="month" loading options={[...ranges]} />{/snippet}
			{@render state('Normal', normal)}
			{#snippet mark(value: 'board' | 'list')}{#if value === 'list'}<Badge class="ml-1.5" variant="count">2</Badge>{/if}{/snippet}
			{#snippet counted()}<Segmented label="Ansicht mit Zahl" bind:value={view} options={[{ value: 'board', label: 'Board' }, { value: 'list', label: 'Chat' }]} extra={mark} />{/snippet}
			{@render state('Zwei Werte', two)}
			{@render state('Mit Zahl', counted)}
			{@render state('Gesperrt', off)}
			{@render state('Lädt', busy)}
			{#snippet signs()}
				<div class="flex flex-col gap-9 pt-9">
					{#each signFiles as file (file.id)}
						{@const slots = actionSlots(file)}
						<Segmented label={`Aktion für ${file.name}`} value={signChoice[file.id]} onchange={(next: FileAction) => (signChoice[file.id] = next)}
							options={slots.map((slot) => slot && { value: slot.value, glyph: slot.glyph, tone: slot.tone, label: t(slot.label), testid: `sign-${file.id}-${slot.value}` })} />
					{/each}
				</div>
			{/snippet}
			{@render state('Zeichen statt Wörtern', signs)}
		</div>
	{/snippet}
	{@render block('segmented', 'Umschalter', 'Die gewählte Stellung ist eine Taste, die hinübergleitet.', '<Segmented label="Zeitraum" bind:value={range} options={ranges} />', switches)}

	{#snippet menu()}
		<div class="surface-well flex max-w-xs flex-col gap-0.5 rounded-2xl p-1.5">
			<MenuItem onclick={() => {}}>Umbenennen</MenuItem>
			<MenuItem onclick={() => {}} state="hover">Überfahren</MenuItem>
			<MenuItem onclick={() => {}} state="pressed">Gedrückt</MenuItem>
			<MenuItem onclick={() => {}} pressed={true}>Ausgewählt</MenuItem>
			<MenuItem onclick={() => {}} disabled title="Dir fehlt die Berechtigung.">Gesperrt</MenuItem>
			<MenuItem onclick={() => {}} loading>Wird verschoben</MenuItem>
			<MenuItem onclick={() => {}} danger>Löschen</MenuItem>
		</div>
	{/snippet}
	{@render block('menu-item', 'Menüzeile', 'Flach; beim Drücken gibt sie 1 px nach.', '<MenuItem onclick={rename} loading={saving}>Umbenennen</MenuItem>', menu)}

	{#snippet inputs()}
		<div class="grid gap-4 sm:grid-cols-2">
			{#snippet normal()}<Input aria-label="Titel" value="Bezahlseite gestalten" />{/snippet}
			{#snippet empty()}<Input aria-label="Titel, leer" placeholder="Was ist zu tun?" />{/snippet}
			{#snippet hover()}<Input aria-label="Titel, überfahren" data-state="hover" placeholder="Überfahren" />{/snippet}
			{#snippet focus()}<Input aria-label="Titel, Fokus" data-state="focus" placeholder="Fokus" />{/snippet}
			{#snippet off()}<Input aria-label="Titel, gesperrt" disabled value="Nur lesen" />{/snippet}
			{#snippet busy()}<Input aria-label="Titel, lädt" loading />{/snippet}
			{#snippet failed()}<div class="flex w-full flex-col gap-1"><Input aria-label="E-Mail" aria-invalid="true" value="mara@" /><span class="text-destructive text-xs" role="alert">Die Adresse ist unvollständig.</span></div>{/snippet}
			{#snippet long()}<Textarea aria-label="Notiz" placeholder="Notiz" />{/snippet}
			{@render state('Normal', normal)}
			{@render state('Leer', empty)}
			{@render state('Überfahren', hover)}
			{@render state('Fokus', focus)}
			{@render state('Gesperrt', off)}
			{@render state('Lädt', busy)}
			{@render state('Fehler', failed)}
			{@render state('Mehrzeilig', long)}
			{#snippet file()}<Input type="file" aria-label="Datei" data-testid="file-try" />{/snippet}
			{#snippet fileOff()}<Input type="file" aria-label="Datei, gesperrt" disabled />{/snippet}
			{#snippet fileBusy()}<Input type="file" aria-label="Datei, lädt" loading />{/snippet}
			{@render state('Datei', file)}
			{@render state('Datei, gesperrt', fileOff)}
			{@render state('Datei, lädt', fileBusy)}
		</div>
	{/snippet}
	{@render block('input', 'Eingabefeld', 'Eine Mulde im Gehäuse.', '<Input bind:value={title} placeholder="Was ist zu tun?" aria-invalid={!valid} />', inputs)}

	{#snippet explainers()}
		<Explainer text="Hier stehen Aufgaben ohne Projekt. Zieh sie auf ein Projekt, um sie einzuordnen." />
	{/snippet}
	{@render block('explainer', 'Erklärung', 'Ein Satz zur Seite, der Rest hinter „Mehr erfahren“.', '<Explainer text={t(\'inbox.explainer\')} />', explainers)}

	{#snippet selects()}
		<div class="flex flex-wrap items-start gap-5">
			{#snippet normal()}<Select aria-label="Spalte"><option>Offen</option><option>In Arbeit</option></Select>{/snippet}
			{#snippet off()}<Select aria-label="Spalte, gesperrt" disabled><option>Erledigt</option></Select>{/snippet}
			{#snippet busy()}<Select aria-label="Spalte, lädt" loading><option>Offen</option></Select>{/snippet}
			{#snippet empty()}<Select aria-label="Projekt"><option value="">Kein Projekt</option></Select>{/snippet}
			{#snippet failed()}<div class="flex flex-col gap-1"><Select aria-label="Zuständig" aria-invalid="true"><option value="">Bitte wählen</option></Select><span class="text-destructive text-xs" role="alert">Bitte eine Person wählen.</span></div>{/snippet}
			{#snippet check()}<div class="flex items-center gap-3"><Checkbox aria-label="Offen" /><Checkbox aria-label="Erledigt" checked /><Checkbox aria-label="Gesperrt" disabled /></div>{/snippet}
			{@render state('Normal', normal)}
			{@render state('Gesperrt', off)}
			{@render state('Lädt', busy)}
			{@render state('Leer', empty)}
			{@render state('Fehler', failed)}
			{@render state('Häkchen', check)}
		</div>
	{/snippet}
	{@render block('select', 'Auswahl', 'Eine flache Taste; die Liste kommt vom Gerät.', '<Select bind:value={column}><option value="open">Offen</option></Select>', selects)}

	{#snippet dialogs()}
		<div><Button variant="secondary" onclick={() => ((answered = false), (dialogOpen = true))} data-testid="dialog-open">Dialog öffnen</Button></div>
		<Dialog bind:open={dialogOpen} title="Aufgabe löschen?" testid="catalog-dialog">
			{#if answered}
				<EmptyState title="Gelöscht." />
			{:else}
				<p class="text-sm">Die Aufgabe und ihre Kommentare gehen verloren.</p>
				<div class="mt-4 flex justify-end gap-3">
					<Button variant="secondary" onclick={() => (dialogOpen = false)}>Abbrechen</Button>
					<Button variant="destructive" onclick={() => (answered = true)}>Löschen</Button>
				</div>
			{/if}
		</Dialog>
	{/snippet}
	{@render block('dialog', 'Dialog', 'Schließt mit Escape und Klick daneben; der Fokus bleibt drin.', '<Dialog bind:open title="Aufgabe löschen?">…</Dialog>', dialogs)}

	{#snippet displays()}
		<div class="flex flex-col gap-5">
			{#snippet normal()}
				<div class="flex w-full flex-col gap-3" data-testid="display-normal">
					<Segmented class="self-start" label="Zeitraum der Anzeige" bind:value={range} options={[...ranges]} />
					<DotDisplay series={series[range]} value={total} label="Erledigt" summary={`${total} Aufgaben erledigt`} />
				</div>
			{/snippet}
			{#snippet busy()}<div class="flex w-full flex-col"><DotDisplay value={0} label="Erledigt" loading /></div>{/snippet}
			{#snippet empty()}<div class="flex w-full flex-col"><DotDisplay value={0} label="Erledigt" series={[0, 0, 0]} empty="Noch nichts erledigt." /></div>{/snippet}
			{#snippet failed()}<div class="flex w-full flex-col"><DotDisplay value={0} label="Erledigt" error="Die Zahlen konnten nicht geladen werden." /></div>{/snippet}
			{@render state('Normal (überfahren: Punkte wachsen)', normal)}
			{@render state('Lädt', busy)}
			{@render state('Leer', empty)}
			{#snippet ahead()}
				<div class="flex w-full flex-col gap-2">
					<DotDisplay data-testid="display-planned" series={series.month} value={181} label="Erledigt" highlight={0} planned={[2, 1, 3, 1, 2]} late={[0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]} labels={['1. Dez.', '8. Dez.', '15. Dez.', '22. Dez.', '29. Dez.']}>
						<StatList class="mt-2" items={[{ label: 'Offen', value: 11 }, { label: 'In Arbeit', value: 4 }, { label: 'Überfällig', value: 1, alert: true }]} />
					</DotDisplay>
					<Legend items={[{ mark: 'done', label: 'Erledigt' }, { mark: 'planned', label: 'Geplant' }, { mark: 'late', label: 'Zu spät' }]} />
				</div>
			{/snippet}
			{@render state('Fehler', failed)}
			{@render state('Mit Geplantem und Verspätetem', ahead)}
		</div>
	{/snippet}
	{@render block('dot-display', 'Punkte-Display', 'Kennzahl mit Verlauf als Punkten. Im Ruhezustand bewegt sich nichts.', '<DotDisplay series={perDay} value={done} label="Erledigt" loading={!stats} />', displays)}

	{#snippet bars()}
		<div class="flex flex-wrap items-start gap-6">
			{#snippet normal()}<Ticks percent={66} aria-label="Fortschritt 66 Prozent" />{/snippet}
			{#snippet signal()}<Ticks percent={66} marks={{ 7: 'signal' }} aria-label="Wartet auf dich" />{/snippet}
			{#snippet late()}<Ticks percent={80} marks={{ 9: 'alert' }} aria-label="Zu spät" />{/snippet}
			{#snippet empty()}<Ticks percent={0} aria-label="Noch nicht begonnen" />{/snippet}
			{#snippet busy()}<Ticks percent={0} loading aria-label="Fortschritt lädt" />{/snippet}
			{#snippet upright()}<div class="h-32"><Ticks percent={60} count={16} vertical aria-label="Heute 60 Prozent" /></div>{/snippet}
			{@render state('Normal', normal)}
			{@render state('Wartet auf dich', signal)}
			{@render state('Zu spät', late)}
			{@render state('Leer', empty)}
			{@render state('Lädt', busy)}
			{@render state('Senkrecht', upright)}
		</div>
	{/snippet}
	{@render block('ticks', 'Striche', 'Fortschritt; der Wert steht immer auch im Namen oder daneben.', '<Ticks percent={66} marks={{ 7: "signal" }} aria-label="Fortschritt" />', bars)}

	{#snippet lanes()}
		<div class="grid gap-4 sm:grid-cols-4">
			{#snippet head()}Offen{/snippet}
			<CountScreen count={3} title={head} />
			{#snippet head2()}In Arbeit{/snippet}
			<CountScreen count={2} tone="signal" title={head2} />
			{#snippet head3()}Erledigt{/snippet}
			<CountScreen count={13} tone="muted" title={head3} />
			{#snippet head4()}Lädt{/snippet}
			<CountScreen count={0} loading title={head4} />
		</div>
	{/snippet}
	{@render block('count-screen', 'Spaltenkopf', 'Name und Anzahl auf dunklem Glas, die Anzahl auch als Punkte.', '<CountScreen count={2} tone="signal" title={name} />', lanes)}

	{#snippet stateCards()}
		<div class="grid gap-4 sm:grid-cols-3">
			{#snippet waiting()}<Card lifts signal>Wartet auf deine Antwort</Card>{/snippet}
			{#snippet checked()}<Card lifts hatched>Wird geprüft</Card>{/snippet}
			{#snippet checks()}
				<div class="flex items-center gap-3">
					<CheckToggle checked={false} aria-label="Erledigen" />
					<CheckToggle checked={false} priority={3} aria-label="Erledigen, hohe Priorität" />
					<CheckToggle checked aria-label="Wieder öffnen" />
					<CheckToggle checked={false} disabled aria-label="Nur lesen" />
				</div>
			{/snippet}
			{@render state('Wartet auf dich', waiting)}
			{#snippet late()}<Card lifts late>Zu spät</Card>{/snippet}
			{@render state('In Prüfung', checked)}
			{@render state('Zu spät', late)}
			{@render state('Haken', checks)}
			{#snippet checkStates()}
				<div class="flex items-center gap-3">
					<CheckToggle checked={false} data-state="hover" aria-label="Erledigen, überfahren" />
					<CheckToggle checked={false} data-state="pressed" aria-label="Erledigen, gedrückt" />
					<CheckToggle checked={false} data-state="focus" aria-label="Erledigen, Fokus" />
				</div>
			{/snippet}
			{@render state('Haken: überfahren, gedrückt, Fokus', checkStates)}
			{#snippet openCard()}<Card lifts class="flex w-full flex-col gap-2" data-testid="card-open"><span class="font-semibold" data-title>Produktbilder</span><Ticks percent={40} count={8} aria-label="Fortschritt 40 Prozent" /></Card>{/snippet}
			{#snippet doneCard()}<Card lifts done class="flex w-full flex-col gap-2" data-testid="card-done"><span class="font-semibold" data-title>Startseite</span><Ticks percent={100} count={8} aria-label="Erledigt" /></Card>{/snippet}
			{#snippet movingCard()}<Card lifts dragging class="w-full" data-testid="card-moving"><span class="font-semibold" data-title>Impressum</span></Card>{/snippet}
			{#snippet askingCard()}
				<Card lifts signal class="flex w-full flex-col gap-2" data-testid="card-question-block">
					<span class="font-semibold" data-title>Warenkorb bauen</span>
					<CardQuestion prompt="Seitenfenster oder eigene Seite?" onanswer={() => {}} />
				</Card>
			{/snippet}
			{#snippet askingNarrow()}
				<Card lifts signal class="flex w-full flex-col gap-2">
					<span class="font-semibold" data-title>Warenkorb bauen</span>
					<CardQuestion prompt="" compact />
				</Card>
			{/snippet}
			{#snippet alarmCard()}
				<Card lifts signal class="flex w-full flex-col gap-2">
					<span class="font-semibold" data-title>Sicherheitsalarme: Mac und VM132</span>
					<CardQuestion alarm prompt="Neue Anmeldung an deinem Mac. Warst du das?" onanswer={() => {}} />
				</Card>
			{/snippet}
			{#snippet dropBox()}<DropSlot class="w-full" data-testid="drop-slot-box" />{/snippet}
			{#snippet dropLine()}<DropSlot line class="w-full" data-testid="drop-slot-line" />{/snippet}
			{@render state('Offen', openCard)}
			{@render state('Erledigt', doneCard)}
			{@render state('Beim Verschieben', movingCard)}
			{@render state('Mit Frage', askingCard)}
			{@render state('Sicherheitsalarm', alarmCard)}
			{@render state('Mit Frage, schmale Karte', askingNarrow)}
			{@render state('Ablagestelle, leere Spalte', dropBox)}
			{@render state('Ablagestelle, zwischen Karten', dropLine)}
		</div>
	{/snippet}
	{@render block('task-card', 'Karte mit Zustand', 'Gelber Rand: wartet auf dich. Roter Rand: zu spät. Schraffiert: in Prüfung. Erledigt: leise Schrift.', '<Card lifts signal hatched>…</Card>  <CheckToggle checked priority={2} />', stateCards)}
	{@render block('task-mode', 'Kartenmodus', 'Schnellspur als Marke; Zerg als laute Taste, bewegter violetter Grund und nur gemeldete Zahlen. Bei „Bewegung reduzieren“ steht alles still.', '<ModeTag mode="fast" /> <ZergButton label="Zerg it" />', taskModes)}

	{#snippet steppers()}
		<div class="flex flex-wrap items-start gap-x-8 gap-y-4">
			{#snippet normal()}<Stepper bind:value={count} min={1} max={3} label="Anzahl" data-testid="stepper-try" />{/snippet}
			{#snippet lower()}<Stepper value={0} label="Anzahl, kleinster Wert" />{/snippet}
			{#snippet upper()}<Stepper value={20} max={20} label="Anzahl, größter Wert" />{/snippet}
			{#snippet off()}<Stepper value={4} disabled label="Anzahl, gesperrt" />{/snippet}
			{@render state('Ausprobieren (1 bis 3)', normal)}
			{@render state('Kleinster Wert', lower)}
			{@render state('Größter Wert', upper)}
			{@render state('Gesperrt', off)}
		</div>
	{/snippet}
	{@render block('stepper', 'Anzahl', 'Für kleine Mengen, mit Minus und Plus.', '<Stepper bind:value={count} min={1} max={20} label="Anzahl" />', steppers)}

	{#snippet toasts()}
		<div class="flex flex-wrap items-start gap-x-8 gap-y-4">
			{#snippet short()}<Toast>Antwort gesendet</Toast>{/snippet}
			{#snippet withUndo()}
				<Toast>
					Aufgabe gelöscht
					{#snippet action()}<Button size="sm" variant="secondary">{t('cc.review.undo')}</Button>{/snippet}
				</Toast>
			{/snippet}
			{#snippet undoing()}
				<Toast>
					Aufgabe gelöscht
					{#snippet action()}<Button size="sm" variant="secondary" loading>{t('cc.review.undo')}</Button>{/snippet}
				</Toast>
			{/snippet}
			{#snippet tryOut()}
				<div class="flex min-h-24 flex-col items-start gap-3">
					<div class="flex flex-wrap gap-3">
						<Button variant="secondary" onclick={() => (message = 'short')} data-testid="toast-send">Antwort senden</Button>
						<Button variant="secondary" onclick={() => (message = 'undo')} data-testid="toast-delete">Aufgabe löschen</Button>
					</div>
					{#if message === 'short'}
						<Toast onclose={() => (message = null)} data-testid="toast-short">Antwort gesendet</Toast>
					{:else if message === 'undo'}
						<Toast data-testid="toast-undo">
							Aufgabe gelöscht
							{#snippet action()}<Button size="sm" variant="secondary" onclick={() => (message = null)}>{t('cc.review.undo')}</Button>{/snippet}
						</Toast>
					{/if}
				</div>
			{/snippet}
			{@render state('Kurze Meldung', short)}
			{@render state('Mit „Rückgängig“', withUndo)}
			{@render state('Wird zurückgenommen', undoing)}
			{@render state('Ausprobieren: geht nach 3 Sekunden', tryOut)}
		</div>
	{/snippet}
	{@render block('toast', 'Meldung', 'Kurz und im Klartext. „Rückgängig“ statt vorher zu fragen.', '<Toast onclose={close}>Antwort gesendet</Toast>', toasts)}

	{#snippet messages()}
		<div class="grid items-start gap-4 sm:grid-cols-2">
			{#snippet note()}<Message class="w-full" title="Morgen sind 4 Aufgaben fällig">Zwei davon haben noch niemanden.</Message>{/snippet}
			{#snippet error()}
				<Message class="w-full" tone="error" title="Keine Verbindung">
					Deine Änderungen bleiben hier gespeichert.
					{#snippet action()}<Button size="sm" variant="secondary">{t('common.retry')}</Button>{/snippet}
				</Message>
			{/snippet}
			{#snippet tryOut()}
				<div class="flex w-full flex-col items-start gap-3">
					{#if offline}
						<Message class="w-full" tone="error" title="Keine Verbindung" data-testid="message-try">
							Deine Änderungen bleiben hier gespeichert.
							{#snippet action()}<Button size="sm" variant="secondary" onclick={() => (offline = false)}>{t('common.retry')}</Button>{/snippet}
						</Message>
					{:else}
						<Button variant="secondary" onclick={() => (offline = true)}>Fehler zeigen</Button>
					{/if}
				</div>
			{/snippet}
			{@render state('Hinweis', note)}
			{@render state('Fehler mit Ausweg', error)}
			{@render state('Ausprobieren', tryOut)}
		</div>
	{/snippet}
	{@render block('message', 'Hinweis und Fehler', 'Bleibt stehen, bis es erledigt ist. Ein Fehler nennt immer den Ausweg.', '<Message tone="error" title="Keine Verbindung">…</Message>', messages)}

	{#snippet questions()}
		<div class="grid items-start gap-4 sm:grid-cols-2">
			{#snippet yesNoCard()}
				<Question class="w-full" kind={yesNo ? 'Beantwortet' : 'Frage an dich'} state={yesNo ? 'done' : 'waiting'} context="Vereinsfest" data-testid="question-yes-no">
					<h3 class="text-xl leading-tight font-semibold">Soll die Bühne auf den Hof?</h3>
					{#if yesNo}
						<Answer answer={yesNo} onchange={() => (yesNo = null)} />
					{:else}
						<Choices items={[{ key: 'Ja', label: 'Ja', primary: true }, { key: 'Nein', label: 'Nein' }]} onpick={(key) => (yesNo = key)} label="Antwort" />
					{/if}
				</Question>
			{/snippet}
			{#snippet answeredCard()}
				<Question class="w-full" kind="Beantwortet" state="done" context="Vereinsfest">
					<h3 class="text-xl leading-tight font-semibold">Soll die Bühne auf den Hof?</h3>
					<Answer answer="Nein" onchange={() => {}} />
				</Question>
			{/snippet}
			{#snippet pickCard()}
				<Question class="w-full" kind={picked ? 'Beantwortet' : 'Frage an dich'} state={picked ? 'done' : 'waiting'} context="Hofladen-Webshop" data-testid="question-pick">
					<h3 class="text-xl leading-tight font-semibold">Wo soll der Warenkorb aufgehen?</h3>
					{#if picked}
						<Answer answer={picked} onchange={() => (picked = null)} />
					{:else}
						<ChoicePicker items={choices} label="Antwort" onsend={(choice) => (picked = choice)} />
					{/if}
				</Question>
			{/snippet}
			{#snippet reviewCard()}
				<Question class="w-full" kind="Prüfen" hatched context="Herbstmarkt">
					<h3 class="text-xl leading-tight font-semibold">Der Flyer ist fertig</h3>
					<p class="text-muted-foreground">Vorderseite und Rückseite, bereit für den Druck.</p>
					<Choices items={[{ key: 'accept', label: 'Annehmen', primary: true }, { key: 'return', label: 'Zurückgeben' }]} onpick={() => {}} label="Entscheidung" />
					<Button variant="secondary" class="w-full">Flyer ansehen</Button>
				</Question>
			{/snippet}
			{#snippet busyCard()}
				<Question class="w-full" kind="Frage an dich" context="Vereinsfest">
					<h3 class="text-xl leading-tight font-semibold">Gibt es Kuchen?</h3>
					<Choices items={[{ key: 'yes', label: 'Ja', primary: true }, { key: 'no', label: 'Nein' }]} onpick={() => {}} disabled label="Antwort" />
					<p class="text-muted-foreground" role="status">Antwort wird gesendet …</p>
				</Question>
			{/snippet}
			{@render state('Ja oder nein', yesNoCard)}
			{@render state('Beantwortet', answeredCard)}
			{@render state('Mehrere Möglichkeiten', pickCard)}
			{@render state('Prüfung', reviewCard)}
			{@render state('Wird gesendet', busyCard)}
		</div>
	{/snippet}
	{@render block('question', 'Frage', 'Alles, was auf dich wartet, trägt Gelb. Beantwortet verschwindet die Farbe.', '<Question kind="Frage an dich" {context}>\n  <Choices items={choices} onpick={answer} />\n</Question>', questions)}

	{#snippet sliders()}
		<div class="grid gap-4 sm:grid-cols-2">
			{#snippet normal()}<div class="w-full" data-testid="tick-slider-try"><TickSlider bind:value={volume} aria-label="Lautstärke" /></div>{/snippet}
			{#snippet focus()}<TickSlider value={20} aria-label="Lautstärke, Fokus" class="outline-ring outline-3 outline-offset-3" />{/snippet}
			{#snippet empty()}<TickSlider value={0} aria-label="Lautstärke, aus" />{/snippet}
			{#snippet off()}<TickSlider value={8} disabled aria-label="Lautstärke, gesperrt" />{/snippet}
			{@render state('Ausprobieren', normal)}
			{@render state('Fokus', focus)}
			{@render state('Ganz leise', empty)}
			{@render state('Gesperrt', off)}
		</div>
	{/snippet}
	{@render block('tick-slider', 'Strichregler', 'Ziehen, tippen oder mit den Pfeiltasten.', '<TickSlider bind:value={volume} aria-label="Lautstärke" />', sliders)}

	{#snippet glyphs()}
		<div class="flex flex-wrap items-start gap-6">
			{#each Object.keys(GLYPHS) as name (name)}
				<div class="flex flex-col items-center gap-2"><span class="surface-screen grid size-12 place-items-center rounded-xl"><DotGlyph name={name as GlyphName} /></span><span class="label-mono">{glyphNames[name as GlyphName]}</span></div>
			{/each}
		</div>
	{/snippet}
	{@render block('dot-glyph', 'Zeichen aus Punkten', 'Kleine Bilder aus Punkten für Umschalter, die ein Zeichen statt eines Worts zeigen.', '<DotGlyph name="bang" />', glyphs)}

	{#snippet picks()}
		<div class="flex flex-col gap-4">
			<div class="flex gap-2">
				<Swatch color="var(--ui-accent)" selected aria-label="Akzent" />
				<Swatch color="var(--signal)" aria-label="Gelb" />
				<Swatch color="var(--alert)" aria-label="Orange" />
			</div>
			<div class="flex flex-wrap items-center gap-2" data-testid="swatch-states">
				<span class="label-mono">Überfahren, gedrückt, Fokus, gesperrt</span>
				<Swatch color="var(--signal)" data-state="hover" aria-label="Gelb, überfahren" />
				<Swatch color="var(--signal)" data-state="pressed" aria-label="Gelb, gedrückt" />
				<Swatch color="var(--signal)" data-state="focus" aria-label="Gelb, Fokus" />
				<Swatch class="opacity-50" color="var(--signal)" disabled aria-label="Gelb, gesperrt" />
			</div>
		</div>
	{/snippet}
	{@render block('swatch-tabs', 'Farbfeld', 'Farben wählen.', '<Swatch color={c} selected />', picks)}

	{#snippet badges()}
		<div class="flex flex-wrap items-start gap-6">
			{#snippet count()}<Badge variant="count">2</Badge>{/snippet}
			{#snippet chip()}<Badge variant="chip">23. Dez.</Badge>{/snippet}
			{#snippet plain()}<Badge>Wiederholt sich</Badge>{/snippet}
			{#snippet toned()}<div class="flex flex-wrap gap-2"><Badge variant="accent">Geplant</Badge><Badge variant="success">Gesichert</Badge><Badge variant="warning">Mittel</Badge><Badge variant="destructive">Hoch</Badge><Badge variant="outline">Entwurf</Badge></div>{/snippet}
			{@render state('Zahl, wartet auf dich', count)}
			{@render state('Datum oder kurze Angabe', chip)}
			{@render state('Normal', plain)}
			{@render state('Getönt', toned)}
		</div>
	{/snippet}
	{@render block('badge', 'Marke', 'Kurze Angabe an einer Karte oder Zeile; keine Taste.', '<Badge variant="count">2</Badge>\n<Badge variant="chip">23. Dez.</Badge>', badges)}

	{#snippet statuses()}
		<div class="flex flex-wrap items-center gap-3" data-testid="status-states">
			<Status state="open">Offen</Status>
			<Status state="progress">In Arbeit</Status>
			<Status state="waiting">Wartet auf dich</Status>
			<Status state="done">Fertig</Status>
			<Status state="late">4 Tage zu spät</Status>
		</div>
		<div class="flex flex-wrap items-center gap-4" data-testid="status-plain">
			<span class="label-mono">In einer Zeile</span>
			<Status state="progress" plain>In Arbeit</Status>
			<Status state="waiting" plain>In Prüfung</Status>
		</div>
	{/snippet}
	{@render block('status', 'Status', 'Ampel aus Grau, Gelb, Grün und Rot, immer mit Zeichen und Wort.', '<Status state="waiting">Wartet auf dich</Status>', statuses)}

	{#snippet legends()}
		<Legend items={[{ mark: 'done', label: 'Erledigt' }, { mark: 'planned', label: 'Geplant' }, { mark: 'late', label: 'Zu spät' }, { mark: 'waiting', label: 'Wartet auf dich' }]} />
	{/snippet}
	{@render block('legend', 'Legende', 'Erklärt die Punkte einer Anzeige; jede Marke hat eine eigene Form.', '<Legend items={[{ mark: "done", label: "Erledigt" }]} />', legends)}

	{#snippet toggles()}
		<div class="flex flex-wrap items-start gap-6">
			{#snippet normal()}<label class="flex items-center gap-3 text-sm"><Switch bind:checked={switched} data-testid="switch-try" />Mitteilungen</label>{/snippet}
			{#snippet on()}<Switch checked aria-label="Eingeschaltet" />{/snippet}
			{#snippet hover()}<Switch data-state="focus" aria-label="Fokus" />{/snippet}
			{#snippet off()}<div class="flex gap-3"><Switch disabled aria-label="Aus, gesperrt" /><Switch disabled checked aria-label="Ein, gesperrt" /></div>{/snippet}
			{#snippet busy()}<Switch loading aria-label="Wird gespeichert" data-testid="switch-loading" />{/snippet}
			{#snippet failed()}<div class="flex flex-col gap-1"><Switch aria-invalid="true" aria-label="Autostart" /><span class="text-destructive text-xs" role="alert">Nicht gespeichert.</span></div>{/snippet}
			{@render state('Aus', normal)}
			{@render state('Ein', on)}
			{@render state('Fokus', hover)}
			{@render state('Gesperrt', off)}
			{@render state('Lädt', busy)}
			{@render state('Fehler', failed)}
		</div>
	{/snippet}
	{@render block('switch', 'Schalter', 'Ein oder aus, wirkt sofort.', '<Switch bind:checked={enabled} loading={saving} />', toggles)}

	{#snippet dials()}
		<div class="flex flex-wrap items-start gap-6">
			{#snippet normal()}<Dial percent={80} label="Vereinsfest" data-testid="dial-normal" />{/snippet}
			{#snippet captioned()}<Dial percent={67} label="Warenkorb bauen" caption="2 von 3" />{/snippet}
			{#snippet empty()}<Dial percent={0} label="Noch nicht begonnen" />{/snippet}
			{#snippet full()}<Dial percent={100} label="Fertig" />{/snippet}
			{#snippet busy()}<Dial percent={0} loading label="Fortschritt lädt" />{/snippet}
			{@render state('Normal', normal)}
			{@render state('Mit Unterzeile', captioned)}
			{@render state('Leer', empty)}
			{@render state('Voll', full)}
			{@render state('Lädt', busy)}
		</div>
	{/snippet}
	{@render block('dial', 'Drehregler-Anzeige', 'Fortschritt einer Sache als Knopf im Punktekranz. Nur Anzeige.', '<Dial percent={80} label="Vereinsfest" />', dials)}

	{#snippet stats()}
		<div class="grid gap-4 sm:grid-cols-2">
			{#snippet normal()}<StatList class="w-full" items={[{ label: 'Offen', value: 11 }, { label: 'In Arbeit', value: 4 }, { label: 'Überfällig', value: 1, alert: true }]} />{/snippet}
			{#snippet busy()}<StatList class="w-full" loading items={[{ label: 'Offen', value: 0 }, { label: 'In Arbeit', value: 0 }]} />{/snippet}
			{@render state('Normal', normal)}
			{@render state('Lädt', busy)}
		</div>
	{/snippet}
	{@render block('stat-list', 'Zahlenzeilen', 'Kennzahlen untereinander, getrennt durch Punktlinien.', '<StatList items={[{ label: "Offen", value: 11 }]} />', stats)}

	{#snippet heads()}
		<PageHeader title="Hofladen-Webshop" overline="13 von 20 Aufgaben erledigt · 1 Frage an dich">
			{#snippet actions()}<Button>Neue Aufgabe</Button>{/snippet}
		</PageHeader>
		<PageHeader title="Jahreshauptversammlungsvorbereitung Žilina–Łódź, Start 14:30" overline="Langer Titel" />
	{/snippet}
	{@render block('page-header', 'Seitenkopf', 'Eine Zeile Lage, der Titel groß in Punktschrift, die Haupttaste rechts.', '<PageHeader title={project.name} overline={summary}>…</PageHeader>', heads)}

	{#snippet dotTexts()}
		<p class="type-dot text-[2.625rem] leading-none tabular-nums"><DotText text="14:30 · 67 %" /></p>
	{/snippet}
	{@render block('dot-text', 'Punktschrift', 'Nur große Zahlen und Seitentitel ab etwa 32 px. Uhrzeiten mit zwei runden Punkten.', '<p class="type-dot text-4xl"><DotText text={time} /></p>', dotTexts)}

	{#snippet radios()}
		<div class="surface-well flex flex-col rounded-2xl px-3 py-1" role="radiogroup" aria-label="Erinnerung" data-testid="radio-try">
			{#each ['Am Tag selbst', 'Einen Tag vorher', 'Nie'] as option, i (option)}
				<label class="flex min-h-11 items-center gap-3 text-sm font-medium"><Radio name="reminder" checked={i === 1} />{option}</label>
			{/each}
		</div>
		<div class="flex flex-wrap gap-4 text-sm">
			<label class="flex min-h-11 items-center gap-3"><Radio name="locked" checked disabled />Gesperrt</label>
			<label class="flex min-h-11 items-center gap-3"><Radio name="wrong" aria-invalid="true" />Fehler: bitte wählen</label>
		</div>
	{/snippet}
	{@render block('radio', 'Eins von mehreren', 'Die gefüllte Lampe zeigt die Wahl.', '<label><Radio name="reminder" bind:checked />Nie</label>', radios)}

	{#snippet avatars()}
		<div class="flex items-center gap-3"><Avatar name="Jonas Berger" /><Avatar name="Mara Lenz" size="sm" /><Avatar name="Team Hofgut" team /></div>
	{/snippet}
	{@render block('avatar', 'Kürzel', 'Person oder Team; der Name steht immer daneben.', '<Avatar name={person.name} />', avatars)}

	{#snippet crops()}
		<ImageCrop src="/icon-512.png" bind:crop label="Bildausschnitt" />
	{/snippet}
	{@render block('image-crop', 'Ausschnitt', 'Ziehen oder Pfeiltasten; der Kreis zeigt, was rund zu sehen ist.', '<ImageCrop src={url} bind:crop label="Bildausschnitt" />', crops)}

	{#snippet empties()}
		<EmptyState title="Noch keine Aufgaben. Lege mit „Neue Aufgabe“ die erste an." />
		<EmptyState plain title="Gerade ist nichts unterwegs." />
	{/snippet}
	{@render block('empty-state', 'Leerer Zustand', 'Ein Satz: was fehlt und was man tut. In einer Kachel ohne grauen Kasten (plain).', '<EmptyState title="Noch keine Aufgaben. …" />', empties)}

	{#snippet locks()}
		<LockNote sentence="Dafür brauchst du Bearbeiten. Du hast Lesen. Kim verwaltet das Projekt." />
	{/snippet}
	{@render block('lock-note', 'Sperre mit Satz', 'Steht dort, wo etwas gesperrt ist: was fehlt und wer es ändern kann. Immer sichtbar, nie nur als Tooltip.', '<LockNote sentence={needSentence(project, "edit")} />', locks)}
	{#snippet routes()}
		<div class="flex flex-wrap items-center gap-4 text-sm font-bold">
			<span class="text-route-api inline-flex items-center gap-2"><RouteMark route="api" />Assistent · API</span>
			<span class="text-route-runner inline-flex items-center gap-2"><RouteMark route="runner" />Assistent · Runner</span>
			<span class="text-muted-foreground inline-flex items-center gap-2"><RouteMark route="api" muted />Geht gerade nicht</span>
		</div>
	{/snippet}
	{@render block('swipe-deck', 'Kartenstapel', 'Die oberste Karte, dahinter höchstens zwei Kanten. Wischen nur, wo ein Wort dazu steht; Tasten und Vorlesen nutzen die Knöpfe.', '<SwipeDeck behind={2} labels={{ yes: \'Ja\' }} onswipe={decide}>…</SwipeDeck>', decks)}
	{@render block('route-mark', 'Antwortweg', 'API violett mit Wolke, Runner türkis mit Laptop; das Wort steht immer daneben.', '<RouteMark route="api" />', routes)}

	{#snippet flow()}
		<FlowMap
			figures={[{ key: 'working', value: 2, label: 'laufen' }, { key: 'waiting', value: 1, label: 'wartet' }]}
			sources={[{ key: 'garden', label: 'Garten', sub: '2 laufen' }]}
			targets={[{ key: 'laptop', label: 'Laptop', sub: '2 laufen', icon: 'laptop' }]}
			links={[{ from: 'garden', to: 'laptop', waiting: false }]}
			selected={null} onselect={() => {}} sourceLabel="Projekte" targetLabel="Rechner" legend={{ running: 'läuft', waiting: 'wartet auf Platz' }} />
	{/snippet}
	{#snippet resizing()}
		<div class="surface-well relative rounded-xl p-3 text-sm" style:width={`${columnWidth}px`} data-testid="resize-column">
			Breite {columnWidth} px
			<ResizeHandle value={columnWidth} min={160} max={320} label="Breite der Spalte" onresize={(v) => (columnWidth = v)} onreset={() => (columnWidth = 220)} />
		</div>
	{/snippet}
	{@render block('resize-handle', 'Breite ziehen', 'Am rechten Rand einer Spalte: ziehen, Pfeiltasten, Pos1 und Ende; Doppelklick oder Eingabetaste stellt den Standard her.', '<ResizeHandle value={width} min={200} max={420} label="Breite" onresize={set} onreset={reset} />', resizing)}

	{@render block('flow-map', 'Flussbild', 'Zahlen oben, darunter gepunktete Linien von links nach rechts; Antippen eines Knotens wählt ihn.', '<FlowMap … />', flow)}
</main>
