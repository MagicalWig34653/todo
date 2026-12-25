<script lang="ts">
	import { onMount } from 'svelte';
	import { api, type TrashEntry } from '#lib/api.js';
	import { cardDetail } from '#lib/cardDetail.svelte.js';
	import { describeError } from '#lib/errors.js';
	import { t } from '#lib/i18n/index.js';
	import { startLiveRefresh, sameList } from '#lib/liveRefresh.js';
	import { daysLeft } from '#lib/trash.js';
	import { workspace } from '#lib/workspace.svelte.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import { Card } from '#lib/components/ui/card/index.js';
	import PageHeader from './app/PageHeader.svelte';
	import EmptyState from './app/EmptyState.svelte';
	import Timestamp from './Timestamp.svelte';
	import Trash2 from '@lucide/svelte/icons/trash-2';

	/** The one place for deleted cards (ADR 0054): see what is still there and bring it back. */
	let { onback }: { onback: () => void } = $props();

	let entries = $state<TrashEntry[] | null>(null);
	let failed = $state<string | null>(null);
	let restored = $state<TrashEntry | null>(null);
	let problem = $state<string | null>(null);
	let busy = $state<string | null>(null);

	async function load() {
		try {
			const next = await api.listTrash();
			if (!entries || !sameList(entries, next)) entries = next;
			failed = null;
		} catch (e) {
			// A later refresh that fails keeps the list on screen.
			if (!entries) failed = describeError(e);
		}
	}

	async function restore(entry: TrashEntry) {
		busy = entry.id;
		problem = null;
		restored = null;
		try {
			await api.restoreTask(entry.id);
			restored = entry;
			entries = (entries ?? []).filter((e) => e.id !== entry.id);
			await workspace.reloadTasks();
		} catch (e) {
			problem = describeError(e);
			await load();
		} finally {
			busy = null;
		}
	}

	onMount(() => {
		void load();
		return startLiveRefresh(load);
	});
</script>

<section class="flex w-full flex-col gap-3" data-testid="trash-view">
	<PageHeader title={t('trash.title')} description={t('trash.description')} testid="view-heading">
		{#snippet actions()}
			<Button variant="ghost" size="sm" data-testid="trash-back" onclick={onback}>{t('trash.back')}</Button>
		{/snippet}
	</PageHeader>

	{#if restored}
		<Card class="flex flex-wrap items-center justify-between gap-2" role="status" data-testid="trash-restored">
			<p class="min-w-0 font-medium [overflow-wrap:anywhere]">{t('trash.restored', { title: restored.title })}</p>
			<Button size="sm" variant="outline" onclick={() => cardDetail.open({ type: 'task', id: restored!.id })}>{t('trash.open')}</Button>
		</Card>
	{/if}
	{#if problem}<p class="text-destructive text-sm font-medium" role="alert" data-testid="trash-problem">{problem}</p>{/if}

	{#if failed}
		<div class="flex flex-col items-start gap-3" role="alert" data-testid="trash-error">
			<p class="text-destructive font-medium">{t('common.loadFailed')}</p>
			<p class="text-muted-foreground text-sm">{failed}</p>
			<Button variant="outline" onclick={() => { failed = null; void load(); }}>{t('common.retry')}</Button>
		</div>
	{:else if entries === null}
		<div class="flex flex-col gap-3" role="status" aria-label={t('common.loading')}>
			<Card loading />
			<Card loading />
		</div>
	{:else if entries.length === 0}
		<EmptyState title={t('trash.empty')} icon={Trash2} />
	{:else}
		<ul class="flex flex-col gap-2">
			{#each entries as entry (entry.id)}
				{@const days = daysLeft(entry.purgeAt)}
				<li data-testid="trash-entry">
					<Card class="flex flex-wrap items-center justify-between gap-3">
						<div class="min-w-0 flex-1 basis-56">
							<p class="font-medium [overflow-wrap:anywhere]">{entry.title}</p>
							<p class="text-muted-foreground text-xs [overflow-wrap:anywhere]">
								{entry.projectName} · <Timestamp value={entry.deletedAt} label="trash.deleted" /> ·
								{days > 1 ? t('trash.daysLeft', { days }) : t('trash.lastDay')}
							</p>
						</div>
						<Button size="sm" variant="outline" disabled={busy !== null} aria-label={t('trash.restoreLabel', { title: entry.title })} data-testid="trash-restore" onclick={() => restore(entry)}>{t('trash.restore')}</Button>
					</Card>
				</li>
			{/each}
		</ul>
	{/if}
</section>
