<script lang="ts">
	import { auth } from '#lib/auth.svelte.js';
	import { t } from '#lib/i18n/index.js';
	import Panel from '../app/Panel.svelte';
	import ProfilePicture from './ProfilePicture.svelte';
</script>

<ProfilePicture />

<Panel title={t('settings.profil')}>
	<div class="@container flex items-center gap-3">
		<dl class="grid min-w-0 flex-1 grid-cols-[minmax(0,1fr)] @xs:grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1 text-sm [overflow-wrap:anywhere]">
			<dt class="text-muted-foreground">{t('settings.profile.name')}</dt>
			<dd data-testid="profile-name">{auth.user?.displayName}</dd>
			<dt class="text-muted-foreground">{t('settings.profile.username')}</dt>
			<dd>{auth.user?.username ?? t('settings.profile.none')}</dd>
			<dt class="text-muted-foreground">{t('settings.profile.role')}</dt>
			<dd data-testid="profile-role">{auth.user?.isAdmin ? t('settings.profile.admin') : t('settings.profile.member')}</dd>
		</dl>
	</div>
	<p class="text-muted-foreground text-xs">{t('settings.profile.hint')}</p>
</Panel>

<Panel title={t('account.id')}>
	<code class="bg-muted w-fit rounded px-2 py-1 text-xs break-all" data-testid="account-id">{auth.user?.id}</code>
	<p class="text-muted-foreground text-xs">{t('account.idHint')}</p>
</Panel>
