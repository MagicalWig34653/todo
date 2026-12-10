<script lang="ts">
	import { t } from '#lib/i18n/index.js';
	import type { MdInline } from '#lib/miniMarkdown.js';
	import MarkdownInline from './MarkdownInline.svelte';

	/**
	 * Cells wrap like the rest of the text, also in the middle of long paths, but keep a readable minimum width. Only a table
	 * with too many columns for that scrolls inside its own box (reachable with the keyboard), never the page.
	 */
	let { head, rows }: { head: MdInline[][]; rows: MdInline[][][] } = $props();
</script>

<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
<div class="bg-background focus-visible:ring-ring/60 max-w-full shrink-0 overflow-x-auto rounded-lg border outline-none focus-visible:ring-2" role="region" aria-label={t('markdown.table')} tabindex="0">
	<table class="w-full border-collapse text-left text-[0.8125rem] [overflow-wrap:anywhere]">
		<thead>
			<tr class="border-b">
				{#each head as cell, i (i)}<th scope="col" class="min-w-[4.5em] px-2 py-1.5 align-top font-semibold"><MarkdownInline parts={cell} /></th>{/each}
			</tr>
		</thead>
		<tbody>
			{#each rows as row, r (r)}
				<tr class="border-b last:border-b-0">
					{#each row as cell, i (i)}<td class="min-w-[4.5em] px-2 py-1.5 align-top"><MarkdownInline parts={cell} /></td>{/each}
				</tr>
			{/each}
		</tbody>
	</table>
</div>
