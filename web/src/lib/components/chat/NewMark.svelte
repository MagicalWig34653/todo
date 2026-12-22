<script lang="ts">
	import { unreadText } from '#lib/chat.js';
	import { capCount } from '#lib/sidebarAttention.js';

	/** "n neu": the word is always there (for screen readers and the tooltip at least), never only a colour. Nothing is drawn for 0. */
	interface Props {
		count: number;
		testid?: string;
		class?: string;
		/** Only the number is drawn (narrow phone tab bar); the words stay for screen readers. */
		compact?: boolean;
	}
	let { count, testid, class: cls = '', compact = false }: Props = $props();
	const exact = $derived(unreadText(count));
</script>

{#if count > 0}
	<span
		class={['bg-ui-accent text-ui-accent-foreground inline-flex h-5 shrink-0 items-center justify-center rounded-full text-[11px] leading-none font-semibold whitespace-nowrap', compact ? 'min-w-5 px-1' : 'px-2', cls]}
		data-testid={testid}
		data-count={count}
		title={exact}
	>
		<span aria-hidden="true">{compact ? capCount(count, 99) : unreadText(capCount(count, 99))}</span><span class="sr-only">{exact}</span>
	</span>
{/if}
