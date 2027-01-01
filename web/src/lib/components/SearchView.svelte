<script lang="ts">
	import LoadFailed from './app/LoadFailed.svelte';
	import LoadingPlaceholder from './LoadingPlaceholder.svelte';
	import { cardDetail } from '#lib/cardDetail.svelte.js';
	import { tick } from 'svelte';
	import { directory } from '#lib/assignees.svelte.js';
	import { whoFromAssignee } from '#lib/overviewFilter.js';
	import { api, type Criteria, type Label, type Project, type SavedFilter, type SearchHit, type TaskStatus } from '#lib/api.js';
	import { t, type MessageKey } from '#lib/i18n/index.js';
	import { attempt, notice } from '#lib/notice.svelte.js';
	import { STATUSES, collectAll } from '#lib/planning.js';
	import { findByShortID, parseShortIdQuery, shortID, type IdHit } from '#lib/shortId.js';
	import { workspace } from '#lib/workspace.svelte.js';
	import IdChip from './IdChip.svelte';
	import { Button } from '#lib/components/ui/button/index.js';
	import { Input } from '#lib/components/ui/input/index.js';
	import { Select } from '#lib/components/ui/select/index.js';
	import { Badge } from '#lib/components/ui/badge/index.js';
	import { Card } from '#lib/components/ui/card/index.js';
	import PageHeader from './app/PageHeader.svelte';
	import Panel from './app/Panel.svelte';
	import EmptyState from './app/EmptyState.svelte';
	import SearchIcon from '@lucide/svelte/icons/search';
	import X from '@lucide/svelte/icons/x';

	let {
		projects,
		onopen,
		initial = {}
	}: { projects: Project[]; onopen: (projectID: string) => void; initial?: { labelID?: string; filterID?: string; q?: string } } = $props();

	let q = $state('');
	let projectID = $state('');
	let labelID = $state('');
	let status = $state('');
	let hits = $state<SearchHit[]>([]);
	let next = $state<string | null>(null);
	let searched = $state(false);
	let searching = $state(false);
	let seq = 0;
	/** Entries whose short id was typed (client side: the server search does not know ids). */
	let idHits = $state<IdHit[]>([]);
	let labels = $state<Label[]>([]);
	/** True once filters and labels came from the server: only then "none yet" is true. */
	let metaLoaded = $state(false);
	const filters = $derived(workspace.filters);
	let activeFilter = $state<SavedFilter | null>(null);
	let filterName = $state('');
	let labelName = $state('');
	let deletingLabelID = $state<string | null>(null);
	let deletingFilterID = $state<string | null>(null);
	let renamingID = $state<string | null>(null);
	let renameDraft = $state('');

	/** Criteria without a menu here (they come from a saved filter): shown as removable chips and kept when saving. */
	let extra = $state<Pick<Criteria, 'assignee' | 'milestoneID' | 'due'>>({});
	let milestoneTitle = $state<string | null>(null);
	/** The saved milestone was deleted: the server refuses such a search, so say what is missing. */
	let milestoneMissing = $state(false);
	let naming: Promise<void> = Promise.resolve();
	const extraChips = $derived.by(() => {
		const chips: { key: keyof typeof extra; text: string }[] = [];
		if (extra.assignee) {
			const who = whoFromAssignee(extra.assignee);
			const name =
				who.kind === 'me' ? t('of.who.me')
				: who.kind === 'nobody' ? t('of.who.nobody')
				: who.kind === 'agent' ? who.name
				: (directory.people(projectID).find((p) => p.userID.toLowerCase() === who.id.toLowerCase())?.displayName ?? t('assign.otherPerson'));
			chips.push({ key: 'assignee', text: `${t('of.who')}: ${name}` });
		}
		if (extra.milestoneID) chips.push({ key: 'milestoneID', text: `${t('of.milestone')}: ${milestoneTitle ?? t('search.extra.someMilestone')}` });
		if (extra.due) chips.push({ key: 'due', text: `${t('of.due')}: ${t(`of.due.${extra.due}` as MessageKey)}` });
		return chips;
	});
	let form = $state<HTMLFormElement>();
	/** The removed chip takes the focus with it: hand it to the neighbouring chip, else to the search field. */
	async function removeExtra(key: keyof typeof extra) {
		const index = extraChips.findIndex((c) => c.key === key);
		delete extra[key];
		activeFilter = null;
		await tick();
		const rest = form?.querySelectorAll<HTMLButtonElement>('[data-testid="search-extra"] button');
		(rest?.[Math.min(index, rest.length - 1)] ?? form?.querySelector('input'))?.focus();
	}
	/** Names for the chips; without them the chips still say what narrows. */
	async function nameExtra(c: Criteria) {
		milestoneTitle = null;
		milestoneMissing = false;
		if (!c.projectID) return;
		if (c.assignee) void directory.load(c.projectID);
		if (c.milestoneID) {
			const list = await api.milestones(c.projectID).catch(() => null);
			// Another filter may have been applied in the meantime.
			if (!list || extra.milestoneID !== c.milestoneID) return;
			const found = list.find((m) => m.milestone.id === c.milestoneID);
			milestoneMissing = !found;
			milestoneTitle = found?.milestone.title ?? t('of.missing.option');
		}
	}

	const criteria = $derived<Criteria>({
		...extra,
		...(q.trim() ? { q: q.trim() } : {}),
		...(projectID ? { projectID } : {}),
		...(labelID ? { labelID } : {}),
		...(status ? { status: status as TaskStatus } : {})
	});
	const hasCriteria = $derived(Object.keys(criteria).length > 0);

	let searchFailed = $state(false);
	/** Saved filters and labels could not be read: say so in their place instead of two empty boxes. */
	let metaFailed = $state(false);
	async function loadMeta() {
		metaFailed = false;
		try {
			[labels] = await Promise.all([collectAll((c) => api.listLabels(c)), workspace.reloadMeta()]);
			metaLoaded = true;
		} catch (error) {
			metaFailed = !metaLoaded;
			throw error;
		}
	}
	$effect(() => {
		attempt(async () => {
			await loadMeta();
			// Opened from "Filter und Etiketten": run the chosen filter or label right away.
			const f = initial.filterID ? filters.find((x) => x.id === initial.filterID) : undefined;
			if (f) await applyFilter(f);
			else if (initial.q) {
				q = initial.q;
				await run();
			} else if (initial.labelID) {
				labelID = initial.labelID;
				await run();
			}
		});
	});

	/** Looks a typed short id up in the loaded tasks and in the questions and reviews of the account. */
	async function lookupShortID(text: string): Promise<IdHit[]> {
		const short = parseShortIdQuery(text);
		if (!short) return [];
		const [tasks, questions, reviews] = await Promise.all([
			// All cards: the workspace list leaves out old finished ones.
			api.listTasks(undefined, false, { compact: true }).catch(() => workspace.tasks),
			api.listQuestions({ state: 'all' }).catch(() => []),
			api.listReviews({ state: 'all' }).catch(() => [])
		]);
		return findByShortID(short, { tasks, questions, reviews });
	}
	const openIdHit = (h: IdHit) => cardDetail.open({ type: h.kind, id: h.cardID });

	/** Only the newest request may apply its answer; older ones are dropped. */
	async function run(more = false) {
		const mine = ++seq;
		searching = true;
		searchFailed = false;
		try {
			const page = activeFilter
				? await api.filterResults(activeFilter.id, more ? next : null)
				: await api.search(criteria, more ? next : null);
			if (mine !== seq) return;
			if (!more) idHits = await lookupShortID(activeFilter ? '' : (q ?? ''));
			if (mine !== seq) return;
			hits = more ? [...hits, ...page.items] : page.items;
			next = page.nextCursor ?? null;
			searched = true;
		} catch (error) {
			if (mine !== seq) return;
			if (more) throw error;
			// Hits of the search before would stand under the name of this one.
			hits = [];
			idHits = [];
			next = null;
			searched = false;
			await naming;
			searchFailed = !(milestoneMissing && extra.milestoneID);
			if (!(milestoneMissing && extra.milestoneID)) throw error;
		} finally {
			if (mine === seq) searching = false;
		}
	}
	const narrowed = $derived(!!(projectID || labelID || status || extraChips.length || activeFilter));
	/** From "nothing found": keep the words, drop everything that narrows. */
	async function resetNarrowing() {
		projectID = labelID = status = '';
		extra = {};
		activeFilter = null;
		searched = false;
		form?.querySelector('input')?.focus();
		if (hasCriteria) await attempt(() => run());
	}
	async function submit(e: Event) {
		e.preventDefault();
		activeFilter = null;
		await attempt(() => run());
		if (searchFailed) notice.clear();
	}
	async function applyFilter(f: SavedFilter) {
		activeFilter = f;
		q = f.criteria.q ?? '';
		projectID = f.criteria.projectID ?? '';
		labelID = f.criteria.labelID ?? '';
		status = f.criteria.status ?? '';
		const { assignee, milestoneID, due } = f.criteria;
		extra = { ...(assignee ? { assignee } : {}), ...(milestoneID ? { milestoneID } : {}), ...(due ? { due } : {}) };
		naming = nameExtra(f.criteria);
		await attempt(() => run());
	}
	async function saveFilter(e: Event) {
		e.preventDefault();
		const name = filterName.trim();
		if (!name || !hasCriteria) return;
		if (await attempt(async () => (await workspace.saveFilter(name, criteria)))) filterName = '';
	}
	const deleteFilter = (f: SavedFilter) =>
		attempt(async () => {
			await workspace.removeFilter(f.id);
			deletingFilterID = null;
			if (activeFilter?.id === f.id) activeFilter = null;
		});
	const replaceFilter = (u: SavedFilter) => {
		if (activeFilter?.id === u.id) activeFilter = u;
	};
	async function renameFilter(f: SavedFilter) {
		const name = renameDraft.trim();
		if (!name) return;
		if (await attempt(async () => replaceFilter(await workspace.changeFilter(f, { name })), loadMeta)) renamingID = null;
	}
	/** Overwrites the stored criteria with the ones currently in the form. */
	const overwriteFilter = (f: SavedFilter) =>
		attempt(async () => replaceFilter(await workspace.changeFilter(f, { criteria })), loadMeta);
	async function addLabel(e: Event) {
		e.preventDefault();
		const name = labelName.trim();
		if (!name) return;
		if (await attempt(async () => (labels = [...labels, await api.createLabel(name)]))) labelName = '';
	}
	const deleteLabel = (l: Label) =>
		attempt(async () => {
			await api.deleteLabel(l.id);
			labels = labels.filter((x) => x.id !== l.id);
			deletingLabelID = null;
		}, loadMeta);
