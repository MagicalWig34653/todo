<script lang="ts">
	import type { Snippet } from 'svelte';
	import { DotText } from '#lib/components/ui/dot-text/index.js';
	import Explainer from './Explainer.svelte';

	/**
	 * Page head: one title, an optional explanation (one sentence, the rest behind "Mehr erfahren") and actions that wrap below the title on phones.
	 * `below`: an optional line under the explanation (e.g. who sees the seats). `overline`: one short line above the title
	 * (date, how far along).
	 * `beside`: on phones the actions stay in the title's row (short status or one switch), so nothing stands between the
 * title and what follows it; the explanation then takes the whole line below. Too wide (large text): the actions wrap.
 * Looks of the approved draft (docs/GESTALTUNG.md).
	 */
	let { title, overline, description, actions, below, testid, beside = false }: { beside?: boolean; title: string; overline?: string; description?: string; actions?: Snippet; below?: Snippet; testid?: string } = $props();
</script>

<!-- From sm the actions move to their own line before a word of the title would be cut (tablet). -->
<header class={['mb-5 flex gap-3 sm:flex-row sm:flex-wrap sm:items-end', beside ? 'flex-row flex-wrap items-center justify-between max-sm:gap-y-1' : 'flex-col']}>
	<div class={['min-w-0 sm:min-w-[auto] sm:max-w-full sm:flex-1', beside && 'max-sm:contents']}>
		{#if overline}<p class="text-muted-foreground text-sm [overflow-wrap:anywhere]">{overline}</p>{/if}
		<h2 class="type-dot text-[2rem] leading-[1.1] hyphens-auto [overflow-wrap:anywhere] sm:text-[2.625rem] sm:hyphens-manual sm:[overflow-wrap:break-word]" data-testid={testid}><DotText text={title} /></h2>
		{#if description}<Explainer class={beside ? 'mt-1 max-sm:order-last max-sm:basis-full' : 'mt-1'} text={description} />{/if}
		{@render below?.()}
	</div>
	{#if actions}<div class="flex max-w-full shrink-0 flex-wrap items-center gap-3 sm:ml-auto">{@render actions()}</div>{/if}
</header>
