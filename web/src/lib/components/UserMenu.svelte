<script lang="ts">
	import { auth } from '#lib/auth.svelte.js';
	import { t } from '#lib/i18n/index.js';
	import { ui } from '#lib/ui.svelte.js';
	import { workspace } from '#lib/workspace.svelte.js';
	import Avatar from './app/Avatar.svelte';
	import Settings from '@lucide/svelte/icons/settings';

	/**
	 * The account: the settings key at the bottom of the device rail (`rail`) or the avatar in the phone header. One click
	 * opens the settings (UX concept §3/§4, no account popover). What the popover held lives there: appearance,
	 * permissions, administration, help, team invitations and "Abmelden".
	 */
	let { onsettings, active = false, rail = false }: { onsettings: (area?: string) => void; active?: boolean; rail?: boolean } = $props();
	const invitations = $derived(workspace.invitations.length);
	const label = $derived(
		invitations > 0 ? `${t('user.settings')}, ${t('user.invitations', { count: invitations })}` : t('user.settings')
	);
</script>

<button
	type="button"
	class={[
		'relative flex shrink-0 items-center justify-center',
		rail ? 'device-key tactile aria-[current=page]:text-ui-accent-ink size-12 rounded-xl' : 'hover:bg-accent min-w-0 rounded-lg p-[min(0.25rem,4px)] aria-[current=page]:bg-ui-accent-soft'
	]}
	aria-label={label}
	title={label}
	aria-current={active ? 'page' : undefined}
	data-testid="account-menu"
	onclick={() => onsettings()}
>
	{#if rail}
		<Settings class="size-5" aria-hidden="true" />
		<!-- Panel collapsed means no bell: open team invitations then show on the key. -->
		{#if invitations > 0 && ui.sidebarCollapsed}<span class="bg-ui-accent absolute top-1 right-1 size-2.5 rounded-full" data-testid="account-invitations-dot"></span>{/if}
	{:else}
		<span class="relative inline-flex">
			<Avatar name={auth.user?.displayName ?? '?'} class="size-[min(2rem,32px)] text-[length:min(0.75rem,12px)]" />
			<!-- Phone: no bell, open team invitations show on the avatar (and at "Teams" in the settings). -->
			{#if invitations > 0}<span class="bg-ui-accent ring-background absolute -top-0.5 -right-0.5 size-2.5 rounded-full ring-2" data-testid="account-invitations-dot"></span>{/if}
		</span>
	{/if}
</button>
