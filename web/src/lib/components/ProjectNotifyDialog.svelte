<script lang="ts">
	import { api, type ProjectNotify } from '#lib/api.js';
	import { t } from '#lib/i18n/index.js';
	import { chipText, NOTIFY_CHANGED, onTabReturn } from '#lib/projectNotify.js';
	import Dialog from './app/Dialog.svelte';
	import ProjectNotifyPicker from './ProjectNotifyPicker.svelte';

	/** Picker of the project's notifications in a dialog; `text` is the current choice for the row in the project menu. */
	let { projectID, name, text = $bindable('…') }: { projectID: string; name: string; text?: string } = $props();
	let item = $state<ProjectNotify | null>(null);
	let open = $state(false);
	export const show = () => (open = true);

	// The choice belongs to the project shown: load again when the project changes, and when any choice changes (a parent's choice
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
	$effect(() => {
		text = item ? chipText(item) : '…';
	});
</script>

<Dialog bind:open title={t('pnotify.dialog', { name })} testid="project-notify-dialog">
	{#if open}<ProjectNotifyPicker {projectID} onchange={(n) => (item = n)} />{/if}
</Dialog>
