<script lang="ts">
	import type { Snippet } from 'svelte';
	import { t, type MessageKey } from '#lib/i18n/index.js';
	import { WIDGET_SIZES, type WidgetPlacement, type WidgetSize } from '#lib/dashboard.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import { Card } from '#lib/components/ui/card/index.js';
	import { Segmented } from '#lib/components/ui/segmented/index.js';
	import ArrowUp from '@lucide/svelte/icons/arrow-up';
	import ArrowDown from '@lucide/svelte/icons/arrow-down';
	import Eye from '@lucide/svelte/icons/eye';
	import EyeOff from '@lucide/svelte/icons/eye-off';

	/** Frame of one start page widget: title, content and, while customising, the arrange controls. */
	let { widget, editing, first, last, onmove, onsize, ontoggle, aside, children }: {
		widget: WidgetPlacement;
		editing: boolean;
		first: boolean;
		last: boolean;
		onmove: (step: -1 | 1) => void;
		onsize: (size: WidgetSize) => void;
		ontoggle: () => void;
		/** Beside the title: a count or a legend. */
		aside?: Snippet;
		children: Snippet;
	} = $props();

	const name = $derived(t(`dash.widget.${widget.id}` as MessageKey));
	const SIZES = WIDGET_SIZES.map((value) => ({ value, label: t(`dash.size.${value}`) }));
	// Phone: one column. From 1024 px the boxes share the rows: a row is always filled, a medium box gets more of it.
	const SPAN: Record<WidgetSize, string> = { small: 'lg:flex-[1_1_15rem]', medium: 'lg:flex-[2_1_24rem]', large: 'lg:basis-full' };
</script>

<Card
	class={['flex min-w-0 flex-col gap-3 sm:p-5', SPAN[widget.size], !widget.visible && 'opacity-60']}
	role="region"
	aria-label={name}
	data-testid="widget-{widget.id}"
	data-size={widget.size}
>
	<div class="flex flex-wrap items-center justify-between gap-2">
		<h3 class="text-base font-semibold [overflow-wrap:anywhere]">{name}</h3>
		{#if !editing && widget.visible}{@render aside?.()}{/if}
		{#if editing}
			<div class="flex flex-wrap items-center gap-1">
				<Button variant="ghost" size="icon" aria-label={t('dash.moveUp', { name })} disabled={first} onclick={() => onmove(-1)} data-testid="widget-up-{widget.id}"><ArrowUp aria-hidden="true" /></Button>
				<Button variant="ghost" size="icon" aria-label={t('dash.moveDown', { name })} disabled={last} onclick={() => onmove(1)} data-testid="widget-down-{widget.id}"><ArrowDown aria-hidden="true" /></Button>
				<Segmented label={t('dash.sizeFor', { name })} options={SIZES} value={widget.size} onchange={onsize} />
				<Button variant="ghost" size="icon" aria-label={t(widget.visible ? 'dash.hide' : 'dash.show', { name })} onclick={ontoggle} data-testid="widget-toggle-{widget.id}">
					{#if widget.visible}<Eye aria-hidden="true" />{:else}<EyeOff aria-hidden="true" />{/if}
				</Button>
			</div>
		{/if}
	</div>
	{#if widget.visible}{@render children()}{:else}<p class="text-muted-foreground text-sm">{t('dash.hidden')}</p>{/if}
</Card>
