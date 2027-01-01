<script lang="ts">
	// MOCKUP ONLY (card 2A74BB01), not part of the app. render.sh copies this over ProjectsView.svelte for one local
	// build, so the pictures show the real shell, navigation, theme and catalog components. Nothing is saved or moved.
	import { workspace } from '#lib/workspace.svelte.js';
	import { ui } from '#lib/ui.svelte.js';
	import PageHeader from './app/PageHeader.svelte';
	import EmptyState from './app/EmptyState.svelte';
	import { Button } from '#lib/components/ui/button/index.js';
	import { Card } from '#lib/components/ui/card/index.js';
	import { Message } from '#lib/components/ui/message/index.js';
	import { Segmented } from '#lib/components/ui/segmented/index.js';
	import { Toast } from '#lib/components/ui/toast/index.js';
	import { Ticks } from '#lib/components/ui/ticks/index.js';
	import ChevronRight from '@lucide/svelte/icons/chevron-right';
	import ChevronUp from '@lucide/svelte/icons/chevron-up';
	import ChevronDown from '@lucide/svelte/icons/chevron-down';
	import GripVertical from '@lucide/svelte/icons/grip-vertical';
	import FolderTree from '@lucide/svelte/icons/folder-tree';
	import Plus from '@lucide/svelte/icons/plus';

	let {}: { onproject: (id: string) => void; onshare: (p: never) => void; onteams: (id: string) => void } = $props();

	type Key = 'first' | 'important' | 'background' | 'paused';
	const mock: { state: string; groups: Record<Key, string[]>; lift?: string; target?: string; moved?: string } = JSON.parse(localStorage.getItem('mock') ?? '{}');
	const GROUPS: [Key, string, string][] = [
		['first', 'Zuerst', 'Hat Vorrang vor allem anderen.'],
		['important', 'Wichtig', 'Wird laufend bearbeitet.'],
		['background', 'Nebenbei', 'Nur, wenn gerade Zeit frei ist.'],
		['paused', 'Pausiert', 'Ruht.']
	];
	const state = mock.state;
	const offline = state === 'offline';
	const flat = state === 'flat';
	const order = GROUPS.flatMap(([k]) => mock.groups[k]);
	const place = (name: string) => order.indexOf(name) + 1;
	const colorOf = (name: string) => {
		const p = workspace.projects.find((x) => x.name === name);
		return p ? workspace.colorOf(p.id) : undefined;
	};
	const sections = flat ? ([['first', '', '']] as [Key, string, string][]) : GROUPS;
	// Today's "Zuletzt" card, under the list on tablet and desktop; task counts are invented.
	const recent = $derived(
		[mock.groups.important[0], mock.groups.first[0], mock.groups.background[0]].filter(Boolean).map((name, i) => ({ name, done: [7, 3, 11][i], total: [12, 9, 14][i] }))
	);
	const movedText = $derived.by(() => {
		const name = mock.moved ?? '';
		const group = GROUPS.find(([k]) => mock.groups[k].includes(name))?.[1];
		return state === 'moved-group' ? `„${name}“ ist jetzt unter „${group}“, Platz ${place(name)}.` : `„${name}“ steht jetzt auf Platz ${place(name)}.`;
	});
</script>

