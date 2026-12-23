<script lang="ts">
	import { uniqueKeys } from '#lib/keys.js';
	import { api, ApiError, type ConsentRequest } from '#lib/api.js';
	import { auth } from '#lib/auth.svelte.js';
	import { describeError } from '#lib/errors.js';
	import { t } from '#lib/i18n/index.js';
	import { redirectTarget, safeRedirect, scopeLabel } from '#lib/oauth.js';
	import LoginView from '#lib/components/LoginView.svelte';
	import AuthNote from '#lib/components/app/AuthNote.svelte';
	import AuthShell from '#lib/components/app/AuthShell.svelte';
	import { Checkbox } from '#lib/components/ui/checkbox/index.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import { Input } from '#lib/components/ui/input/index.js';
	import { Card } from '#lib/components/ui/card/index.js';
	import { Label } from '#lib/components/ui/label/index.js';

	let request = $state<ConsentRequest | null>(null);
	let selected = $state<Record<string, boolean>>({});
	let invalid = $state(false);
	let busy = $state(false);
	let error = $state<string | null>(null);
	let leaving = $state(false);
	let connectionName = $state('');
	let loadedFor: string | null = null;

	// Load once the user is signed in; the raw query string of the authorization request is passed through unchanged.
	$effect(() => {
		if (!auth.user || loadedFor === auth.user.id) return;
		loadedFor = auth.user.id;
		api.oauthAuthorize(location.search).then(
			(r) => {
				request = r;
				connectionName = r.default_name ?? r.client_name;
			},
			(e) => {
				if (e instanceof ApiError && e.isUnauthorized) {
					loadedFor = null;
					auth.user = null;
				} else invalid = true;
			}
		);
	});

	async function decide(approve: boolean) {
		if (!request) return;
		const ids = Object.keys(selected).filter((id) => selected[id]);
		if (approve && ids.length === 0) {
			error = t('consent.needProject');
			return;
		}
		busy = true;
		error = null;
		try {
			const { redirect_uri } = await api.oauthConsent(request.consent_token, approve, ids, connectionName);
			const target = safeRedirect(redirect_uri);
			if (!target) {
				error = t('consent.badRedirect');
				return;
			}
			leaving = true;
			location.href = target;
		} catch (e) {
			error = describeError(e);
		} finally {
			busy = false;
		}
	}
</script>

{#if !auth.ready}
	<AuthShell title={t('consent.title')} wide><Card loading /></AuthShell>
{:else if !auth.user}
	<LoginView />
{:else}
	<AuthShell title={t('consent.title')} testid="consent-heading" wide>
		{#if invalid}
			<AuthNote tone="error" role="alert" data-testid="consent-invalid">{t('consent.invalid')}</AuthNote>
		{:else if !request}
			<Card loading />
		{:else}
			<p>{t('consent.intro', { client: request.client_name })}</p>
			<AuthNote data-testid="consent-redirect">{t('consent.redirect', { target: redirectTarget(request.redirect_uri) })}</AuthNote>
			<div class="flex flex-col gap-2">
				<Label for="consent-name">{t('consent.name')}</Label>
				<Input id="consent-name" bind:value={connectionName} maxlength={80} autocomplete="off" data-testid="consent-name" />
				<p class="text-muted-foreground text-xs">{t('consent.nameHint')}</p>
			</div>
			<div class="flex flex-col gap-2">
				<h2 class="label-mono">{t('consent.scopes')}</h2>
				<ul class="surface-well rounded-2xl px-3.5 py-1 text-sm" data-testid="consent-scopes">
					{#each uniqueKeys(request.scopes, (x) => x) as { item: s, key } (key)}<li class="rule-dotted py-2 first:bg-none">{scopeLabel(s)}</li>{/each}
				</ul>
			</div>
			<fieldset class="flex min-w-0 flex-col gap-2" data-testid="consent-projects">
				<legend class="label-mono mb-2">{t('consent.projects')}</legend>
				<p class="text-muted-foreground text-xs">{t('consent.projectsHint')}</p>
				{#if request.projects.length === 0}
					<AuthNote>{t('consent.noProjects')}</AuthNote>
				{:else}
					<div class="surface-well rounded-2xl px-3.5 py-1">
						{#each request.projects as p (p.id)}
							<Label class="flex min-h-11 cursor-pointer items-center gap-3 rule-dotted py-2 leading-snug first:bg-none">
								<Checkbox bind:checked={selected[p.id]} />
								<span class="min-w-0 [overflow-wrap:anywhere]">{p.name}</span>
							</Label>
						{/each}
					</div>
				{/if}
			</fieldset>
			{#if error}<AuthNote tone="error" role="alert" data-testid="consent-error">{error}</AuthNote>{/if}
			{#if leaving}<AuthNote tone="waiting" role="status">{t('consent.redirecting')}</AuthNote>{/if}
			<div class="flex gap-3 [&>*]:flex-1">
				<Button size="lg" disabled={busy || leaving} onclick={() => decide(true)}>{t('consent.approve')}</Button>
				<Button size="lg" variant="outline" disabled={busy || leaving} onclick={() => decide(false)}>{t('consent.deny')}</Button>
			</div>
		{/if}
	</AuthShell>
{/if}
