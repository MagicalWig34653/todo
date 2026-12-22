<script lang="ts">
	import Bell from '@lucide/svelte/icons/bell';
	import { api, type ProjectNotify } from '#lib/api.js';
	import { t } from '#lib/i18n/index.js';
	import { chipText, NOTIFY_CHANGED, onTabReturn } from '#lib/projectNotify.js';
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
		let started = false;
		// Only the newest answer counts: an older read must not overwrite what was read or saved after it was sent.
		let latest = 0;
		const load = () => {
			const at = ++latest;
			return api
				.projectNotify(id, { background: true })
				.then((n) => live && at === latest && (item = n))
				.catch(() => undefined);
		};
		// Not needed for the first content (cold-start budget, card 2DAB7BBE): read once the first screen's reads are done, as a
		// background read that does not hold up the other deferred reads or the live refresh.
		void api.whenQuiet().then(() => {
			started = true;
			if (live) void load();
		});
		// Coming back to the tab: read again, the choice may have been changed on another device.
		const offReturn = onTabReturn(() => started && void load());
		const changed = (e: Event) => {
			const next = (e as CustomEvent<ProjectNotify>).detail;
			if (next.projectID !== id) return void load();
			latest++;
			item = next;
		};
		window.addEventListener(NOTIFY_CHANGED, changed);
		return () => {
			live = false;
			offReturn();
			window.removeEventListener(NOTIFY_CHANGED, changed);
		};
	});
	const text = $derived(item ? chipText(item) : '…');
</script>

<button
	type="button"
	class="hover:bg-accent focus-visible:ring-ring/40 inline-flex min-h-11 items-center gap-1.5 rounded-full border px-3 text-xs font-medium focus-visible:ring-2 focus-visible:outline-none sm:min-h-7 sm:px-2.5"
	onclick={() => (open = true)}
	data-testid="project-notify-open"
>
	<Bell class="size-3.5" aria-hidden="true" />
	<span class="[overflow-wrap:anywhere]">{t('pnotify.button', { label: text })}</span>
</button>
<Dialog bind:open title={t('pnotify.dialog', { name })} testid="project-notify-dialog">
	{#if open}<ProjectNotifyPicker {projectID} onchange={(n) => (item = n)} />{/if}
</Dialog>
