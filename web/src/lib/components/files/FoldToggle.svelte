<script lang="ts">
	import { Button } from '#lib/components/ui/button/index.js';
	import ChevronRight from '@lucide/svelte/icons/chevron-right';

	/** One way to fold files away (card 4667F414): the same row, words and behaviour under "Anhänge" and in the chat. */
	let { open = $bindable(false), label, testid }: { open?: boolean; label: string; testid?: string } = $props();
</script>

<Button variant="outline" class="h-auto min-h-10 w-full shrink justify-start text-start whitespace-normal" aria-expanded={open} data-testid={testid} onclick={() => (open = !open)}>
	<ChevronRight class="text-muted-foreground size-4 shrink-0 transition-transform {open ? 'rotate-90' : ''}" aria-hidden="true" />
	<span class="min-w-0 flex-1">{label}</span>
</Button>
