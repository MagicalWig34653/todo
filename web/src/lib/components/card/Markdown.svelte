<script lang="ts">
	import { parseMarkdown } from '#lib/miniMarkdown.js';
	import MarkdownInline from './MarkdownInline.svelte';
	import MarkdownTable from './MarkdownTable.svelte';

	/** Renders the safe Markdown subset (paragraphs, lists, headings, tables, code) as elements and text nodes only. */
	let { text, class: className = '', ordered = false, breaks = false }: { text: string; class?: string; ordered?: boolean; breaks?: boolean } = $props();
	const blocks = $derived(parseMarkdown(text, { ordered, breaks }));
</script>

<div class={['flex min-w-0 flex-col gap-2 text-sm [overflow-wrap:anywhere]', className]} data-testid="markdown">
	{#each blocks as b}
		{#if b.kind === 'heading'}
			<p class={['font-semibold', b.level < 3 && 'text-base']} data-md="heading"><MarkdownInline parts={b.inline} /></p>
		{:else if b.kind === 'paragraph'}
			<p class={[breaks && 'whitespace-pre-line']}><MarkdownInline parts={b.inline} /></p>
		{:else if b.kind === 'list' && b.ordered}
			<ol class="flex list-decimal flex-col gap-1 pl-5" start={b.start}>
				{#each b.items as item}<li><MarkdownInline parts={item} /></li>{/each}
			</ol>
		{:else if b.kind === 'list'}
			<ul class="flex list-disc flex-col gap-1 pl-5">
				{#each b.items as item}<li><MarkdownInline parts={item} /></li>{/each}
			</ul>
		{:else if b.kind === 'table'}
			<MarkdownTable head={b.head} rows={b.rows} />
		{:else}
			<pre class="bg-muted overflow-x-auto rounded-lg p-2 text-xs whitespace-pre-wrap">{b.text}</pre>
		{/if}
	{/each}
</div>
