<script lang="ts">
	import type { MdInline } from '#lib/miniMarkdown.js';
	import Self from './MarkdownInline.svelte';

	/** Inline parts as elements and text nodes; a link only ever carries an address the parser allowed. */
	let { parts }: { parts: MdInline[] } = $props();
</script>

{#snippet content(p: MdInline)}{#if 'children' in p && p.children}<Self parts={p.children} />{:else}{p.text}{/if}{/snippet}

{#each parts as p, i (i)}{#if p.kind === 'strong'}<strong>{@render content(p)}</strong>{:else if p.kind === 'em'}<em>{@render content(p)}</em>{:else if p.kind === 'code'}<code class="bg-muted rounded px-1 py-0.5 text-[0.85em]">{p.text}</code>{:else if p.kind === 'link'}<a class="text-[color-mix(in_srgb,var(--ui-accent-ink)_85%,var(--foreground))] focus-visible:ring-ring/60 rounded-sm font-medium underline underline-offset-2 outline-none focus-visible:ring-2" href={p.href} target="_blank" rel="noopener noreferrer">{@render content(p)}</a>{:else}{p.text}{/if}{/each}
