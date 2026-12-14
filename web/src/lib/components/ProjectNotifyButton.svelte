<script lang="ts">
	import Bell from '@lucide/svelte/icons/bell';
	import { api, type ProjectNotify } from '#lib/api.js';
	import { t } from '#lib/i18n/index.js';
	import { chipText, NOTIFY_CHANGED } from '#lib/projectNotify.js';
	import { workspace } from '#lib/workspace.svelte.js';
	import Dialog from './app/Dialog.svelte';
	import ProjectNotifyPicker from './ProjectNotifyPicker.svelte';

	/** Chip at the project ("Mitteilungen: Alles") that opens the picker in a dialog. */
	let { projectID, name }: { projectID: string; name: string } = $props();
	let item = $state<ProjectNotify | null>(null);
	let open = $state(false);

	// The chip belongs to the project shown: load again when the project changes, and when any choice changes (a parent's choice
	// reaches this project, too).
	$effect(() => {
		const id = projectID;
		item = null;
		let live = true;
		const load = () =>
			api
				.projectNotify(id)
				.then((n) => live && (item = n))
				.catch(() => undefined);
		// Not needed for the first content (cold-start budget, card 2DAB7BBE): read once the first screen's reads and the other
		// deferred reads (teams, labels, badge) are done, so this one cannot shift their start.
		void api.whenQuiet().then(() => workspace.deferredDone()).then(() => live && load());
		const changed = (e: Event) => {
			const next = (e as CustomEvent<ProjectNotify>).detail;
			if (next.projectID === id) item = next;
			else void load();
		};
		window.addEventListener(NOTIFY_CHANGED, changed);
		return () => {
			live = false;
			window.removeEventListener(NOTIFY_CHANGED, changed);
		};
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
