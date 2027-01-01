<script lang="ts">
	import { Button } from '#lib/components/ui/button/index.js';
	import type { Snippet } from 'svelte';
	import { cardDetail } from '#lib/cardDetail.svelte.js';
	import { projectChain } from '#lib/cardRef.js';
	import { t } from '#lib/i18n/index.js';
	import { workspace } from '#lib/workspace.svelte.js';
	import ChevronDown from '@lucide/svelte/icons/chevron-down';
	import ChevronUp from '@lucide/svelte/icons/chevron-up';
	import Ellipsis from '@lucide/svelte/icons/ellipsis';
	import X from '@lucide/svelte/icons/x';
	import Sparkles from '@lucide/svelte/icons/sparkles';
	import { sideAssistant } from '#lib/sideAssistant.svelte.js';
	import Popover from '../app/Popover.svelte';
	import { buttonVariants } from '#lib/components/ui/button/index.js';

	/**
	 * Top bar of the card detail window: breadcrumb (project path, clickable) on the left; previous/next card of the list,
	 * the "..." menu and close on the right. Rendered in every state of the window (loading, error, invalid).
	 */
	let {
		projectID = null,
		crumb = null,
		onopenproject,
		menu
	}: {
		projectID?: string | null;
		/** Extra last breadcrumb entry (the task of a question/review card). */
		crumb?: { label: string; onclick: () => void } | null;
		onopenproject?: (projectID: string) => void;
		menu?: Snippet<[() => void]>;
	} = $props();

	const chain = $derived(projectChain(workspace.projects, projectID, 2));
	const nav = $derived(cardDetail.neighbors);
	const btn = 'text-muted-foreground hit-area aria-pressed:bg-accent aria-pressed:text-foreground';
	const crumbClass = 'text-muted-foreground label-mono h-auto min-h-8 min-w-0 shrink gap-1.5 px-1.5';

	/** J/K and the arrow keys step through the list while focus is on the header (not inside a field). */
	function onkeydown(e: KeyboardEvent) {
		if ((e.target as HTMLElement).closest('input,textarea,select,[contenteditable]')) return;
		if (e.key === 'ArrowUp' || e.key === 'k') (e.preventDefault(), cardDetail.step(-1));
		else if (e.key === 'ArrowDown' || e.key === 'j') (e.preventDefault(), cardDetail.step(1));
	}
</script>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<header class="flex min-h-14 shrink-0 flex-wrap items-center justify-between gap-2 border-b px-3 py-2 md:px-5" data-testid="card-header" {onkeydown}>
	<nav class="flex min-w-40 flex-1 items-center gap-1 text-sm" aria-label={t('card.breadcrumb')} data-testid="card-breadcrumb">
		{#each chain as p, i (p.id)}
			{#if i > 0}<span class="text-muted-foreground" aria-hidden="true">/</span>{/if}
			<Button
				variant="ghost"
				size="sm"
				class={crumbClass}
				data-testid={i === chain.length - 1 ? 'card-project' : 'card-parent-project'}
				onclick={() => onopenproject?.(p.id)}
			>
				<span class="shrink-0 font-semibold" style:color={workspace.colorOf(p.id)} aria-hidden="true">#</span><span class="truncate">{p.name}</span>
			</Button>
		{/each}
		{#if crumb}
			{#if chain.length > 0}<span class="text-muted-foreground" aria-hidden="true">/</span>{/if}
			<Button variant="ghost" size="sm" class={crumbClass} data-testid="card-crumb-task" onclick={crumb.onclick}>
				<span class="truncate">{crumb.label}</span>
			</Button>
		{/if}
	</nav>
	<div class="ml-auto flex shrink-0 items-center gap-0.5">
		<Button variant="ghost" size="icon-sm" class={btn} aria-label={t('card.prev')} title={t('card.prev')} disabled={!nav.prev} data-testid="card-prev" onclick={() => cardDetail.step(-1)}>
			<ChevronUp class="size-5" aria-hidden="true" />
		</Button>
		<Button variant="ghost" size="icon-sm" class={btn} aria-label={t('card.next')} title={t('card.next')} disabled={!nav.next} data-testid="card-next" onclick={() => cardDetail.step(1)}>
			<ChevronDown class="size-5" aria-hidden="true" />
		</Button>
		{#if menu}
			<Popover label={t('card.more')} align="end" class={[buttonVariants({ variant: 'ghost', size: 'icon-sm' }), btn].join(' ')} testid="card-more">
				{#snippet trigger()}<Ellipsis class="size-5" aria-hidden="true" />{/snippet}
				{#snippet children(close)}{@render menu(close)}{/snippet}
			</Popover>
		{/if}
		<!-- The card window covers the sidebar entry, so the assistant is reached from the card itself (concept 10.4). -->
		<Button variant="ghost" size="icon-sm" class={btn} aria-label={t('assistantChat.openHint')} title={t('assistantChat.open')} aria-pressed={sideAssistant.open} data-testid="card-assistant" onclick={() => sideAssistant.toggle()}>
			<Sparkles class="size-5" aria-hidden="true" />
		</Button>
		<Button variant="ghost" size="icon-sm" class={btn} aria-label={t('common.close')} title={t('common.close')} data-testid="card-close" onclick={() => cardDetail.close()}>
			<X class="size-5" aria-hidden="true" />
		</Button>
	</div>
</header>
