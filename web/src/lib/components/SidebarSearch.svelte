<script lang="ts">
	import { api, type SearchHit } from '#lib/api.js';
	import { primeArea } from '#lib/areaPrime.js';
	import { cardDetail } from '#lib/cardDetail.svelte.js';
	import { t } from '#lib/i18n/index.js';
	import { parseShortIdQuery } from '#lib/shortId.js';
	import { markParts, searchRows } from '#lib/sidebarSearch.js';
	import { ui } from '#lib/ui.svelte.js';
	import { workspace } from '#lib/workspace.svelte.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import { Input } from '#lib/components/ui/input/index.js';
	import LoadingPlaceholder from '#lib/components/LoadingPlaceholder.svelte';
	import ListFilter from '@lucide/svelte/icons/list-filter';
	import X from '@lucide/svelte/icons/x';

	/**
	 * The search field of the side panel (card 17D0D217): from two characters the hits open below it and the page behind stays.
	 * A combobox: the focus stays in the field, arrows move the marked hit. The filter key opens the search page with the word.
	 */
	let { active, onadvanced, onproject }: { active: boolean; onadvanced: (q: string) => void; onproject: (id: string) => void } = $props();

	const searchKey = /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘K' : 'Strg K';
	let value = $state('');
	let open = $state(false);
	let rows = $state<SearchHit[]>([]);
	let more = $state(false);
	/** The word the shown answer belongs to; a failed one has `failed` set. */
	let answered = $state('');
	let failed = $state(false);
	let at = $state(0);
	let seq = 0;
	let timer: ReturnType<typeof setTimeout> | undefined;

	const word = $derived(value.trim());
	const shown = $derived(open && word.length >= 2);
	const loading = $derived(answered !== word);
	const listed = $derived(shown && !failed && rows.length > 0);
	const count = $derived(rows.length === 1 ? t('sideSearch.count.one') : t('sideSearch.count', { count: rows.length }));
	const groups = $derived(
		[
			{ kind: 'project', title: t('sideSearch.projects') },
			{ kind: 'task', title: t('sideSearch.tasks') }
		]
			.map((g) => ({ ...g, hits: rows.map((hit, index) => ({ hit, index })).filter((r) => r.hit.kind === g.kind) }))
			.filter((g) => g.hits.length > 0)
	);

	async function search(q: string) {
		const mine = ++seq;
		try {
			const page = await api.search({ q }, null);
			if (mine !== seq) return;
			({ rows, more } = searchRows(page.items, !!page.nextCursor));
			failed = false;
		} catch {
			if (mine !== seq) return;
			rows = [];
			more = false;
			failed = true;
		}
		at = 0;
		answered = q;
	}

	/** Waits a moment after the last key; answers for an older word are dropped. */
	function typed() {
		open = true;
		clearTimeout(timer);
		seq++;
		if (word.length < 2) {
			rows = [];
			answered = '';
			failed = false;
			return;
		}
		timer = setTimeout(() => void search(word), 200);
	}
	$effect(() => () => clearTimeout(timer));

	function reset() {
		value = '';
		typed();
		open = false;
	}
	function choose(hit: SearchHit | undefined) {
		if (!hit) return;
		reset();
		if (hit.kind === 'project') onproject(hit.id);
		else cardDetail.open({ type: 'task', id: hit.id });
	}
	function keys(e: KeyboardEvent) {
		if (e.key === 'Escape') {
			if (shown) e.preventDefault();
			open = false;
		} else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
			e.preventDefault();
			if (!shown) open = true;
			else if (listed) at = (at + (e.key === 'ArrowDown' ? 1 : rows.length - 1)) % rows.length;
		} else if (e.key === 'Enter') {
			e.preventDefault();
			if (listed && !loading) choose(rows[at]);
		}
	}

	/** ⌘K, also from a collapsed panel: the field asks for the focus once it is there. */
	let input = $state<HTMLElement | null>(null);
	$effect(() => {
		if (!ui.searchFocus || !input) return;
		ui.searchFocus = false;
		input.focus();
		(input as HTMLInputElement).select();
	});

	/** Running text after the project name: "offen", "in Arbeit". */
	const statusWord = (status: keyof typeof dot) => t(`status.${status}`).replace(/^./, (c) => c.toLowerCase());
	const openTasks = (projectID: string) => {
		const n = workspace.tasks.filter((x) => x.projectID === projectID && x.status !== 'done').length;
		return n === 1 ? t('sideSearch.openTasks.one') : t('sideSearch.openTasks', { count: n });
	};
	const dot = { open: 'bg-text-2/45', in_progress: 'bg-signal', in_review: 'bg-signal', done: 'bg-success-fill' } as const;
</script>

