<script lang="ts">
	import { onMount } from 'svelte';
	import Bell from '@lucide/svelte/icons/bell';
	import { api, type ProjectNotify } from '#lib/api.js';
	import { t } from '#lib/i18n/index.js';
	import { chipText, NOTIFY_CHANGED } from '#lib/projectNotify.js';
	import Dialog from './app/Dialog.svelte';
	import ProjectNotifyPicker from './ProjectNotifyPicker.svelte';

	/** Chip at the project ("Mitteilungen: Alles") that opens the picker in a dialog. */
	let { projectID, name }: { projectID: string; name: string } = $props();
	let item = $state<ProjectNotify | null>(null);
	let open = $state(false);

	onMount(() => {
		api.projectNotify(projectID).then((n) => (item = n)).catch(() => undefined);
		// Another picker (e.g. in the chat tab) changed the same project: the chip follows.
		const changed = (e: Event) => {
			const next = (e as CustomEvent<ProjectNotify>).detail;
			if (next.projectID === projectID) item = next;
		};
		window.addEventListener(NOTIFY_CHANGED, changed);
		return () => window.removeEventListener(NOTIFY_CHANGED, changed);
	});
	const text = $derived(item ? chipText(item) : '…');
</script>

<button
	type="button"
	class="hover:bg-muted focus-visible:ring-ring/40 inline-flex min-h-11 items-center gap-1.5 rounded-full border px-3 text-xs font-medium focus-visible:ring-2 focus-visible:outline-none sm:min-h-7 sm:px-2.5"
	onclick={() => (open = true)}
	data-testid="project-notify-open"
>
	<Bell class="size-3.5" aria-hidden="true" />
	<span class="[overflow-wrap:anywhere]">{t('pnotify.button', { label: text })}</span>
</button>
<Dialog bind:open title={t('pnotify.dialog', { name })} testid="project-notify-dialog">
	{#if open}<ProjectNotifyPicker {projectID} onchange={(n) => (item = n)} />{/if}
</Dialog>
