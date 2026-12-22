<script lang="ts">
	import type { Snippet } from 'svelte';
	import { t, type MessageKey } from '#lib/i18n/index.js';
	import { WIDGET_SIZES, type WidgetPlacement, type WidgetSize } from '#lib/dashboard.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import ArrowUp from '@lucide/svelte/icons/arrow-up';
	import ArrowDown from '@lucide/svelte/icons/arrow-down';
	import Eye from '@lucide/svelte/icons/eye';
	import EyeOff from '@lucide/svelte/icons/eye-off';

	/** Frame of one start page widget: title, content and, while customising, the arrange controls. */
	let { widget, editing, first, last, onmove, onsize, ontoggle, children }: {
		widget: WidgetPlacement;
		editing: boolean;
		first: boolean;
		last: boolean;
		onmove: (step: -1 | 1) => void;
		onsize: (size: WidgetSize) => void;
		ontoggle: () => void;
		children: Snippet;
	} = $props();

	const name = $derived(t(`dash.widget.${widget.id}` as MessageKey));
	const SHORT: Record<WidgetSize, string> = { small: 'S', medium: 'M', large: 'L' };
	// Phone: one column. From 1024 px: third, half or full width.
	const SPAN: Record<WidgetSize, string> = { small: 'lg:col-span-3 xl:col-span-2', medium: 'lg:col-span-3', large: 'lg:col-span-6' };
</script>

<section
	class={['bg-card flex min-w-0 flex-col gap-3 rounded-2xl border p-4 shadow-card sm:p-5', SPAN[widget.size], !widget.visible && 'border-dashed opacity-60']}
	aria-label={name}
	data-testid="widget-{widget.id}"
	data-size={widget.size}
>
	<div class="flex flex-wrap items-center justify-between gap-2">
		<h3 class="text-sm font-semibold [overflow-wrap:anywhere]">{name}</h3>
		{#if editing}
			<div class="flex flex-wrap items-center gap-1">
				<Button variant="ghost" size="sm" class="size-9 px-0" aria-label={t('dash.moveUp', { name })} disabled={first} onclick={() => onmove(-1)} data-testid="widget-up-{widget.id}"><ArrowUp aria-hidden="true" /></Button>
				<Button variant="ghost" size="sm" class="size-9 px-0" aria-label={t('dash.moveDown', { name })} disabled={last} onclick={() => onmove(1)} data-testid="widget-down-{widget.id}"><ArrowDown aria-hidden="true" /></Button>
				<div class="bg-muted flex rounded-lg p-0.5" role="group" aria-label={t('dash.sizeFor', { name })}>
					{#each WIDGET_SIZES as size (size)}
						<button type="button" class={['min-h-8 min-w-8 rounded-md text-xs font-medium', widget.size === size && 'bg-background shadow-sm']} aria-pressed={widget.size === size} title={t(`dash.size.${size}` as MessageKey)} onclick={() => onsize(size)} data-testid="widget-size-{widget.id}-{size}">{SHORT[size]}</button>
					{/each}
				</div>
				<Button variant="ghost" size="sm" class="size-9 px-0" aria-label={t(widget.visible ? 'dash.hide' : 'dash.show', { name })} onclick={ontoggle} data-testid="widget-toggle-{widget.id}">
					{#if widget.visible}<Eye aria-hidden="true" />{:else}<EyeOff aria-hidden="true" />{/if}
				</Button>
			</div>
		{/if}
	</div>
	{#if widget.visible}{@render children()}{:else}<p class="text-muted-foreground text-sm">{t('dash.hidden')}</p>{/if}
</section>
