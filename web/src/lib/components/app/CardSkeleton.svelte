<script lang="ts">
	import { t } from '#lib/i18n/index.js';

	/**
	 * Loading placeholder in the size of the cards it stands for (card E6895483). It stays invisible for the first 150 ms
	 * (`skeleton-wait`, layout.css), so a fast answer never flashes a placeholder; it already takes the cards' room, so the
	 * cards replace it without pushing anything around. `list`: rows like the task list, `board`: three columns of cards.
	 */
	let { variant = 'list', count = 3 }: { variant?: 'list' | 'board'; count?: number } = $props();
	const widths = (i: number) => `${45 + ((i * 29) % 40)}%`;
</script>

<div class="skeleton-wait" role="status" aria-busy="true" aria-label={t('common.loading')} data-testid="card-skeleton">
	{#if variant === 'board'}
		<div class="flex gap-4 overflow-hidden">
			{#each { length: 3 }, c}
				<div class="flex w-72 shrink-0 flex-col gap-2">
					<div class="bg-muted mb-1 h-5 w-24 rounded motion-safe:animate-pulse"></div>
					{#each { length: Math.max(1, count - c) }, i}
						<div class="bg-card shadow-card flex h-[60px] flex-col gap-2 rounded-xl border p-2.5">
							<span class="bg-muted h-3 rounded motion-safe:animate-pulse" style:width={widths(i + c)}></span>
							<span class="bg-muted h-2.5 w-1/3 rounded motion-safe:animate-pulse"></span>
						</div>
					{/each}
				</div>
			{/each}
		</div>
	{:else}
		<ul class="flex flex-col gap-2">
			{#each { length: count }, i}
				<li class="bg-card shadow-card flex min-h-[52px] items-center gap-3 rounded-xl border px-3 py-3">
					<span class="bg-muted size-[18px] shrink-0 rounded-full motion-safe:animate-pulse"></span>
					<span class="bg-muted h-3.5 rounded motion-safe:animate-pulse" style:width={widths(i)}></span>
				</li>
			{/each}
		</ul>
	{/if}
</div>
