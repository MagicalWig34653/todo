<script lang="ts">
	import { runners } from './swarm.js';

	/**
	 * The moving purple ground of a Zerg card, behind its content (the parent is `relative isolate`, its text white, see
	 * `.zerg-ground` below), with the critters crossing a strip of their own.
	 */
	let { flood = false, strip = false }: { flood?: boolean; strip?: boolean } = $props();
</script>

{#if strip}
	<canvas class="zerg-strip" aria-hidden="true" data-testid="zerg-runners" {@attach runners}></canvas>
{:else}
	<span class={['zerg-ground', flood && 'flood']} aria-hidden="true" data-testid="zerg-ground"></span>
{/if}

<style>
	/* Whatever lies on a Zerg ground is white, light and dark alike. */
	:global([data-zerg]),
	:global([data-zerg] [data-title]) {
		color: var(--zerg-ink);
	}
	.zerg-ground {
		position: absolute;
		inset: 0;
		z-index: -1;
		border-radius: inherit;
		background: var(--zerg-ground);
		background-size: 300% 100%;
		animation: goo 7s linear infinite;
	}
	.flood {
		animation:
			goo 7s linear infinite,
			flood 0.75s cubic-bezier(0.2, 0.8, 0.3, 1);
	}
	.zerg-strip {
		display: block;
		width: 100%;
		height: 3.25rem;
		flex: none;
		border-radius: 0.8125rem;
		background: var(--zerg-night);
	}
	@keyframes goo {
		to {
			background-position: -300% 0;
		}
	}
	@keyframes flood {
		from {
			clip-path: circle(0 at 80% 60%);
		}
		to {
			clip-path: circle(150% at 80% 60%);
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.zerg-ground {
			animation: none;
		}
	}
</style>
