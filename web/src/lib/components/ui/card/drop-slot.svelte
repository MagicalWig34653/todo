<script lang="ts">
	import { t } from '#lib/i18n/index.js';
	import { cn } from '#lib/utils.js';

	/** Where the moved card will land: a line between two cards, or a box in an empty column. */
	let { line = false, class: className, ...rest }: { line?: boolean; class?: string; 'data-testid'?: string } = $props();
</script>

{#if line}
	<div data-slot="drop-slot" class={cn('bg-foreground h-0.5 rounded-full', className)} aria-hidden="true" {...rest}></div>
{:else}
	<div data-slot="drop-slot" class={cn('border-muted-foreground text-muted-foreground grid min-h-[5.25rem] place-items-center rounded-2xl border-2 border-dashed p-2.5 text-center text-sm', className)} {...rest}>{t('board.dropHere')}</div>
{/if}
