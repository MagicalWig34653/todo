<script lang="ts">
	import { uniqueKeys } from '#lib/keys.js';
	import { LOCKED_BUTTON } from '#lib/reviewNoteLock.js';
	import { Button } from '#lib/components/ui/button/index.js';

	/**
	 * Answer choices of a question. Shared by every surface that shows options (question card, For you, task detail), so
	 * long texts wrap inside the card instead of overflowing: each choice may shrink (min-w-0), breaks anywhere in long
	 * words, grows in height and keeps at least the touch height of its size.
	 */
	interface Props {
		/** `disabled` locks a single choice (greyed out); `describedby` names the element that says why; `primary` marks the main choice. */
		items: { key: string; label: string; disabled?: boolean; describedby?: string; primary?: boolean }[];
		onpick: (key: string) => void;
		disabled?: boolean;
		size?: 'sm' | 'default';
		label?: string;
		testid?: string;
		class?: string;
	}
	let { items, onpick, disabled = false, size = 'default', label, testid, class: className = '' }: Props = $props();
	// Big and across the width (card 5F92BD16): the choices share the row equally; long ones get a row of their own.
	const fit = $derived(
		[size === 'sm' ? 'text-sm' : '', 'h-auto min-h-12 max-w-full min-w-0 flex-[1_1_8rem] justify-center py-2 text-center [overflow-wrap:anywhere] whitespace-normal'].join(' ')
	);
</script>

<div class={['flex min-w-0 flex-wrap gap-1.5', className]} role="group" aria-label={label}>
	{#each uniqueKeys(items, (x) => x.key) as { item, key } (key)}
		<Button
			{size}
			variant={item.primary ? 'default' : 'outline'}
			class={[fit, item.disabled && LOCKED_BUTTON]}
			disabled={disabled || item.disabled}
			aria-describedby={item.describedby}
			data-testid={testid}
			onclick={() => onpick(item.key)}>{item.label}</Button
		>
	{/each}
</div>
