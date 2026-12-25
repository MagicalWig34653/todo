<script lang="ts">
	import { onMount } from 'svelte';
	import ChevronDown from '@lucide/svelte/icons/chevron-down';
	import { api, type ProjectNotify } from '#lib/api.js';
	import { t } from '#lib/i18n/index.js';
	import { buildTree, chipKey, chipText, onTabReturn } from '#lib/projectNotify.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import ProjectNotifyPicker from './ProjectNotifyPicker.svelte';

	/** Settings: every readable project as a tree with its notification choice; a row opens the picker in place. */
	let items = $state<ProjectNotify[] | null>(null);
	let failed = $state(false);
	let openID = $state<string | null>(null);
	const rows = $derived(items ? buildTree(items) : []);
	const parentName = (i: ProjectNotify) => items?.find((p) => p.projectID === i.parentID)?.name;

	async function load() {
		failed = false;
		try {
			items = (await api.projectNotifications()).projects;
		} catch {
			failed = true;
		}
	}
	onMount(() => {
		void load();
		return onTabReturn(() => items && void changed());
	});
	// A change at a parent also changes what its subprojects inherit: take the whole list again, not only the changed row.
	async function changed() {
		try {
			items = (await api.projectNotifications()).projects;
		} catch {
			/* the row keeps the picker's own state; the next visit loads the list again */
		}
	}
	const chipClass = (i: ProjectNotify) => {
		const c = chipKey(i);
		return c.label === 'account' ? 'bg-muted text-muted-foreground' : c.label === 'muted' ? 'bg-warning-soft text-warning-ink' : 'bg-ui-accent-soft text-ui-accent-ink';
	};
</script>

<section class="flex flex-col gap-2 border-t pt-4" aria-labelledby="pnotify-list-h" data-testid="project-notify-list">
	<div>
		<h4 id="pnotify-list-h" class="text-sm font-medium">{t('pnotify.list.title')}</h4>
		<p class="text-muted-foreground text-xs">{t('pnotify.list.intro')}</p>
	</div>
	{#if failed}
		<div class="flex flex-col items-start gap-2 text-sm" role="alert" data-testid="project-notify-list-failed">
			<p>{t('pnotify.list.failed')}</p>
			<Button variant="outline" size="sm" class="min-h-11 sm:min-h-8" onclick={load}>{t('pnotify.retry')}</Button>
		</div>
	{:else if !items}
		<div class="skeleton-wait flex flex-col gap-2" role="status" aria-busy="true">
			<span class="sr-only">{t('pnotify.list.loading')}</span>
			{#each [0, 1, 2] as i (i)}<div class="bg-muted h-11 rounded-lg motion-safe:animate-pulse"></div>{/each}
		</div>
	{:else if rows.length === 0}
		<p class="text-muted-foreground text-sm" data-testid="project-notify-empty">{t('pnotify.list.empty')}</p>
	{:else}
		<ul class="flex flex-col gap-1">
			{#each rows as { item, depth } (item.projectID)}
				{@const expanded = openID === item.projectID}
				<li style:padding-left="{Math.min(depth, 5) * 0.75}rem" data-testid="project-notify-row" data-project-id={item.projectID}>
					<div class="rounded-lg border">
						<button
							type="button"
							class="hover:bg-accent focus-visible:ring-ring/40 flex min-h-11 w-full flex-wrap items-center gap-2 rounded-lg px-3 py-1.5 text-left text-sm focus-visible:ring-2 focus-visible:outline-none"
							aria-expanded={expanded}
							aria-controls="pnotify-{item.projectID}"
							aria-label={t('pnotify.list.change', { name: item.name, label: chipText(item) })}
							onclick={() => (openID = expanded ? null : item.projectID)}
						>
							<span class="min-w-0 flex-1 basis-32 font-medium hyphens-auto [overflow-wrap:anywhere]" data-testid="project-notify-name">
								{item.name}
								{#if depth > 0 && parentName(item)}<span class="text-muted-foreground sr-only">{t('pnotify.list.subproject', { parent: parentName(item) ?? '' })}</span>{/if}
							</span>
							<span class={['max-w-[55%] rounded-tag px-2 py-0.5 text-xs font-medium [overflow-wrap:anywhere]', chipClass(item)]} data-testid="project-notify-chip">{chipText(item)}</span>
							<ChevronDown class={['text-muted-foreground size-4 shrink-0 transition-transform motion-reduce:transition-none', expanded && 'rotate-180']} aria-hidden="true" />
						</button>
						{#if expanded}
							<div id="pnotify-{item.projectID}" class="border-t p-2 sm:p-3">
								<ProjectNotifyPicker projectID={item.projectID} initial={item} onchange={changed} />
							</div>
						{/if}
					</div>
				</li>
			{/each}
		</ul>
	{/if}
</section>
