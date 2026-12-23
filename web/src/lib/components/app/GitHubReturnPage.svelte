<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import { replaceState } from '$app/navigation';
	import { api } from '#lib/api.js';
	import { auth } from '#lib/auth.svelte.js';
	import { finishReturn, githubErrorText, parseGitHubReturn, type GitHubReturn } from '#lib/github.js';
	import { t } from '#lib/i18n/index.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import AuthNote from './AuthNote.svelte';
	import AuthShell from './AuthShell.svelte';

	/** `/github/setup` and `/github/callback`: the way back from GitHub (card E51E8B8C). The signed-in person finishes the connection. */
	let phase = $state<'working' | 'done' | 'denied' | 'requested' | 'updated' | 'missing' | 'signIn' | 'error'>('working');
	let error = $state('');
	let pending = $state<GitHubReturn | null>(null);

	onMount(() => {
		const parsed = parseGitHubReturn(location.search);
		// Code and state leave the address bar (and the history) at once.
		replaceState(location.pathname, {});
		if (parsed.kind === 'setup' || parsed.kind === 'callback') pending = parsed;
		else phase = parsed.kind;
	});

	async function finish(r: Extract<GitHubReturn, { kind: 'setup' | 'callback' }>) {
		try {
			const result = await finishReturn(api, r);
			if ('redirect' in result) location.replace(result.redirect);
			else phase = 'done';
		} catch (e) {
			error = githubErrorText(e);
			phase = 'error';
		}
	}
	$effect(() => {
		if (!auth.ready || !pending) return;
		const r = pending;
		const signedIn = auth.user !== null;
		untrack(() => {
			pending = null;
			if (r.kind !== 'setup' && r.kind !== 'callback') return;
			if (signedIn) void finish(r);
			else phase = 'signIn';
		});
	});
</script>

<AuthShell title={t('github.return.title')} testid="github-return">
	<div aria-live="polite" data-testid="github-return-status" data-phase={phase}>
		{#if phase === 'working'}<AuthNote tone="waiting" class="busy-pending">{t('github.return.working')}</AuthNote>{/if}
		{#if phase === 'done'}<AuthNote tone="ok" role="status">{t('github.return.done')}</AuthNote>{/if}
		{#if phase === 'denied'}<AuthNote>{t('github.return.denied')}</AuthNote>{/if}
		{#if phase === 'requested'}<AuthNote tone="waiting">{t('github.return.requested')}</AuthNote>{/if}
		{#if phase === 'updated'}<AuthNote tone="ok">{t('github.return.updated')}</AuthNote>{/if}
		{#if phase === 'missing'}<AuthNote tone="error" role="alert">{t('github.return.missing')}</AuthNote>{/if}
		{#if phase === 'signIn'}<AuthNote tone="waiting" role="alert">{t('github.return.signIn')}</AuthNote>{/if}
		{#if phase === 'error'}<AuthNote tone="error" role="alert">{error}</AuthNote>{/if}
	</div>
	{#if phase === 'signIn'}
		<Button variant="outline" href="/">{t('github.return.toApp')}</Button>
	{:else if phase !== 'working'}
		<Button variant="outline" href="/settings/github">{t('github.return.toSettings')}</Button>
	{/if}
</AuthShell>
