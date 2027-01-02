<script lang="ts">
	import { api, ApiError } from '#lib/api.js';
	import { auth } from '#lib/auth.svelte.js';
	import { t } from '#lib/i18n/index.js';
	import { attempt, attemptLoad } from '#lib/notice.svelte.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import { Input } from '#lib/components/ui/input/index.js';
	import { Label } from '#lib/components/ui/label/index.js';
	import { Message } from '#lib/components/ui/message/index.js';
	import Panel from '../app/Panel.svelte';

	const MIN_LENGTH = 12;

	let allowed = $state<boolean | null>(null);
	let current = $state('');
	let next = $state('');
	let repeat = $state('');
	let problem = $state<string | null>(null);
	let done = $state(false);

	$effect(() => {
		attemptLoad(async () => {
			allowed = (await api.capabilities()).password;
		});
	});

	async function change(e: Event) {
		e.preventDefault();
		done = false;
		problem = !current
			? t('settings.password.needCurrent')
			: next.length < MIN_LENGTH
				? t('settings.password.hint', { count: MIN_LENGTH })
				: next !== repeat
					? t('settings.password.mismatch')
					: null;
		if (problem) return;
		await attempt(async () => {
			try {
				await api.changePassword(auth.user!.username!, next, current);
			} catch (error) {
				// Named next to the form, where the person is looking.
				if (error instanceof ApiError && error.reason === 'wrong_password') return void (problem = t('error.wrong_password'));
				throw error;
			}
			current = next = repeat = '';
			done = true;
		});
	}
</script>

<Panel title={t('settings.passwort')}>
	{#if allowed === null}
		<div class="surface-well h-16 animate-pulse rounded-2xl" role="status" aria-label={t('common.loading')}></div>
	{:else if !allowed}
		<p class="text-muted-foreground text-sm" data-testid="password-off">{t('settings.password.off')}</p>
	{:else if !auth.user?.username}
		<p class="text-muted-foreground text-sm" data-testid="password-none">{t('settings.password.none')}</p>
	{:else}
		<p class="text-muted-foreground text-sm">{t('settings.password.intro')}</p>
		<form class="flex max-w-sm flex-col gap-2" onsubmit={change} novalidate data-testid="password-form">
			<!-- Lets password managers file the new password under the right account. -->
			<Input class="hidden" type="text" autocomplete="username" value={auth.user.username} readonly tabindex={-1} aria-hidden="true" />
			<Label for="password-current">{t('settings.password.current')}</Label>
			<Input id="password-current" type="password" autocomplete="current-password" bind:value={current} />
			<Label for="password-new">{t('settings.password.new')}</Label>
			<Input id="password-new" type="password" autocomplete="new-password" aria-describedby="password-hint" bind:value={next} />
			<p id="password-hint" class="text-muted-foreground text-xs">{t('settings.password.hint', { count: MIN_LENGTH })}</p>
			<Label for="password-repeat">{t('settings.password.repeat')}</Label>
			<Input id="password-repeat" type="password" autocomplete="new-password" bind:value={repeat} />
			{#if problem}<Message tone="error">{problem}</Message>{/if}
			{#if done}<Message data-testid="password-done">{t('settings.password.done')}</Message>{/if}
			<Button type="submit" size="lg" class="mt-1 self-start">{t('settings.password.submit')}</Button>
		</form>
	{/if}
</Panel>
