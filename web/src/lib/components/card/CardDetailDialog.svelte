<script lang="ts">
	import { cardDetail } from '#lib/cardDetail.svelte.js';
	import { t } from '#lib/i18n/index.js';
	import { workspace } from '#lib/workspace.svelte.js';
	import { attemptLoad } from '#lib/notice.svelte.js';
	import Dialog from '../app/Dialog.svelte';
	import { sideAssistant } from '#lib/sideAssistant.svelte.js';
	import CardDetailBody from './CardDetailBody.svelte';
	import CardDraft from './CardDraft.svelte';
	import CardHeader from './CardHeader.svelte';
	import UndoToast from '../overview/UndoToast.svelte';

	/** The one large, blurred card detail window of the app (rendered by the Workspace). */
	let {
		onopenproject,
		currentProjectID = null
	}: {
		onopenproject: (projectID: string) => void;
		/** Preselected project of a new draft card (the open project page). */
		currentProjectID?: string | null;
	} = $props();

	let title = $state('');
	const ref = $derived(cardDetail.ref);
	$effect(() => {
		void ref?.id;
		title = '';
	});
	/** Navigating away from the window (link to the project) closes it without a history step back. */
	const leaveTo = (go: () => void) => {
		cardDetail.leave();
		go();
	};
</script>

<Dialog
	bind:open={() => cardDetail.visible, (v) => { if (!v) cardDetail.close(); }}
	large
	beside={sideAssistant.open}
	title={cardDetail.drafting ? t('draft.windowTitle') : cardDetail.invalid ? t('card.invalid.title') : title || t('card.loadingTitle')}
	testid="card-dialog"
>
	{#if cardDetail.drafting}
		<CardDraft {currentProjectID} />
	{:else if ref}
		<CardDetailBody
			card={ref}
			bind:title
			onopentask={(_p, id) => cardDetail.switchTo({ type: 'task', id })}
			onopenproject={(p) => leaveTo(() => onopenproject(p))}
			onchanged={async () => {
				// Not `attempt`: this reload also runs after a refused action (a review note, a comment) and must not wipe its message.
				await attemptLoad(() => workspace.refreshLive());
			}}
		/>
	{:else}
		<CardHeader />
		<div class="flex flex-col items-start gap-3 p-5" data-testid="card-invalid">
			<p class="font-medium">{t('card.invalid.title')}</p>
			<p class="text-muted-foreground text-sm">{t('card.invalid.hint')}</p>
		</div>
	{/if}
	<UndoToast inCard />
</Dialog>
