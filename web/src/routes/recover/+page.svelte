<script lang="ts">
	import { api } from '#lib/api.js';
	import { PasskeyError } from '#lib/auth.svelte.js';
	import { describeError } from '#lib/errors.js';
	import { t } from '#lib/i18n/index.js';
	import { onMount } from 'svelte';
	import { fragmentParam } from '#lib/notify.js';
	import { passkeysSupported, serializeRegistration, toCreationOptions } from '#lib/webauthn.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import { Input } from '#lib/components/ui/input/index.js';
	import AuthNote from '#lib/components/app/AuthNote.svelte';
	import AuthShell from '#lib/components/app/AuthShell.svelte';
	import { Label } from '#lib/components/ui/label/index.js';
	import { Ticks } from '#lib/components/ui/ticks/index.js';

	let code = $state('');
	let passkeyName = $state('');
	let bearer = $state<string | null>(null);
	let done = $state(false);
	let busy = $state(false);
	let error = $state<string | null>(null);

	// A code link from the recovery mail carries the code in the fragment; it only prefills the field.
	onMount(() => {
		const fromLink = fragmentParam(location.hash, 'code');
		if (fromLink) {
			code = fromLink;
			history.replaceState(null, '', location.pathname);
		}
	});

	async function run(action: () => Promise<void>) {
		busy = true;
		error = null;
		try {
			await action();
		} catch (e) {
			error = describeError(e);
		} finally {
			busy = false;
		}
	}

	const redeem = (e: Event) => {
		e.preventDefault();
		return run(async () => {
			// The recovery bearer is held in memory only; it is never persisted or sent with cookies.
			bearer = (await api.redeemRecovery(code.trim())).token;
			code = '';
		});
	};

	const create = (e: Event) => {
		e.preventDefault();
		return run(async () => {
			if (!bearer) return;
			if (!passkeysSupported()) throw new PasskeyError('passkey_unsupported');
			const { challengeID, options } = await api.recoveryPasskeyBegin(bearer);
			let credential: Credential | null;
			try {
				credential = await navigator.credentials.create({ publicKey: toCreationOptions(options) });
			} catch {
				throw new PasskeyError('passkey_cancelled');
			}
			if (!credential) throw new PasskeyError('passkey_cancelled');
			await api.recoveryPasskeyFinish(
				bearer,
				challengeID,
				serializeRegistration(credential as PublicKeyCredential),
				passkeyName.trim() || undefined
			);
			bearer = null;
			done = true;
		});
	};
</script>

<AuthShell title={t('recovery.title')}>
	<p class="text-muted-foreground text-sm">{t('recovery.intro')}</p>

	{#if !done}
		{@const step = t('recovery.step', { step: bearer ? '2' : '1' })}
		<div class="flex items-center justify-between gap-3" data-testid="recovery-step">
			<span class="label-mono">{step}</span>
			<Ticks percent={bearer ? 100 : 50} aria-label={step} />
		</div>
	{/if}

	{#if done}
		<AuthNote tone="ok" role="status" data-testid="recovery-done">{t('recovery.done')}</AuthNote>
	{:else if !bearer}
		<form class="flex flex-col gap-3" onsubmit={redeem}>
			<Label for="code">{t('recovery.code')}</Label>
			<Input id="code" autocomplete="off" bind:value={code} aria-invalid={!!error} aria-describedby={error ? 'code-error' : undefined} />
			{#if error}<AuthNote id="code-error" tone="error" role="alert">{error}</AuthNote>{/if}
			<Button type="submit" size="lg" class="mt-1" disabled={busy || !code.trim()}>{t('recovery.redeem')}</Button>
		</form>
	{:else}
		<form class="flex flex-col gap-3" onsubmit={create}>
			<Label for="pk">{t('recovery.passkeyName')}</Label>
			<Input id="pk" bind:value={passkeyName} />
			<Button type="submit" size="lg" class="mt-1" disabled={busy}>{t('recovery.create')}</Button>
		</form>
	{/if}

	<!-- Step 1 shows its message at the field; step 2 has no field the message is about. -->
	{#if error && bearer}<AuthNote tone="error" role="alert">{error}</AuthNote>{/if}
	<Button variant={done ? 'default' : 'ghost'} size={done ? 'lg' : 'default'} href="/">{t('recovery.toLogin')}</Button>
</AuthShell>
