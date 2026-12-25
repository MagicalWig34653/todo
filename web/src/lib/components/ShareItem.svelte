<script lang="ts">
	import { accessRows, can, participants, roleOf, type AccessRow } from '#lib/access.js';
	import { api, type Project } from '#lib/api.js';
	import { t } from '#lib/i18n/index.js';
	import { ui } from '#lib/ui.svelte.js';
	import Avatar from './app/Avatar.svelte';
	import MenuItem from './app/MenuItem.svelte';
	import UserPlus from '@lucide/svelte/icons/user-plus';

	/** "Teilen" in the project menu: avatar stack of the people involved plus their number; opens the share dialog. */
	let { project, onshare }: { project: Project; onshare: () => void } = $props();

	let rows = $state<AccessRow[]>([]);
	/** Only the newest request may publish its result (an older, slower response must not overwrite newer grants). */
	let loadSeq = 0;
	const projectKey = $derived(project.id);
	const manage = $derived(can(roleOf(project), 'share'));
	$effect(() => {
		void projectKey;
		void ui.accessTick;
		const id = projectKey;
		const seq = ++loadSeq;
		if (!manage) {
			rows = [];
			return;
		}
		// Grants are only readable with the manage role; everyone else sees the owner and themselves at most.
		api.listGrants(id).then(
			(g) => {
				if (seq === loadSeq && id === project.id) rows = accessRows(g, [], (x) => x.principalID.slice(0, 8));
			},
			() => {
				if (seq === loadSeq) rows = [];
			}
		);
	});

	const people = $derived(participants(project.ownerID ? { id: project.ownerID, name: project.ownerName?.trim() || '?' } : undefined, rows));
	const shown = $derived(people.slice(0, 3));
	const count = $derived(Math.max(people.length, 1));
</script>

<MenuItem testid="share-open" title={t('share.buttonTitle')} onclick={onshare}>
	<UserPlus class="size-4" aria-hidden="true" />{t('share.button')}
	<span class="ml-auto flex items-center gap-1.5">
		{#if shown.length > 0}
			<span class="flex -space-x-2" data-testid="share-avatars" aria-hidden="true">
				{#each shown as p (p.id)}<Avatar name={p.name} userID={p.id} team={p.team} size="sm" />{/each}
			</span>
		{/if}
		<span class="text-text-2 font-mono text-xs" data-testid="share-count" title={t('share.count', { count })}>{count}<span class="sr-only"> {t('share.people')}</span></span>
	</span>
</MenuItem>
