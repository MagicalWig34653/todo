<script lang="ts">
	import type { Snippet } from 'svelte';
	import { DotText } from '#lib/components/ui/dot-text/index.js';
	import { ui } from '#lib/ui.svelte.js';
	import Explainer from './Explainer.svelte';
	import NewTaskKey from './NewTaskKey.svelte';

	/**
	 * Page head: one title, an optional explanation (one sentence, the rest behind "Mehr erfahren") and actions that wrap below the title on phones.
	 * `below`: an optional line under the explanation (e.g. who sees the seats). `overline`: one short line above the title
	 * (date, how far along). "Neue Aufgabe" stands last at the top right of every page (`create={false}`: pages without tasks).
	 * Looks of the approved draft (docs/GESTALTUNG.md).
	 */
	let { title, overline, description, actions, below, testid, create = true }: { title: string; overline?: string; description?: string; actions?: Snippet; below?: Snippet; testid?: string; create?: boolean } = $props();
</script>

<!-- From sm the actions move to their own line before a word of the title would be cut (tablet). -->
<header class="mb-5 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end">
	<div class="min-w-0 sm:min-w-[auto] sm:max-w-full sm:flex-1">
		{#if overline}<p class="text-muted-foreground text-sm [overflow-wrap:anywhere]">{overline}</p>{/if}
		<h2 class="type-dot text-[2rem] leading-[1.1] hyphens-auto [overflow-wrap:anywhere] sm:text-[2.625rem] sm:hyphens-manual sm:[overflow-wrap:break-word]" data-testid={testid}><DotText text={title} /></h2>
		{#if description}<Explainer class="mt-1" text={description} />{/if}
		{@render below?.()}
	</div>
	{#if actions || (create && ui.wide)}<div class="flex shrink-0 flex-wrap items-center gap-3 sm:ml-auto">{@render actions?.()}{#if create}<NewTaskKey />{/if}</div>{/if}
</header>
