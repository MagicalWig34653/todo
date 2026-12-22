<script lang="ts">
	import { t, type MessageKey } from '#lib/i18n/index.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import { Card } from '#lib/components/ui/card/index.js';

	let { onsettings }: { onsettings: () => void } = $props();
	const STEPS = ['s1', 's2', 's3', 's4'] as const;
</script>

<div class="flex flex-col gap-4" data-testid="help-start">
	<ol class="flex flex-col gap-3">
		{#each STEPS as s, i (s)}
			<li>
				<Card class="flex items-start gap-4 sm:p-5">
					<span class="surface-well grid size-12 shrink-0 place-items-center rounded-xl font-mono text-sm font-medium" aria-hidden="true" data-testid="help-step">{String(i + 1).padStart(2, '0')}</span>
					<div class="min-w-0">
						<h3 class="text-base leading-tight font-semibold">{t(`help.start.${s}.title` as MessageKey)}</h3>
						<p class="text-muted-foreground mt-1 text-sm">{t(`help.start.${s}.text` as MessageKey)}</p>
					</div>
				</Card>
			</li>
		{/each}
	</ol>
	<div><Button variant="outline" size="lg" onclick={onsettings}>{t('help.start.go')}</Button></div>
</div>
