<script lang="ts">
	import ChevronRight from '@lucide/svelte/icons/chevron-right';

	/** One way to fold files away (card 4667F414): the same row, words and behaviour under "Anhänge" and in the chat. */
	let { open = $bindable(false), label, testid }: { open?: boolean; label: string; testid?: string } = $props();
</script>

<button type="button" class="hover:bg-accent flex w-full items-center gap-1.5 rounded-lg border px-3 py-2 text-start text-sm font-medium" aria-expanded={open} data-testid={testid} onclick={() => (open = !open)}>
	<ChevronRight class="text-muted-foreground size-4 shrink-0 transition-transform {open ? 'rotate-90' : ''}" aria-hidden="true" />
	<span class="min-w-0 flex-1">{label}</span>
</button>
