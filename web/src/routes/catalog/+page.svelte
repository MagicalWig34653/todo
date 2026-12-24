<script lang="ts">
	import { onMount, type Snippet } from 'svelte';
	import { Avatar } from '#lib/components/ui/avatar/index.js';
	import { Badge } from '#lib/components/ui/badge/index.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import { Dial } from '#lib/components/ui/dial/index.js';
	import { Legend } from '#lib/components/ui/legend/index.js';
	import { DotText } from '#lib/components/ui/dot-text/index.js';
	import { Radio } from '#lib/components/ui/radio/index.js';
	import { PageHeader } from '#lib/components/ui/page-header/index.js';
	import { StatList } from '#lib/components/ui/stat-list/index.js';
	import { Status } from '#lib/components/ui/status/index.js';
	import { Switch } from '#lib/components/ui/switch/index.js';
	import { Card } from '#lib/components/ui/card/index.js';
	import { CheckToggle } from '#lib/components/ui/check-toggle/index.js';
	import { CountScreen } from '#lib/components/ui/count-screen/index.js';
	import { Swatch } from '#lib/components/ui/swatch/index.js';
	import { Tabs } from '#lib/components/ui/tabs/index.js';
	import { Checkbox } from '#lib/components/ui/checkbox/index.js';
	import { Dialog } from '#lib/components/ui/dialog/index.js';
	import { DotDisplay } from '#lib/components/ui/dot-display/index.js';
	import { EmptyState } from '#lib/components/ui/empty-state/index.js';
	import { Explainer } from '#lib/components/ui/explainer/index.js';
	import { Input } from '#lib/components/ui/input/index.js';
	import { MenuItem } from '#lib/components/ui/menu-item/index.js';
	import { Segmented } from '#lib/components/ui/segmented/index.js';
	import { actionSlots, type FileAction } from '#lib/deploy.js';
	import { t } from '#lib/i18n/index.js';
	import { Select } from '#lib/components/ui/select/index.js';
	import { Textarea } from '#lib/components/ui/textarea/index.js';
	import { TalkKey } from '#lib/components/ui/talk-key/index.js';
	import { Ticks } from '#lib/components/ui/ticks/index.js';

	type Look = 'light' | 'cream' | 'dark';
	// The action slider of the Deploy comparison: one file per kind of difference.
	const signFiles = [
		{ id: 'new', name: 'kontakt.html', state: 'new', serverOnly: false, inPullRequest: false, write: true, fetch: false },
		{ id: 'changed', name: 'index.html', state: 'changed', serverOnly: false, inPullRequest: false, write: true, fetch: true },
		{ id: 'conflict', name: 'styles.css', state: 'conflict', serverOnly: false, inPullRequest: false, write: true, fetch: true },
		{ id: 'server', name: 'info.php', state: 'serverOnly', serverOnly: true, inPullRequest: false, write: true, fetch: true }
	];
	let signChoice = $state<Record<string, FileAction>>({ new: 'upload', changed: 'fetch', conflict: 'skip', server: 'skip' });
	const look = (): Look => (document.documentElement.classList.contains('dark') ? 'dark' : document.documentElement.classList.contains('cream') ? 'cream' : 'light');
	let chosenTab = $state<'tasks' | 'overview' | 'chat'>('tasks');
	let mode = $state<Look>('light');
	let range = $state<'week' | 'month' | 'year'>('week');
	let view = $state<'board' | 'list'>('board');
	let dialogOpen = $state(false);
	let answered = $state(false);
	let done = $state(false);
	let waiting = $state(false);
	let switched = $state(false);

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
</script>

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
		</div>
	{/snippet}
	{@render block('task-card', 'Karte mit Zustand', 'Gelber Rand: wartet auf dich. Roter Rand: zu spät. Schraffiert: in Prüfung.', '<Card lifts signal hatched>…</Card>  <CheckToggle checked priority={2} />', stateCards)}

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

	{#snippet tabRow()}
		<Tabs
			class="w-fit"
			items={[{ value: 'tasks', label: 'Aufgaben' }, { value: 'overview', label: 'Überblick' }, { value: 'chat', label: 'Chat' }]}
			value={chosenTab}
			label="Beispielreiter"
			testid="tabs-try"
			onchange={(value) => (chosenTab = value)}
		>
			{#snippet extra(value)}
				{#if value === 'chat'}<Badge variant="count">2</Badge>{/if}
			{/snippet}
		</Tabs>
	{/snippet}
	{@render block('tabs', 'Reiter', 'Zwischen den Bereichen einer Seite wechseln, auch mit den Pfeiltasten.', '<Tabs items={parts} value={part} label="Bereiche" testid="part" onchange={choose} />', tabRow)}

	{#snippet empties()}
		<EmptyState title="Noch keine Aufgaben. Lege mit „Neue Aufgabe“ die erste an." />
	{/snippet}
	{@render block('empty-state', 'Leerer Zustand', 'Ein Satz: was fehlt und was man tut.', '<EmptyState title="Noch keine Aufgaben. …" />', empties)}
</main>
