<script lang="ts">
	import { Button } from '#lib/components/ui/button/index.js';
	import { t } from '#lib/i18n/index.js';

	/** The answered state: what was answered, and the way to change it while that is still possible. */
	let {
		answer,
		label = t('question.yourAnswer'),
		onchange,
		testid
	}: { answer: string; /** Where it may be somebody else's answer. */ label?: string; onchange?: () => void; testid?: string } = $props();
</script>

<div data-slot="answer" class="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
	<p class="min-w-0 [overflow-wrap:anywhere] whitespace-pre-wrap">{label}: <strong class="font-semibold" data-testid={testid}>{answer}</strong></p>
	{#if onchange}<Button variant="link" size="sm" class="hit-area px-0" onclick={onchange}>{t('question.change')}</Button>{/if}
</div>
