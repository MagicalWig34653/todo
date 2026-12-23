<script lang="ts">
	import { goto } from '$app/navigation';
	import { onMount } from 'svelte';
	import { parseInviteCode } from '#lib/inviteLink.js';
	import { auth } from '#lib/auth.svelte.js';
	import { describeError } from '#lib/errors.js';
	import { t } from '#lib/i18n/index.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import { Input } from '#lib/components/ui/input/index.js';
	import AuthNote from '#lib/components/app/AuthNote.svelte';
	import AuthShell from '#lib/components/app/AuthShell.svelte';
	import { Label } from '#lib/components/ui/label/index.js';

	let token = $state(typeof location !== 'undefined' ? parseInviteCode(location.search, location.hash) : '');
	let fromLink = $state(false);
	onMount(() => {
		// The code came with the link: remove it from the address bar so it is not kept in history or shared by accident.
		if (token) {
			fromLink = true;
			history.replaceState(history.state, '', location.pathname);
		}
	});
	let displayName = $state('');
	let passkeyName = $state('');
	let busy = $state(false);
	let error = $state<string | null>(null);

	async function submit(e: Event) {
		e.preventDefault();
		busy = true;
		error = null;
		try {
			await auth.registerWithPasskey(token.trim(), displayName.trim(), passkeyName.trim());
			await goto('/');
		} catch (err) {
			error = describeError(err);
		} finally {
			busy = false;
		}
	}
</script>

<AuthShell title={t('setup.title')}>
	<p class="text-muted-foreground text-sm">{t('setup.intro')}</p>

	{#if fromLink}<AuthNote tone="ok" role="status" data-testid="setup-code-prefilled">{t('setup.codeFromLink')}</AuthNote>{/if}

	<form class="flex flex-col gap-3" onsubmit={submit}>
		<Label for="token">{t('setup.token')}</Label>
		<Input id="token" autocomplete="off" required bind:value={token} />
		<Label for="displayName">{t('setup.displayName')}</Label>
		<Input id="displayName" autocomplete="name" required bind:value={displayName} />
		<Label for="passkeyName">{t('setup.passkeyName')}</Label>
		<Input id="passkeyName" bind:value={passkeyName} />
		<Button type="submit" size="lg" class="mt-1" disabled={busy}>{t('setup.submit')}</Button>
	</form>

	{#if error}
		<AuthNote tone="error" role="alert">{error}</AuthNote>
	{/if}

	<Button variant="ghost" href="/">{t('setup.toLogin')}</Button>
</AuthShell>
