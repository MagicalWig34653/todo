<script lang="ts">
	import { auth } from '#lib/auth.svelte.js';
	import { t } from '#lib/i18n/index.js';
	import { workspace } from '#lib/workspace.svelte.js';
	import Avatar from './app/Avatar.svelte';
	import Settings from '@lucide/svelte/icons/settings';

	/**
	 * The account: name at the bottom of the sidebar (`wide`) or the avatar in the phone header. One click opens the settings
	 * (UX concept §3/§4: "unten Name → Einstellungen", no account popover). What the popover held lives there: appearance,
	 * permissions, administration, help, team invitations and "Abmelden".
	 */
	let { onsettings, active = false, wide = false }: { onsettings: (area?: string) => void; active?: boolean; wide?: boolean } = $props();
	const invitations = $derived(workspace.invitations.length);
	const label = $derived(
		invitations > 0 ? `${t('user.settings')}, ${t('user.invitations', { count: invitations })}` : t('user.settings')
	);
</script>

<button
	type="button"
	class={['hover:bg-accent flex min-w-0 items-center gap-2 rounded-lg text-left aria-[current=page]:bg-ui-accent-soft', wide ? 'min-h-10 w-full p-1 px-1.5' : 'p-[min(0.25rem,4px)]']}
	aria-label={wide ? undefined : label}
	title={label}
	aria-current={active ? 'page' : undefined}
	data-testid="account-menu"
	onclick={() => onsettings()}
>
	<span class="relative inline-flex">
		<Avatar name={auth.user?.displayName ?? '?'} class={wide ? undefined : 'size-[min(2rem,32px)] text-[length:min(0.75rem,12px)]'} />
		<!-- Phone: no bell, open team invitations show on the avatar (and at "Teams" in the settings). -->
		{#if !wide && invitations > 0}<span class="bg-ui-accent ring-background absolute -top-0.5 -right-0.5 size-2.5 rounded-full ring-2" data-testid="account-invitations-dot"></span>{/if}
	</span>
	{#if wide}
		<span class="min-w-0 flex-1 truncate text-sm font-medium" data-testid="signed-in-as">{auth.user?.displayName ?? ''}</span>
		<Settings class="text-muted-foreground size-4 shrink-0" aria-hidden="true" />
		<span class="sr-only">{label}</span>
	{/if}
</button>
