<script lang="ts">
	import type { Snippet } from 'svelte';
	import { fade } from 'svelte/transition';
	import { motionMs, settle } from '#lib/settle.svelte.js';
	import CircleCheck from '@lucide/svelte/icons/circle-check';

	/**
	 * One list entry that can be answered (card E6895483): shows the confirmation over the card at once and collapses its
	 * height when the card is done, so the entries below glide up instead of jumping. Must be the direct child of the list
	 * (flex column with gap): when collapsed it also takes back its gap, so removing it later moves nothing.
	 */
	interface Props {
		keys: readonly (string | null | undefined | false)[];
		/** Element of the slot, for example `li` inside a list. */
		as?: 'div' | 'li';
		class?: string;
		children: Snippet;
	}
	let { keys: rawKeys, as = 'div', class: cls = '', children }: Props = $props();

	const keys = $derived(rawKeys.filter((k): k is string => !!k));
	const status = $derived(settle.status(keys));
	const gone = $derived(settle.gone(keys));
	let el = $state<HTMLElement | null>(null);
	/** The list's row gap, measured once mounted (and again when collapsing, in case the layout changed). */
	let gap = $state('0px');
	$effect(() => {
		void gone;
		if (el?.parentElement) gap = getComputedStyle(el.parentElement).rowGap || '0px';
	});
</script>

<svelte:element
	this={as}
	bind:this={el}
	class={['settle-slot', gone && 'settle-gone', cls]}
	style:margin-bottom={gone ? `calc(-1 * ${gap})` : undefined}
	inert={gone}
	data-testid="settle-slot"
	data-gone={gone ? '' : undefined}
>
	<div class="relative min-h-0 min-w-0">
		{@render children()}
		{#if status}
			<div
				class="bg-card/90 text-success absolute inset-0 z-10 flex items-center justify-center gap-2 rounded-xl px-4 text-center text-sm font-semibold"
				role="status"
				data-testid="settle-status"
				transition:fade={{ duration: motionMs(120) }}
			>
				<CircleCheck class="size-5 shrink-0" aria-hidden="true" />
				<span class="line-clamp-2 min-w-0 [overflow-wrap:anywhere]">{status}</span>
			</div>
		{/if}
	</div>
</svelte:element>

<style>
	.settle-slot {
		display: grid;
		grid-template-rows: 1fr;
		transition:
			grid-template-rows 200ms ease-out,
			opacity 200ms ease-out,
			margin-bottom 200ms ease-out;
	}
	.settle-gone {
		grid-template-rows: 0fr;
		opacity: 0;
	}
	.settle-gone > div {
		overflow: hidden;
	}
	@media (prefers-reduced-motion: reduce) {
		.settle-slot {
			transition: none;
		}
	}
</style>
