<script lang="ts">
	import type { HTMLButtonAttributes } from 'svelte/elements';

	/** The one loud key of the catalog: "Zerg it". Wobbles under the pointer and charges while the swarm gathers. */
	let { label, charging = false, beside = false, class: className = '', ...rest }: HTMLButtonAttributes & { label: string; charging?: boolean; beside?: boolean } = $props();
</script>

<button type="button" class={['zerg-key', beside && 'beside', charging && 'charging', className]} {...rest}>{label}</button>

<style>
	.zerg-key {
		min-height: 3.625rem;
		border: 0;
		border-radius: 1rem;
		padding: 0 1.25rem;
		cursor: pointer;
		font-size: 1.4375rem;
		font-weight: 800;
		letter-spacing: -0.01em;
		color: var(--zerg-ink);
		background: var(--zerg-key);
		box-shadow: var(--zerg-key-shadow);
		transition: transform 0.1s;
	}
	/* `beside`: on a phone the key stands in one row beside Normal and fast lane. */
	@media (max-width: 767px) {
		.zerg-key.beside {
			min-height: 3rem;
			padding: 0 0.75rem;
			font-size: 1.125rem;
		}
	}
	.zerg-key:focus-visible {
		outline: 2px solid var(--text);
		outline-offset: 3px;
	}
	.zerg-key:active {
		transform: translateY(4px);
	}
	.zerg-key:disabled {
		cursor: default;
		opacity: 0.6;
	}
	@media (hover: hover) {
		.zerg-key:hover:not(:disabled) {
			animation: wob 0.28s linear infinite;
		}
	}
	.zerg-key.charging {
		opacity: 1;
		animation: charge 0.42s linear forwards;
	}
	@keyframes wob {
		0%,
		100% {
			transform: rotate(-0.7deg);
		}
		50% {
			transform: rotate(0.7deg) translateY(-1px);
		}
	}
	@keyframes charge {
		0% {
			transform: scale(1);
		}
		40% {
			transform: scale(1.04) rotate(2deg);
		}
		60% {
			transform: scale(1.07) rotate(-3deg);
		}
		80% {
			transform: scale(1.1) rotate(3deg);
		}
		100% {
			transform: scale(0.92);
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.zerg-key,
		.zerg-key:hover:not(:disabled),
		.zerg-key.charging {
			animation: none;
			transition: none;
		}
	}
</style>
