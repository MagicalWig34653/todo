<script lang="ts">
	import { cardDetail } from '#lib/cardDetail.svelte.js';
	import { t } from '#lib/i18n/index.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import Plus from '@lucide/svelte/icons/plus';

	/**
	 * "Neue Aufgabe" as a round key right below the talk key of the device rail, on every page (Lino 23.12.). The draft starts in
	 * the open project, or in "Eingang" where the person may only read. Phones have the same key as "+" beside the talk key (PhoneDock).
	 */
</script>

<Button
	variant="outline"
	size="icon-lg"
	class="mb-6 rounded-full"
	aria-label={t('draft.open')}
	title={t('draft.openHint')}
	data-testid="create-task-open"
	onclick={() => cardDetail.openDraft()}
>
	<Plus class="size-5" strokeWidth={2.4} aria-hidden="true" />
	<span class="text-muted-foreground absolute top-full left-1/2 mt-2 -translate-x-1/2 font-mono text-xs font-normal max-xl:text-[0.6875rem] max-xl:tracking-tight" aria-hidden="true">{t('draft.short')}</span>
</Button>
