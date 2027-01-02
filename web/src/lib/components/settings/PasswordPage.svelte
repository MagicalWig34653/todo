<script lang="ts">
	import { api, ApiError } from '#lib/api.js';
	import { auth } from '#lib/auth.svelte.js';
	import { t } from '#lib/i18n/index.js';
	import { attempt, attemptLoad } from '#lib/notice.svelte.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import { Input } from '#lib/components/ui/input/index.js';
	import { Label } from '#lib/components/ui/label/index.js';
	import { Message } from '#lib/components/ui/message/index.js';
	import { settingsPath } from '#lib/settingsNav.js';
	import { tick } from 'svelte';
	import LoadFailed from '../app/LoadFailed.svelte';
	import Panel from '../app/Panel.svelte';

	const MIN_LENGTH = 12;

	type Field = 'current' | 'new' | 'repeat';

	let allowed = $state<boolean | null>(null);
	let loadFailed = $state(false);
	let current = $state('');
	let next = $state('');
	let repeat = $state('');
	let problem = $state<{ field: Field; text: string } | null>(null);
	let busy = $state(false);
	let done = $state(false);

	async function load() {
		loadFailed = false;
		loadFailed = !(await attemptLoad(async () => {
			allowed = (await api.capabilities()).password;
		}));
	}
	$effect(() => {
		void load();
	});

	// Said at the field it belongs to, with the cursor there.
	async function refuse(field: Field, text: string) {
		problem = { field, text };
		await tick();
		document.getElementById(`password-${field}`)?.focus();
	}
	const marks = (field: Field, hint?: string) => ({
		'aria-invalid': problem?.field === field || undefined,
		'aria-describedby': [hint, problem?.field === field && 'password-problem'].filter(Boolean).join(' ') || undefined
	});

	async function change(e: Event) {
		e.preventDefault();
		// A second send would be refused (the old password is gone by then) although the change worked.
		if (busy) return;
		done = false;
		problem = null;
		if (!current) return refuse('current', t('settings.password.needCurrent'));
		if (next.length < MIN_LENGTH) return refuse('new', t('settings.password.hint', { count: MIN_LENGTH }));
		if (next !== repeat) return refuse('repeat', t('settings.password.mismatch'));
		busy = true;
		await attempt(async () => {
			try {
				await api.changePassword(auth.user!.username!, next, current);
			} catch (error) {
				if (error instanceof ApiError && error.reason === 'wrong_password') return refuse('current', t('error.wrong_password'));
				throw error;
			}
			current = next = repeat = '';
			done = true;
		});
		busy = false;
	}
</script>

{#snippet said(field: Field)}
	{#if problem?.field === field}<Message tone="error" id="password-problem">{problem.text}</Message>{/if}
{/snippet}

<Panel title={t('settings.passwort')}>
	{#if loadFailed}
		<LoadFailed text={t('settings.password.loadFailed')} onretry={load} retryTestid="password-retry" />
	{:else if allowed === null}
		<div class="surface-well h-16 animate-pulse rounded-2xl" role="status" aria-label={t('common.loading')} data-testid="password-loading"></div>
	{:else if !allowed}
		<div class="flex flex-col items-start gap-2" data-testid="password-off">
			<p class="text-muted-foreground text-sm">{t('settings.password.off')}</p>
			{#if auth.user?.isAdmin}<Button variant="outline" href={settingsPath('verwaltung-anmeldung')}>{t('settings.password.offAction')}</Button>{/if}
		</div>
	{:else if !auth.user?.username}
		<p class="text-muted-foreground text-sm" data-testid="password-none">{t('settings.password.none')}</p>
	{:else}
		<p class="text-muted-foreground text-sm">{t('settings.password.intro')}</p>
		<form class="flex max-w-sm flex-col gap-2" onsubmit={change} novalidate data-testid="password-form">
			<!-- Lets password managers file the new password under the right account. -->
			<Input class="hidden" type="text" autocomplete="username" value={auth.user.username} readonly tabindex={-1} aria-hidden="true" />
			<Label for="password-current">{t('settings.password.current')}</Label>
			<Input id="password-current" type="password" autocomplete="current-password" bind:value={current} {...marks('current')} />
			{@render said('current')}
			<Label for="password-new">{t('settings.password.new')}</Label>
			<Input id="password-new" type="password" autocomplete="new-password" bind:value={next} {...marks('new', 'password-hint')} />
			{@render said('new')}
			<p id="password-hint" class="text-muted-foreground text-xs">{t('settings.password.hint', { count: MIN_LENGTH })}</p>
			<Label for="password-repeat">{t('settings.password.repeat')}</Label>
			<Input id="password-repeat" type="password" autocomplete="new-password" bind:value={repeat} {...marks('repeat')} />
			{@render said('repeat')}
			{#if done}<Message data-testid="password-done">{t('settings.password.done')}</Message>{/if}
			<Button type="submit" size="lg" class="mt-1 self-start" loading={busy}>{t('settings.password.submit')}</Button>
		</form>
	{/if}
</Panel>
