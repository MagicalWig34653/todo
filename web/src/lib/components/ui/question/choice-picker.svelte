<script lang="ts">
	import { Button } from '#lib/components/ui/button/index.js';
	import { Radio } from '#lib/components/ui/radio/index.js';
	import { t } from '#lib/i18n/index.js';

	/** Several possibilities: choose first, then send. */
	let {
		items,
		label,
		onsend,
		disabled = false,
		loading = false
	}: { items: string[]; label: string; onsend: (choice: string) => void; disabled?: boolean; loading?: boolean } = $props();

	const name = $props.id();
	let chosen = $state<string>();
</script>

<div data-slot="choice-picker" class="flex flex-col gap-3">
	<div class="surface-well flex flex-col rounded-2xl px-3 py-1" role="radiogroup" aria-label={label}>
		{#each items as item, i (i)}
			<label class="flex min-h-12 items-center gap-3 py-1 font-medium [overflow-wrap:anywhere]"><Radio {name} value={item} checked={chosen === item} {disabled} onchange={() => (chosen = item)} />{item}</label>
		{/each}
	</div>
	<Button size="lg" class="w-full" {loading} disabled={disabled || chosen === undefined} onclick={() => chosen !== undefined && onsend(chosen)}>{t('question.send')}</Button>
</div>