{#snippet marked(text: string)}
	{@const [before, match, after] = markParts(text, answered)}{before}<mark class="bg-transparent font-bold text-inherit">{match}</mark>{after}
{/snippet}

<div
	class="relative mb-3 shrink-0"
	onfocusout={(e) => {
		if (!e.currentTarget.contains(e.relatedTarget as Node | null)) open = false;
	}}
>
	<div class="device-well focus-within:outline-ring flex h-[42px] items-center gap-0.5 pr-1 focus-within:outline-2 focus-within:outline-offset-1">
		<Input
			flat
			class="h-full min-w-0 flex-1 rounded-[inherit] border-0 bg-transparent px-[13px] pr-0 font-medium placeholder:text-text-2 hover:border-0 focus-visible:ring-0"
			bind:value
			placeholder={t('sideSearch.label')}
			aria-label={t('sideSearch.label')}
			role="combobox"
			aria-autocomplete="list"
			aria-expanded={listed}
			aria-controls="sidebar-search-hits"
			aria-activedescendant={listed ? `sidebar-hit-${at}` : undefined}
			autocomplete="off"
			spellcheck="false"
			data-testid="sidebar-search"
			{@attach (node: HTMLElement) => void (input = node)}
			oninput={typed}
			onfocus={() => {
				open = true;
				primeArea('search', api);
			}}
			onclick={() => (open = true)}
			onkeydown={keys}
		/>
		{#if value}
			<Button
				variant="ghost"
				size="icon-sm"
				class="text-text-2"
				aria-label={t('sideSearch.clear')}
				title={t('sideSearch.clear')}
				onclick={() => {
					reset();
					input?.focus();
				}}
			>
				<X aria-hidden="true" />
			</Button>
		{:else}
			<kbd class="text-text-2 mr-1 shrink-0 font-mono text-[0.8125rem]" aria-hidden="true">{searchKey}</kbd>
		{/if}
		<Button
			variant="ghost"
			size="icon-sm"
			class="text-text-2 aria-[current=page]:bg-accent aria-[current=page]:text-foreground"
			aria-label={t('sideSearch.advanced')}
			aria-current={active ? 'page' : undefined}
			title={t('sideSearch.advancedHint')}
			data-testid="area-search"
			onpointerenter={() => primeArea('search', api)}
			onclick={() => {
				const q = word;
				reset();
				onadvanced(q);
			}}
		>
			<ListFilter aria-hidden="true" />
		</Button>
	</div>

	<span class="sr-only" role="status" data-testid="sidebar-search-status">{shown && !loading && !failed ? count : ''}</span>

	{#if shown}
		<!-- Keeps the focus in the field while a hit is pressed. -->
		<div
			class="bg-popover text-popover-foreground shadow-pop [--accent:var(--hover)] absolute top-[calc(100%+6px)] left-0 z-50 max-h-[min(34rem,70dvh)] w-[25rem] overflow-y-auto rounded-xl border p-1.5"
			role="presentation"
			data-testid="sidebar-search-panel"
			onmousedown={(e) => e.preventDefault()}
		>
			<div id="sidebar-search-hits" role="listbox" aria-label={t('sideSearch.hits')} hidden={!listed}>
				{#if listed}
					{#each groups as g (g.kind)}
						<div role="group" aria-labelledby="sidebar-group-{g.kind}">
							<div id="sidebar-group-{g.kind}" class="text-text-2 px-2.5 pt-2 pb-1 text-[0.8125rem] font-medium" role="presentation">{g.title}</div>
							{#each g.hits as { hit, index } (hit.id)}
								<!-- svelte-ignore a11y_click_events_have_key_events (the field has the keys) -->
								<div
									id="sidebar-hit-{index}"
									class="hover:bg-accent aria-selected:bg-accent flex min-h-11 cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-1.5"
									role="option"
									tabindex="-1"
									aria-selected={index === at}
									onclick={() => choose(hit)}
									onpointerenter={() => (at = index)}
								>
									{#if hit.task}<i class={['size-[9px] shrink-0 rounded-full', dot[hit.task.status]]} aria-hidden="true"></i>{/if}
									<span class="flex min-w-0 flex-1 flex-col leading-snug">
										<span class="truncate text-sm">{@render marked(hit.task?.title ?? hit.project.name)}</span>
										<span class="text-text-2 truncate text-[0.8125rem]">{hit.task ? `${hit.project.name}, ${statusWord(hit.task.status)}` : openTasks(hit.id)}</span>
									</span>
									{#if index === at}<kbd class="text-text-2 font-mono text-xs" aria-hidden="true">↵</kbd>{/if}
								</div>
							{/each}
						</div>
					{/each}
				{/if}
			</div>
			{#if failed && !loading}
				<p class="px-2.5 py-2 text-sm" role="alert" data-testid="sidebar-search-failed">{t('sideSearch.failed')}</p>
			{:else if loading && rows.length === 0}
				<div class="p-1"><LoadingPlaceholder label={t('sideSearch.loading')} testid="sidebar-search-loading" blocks={['col-span-2 h-11', 'col-span-2 h-11']} /></div>
			{:else if !loading && rows.length === 0}
				<p class="text-text-2 px-2.5 py-2 text-sm" data-testid="sidebar-search-empty">
					{parseShortIdQuery(word) ? t('sideSearch.shortId') : t('sideSearch.empty', { word })}
				</p>
			{:else if more}
				<p class="text-text-2 px-2.5 pt-2 pb-1 text-[0.8125rem]" data-testid="sidebar-search-more">{t('sideSearch.more')}</p>
			{/if}
		</div>
	{/if}
</div>
