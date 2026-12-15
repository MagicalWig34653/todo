<script lang="ts">
	import { api, type CommandCard, type SavedFilter, type TaskStatus } from '#lib/api.js';
	import { t, type MessageKey } from '#lib/i18n/index.js';
	import { attempt } from '#lib/notice.svelte.js';
	import type { OverviewData } from '#lib/overviewData.svelte.js';
	import {
		DUE_KINDS,
		STATUS_KINDS,
		detailKinds,
		filterFromCriteria,
		isActive,
		savableCriteria,
		unsavedDimensions,
		type DueKind,
		type OverviewFilter,
		type Who
	} from '#lib/overviewFilter.js';
	import { workspace } from '#lib/workspace.svelte.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import { Input } from '#lib/components/ui/input/index.js';
	import { Select } from '#lib/components/ui/select/index.js';
	import Popover from '../app/Popover.svelte';
	import Bookmark from '@lucide/svelte/icons/bookmark';
	import SearchIcon from '@lucide/svelte/icons/search';
	import SlidersHorizontal from '@lucide/svelte/icons/sliders-horizontal';
	import X from '@lucide/svelte/icons/x';

	/**
	 * Filter of the project tab "Überblick" (docs/UEBERBLICK-FILTER.md): search field, one menu per dimension, the saved
	 * filters of the account, the number of hits and "Alle zurücksetzen". It only edits the filter; narrowing the loaded
	 * cards is the page's job, so changing something here never loads anything.
	 */
	interface Props {
		projectID: string;
		filter: OverviewFilter;
		data: OverviewData;
		/** The cards that were loaded: labels and agents of the menus come from them. */
		cards: CommandCard[];
		/** Hits of the filter; `null` while the filter cannot be applied (data missing) or when it is off. */
		count: number | null;
		/** Which data the active filter waits for. */
		waiting: 'details' | 'milestones' | null;
		/** Text under the bar when not all cards of the project were loaded. */
		incomplete: string | null;
		onchange: (f: OverviewFilter) => void;
		onretry: (what: 'details' | 'milestones' | 'meta' | 'people') => void;
	}
	let { projectID, filter, data, cards, count, waiting, incomplete, onchange, onretry }: Props = $props();

	const active = $derived(isActive(filter));
	const people = $derived(data.people(projectID));
	const agents = $derived([...new Set([...cards.map((c) => c.agent?.claimedLabel).filter((a): a is string => !!a), ...(filter.who?.kind === 'agent' ? [filter.who.name] : [])])].sort((a, b) => a.localeCompare(b, 'de')));
	const labels = $derived.by(() => {
		const list = data.labels(cards);
		const chosen = filter.labelID && !list.some((l) => l.id === filter.labelID) ? workspace.labels.find((l) => l.id === filter.labelID) : undefined;
		return chosen ? [...list, chosen] : list;
	});

	/** What the details line is about: only what the active filter needs ("die Zuständigkeit und die Suche"). */
	const detailsWhat = $derived.by(() => {
		const parts = detailKinds(filter).map((k) => t(`of.details.${k}` as MessageKey));
		return parts.length > 1 ? `${parts.slice(0, -1).join(', ')}${t('of.details.and')}${parts[parts.length - 1]}` : (parts[0] ?? '');
	});
	const peopleState = $derived(data.peopleState(projectID));
	// A link can name a label or milestone that was deleted since: the menus say so instead of staying empty.
	const labelMissing = $derived(!!filter.labelID && data.meta === 'ready' && !workspace.labels.some((l) => l.id === filter.labelID));
	const milestoneMissing = $derived(!!filter.milestoneID && data.milestonesState === 'ready' && !data.milestones.some((m) => m.milestone.id === filter.milestoneID));
	/** Phone: the five menus fold away so the first screen shows the count and the cards. */
	let filtersOpen = $state(false);
	const menusActive = $derived([filter.who, filter.status, filter.labelID, filter.milestoneID, filter.due].filter(Boolean).length);

	const whoValue = $derived(!filter.who ? '' : filter.who.kind === 'me' ? 'me' : filter.who.kind === 'nobody' ? 'none' : filter.who.kind === 'person' ? `p:${filter.who.id}` : `a:${filter.who.name}`);
	function whoOf(v: string): Who | undefined {
		if (v === 'me') return { kind: 'me' };
		if (v === 'none') return { kind: 'nobody' };
		if (v.startsWith('p:')) return { kind: 'person', id: v.slice(2) };
		if (v.startsWith('a:')) return { kind: 'agent', name: v.slice(2) };
		return undefined;
	}
	/** One dimension changes, the others stay; an empty choice ("Alle") switches it off. */
	function change(patch: Partial<OverviewFilter>) {
		const next = { ...filter, ...patch };
		for (const key of Object.keys(next) as (keyof OverviewFilter)[]) if (next[key] === undefined) delete next[key];
		onchange(next);
	}
	/** The button takes the focus from the search field, so the phone's keyboard closes with it. */
	const reset = () => onchange({ text: '' });

	const milestoneHint = $derived(data.milestonesState === 'loading' ? t('of.milestones.loading') : data.milestonesState === 'error' ? t('of.milestones.failed') : '');
	const chosenMilestone = $derived(data.milestones.find((m) => m.milestone.id === filter.milestoneID)?.milestone);

	// Saved filters of the account: those of this project and those without a project.
	const saved = $derived(workspace.filters.filter((f) => !f.criteria.projectID || f.criteria.projectID === projectID));
	let savedName = $state('');
	const criteria = $derived(savableCriteria(filter, projectID));
	const unsaved = $derived(unsavedDimensions(filter).map((d) => t(`of.saved.dim.${d}` as MessageKey)));
	async function saveCurrent() {
		const name = savedName.trim();
		if (!criteria || !name) return;
		const created = await attempt(async () => {
			const filterSaved = await api.createFilter(name, criteria);
			workspace.filters = [...workspace.filters, filterSaved];
		});
		if (created) savedName = '';
	}
	async function removeSaved(f: SavedFilter) {
		await attempt(async () => {
			await api.deleteFilter(f.id);
			workspace.filters = workspace.filters.filter((x) => x.id !== f.id);
		});
	}
