<script lang="ts">
	import { t } from '#lib/i18n/index.js';
	import { phoneEntry } from '#lib/phoneEntry.svelte.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import Dialog from './app/Dialog.svelte';
	import PhoneCallView from './PhoneCallView.svelte';
	import type { RouteView } from '#lib/routing.js';
	import { portal } from '#lib/portal.js';

	/**
	 * What the entry "Mit dem Brain sprechen" opens (card 18ADA170): the consent, the explanation for what is missing, and the
	 * conversation screen (card 484EFAA9 owns its inside). Mounted once in the workspace.
	 */
	let { onview }: { onview: (v: RouteView) => void } = $props();

	const settings = $derived(phoneEntry.settings);
	const who = $derived(settings?.limitManagedBy ?? t('phone.entry.who.fallback'));
	const kind = $derived(phoneEntry.state === 'ready' ? null : phoneEntry.state);

	function write() {
		phoneEntry.explaining = false;
		onview('brain');
	}
</script>

{#if phoneEntry.askConsent}<div class="contents" use:portal>
<Dialog bind:open={phoneEntry.askConsent} title={t('phone.consent.title')} class="max-w-md" testid="phone-consent">
	<p class="text-sm">{t('phone.consent.message')}</p>
	{#if phoneEntry.macOffline}<p class="text-muted-foreground mt-2 text-sm" data-testid="phone-consent-mac">{t('phone.entry.note.macOffline')}</p>{/if}
	<div class="mt-4 flex flex-wrap justify-end gap-2">
		<Button variant="outline" onclick={() => (phoneEntry.askConsent = false)}>{t('phone.consent.decline')}</Button>
		<Button onclick={() => phoneEntry.accept()}>{t('phone.consent.accept')}</Button>
	</div>
</Dialog>
</div>{/if}

{#if phoneEntry.explaining}<div class="contents" use:portal>
<Dialog bind:open={phoneEntry.explaining} title={kind ? t(`phone.entry.${kind}.title`) : ''} class="max-w-md" testid="phone-entry-explain">
	{#if kind}
		<p class="text-sm">
			{#if kind === 'limitReached'}{settings?.usage?.limitCents === 0 ? t('phone.entry.limitReached.textZero', { who }) : t('phone.entry.limitReached.text', { amount: settings?.usage?.label ?? '', who })}
			{:else if kind === 'noRoute'}{t('phone.entry.noRoute.text', { who })}
			{:else}{t('phone.entry.notAllowed.text', { who })}{/if}
		</p>
	{/if}
	<div class="mt-4 flex flex-wrap justify-end gap-2">
		<Button variant="outline" data-testid="phone-entry-close" onclick={() => (phoneEntry.explaining = false)}>{t('phone.entry.close')}</Button>
		<Button onclick={write}>{t('phone.entry.write')}</Button>
	</div>
</Dialog>
</div>{/if}

{#if phoneEntry.calling}<div class="contents" use:portal><PhoneCallView focus={phoneEntry.focus} onclose={() => phoneEntry.end()} /></div>{/if}
