<script lang="ts">
	import { api, ApiError } from '#lib/api.js';
	import { auth } from '#lib/auth.svelte.js';
	import { describeError } from '#lib/errors.js';
	import { confirmGate, failureText, nameMatches, outcomeKey, outcomeTone, splitSummary, type ActionRequest, type ForYouConfirmation } from '#lib/forYou.js';
	import { type MessageKey, t } from '#lib/i18n/index.js';
	import { formatWhen } from '#lib/planning.js';
	import CircleAlert from '@lucide/svelte/icons/circle-alert';
	import CircleCheck from '@lucide/svelte/icons/circle-check';
	import CircleMinus from '@lucide/svelte/icons/circle-minus';
	import { Button } from '#lib/components/ui/button/index.js';
	import { Checkbox } from '#lib/components/ui/checkbox/index.js';
	import { Input } from '#lib/components/ui/input/index.js';
	import OptionButtons from './OptionButtons.svelte';

	/** Card of a confirmation request (ADR 0026): what would happen, two-step confirm for irreversible actions, outcome afterwards. */
	interface Props {
		item: ForYouConfirmation;
		/** Set once the request was decided; the card then shows only the outcome. */
		outcome?: ActionRequest | null;
		ondecided: (item: ForYouConfirmation, result: ActionRequest) => void;
		/** Opens the large detail window; the header becomes a button. Absent inside the window itself. */
		onopen?: () => void;
	}
	let { item, outcome = null, ondecided, onopen }: Props = $props();

	let step = $state<'ask' | 'confirm'>('ask');
	let typed = $state('');
	let understood = $state(false);
	let busy = $state(false);

	const gate = $derived(confirmGate(item));
	const ready = $derived(!item.impact.destructive || (gate === 'name' ? nameMatches(typed, item.impact.targetName) : understood));
	const KNOWN = ['delete_project', 'delete_task', 'transfer_project_owner', 'connect_service'];
	// Card 5DE65616: a connection sign-in only adds rights the person reads on the card; one tap confirms it.
	const oneTap = $derived(item.tool === 'connect_service' && !item.impact.destructive);
	const kindKey = $derived(KNOWN.includes(item.tool) ? `confirm.kind.${item.tool}` : 'confirm.kind.other');

	// Card 5DE65616 (acceptance nit 14): consequence and quoted reason apart.
	const parts = $derived(splitSummary(item.summary));
	/** The decision did not get through: what happened and what to do, at the card instead of a page banner. */
	let sendError = $state<string | null>(null);

	async function decide(kind: 'confirm' | 'reject') {
		if (busy) return;
		busy = true;
		sendError = null;
		try {
			const result = kind === 'confirm' ? await api.confirmActionRequest(item.id) : await api.rejectActionRequest(item.id);
			ondecided(item, result);
		} catch (e) {
			if (e instanceof ApiError && e.isUnauthorized) auth.user = null;
			else sendError = t('confirm.error.send', { reason: describeError(e) });
		} finally {
			busy = false;
		}
	}
	function outcomeText(r: ActionRequest): string {
		if (r.state === 'failed') return failureText(r, item.impact.targetName);
		return t(outcomeKey(r) as MessageKey, { name: item.impact.targetName });
	}
	const tone = $derived(outcome ? outcomeTone(outcome) : null);
</script>

