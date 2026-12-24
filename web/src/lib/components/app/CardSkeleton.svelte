<script lang="ts">
	import { t } from '#lib/i18n/index.js';
	import { Card } from '#lib/components/ui/card/index.js';
	import { CountScreen } from '#lib/components/ui/count-screen/index.js';

	/**
	 * Loading placeholder in the size of the cards it stands for (card E6895483). It stays invisible for the first 150 ms
	 * (`skeleton-wait`, layout.css), so a fast answer never flashes a placeholder; it already takes the cards' room, so the
	 * cards replace it without pushing anything around. `list`: rows like the task list, `board`: columns of cards as high as the board.
	 */
	let { variant = 'list', count = 3 }: { variant?: 'list' | 'board'; count?: number } = $props();
	const widths = (i: number) => `${45 + ((i * 29) % 40)}%`;
</script>

<div class={['skeleton-wait', variant === 'board' && 'flex min-h-0 flex-1 flex-col']} role="status" aria-busy="true" aria-label={t('common.loading')} data-testid="card-skeleton">
	{#if variant === 'board'}
		<!-- Only sideways: clipped below, the columns lost their shadow in a hard line. -->
		<div class="flex min-h-0 flex-1 gap-3 overflow-x-clip">
			{#each { length: 4 }, c}
				<div class="menu:surface-module flex w-[calc(50vw-20px)] shrink-0 flex-col gap-3 menu:w-auto menu:max-w-96 menu:min-w-48 menu:flex-1 menu:gap-[11px] menu:rounded-[20px] menu:p-3">
					<CountScreen count={0} loading>{#snippet title()}<span class="bg-screen-dot busy-pending my-1 h-3 w-16 rounded"></span>{/snippet}</CountScreen>
					{#each { length: Math.max(1, count - c) }, i}<Card loading class="px-3.5 py-[13px]" style="--i:{i + c}" />{/each}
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
