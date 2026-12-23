<script lang="ts">
	import { cardDetail } from '#lib/cardDetail.svelte.js';
	import { t } from '#lib/i18n/index.js';
	import { ui } from '#lib/ui.svelte.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import Plus from '@lucide/svelte/icons/plus';

	/**
	 * "Neue Aufgabe" at the top right of a page. Phones have the same key as "+" in the row above the page (Workspace).
	 * `locked`: why the person cannot add a task here (a project they may only read).
	 */
	let { locked }: { locked?: string } = $props();
</script>

{#if ui.wide}
	<Button size="lg" class="gap-1.5 px-3.5" title={locked ?? t('draft.openHint')} disabled={!!locked} data-testid="create-task-open" onclick={() => cardDetail.openDraft()}>
		<Plus class="size-[15px]" strokeWidth={2.6} aria-hidden="true" />{t('draft.open')}
	</Button>
{/if}
