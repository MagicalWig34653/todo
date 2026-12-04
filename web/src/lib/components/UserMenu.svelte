<script lang="ts">
	import { auth } from '#lib/auth.svelte.js';
	import { t } from '#lib/i18n/index.js';
	import { theme, type ThemeMode } from '#lib/theme.svelte.js';
	import { workspace } from '#lib/workspace.svelte.js';
	import Popover from './app/Popover.svelte';
	import MenuItem from './app/MenuItem.svelte';
	import Avatar from './app/Avatar.svelte';
	import CircleHelp from '@lucide/svelte/icons/circle-help';
	import LogOut from '@lucide/svelte/icons/log-out';
	import Settings from '@lucide/svelte/icons/settings';
	import ShieldCheck from '@lucide/svelte/icons/shield-check';
	import UserCog from '@lucide/svelte/icons/user-cog';
	import Users from '@lucide/svelte/icons/users';

	/**
	 * User menu: identity, settings, appearance, help, administration (admins only), sign out. Desktop: bottom of the sidebar
	 * (`wide`, name always shown); phone: the avatar in the header (UX concept §3).
	 */
	let { onsettings, onhelp, wide = false }: { onsettings: (area?: string) => void; onhelp: () => void; wide?: boolean } = $props();
	let open = $state(false);
	const MODES: { mode: ThemeMode; label: 'user.theme.system' | 'user.theme.light' | 'user.theme.dark' }[] = [
		{ mode: 'light', label: 'user.theme.light' },
		{ mode: 'dark', label: 'user.theme.dark' },
		{ mode: 'system', label: 'user.theme.system' }
	];
</script>

<Popover label={t('nav.accountMenu')} align={wide ? 'start' : 'end'} bind:open testid="account-menu" class={['hover:bg-muted flex min-w-0 items-center gap-2 rounded-lg p-1 text-left', wide && 'min-h-10 w-full px-1.5'].filter(Boolean).join(' ')} panelClass="w-64">
	{#snippet trigger()}
		<span class="relative inline-flex">
			<Avatar name={auth.user?.displayName ?? '?'} />
			<!-- Phone: the bell of the sidebar is not there, open team invitations show on the avatar (UX step 3). -->
			{#if !wide && workspace.invitations.length > 0}<span class="bg-ui-accent ring-background absolute -top-0.5 -right-0.5 size-2.5 rounded-full ring-2" data-testid="account-invitations-dot"></span>{/if}
		</span>
		{#if wide}
			<span class="min-w-0 flex-1 truncate text-sm font-medium" data-testid="signed-in-as">{auth.user?.displayName ?? ''}</span>
			<Settings class="text-muted-foreground size-4 shrink-0" aria-hidden="true" />
		{/if}
	{/snippet}
	{#snippet children(close)}
		<div class="px-2.5 py-1.5">
			<p class="text-sm font-semibold">{auth.user?.displayName}</p>
			<p class="text-muted-foreground text-xs">{auth.user?.isAdmin ? t('settings.profile.admin') : t('settings.profile.member')}</p>
		</div>
		{#if workspace.invitations.length > 0}
			<MenuItem testid="menu-invitations" onclick={() => { onsettings('teams'); close(); }}><Users class="size-4" aria-hidden="true" />{t('user.invitations', { count: workspace.invitations.length })}</MenuItem>
		{/if}
		<MenuItem testid="menu-settings" onclick={() => { onsettings(); close(); }}><Settings class="size-4" aria-hidden="true" />{t('user.settings')}</MenuItem>
		<MenuItem testid="menu-permissions" onclick={() => { onsettings('berechtigungen'); close(); }}><ShieldCheck class="size-4" aria-hidden="true" />{t('settings.berechtigungen')}</MenuItem>
		{#if auth.user?.isAdmin}
			<MenuItem testid="menu-admin" onclick={() => { onsettings('verwaltung-konten'); close(); }}><UserCog class="size-4" aria-hidden="true" />{t('user.admin')}</MenuItem>
		{/if}
		<div class="px-2.5 pt-2 pb-1" role="group" aria-label={t('user.appearance')}>
			<p class="text-muted-foreground mb-1 text-xs">{t('user.appearance')}</p>
			<div class="bg-muted grid grid-cols-3 gap-0.5 rounded-lg p-0.5">
				{#each MODES as m (m.mode)}
					<button
						type="button"
						class={['min-h-8 rounded-md px-2 text-xs font-medium transition-colors', theme.mode === m.mode ? 'bg-background shadow-card' : 'text-muted-foreground hover:text-foreground']}
						aria-pressed={theme.mode === m.mode}
						data-testid="theme-{m.mode}"
						onclick={() => theme.setMode(m.mode)}
					>{t(m.label)}</button>
				{/each}
			</div>
		</div>
		<MenuItem testid="menu-help" onclick={() => { onhelp(); close(); }}><CircleHelp class="size-4" aria-hidden="true" />{t('user.help')}</MenuItem>
		<div class="bg-border my-1 h-px" role="separator"></div>
		<MenuItem onclick={() => auth.logout()}><LogOut class="size-4" aria-hidden="true" />{t('user.logout')}</MenuItem>
	{/snippet}
</Popover>
