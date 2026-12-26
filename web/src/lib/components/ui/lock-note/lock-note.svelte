<script lang="ts">
	import Lock from '@lucide/svelte/icons/lock';
	import { cn } from '#lib/utils.js';

	/**
	 * "Sperre mit Satz" (permission concept 5.2): the one way to explain a lock, right where it is. The sentence says what
	 * is missing, why, and who can change it. It is always visible, because a tooltip does not exist on a phone.
	 */
	let { sentence, class: className, testid = 'lock-note' }: { sentence: string; class?: string; testid?: string } = $props();
</script>

<p data-slot="lock-note" data-testid={testid} class={cn('text-muted-foreground flex items-start gap-2 text-xs', className)}>
	<Lock class="mt-px size-3.5 shrink-0" aria-hidden="true" />
	<span class="min-w-0 [overflow-wrap:anywhere]">{sentence}</span>
</p>
