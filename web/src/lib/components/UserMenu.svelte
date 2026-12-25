<script lang="ts">
	import { auth } from '#lib/auth.svelte.js';
	import { t } from '#lib/i18n/index.js';
	import { ui } from '#lib/ui.svelte.js';
	import { workspace } from '#lib/workspace.svelte.js';
	import { initialsOf } from '#lib/access.js';
	import { avatars } from '#lib/avatars.svelte.js';
	import AvatarPicture from './app/AvatarPicture.svelte';

	/**
	 * The account: the settings key at the bottom of the device rail (`rail`) or the key with the initials in the bottom bar of the phone. One click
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
		'surface-key tactile text-foreground relative flex shrink-0 items-center justify-center font-semibold',
		rail ? 'size-12 rounded-[0.9375rem] xl:size-[3.375rem]' : 'size-[min(2.875rem,46px)] rounded-[0.875rem] text-[length:min(0.9375rem,15px)]'
	]}
	aria-label={label}
	title={label}
	aria-current={active ? 'page' : undefined}
	data-testid="account-menu"
	onclick={() => onsettings()}
>
	{#if rail}
		<!-- Two sliders, the symbol of the draft. -->
		<svg class="size-[18px]" viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true"><path d="M3 6h7M13 6h2M3 12h2M8 12h7M10 4v4M5 10v4" /></svg>
		<!-- Panel collapsed means no bell: open team invitations then show on the key. -->
		{#if invitations > 0 && ui.sidebarCollapsed}<span class="bg-signal absolute top-1 right-1 size-2.5 rounded-full" data-testid="account-invitations-dot"></span>{/if}
	{:else}
		{initialsOf(auth.user?.displayName ?? '?')}
		<!-- A round picture inside the key; the key itself stays as it is. -->
		{#if avatars.url(auth.user?.id)}<AvatarPicture src={avatars.url(auth.user?.id)!} class="inset-1 size-[calc(100%-0.5rem)] rounded-full" />{/if}
		<!-- Phone: no bell, open team invitations show on the key (and at "Teams" in the settings). -->
		{#if invitations > 0}<span class="bg-signal ring-background absolute -top-0.5 -right-0.5 size-2.5 rounded-full ring-2" data-testid="account-invitations-dot"></span>{/if}
	{/if}
</button>