</script>

<div class="flex flex-col gap-2" data-testid="of-bar" role="search" aria-label={t('of.bar')}>
	<div class="order-1 flex items-center gap-2">
	<div class="relative max-w-md min-w-0 flex-1">
		<SearchIcon class="text-muted-foreground pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2" aria-hidden="true" />
		<Input
			type="search"
			class="pl-8"
			aria-label={t('of.search')}
			placeholder={t('of.searchPlaceholder')}
			autocomplete="off"
			autocapitalize="off"
			spellcheck="false"
			enterkeyhint="search"
			value={filter.text}
			oninput={(e) => change({ text: e.currentTarget.value })}
			onkeydown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
			data-testid="of-search"
		/>
	</div>
	<Button
		variant="outline"
		class="sm:hidden"
		aria-expanded={filtersOpen}
		aria-controls="of-menus"
		onclick={() => (filtersOpen = !filtersOpen)}
		data-testid="of-filters-toggle"
	>
		<SlidersHorizontal aria-hidden="true" />{t('of.filters')}{#if menusActive}<span class="bg-primary text-primary-foreground rounded-full px-1.5 text-xs">{menusActive}</span>{/if}
	</Button>
	</div>

	<div id="of-menus" class="order-3 flex-wrap items-end gap-x-3 gap-y-2 sm:order-2 sm:flex {filtersOpen ? 'flex' : 'hidden'}">
		<label class="flex min-w-[8.5rem] flex-1 basis-[8.5rem] flex-col gap-1 text-xs font-medium sm:max-w-44 sm:flex-none sm:basis-auto">
			{t('of.who')}
			<Select value={whoValue} onchange={(e) => change({ who: whoOf(e.currentTarget.value) })} aria-label={t('of.who')} data-testid="of-who">
				<option value="">{t('of.all')}</option>
				<option value="me">{t('of.who.me')}</option>
				<option value="none">{t('of.who.nobody')}</option>
				{#if people.length}
					<optgroup label={t('of.who.people')}>
						{#each people as p (p.id)}<option value="p:{p.id}">{p.name}</option>{/each}
					</optgroup>
				{/if}
				{#if peopleState === 'loading'}
					<option value="" disabled>{t('of.people.loading')}</option>
				{:else if peopleState === 'error'}
					<option value="" disabled>{t('of.people.failed')}</option>
				{/if}
				{#if agents.length}
					<optgroup label={t('of.who.agents')}>
						{#each agents as a (a)}<option value="a:{a}">{a}</option>{/each}
					</optgroup>
				{/if}
				{#if filter.who?.kind === 'person' && !people.some((p) => p.id === (filter.who as { id: string }).id)}
					<option value={whoValue}>{t('assign.otherPerson')}</option>
				{/if}
			</Select>
		</label>
		<label class="flex min-w-[8.5rem] flex-1 basis-[8.5rem] flex-col gap-1 text-xs font-medium sm:max-w-44 sm:flex-none sm:basis-auto">
			{t('of.status')}
			<Select value={filter.status ?? ''} onchange={(e) => change({ status: (e.currentTarget.value || undefined) as TaskStatus | undefined })} aria-label={t('of.status')} data-testid="of-status">
				<option value="">{t('of.all')}</option>
				{#each STATUS_KINDS as s (s)}<option value={s}>{t(`status.${s}` as MessageKey)}</option>{/each}
			</Select>
		</label>
		<label class="flex min-w-[8.5rem] flex-1 basis-[8.5rem] flex-col gap-1 text-xs font-medium sm:max-w-44 sm:flex-none sm:basis-auto">
			{t('of.label')}
			<Select value={filter.labelID ?? ''} onchange={(e) => change({ labelID: e.currentTarget.value || undefined })} aria-label={t('of.label')} data-testid="of-label">
				<option value="">{t('of.all')}</option>
				{#each labels as l (l.id)}<option value={l.id}>{l.name}</option>{/each}
				{#if labelMissing}<option value={filter.labelID}>{t('of.missing.option')}</option>{/if}
			</Select>
		</label>
		<label class="flex min-w-[8.5rem] flex-1 basis-[8.5rem] flex-col gap-1 text-xs font-medium sm:max-w-44 sm:flex-none sm:basis-auto">
			{t('of.milestone')}
			<Select value={filter.milestoneID ?? ''} onchange={(e) => change({ milestoneID: e.currentTarget.value || undefined })} aria-label={t('of.milestone')} data-testid="of-milestone">
				<option value="">{t('of.all')}</option>
				{#if data.milestonesState === 'ready'}
					{#each data.milestones as m (m.milestone.id)}<option value={m.milestone.id}>{m.milestone.title}</option>{/each}
					{#if milestoneMissing}<option value={filter.milestoneID}>{t('of.missing.option')}</option>{/if}
				{:else if filter.milestoneID}
					<option value={filter.milestoneID}>{chosenMilestone?.title ?? t('of.milestone')}</option>
				{/if}
				{#if milestoneHint}<option value="" disabled>{milestoneHint}</option>{/if}
			</Select>
		</label>
		<label class="flex min-w-[8.5rem] flex-1 basis-[8.5rem] flex-col gap-1 text-xs font-medium sm:max-w-44 sm:flex-none sm:basis-auto">
			{t('of.due')}
			<Select value={filter.due ?? ''} onchange={(e) => change({ due: (e.currentTarget.value || undefined) as DueKind | undefined })} aria-label={t('of.due')} data-testid="of-due">
				<option value="">{t('of.all')}</option>
				{#each DUE_KINDS as d (d)}<option value={d}>{t(`of.due.${d}` as MessageKey)}</option>{/each}
			</Select>
		</label>
	</div>

	<div class="order-2 flex min-h-9 flex-wrap items-center gap-x-3 gap-y-1 text-sm sm:order-3">
		<span aria-live="polite" class="contents">
			{#if active && count !== null}<span class="font-medium" data-testid="of-count">{t('of.count', { count })}</span>{/if}
		</span>
		{#if active}
			<Button variant="ghost" size="sm" onclick={reset} data-testid="of-reset"><X aria-hidden="true" />{t('of.reset')}</Button>
		{/if}
		<div class="sm:ml-auto">
			<Popover
				label={t('of.saved.title')}
				class="border-input bg-background hover:bg-muted inline-flex h-9 items-center gap-2 rounded-lg border px-3 text-sm shadow-xs"
				panelClass="w-80 max-w-[calc(100vw-1rem)]"
				testid="of-saved"
			>
				{#snippet trigger()}<Bookmark class="text-muted-foreground size-4 shrink-0" aria-hidden="true" /><span class="truncate">{t('of.saved')}</span>{/snippet}
				{#snippet children(close)}
					<div class="flex flex-col gap-3 p-1.5">
						<p class="text-muted-foreground text-xs">{t('of.saved.hint')}</p>
						{#if data.meta === 'loading'}
							<p class="text-sm" role="status" data-testid="of-saved-state">{t('of.saved.loading')}</p>
						{:else if data.meta === 'error' && saved.length === 0}
							<div class="flex flex-col items-start gap-2 text-sm" role="alert" data-testid="of-saved-state">
								<p>{t('of.saved.failed')}</p>
								<Button size="sm" variant="outline" onclick={() => onretry('meta')}>{t('common.retry')}</Button>
							</div>
						{:else if saved.length === 0}
							<p class="text-sm" data-testid="of-saved-empty">{t('of.saved.none')}</p>
						{:else}
							<ul class="flex flex-col gap-1" data-testid="of-saved-list">
								{#each saved as f (f.id)}
									<li class="flex items-center gap-1" data-testid="of-saved-item">
										<button
											type="button"
											class="hover:bg-muted min-h-9 min-w-0 flex-1 rounded-lg px-2 text-left text-sm break-words"
											aria-label={t('of.saved.apply', { name: f.name })}
											onclick={() => {
												onchange(filterFromCriteria(f.criteria));
												close();
											}}
										>
											{f.name}
										</button>
										<button type="button" class="hover:bg-muted inline-flex size-9 shrink-0 items-center justify-center rounded-lg" aria-label={t('of.saved.delete', { name: f.name })} onclick={() => removeSaved(f)}>
											<X class="size-4" aria-hidden="true" />
										</button>
									</li>
								{/each}
							</ul>
						{/if}
						<form
							class="flex flex-col gap-2 border-t pt-3"
							onsubmit={(e) => {
								e.preventDefault();
								void saveCurrent();
							}}
						>
							<label class="flex flex-col gap-1 text-xs font-medium">
								{t('of.saved.name')}
								<Input bind:value={savedName} maxlength={200} autocomplete="off" />
							</label>
							<Button type="submit" size="sm" disabled={!criteria || !savedName.trim()}>{t('of.saved.save')}</Button>
							{#if !criteria}
								<p class="text-muted-foreground text-xs" data-testid="of-save-note">{t('of.saved.nothing')}</p>
							{:else if unsaved.length}
								<p class="text-muted-foreground text-xs" data-testid="of-save-note">{t('of.saved.note', { what: unsaved.join(', ') })}</p>
							{/if}
						</form>
					</div>
				{/snippet}
			</Popover>
		</div>
	</div>

	{#if waiting === 'milestones'}
		<div class="order-4 flex flex-wrap items-center gap-2 text-sm" role={data.milestonesState === 'error' ? 'alert' : 'status'} data-testid="of-milestone-state">
			<span>{milestoneHint}</span>
			{#if data.milestonesState === 'error'}<Button size="sm" variant="outline" onclick={() => onretry('milestones')}>{t('common.retry')}</Button>{/if}
		</div>
	{:else if waiting === 'details'}
		<div class="order-4 flex flex-wrap items-center gap-2 text-sm" role={data.detailsFor(filter) === 'error' ? 'alert' : 'status'} data-testid="of-details-state">
			<span>{data.detailsFor(filter) === 'error' ? t('of.details.failed', { what: detailsWhat }) : t('of.details.loading', { what: detailsWhat })}</span>
			{#if data.detailsFor(filter) === 'error'}<Button size="sm" variant="outline" onclick={() => onretry('details')}>{t('common.retry')}</Button>{/if}
		</div>
	{:else if data.milestonesState === 'error'}
		<div class="order-4 flex flex-wrap items-center gap-2 text-sm" role="alert" data-testid="of-milestone-state">
			<span>{t('of.milestones.failed')}</span>
			<Button size="sm" variant="outline" onclick={() => onretry('milestones')}>{t('common.retry')}</Button>
		</div>
	{/if}
	{#if peopleState === 'error'}
		<div class="order-4 flex flex-wrap items-center gap-2 text-sm" role="alert" data-testid="of-people-state">
			<span>{t('of.people.failed')}</span>
			<Button size="sm" variant="outline" onclick={() => onretry('people')}>{t('common.retry')}</Button>
		</div>
	{/if}
	{#if labelMissing || milestoneMissing}
		<div class="order-4 flex flex-col items-start gap-1 text-sm" role="status" data-testid="of-missing">
			{#if labelMissing}
				<div class="flex flex-wrap items-center gap-2">
					<span>{t('of.missing.label')}</span>
					<Button size="sm" variant="outline" onclick={() => change({ labelID: undefined })}>{t('of.missing.remove')}</Button>
				</div>
			{/if}
			{#if milestoneMissing}
				<div class="flex flex-wrap items-center gap-2">
					<span>{t('of.missing.milestone')}</span>
					<Button size="sm" variant="outline" onclick={() => change({ milestoneID: undefined })}>{t('of.missing.remove')}</Button>
				</div>
			{/if}
		</div>
	{/if}
	{#if incomplete && active}<p class="order-4 text-muted-foreground text-xs" data-testid="of-incomplete">{incomplete}</p>{/if}
</div>