</script>

<section class="mx-auto flex w-full max-w-3xl flex-col gap-4">
	<PageHeader title={t('search.title')} testid="view-heading" />

	<form class="flex flex-col gap-3" bind:this={form} onsubmit={submit}>
		<div class="flex gap-2">
			<Input class="h-11 menu:h-10" bind:value={q} placeholder={t('search.placeholder')} aria-label={t('search.placeholder')} />
			<Button type="submit" class="h-11 menu:h-10"><SearchIcon aria-hidden="true" />{t('search.submit')}</Button>
		</div>
		<div class="grid grid-cols-2 gap-2 text-sm sm:grid-cols-3">
			<Select class="w-full min-w-0 [&>select]:h-11 menu:[&>select]:h-9" aria-label={t('search.project')} bind:value={projectID}>
				<option value="">{t('search.anyProject')}</option>
				{#each projects as p (p.id)}<option value={p.id}>{p.name}</option>{/each}
			</Select>
			<Select class="w-full min-w-0 [&>select]:h-11 menu:[&>select]:h-9" aria-label={t('search.label')} bind:value={labelID}>
				<option value="">{t('search.anyLabel')}</option>
				{#each labels as l (l.id)}<option value={l.id}>{l.name}</option>{/each}
			</Select>
			<Select class="col-span-2 w-full min-w-0 sm:col-span-1 [&>select]:h-11 menu:[&>select]:h-9" aria-label={t('search.status')} bind:value={status}>
				<option value="">{t('search.anyStatus')}</option>
				{#each STATUSES as s (s)}<option value={s}>{t(`status.${s}` as MessageKey)}</option>{/each}
			</Select>
		</div>
		{#if extraChips.length}
			<div class="flex flex-wrap items-center gap-2 text-sm">
				<span class="text-muted-foreground">{t('search.extra')}:</span>
				{#each extraChips as chip (chip.key)}
					<span class="surface-well inline-flex max-w-full items-center gap-1.5 rounded-xl py-1 pr-1 pl-2.5 text-xs [overflow-wrap:anywhere]" data-testid="search-extra">
						{chip.text}
						<Button variant="ghost" size="icon-xs" class="hit-area relative" aria-label={t('search.extra.remove', { what: chip.text })} onclick={() => removeExtra(chip.key)}><X aria-hidden="true" /></Button>
					</span>
				{/each}
			</div>
		{/if}
	</form>

	{#if milestoneMissing && extra.milestoneID}<p class="text-sm" role="alert" data-testid="search-missing">{t('search.missingMilestone')}</p>{/if}
	{#if activeFilter}<p class="text-muted-foreground text-sm">{t('search.activeFilter', { name: activeFilter.name })}</p>{/if}
	{#if searching}<LoadingPlaceholder label={t('search.searching')} testid="search-status" blocks={['col-span-2 h-12', 'col-span-2 h-12']} />{/if}
	{#if searchFailed}<LoadFailed text={t('common.loadFailed')} onretry={() => attempt(() => run())} testid="search-failed" />{/if}
	{#if idHits.length > 0}
		<ul class="flex flex-col gap-2" aria-label={t('search.byId', { id: shortID(idHits[0]!.id) })} data-testid="search-id-hits">
			{#each idHits as h (h.kind + h.id)}
				<li data-testid="search-id-hit">
					<Card class="border-ui-accent/40 flex flex-wrap items-center gap-2 border p-3 text-sm">
						<Badge variant="accent">{t(`search.hit.${h.kind}` as MessageKey)}</Badge>
						<Button variant="ghost" class="h-auto min-h-8 min-w-0 flex-1 justify-start px-2 text-left whitespace-normal [overflow-wrap:anywhere]" onclick={() => openIdHit(h)}>{h.title}</Button>
						<IdChip id={h.id} subtle testid="search-hit-id" />
					</Card>
				</li>
			{/each}
		</ul>
	{/if}
	{#if searched && !searching && hits.length === 0 && idHits.length === 0}<EmptyState title={t('search.noResults')} icon={SearchIcon}>
			<p>{t(narrowed ? 'search.noResults.narrowed' : 'search.noResults.hint')}</p>
			{#if narrowed}<Button variant="outline" size="sm" onclick={resetNarrowing}>{t('search.reset')}</Button>{/if}
		</EmptyState>{/if}
	<ul class="flex flex-col gap-2">
		{#each hits as h (h.kind + h.id)}
			<li data-testid="search-hit">
				<!-- The whole hit is one module that opens. -->
				<Card class="flex flex-wrap items-center gap-2 p-3 text-sm" onclick={() => (h.kind === 'task' && h.task ? cardDetail.open({ type: 'task', id: h.task.id }) : onopen(h.project.id))}>
					<Badge variant={h.kind === 'task' ? 'accent' : 'default'}>{t(`search.hit.${h.kind}` as MessageKey)}</Badge>
					<span class="min-w-0 flex-1 font-medium [overflow-wrap:anywhere]">{h.kind === 'task' ? h.task?.title : h.project.name}</span>
					{#if h.kind === 'task'}<span class="text-muted-foreground text-xs">{h.project.name}</span>{/if}
				</Card>
			</li>
		{/each}
	</ul>
	{#if next}<div><Button variant="outline" size="sm" onclick={() => attempt(() => run(true))}>{t('search.more')}</Button></div>{/if}

	{#if hasCriteria && !activeFilter}
		<form class="flex gap-2" onsubmit={saveFilter}>
			<Input bind:value={filterName} placeholder={t('search.filterName')} aria-label={t('search.filterName')} />
			<Button type="submit" variant="outline">{t('search.saveFilter')}</Button>
		</form>
	{/if}

	{#if metaFailed}
	<LoadFailed text={t('common.loadFailed')} onretry={() => attempt(loadMeta)} testid="search-meta-failed" />
	{:else if !metaLoaded}
	<LoadingPlaceholder label={t('common.loading')} testid="search-meta-loading" blocks={['col-span-2 h-14', 'col-span-2 h-14']} />
	{:else}
	<Panel title={t('search.filters')}>
		{#if metaLoaded && filters.length === 0}<p class="text-muted-foreground text-sm">{t('search.filters.empty')}</p>{/if}
		<ul class="flex flex-col gap-2">
			{#each filters as f (f.id)}
				<li class="surface-well flex flex-wrap items-center gap-1 rounded-2xl p-1.5" data-testid="saved-filter">
					{#if renamingID === f.id}
						<Input class="min-w-0 flex-1 basis-40" bind:value={renameDraft} aria-label={t('search.renameFilter', { name: f.name })} />
						<Button size="sm" variant="outline" onclick={() => renameFilter(f)}>{t('common.save')}</Button>
						<Button size="sm" variant="ghost" onclick={() => (renamingID = null)}>{t('common.cancel')}</Button>
					{:else if deletingFilterID === f.id}
						<span class="min-w-0 flex-1 basis-40 px-2.5 text-sm [overflow-wrap:anywhere]">{t('search.deleteFilterConfirm', { name: f.name })}</span>
						<Button size="sm" variant="destructive" waits onclick={() => deleteFilter(f)}>{t('common.delete')}</Button>
						<Button size="sm" variant="ghost" onclick={() => (deletingFilterID = null)}>{t('common.cancel')}</Button>
					{:else}
						<Button variant="ghost" class="h-auto min-h-9 min-w-0 flex-1 basis-40 justify-start px-2.5 text-left whitespace-normal [overflow-wrap:anywhere]" aria-label={t('search.runFilter', { name: f.name })} onclick={() => applyFilter(f)}>{f.name}</Button>
						<Button size="sm" variant="ghost" class="text-muted-foreground" aria-label={t('search.renameFilter', { name: f.name })} onclick={() => ((renamingID = f.id), (renameDraft = f.name))}>{t('common.rename')}</Button>
						{#if hasCriteria}
							<Button size="sm" variant="ghost" class="text-muted-foreground" aria-label={t('search.overwriteFilter', { name: f.name })} onclick={() => overwriteFilter(f)}>{t('search.overwrite')}</Button>
						{/if}
						<Button variant="ghost" size="icon-sm" class="hit-area relative text-muted-foreground" aria-label={t('search.deleteFilter', { name: f.name })} onclick={() => (deletingFilterID = f.id)}><X aria-hidden="true" /></Button>
					{/if}
				</li>
			{/each}
		</ul>
	</Panel>

	<Panel title={t('labels.manage')}>
		{#if metaLoaded && labels.length === 0}<p class="text-muted-foreground text-sm">{t('labels.empty')}</p>{/if}
		<ul class="flex flex-wrap gap-1.5">
			{#each labels as l (l.id)}
				<li class="surface-well flex max-w-full flex-wrap items-center gap-1.5 rounded-xl py-1 pr-1 pl-2.5 text-xs [overflow-wrap:anywhere]" data-testid="label-item">
					{l.name}
					{#if deletingLabelID === l.id}
						<span>{t('labels.deleteConfirm', { name: l.name })}</span>
						<Button size="xs" variant="destructive" waits onclick={() => deleteLabel(l)}>{t('common.delete')}</Button>
						<Button size="xs" variant="ghost" onclick={() => (deletingLabelID = null)}>{t('common.cancel')}</Button>
					{:else}
						<Button variant="ghost" size="icon-xs" class="hit-area relative" aria-label={t('labels.remove', { name: l.name })} onclick={() => (deletingLabelID = l.id)}><X aria-hidden="true" /></Button>
					{/if}
				</li>
			{/each}
		</ul>
		<form class="flex gap-2" onsubmit={addLabel}>
			<Input bind:value={labelName} placeholder={t('labels.new')} aria-label={t('labels.new')} />
			<Button type="submit" variant="outline">{t('labels.create')}</Button>
		</form>
	</Panel>
	{/if}
</section>