<article class="bg-card flex min-w-0 flex-col gap-2 rounded-xl border p-3 [overflow-wrap:anywhere]" data-testid="confirm-card" data-tool={item.tool} data-state={outcome?.state ?? 'pending'}>
	{#snippet head()}
		<span class={['text-xs font-semibold', oneTap ? 'text-ui-accent-ink' : 'text-destructive']}>{t(kindKey as MessageKey)}</span>
		<!-- A connection request already starts with "Das Brain möchte …"; the lead line would repeat it. -->
		{#if item.tool !== 'connect_service'}<span class="text-muted-foreground text-xs" data-testid="confirm-by">{t('confirm.by', { agent: item.agentLabel || t('confirm.agentFallback') })}</span>{/if}
		<span id="confirm-t-{item.id}" class="flex flex-col gap-1" data-testid="confirm-summary">
			<span class="text-sm font-semibold">{parts.consequence}</span>
			{#if parts.quote}
				<!-- A span, not a blockquote: the header can be a button, which only takes phrasing content. -->
				<span class="block border-l-2 pl-2 text-sm whitespace-pre-wrap" data-testid="confirm-quote"><span class="text-muted-foreground block text-xs">{t('confirm.reason')}</span>„{parts.quote}“</span>
			{/if}
		</span>
		{#if !outcome}<span class="text-muted-foreground text-xs">{t('confirm.expires', { when: formatWhen(item.expiresAt) })}</span>{/if}
	{/snippet}
	{#if onopen}
		<button type="button" class="flex w-full min-w-0 flex-col items-start gap-0.5 text-left" aria-labelledby="confirm-t-{item.id}" onclick={onopen}>{@render head()}</button>
	{:else}
		<div class="flex w-full min-w-0 flex-col gap-0.5">{@render head()}</div>
	{/if}

	{#if outcome}
		<p
			class={['flex items-start gap-2 rounded-lg px-3 py-2 text-sm', tone === 'success' ? 'bg-success-soft text-foreground' : tone === 'error' ? 'bg-destructive/10 text-destructive' : 'bg-muted text-foreground']}
			role="status"
			data-testid="confirm-outcome"
			data-tone={tone}
		>
			{#if tone === 'success'}<CircleCheck class="text-success mt-0.5 size-4 shrink-0" aria-hidden="true" />{:else if tone === 'error'}<CircleAlert class="mt-0.5 size-4 shrink-0" aria-hidden="true" />{:else}<CircleMinus class="text-muted-foreground mt-0.5 size-4 shrink-0" aria-hidden="true" />{/if}
			<span class="min-w-0">{outcomeText(outcome)}</span>
		</p>
	{:else if step === 'ask'}
		<OptionButtons
			class="gap-2"
			disabled={busy}
			items={[{ key: 'confirm', label: t(item.tool === 'connect_service' ? 'confirm.confirm.connect' : 'confirm.confirm'), primary: oneTap }, { key: 'reject', label: t('confirm.reject') }]}
			onpick={(k) => (k === 'confirm' ? (oneTap ? void decide('confirm') : (step = 'confirm')) : void decide('reject'))}
		/>
	{:else}
		<div class="border-destructive/40 flex min-w-0 flex-col gap-2 rounded-lg border p-2" data-testid="confirm-step">
			{#if item.impact.destructive}
				{#if gate === 'name'}
					<label class="flex min-w-0 flex-col gap-1 text-sm">
						<span>{t('confirm.typeName', { name: item.impact.targetName })}</span>
						<Input bind:value={typed} aria-label={t('confirm.nameLabel')} autocomplete="off" data-testid="confirm-name" />
					</label>
				{:else}
					<label class="flex items-start gap-2 text-sm">
						<Checkbox bind:checked={understood} data-testid="confirm-understood" />
						<span>{t('confirm.understood')}</span>
					</label>
				{/if}
			{/if}
			<div class="flex flex-wrap gap-2">
				<Button variant="destructive" disabled={!ready || busy} onclick={() => decide('confirm')} data-testid="confirm-run">{busy ? t('confirm.busy') : t('confirm.run')}</Button>
				<Button variant="outline" disabled={busy} onclick={() => { step = 'ask'; typed = ''; understood = false; }}>{t('confirm.cancel')}</Button>
			</div>
		</div>
	{/if}
	{#if sendError && !outcome}
		<p class="text-destructive flex items-start gap-2 text-sm" role="alert" data-testid="confirm-error">
			<CircleAlert class="mt-0.5 size-4 shrink-0" aria-hidden="true" />
			<span class="min-w-0">{sendError}</span>
		</p>
	{/if}
</article>
