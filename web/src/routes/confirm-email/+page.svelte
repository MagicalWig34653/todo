<script lang="ts">
	import { onMount } from 'svelte';
	import { Button } from '#lib/components/ui/button/index.js';
	import { api } from '#lib/api.js';
	import { describeError } from '#lib/errors.js';
	import { t } from '#lib/i18n/index.js';
	import { fragmentParam } from '#lib/notify.js';
	import AuthNote from '#lib/components/app/AuthNote.svelte';
	import AuthShell from '#lib/components/app/AuthShell.svelte';

	let phase = $state<'working' | 'done' | 'missing' | 'error'>('working');
	let error = $state<string | null>(null);

	onMount(async () => {
		// The token travels in the URL fragment, so it is not part of any server request log.
		const token = fragmentParam(location.hash, 'token');
		history.replaceState(null, '', location.pathname);
		if (!token) {
			phase = 'missing';
			return;
		}
		try {
			await api.confirmEmail(token);
			phase = 'done';
		} catch (e) {
			error = describeError(e);
			phase = 'error';
		}
	});
</script>

<AuthShell title={t('confirmEmail.title')} testid="confirm-email">
	<div aria-live="polite" data-testid="auth-status">
		{#if phase === 'working'}<AuthNote tone="waiting" class="busy-pending">{t('confirmEmail.working')}</AuthNote>{/if}
		{#if phase === 'done'}<AuthNote tone="ok" role="status" data-testid="confirm-email-done">{t('confirmEmail.done')}</AuthNote>{/if}
		{#if phase === 'missing'}<AuthNote tone="error" role="alert">{t('confirmEmail.missing')}</AuthNote>{/if}
		{#if phase === 'error'}<AuthNote tone="error" role="alert" data-testid="confirm-email-error">{error}</AuthNote>{/if}
	</div>
	<Button variant="outline" href="/">{t('confirmEmail.toApp')}</Button>
</AuthShell>