{#snippet row(name: string, lifted: boolean, origin = false)}
	<li class={['flex min-h-13 items-center gap-1.5 py-1 menu:min-h-11', lifted && 'surface-module relative z-10 -rotate-1 rounded-xl px-1 shadow-2xl ring-2 ring-(--signal)', origin && 'opacity-30']}>
		<span class={['text-muted-foreground flex h-11 w-8 shrink-0 items-center justify-center menu:h-8', offline && 'opacity-40']} aria-label="Ziehen"><GripVertical class="size-4" aria-hidden="true" /></span>
		<span class="text-muted-foreground w-5 shrink-0 text-right text-sm tabular-nums">{place(name)}</span>
		<span class="w-3.5 shrink-0 text-center font-semibold" style:color={colorOf(name)} aria-hidden="true">#</span>
		<span class="min-w-0 flex-1 text-sm font-medium [overflow-wrap:anywhere]">{name}</span>
		<Button variant="outline" size={ui.wide ? 'icon-sm' : 'icon-lg'} disabled={offline || place(name) === 1} aria-label="Nach oben"><ChevronUp aria-hidden="true" /></Button>
		<Button variant="outline" size={ui.wide ? 'icon-sm' : 'icon-lg'} disabled={offline || (place(name) === order.length && mock.groups.paused.includes(name))} aria-label="Nach unten"><ChevronDown aria-hidden="true" /></Button>
	</li>
{/snippet}

<section class="mx-auto flex w-full max-w-3xl flex-col gap-3" data-testid="projects-view">
	<div>
		<PageHeader title="Projekte" testid="view-heading" />
		{#if !ui.wide}
			<div class="-mt-2 mb-2"><Segmented label="Ansicht" value="priority" options={[{ value: 'priority', label: 'Vorrang' }, { value: 'folders', label: 'Ordner' }]} /></div>
		{/if}
		<p class={['text-muted-foreground text-sm', ui.wide && '-mt-2']}>
			Das Wichtigste steht oben. Zieh am Griff oder nutze die Pfeile.{ui.wide ? ' In dieser Reihenfolge arbeiten auch die Agenten.' : ''}
		</p>
	</div>

	{#if offline}
		<Message>Keine Verbindung. Du kannst die Liste lesen. Verschieben geht, sobald du wieder online bist.</Message>
	{:else if state === 'error'}
		<Message tone="error" title="Speichern nicht bestätigt">
			Der Server hat nicht geantwortet. Die Liste zeigt vorerst den alten Platz.
			{#snippet action()}<Button variant="outline" size="sm">Noch einmal</Button>{/snippet}
		</Message>
	{:else if state === 'conflict'}
		<Message>Die Liste wurde gerade an anderer Stelle geändert und ist neu geladen. Bitte verschiebe noch einmal.</Message>
	{/if}

	{#if state === 'loading'}
		<div role="status" aria-busy="true" aria-label="Lädt" class="flex flex-col gap-3"><Card loading /><Card loading /><Card loading /></div>
	{:else if state === 'empty'}
		<EmptyState title="Noch keine Projekte. Leg eins an, dann kannst du es hier einordnen." icon={FolderTree}>
			<Button variant="outline" size="sm"><Plus aria-hidden="true" />Projekt hinzufügen</Button>
		</EmptyState>
	{:else}
		{#each sections as [key, title, hint] (key)}
			{@const names = flat ? order : mock.groups[key]}
			<Card class="flex flex-col gap-1 p-2 sm:p-3">
				{#if title}
					<div class="flex flex-wrap items-baseline gap-x-2 px-1"><h3 class="label-mono">{title}</h3><span class="text-muted-foreground text-xs">{hint}</span></div>
				{/if}
				{#if names.length === 0}
					<p class="surface-well text-muted-foreground rounded-xl px-3 py-4 text-center text-sm">Noch nichts hier. Zieh ein Projekt hierher oder nutze die Pfeile.</p>
				{:else}
					<ul class="divide-border flex flex-col divide-y divide-dotted">
						{#each names as name (name)}
							{#if name === mock.target && mock.lift}
								<li class="py-1"><div class="h-1 rounded-full bg-(--signal)"></div></li>
								{@render row(mock.lift, true)}
							{/if}
							{@render row(name, false, name === mock.lift)}
						{/each}
					</ul>
				{/if}
			</Card>
		{/each}
		<Button variant="ghost" size="sm" class="text-muted-foreground h-auto min-h-9 justify-start text-left whitespace-normal">▸ Verlauf der Reihenfolge: heute 09:14 von dir</Button>
		{#if ui.wide}
			<Card class="flex flex-col gap-1 p-2 sm:p-3">
				<h2 class="label-mono px-2.5 pt-1">Zuletzt</h2>
				<ul class="divide-border flex flex-col divide-y divide-dotted">
					{#each recent as p (p.name)}
						{@const summary = `${p.done} von ${p.total} erledigt`}
						<li class="py-0.5">
							<Button variant="ghost" class="h-auto min-h-14 w-full justify-start gap-3 px-2.5 py-2 text-left whitespace-normal">
								<span class="w-3.5 shrink-0 text-center text-[1.0625rem] leading-none font-semibold" style:color={colorOf(p.name)} aria-hidden="true">#</span>
								<span class="flex min-w-0 flex-1 flex-col">
									<span class="truncate">{p.name}</span>
									<span class="text-muted-foreground truncate text-xs font-normal" data-tabular>{summary}</span>
								</span>
								<Ticks class="shrink-0" count={14} percent={Math.round((p.done / p.total) * 100)} aria-label={summary} />
								<ChevronRight class="text-muted-foreground size-4 shrink-0" aria-hidden="true" />
							</Button>
						</li>
					{/each}
				</ul>
			</Card>
		{/if}
	{/if}

	{#if state?.startsWith('moved')}
		<div class="pointer-events-none fixed inset-x-3 bottom-[calc(4.25rem+var(--tabbar-extra)+var(--safe-bottom))] z-50 flex justify-center menu:bottom-4">
			<Toast>
				{movedText}
				{#snippet action()}<Button variant="secondary" size="sm">Rückgängig</Button>{/snippet}
			</Toast>
		</div>
	{/if}
</section>
