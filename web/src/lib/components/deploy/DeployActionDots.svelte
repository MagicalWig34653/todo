<script lang="ts">
	import { t, type MessageKey } from '#lib/i18n/index.js';
	import { apportionActionDots, type ActionSlot } from '#lib/deploy.js';

	let { slots }: { slots: ActionSlot[] } = $props();
	let width = $state(0);
	let compact = $state(false);
	const labels = {
		upload: 'deploy.variant.dots.upload',
		add: 'deploy.variant.dots.add',
		fetch: 'deploy.variant.dots.fetch',
		overwrite: 'deploy.variant.dots.overwrite',
		delete: 'deploy.variant.dots.delete',
		conflict: 'deploy.variant.dots.conflict',
		skip: 'deploy.variant.dots.skip'
	} satisfies Record<string, MessageKey>;
	type Kind = keyof typeof labels;
	function kindOf(slot: ActionSlot): Kind {
		if (slot.tone === 'conflict') return 'conflict';
		if (slot.value === 'fetch' && slot.tone === 'put') return 'add';
		return slot.value;
	}
	const entries = $derived.by(() => {
		const counts = new Map<Kind, { n: number; tone: ActionSlot['tone'] }>();
		for (const slot of slots) {
			const kind = kindOf(slot);
			const entry = counts.get(kind);
			if (entry) entry.n++;
			else counts.set(kind, { n: 1, tone: slot.tone });
		}
		return [...counts.entries()].map(([kind, entry]) => ({ kind, ...entry }));
	});

	// Keep three rows on phones and five on wider views, regardless of the number of files.
	const capacity = $derived(Math.floor((width + 3) / 11) * (compact ? 3 : 5));
	const dots = $derived.by(() => {
		if (slots.length <= capacity) return slots.map((slot) => slot.tone);
		const counts = apportionActionDots(entries.map(({ n }) => n), capacity);
		return entries.flatMap((entry, i) => Array<ActionSlot['tone']>(counts[i]).fill(entry.tone));
	});
	function color(tone: ActionSlot['tone']) { return tone ? `var(--action-${tone}-on-dark)` : 'var(--screen-ink)'; }

	$effect(() => {
		const query = matchMedia('(width < 40rem)');
		const update = () => { compact = query.matches; };
		update();
		query.addEventListener('change', update);
		return () => query.removeEventListener('change', update);
	});
</script>

<figure class="surface-screen m-[5px] grid min-w-0 items-center gap-x-4 gap-y-1 rounded-2xl px-3 py-2 sm:grid-cols-[auto_minmax(0,1fr)] sm:gap-y-2 sm:px-4 sm:py-3" data-testid="deploy-screen">
	<figcaption class="flex items-baseline gap-2 sm:block">
		<span class="type-dot shrink-0 text-3xl leading-none tabular-nums sm:block sm:text-5xl">{slots.length}</span>
		<span class="text-screen-ink-2 text-xs">{t(slots.length === 1 ? 'deploy.variant.screenOne' : 'deploy.variant.screenMany')}</span>
	</figcaption>
	<div class="min-w-0">
		<div bind:clientWidth={width} class="grid h-[30px] grid-cols-[repeat(auto-fill,8px)] auto-rows-[8px] content-start place-items-center gap-[3px] sm:h-[52px]"
			data-testid="deploy-action-grid" aria-hidden="true">
			{#each Array.from({ length: capacity }) as _, index}
				{#if index < dots.length}
					<span class="size-2 rounded-full" style:background-color={color(dots[index])} data-action-dot={dots[index] ?? 'skip'}></span>
				{:else}
					<span class="bg-screen-dot size-1.5 rounded-full"></span>
				{/if}
			{/each}
		</div>
		{#if slots.length}
			<ul class="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-xs" aria-label={t('deploy.variant.action')}>
				{#each entries as entry (entry.kind)}
					<li class="inline-flex items-baseline gap-1">
						<span class="size-2 shrink-0 self-center rounded-full" style:background-color={color(entry.tone)} aria-hidden="true"></span>
						{t(labels[entry.kind], { n: entry.n })}
					</li>
				{/each}
			</ul>
		{:else}
			<p class="text-screen-ink-2 mt-1 text-xs">{t('deploy.variant.none')}</p>
		{/if}
	</div>
</figure>
