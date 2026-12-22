<script lang="ts">
	import { api, ApiError } from '#lib/api.js';
	import { auth } from '#lib/auth.svelte.js';
	import { againText, bundleOutcome, bundleTitle, checkedResults, decidedBundle, leftOpenText, nothingDecidedText, uncheckedText, openRestText, selectionLabels, type Decision, type DecisionResult, type DeletionBundle } from '#lib/deletionBundles.js';
	import { describeError } from '#lib/errors.js';
	import { t } from '#lib/i18n/index.js';
	import { formatWhen } from '#lib/planning.js';
	import ChevronRight from '@lucide/svelte/icons/chevron-right';
	import CircleAlert from '@lucide/svelte/icons/circle-alert';
	import CircleCheck from '@lucide/svelte/icons/circle-check';
	import CircleMinus from '@lucide/svelte/icons/circle-minus';
	import FileText from '@lucide/svelte/icons/file-text';
	import { Button } from '#lib/components/ui/button/index.js';
	import { Checkbox } from '#lib/components/ui/checkbox/index.js';
	import { Badge } from '#lib/components/ui/badge/index.js';
	import { Card } from '#lib/components/ui/card/index.js';

	/**
	 * Card E0BAE513: all deletion requests of one agent for one card. One tap decides them (the button says how many);
	 * unticking single entries is optional and leaves them open.
	 */
	interface Props {
		item: DeletionBundle;
		/** Set once decided; the card then shows only the outcome. */
		outcome?: { decision: Decision; results: DecisionResult[] } | null;
		ondecided: (item: DeletionBundle, decision: Decision, results: DecisionResult[]) => void;
		/** What a server error left behind: shown on the still open card. */
		note?: { decision: Decision; text: string } | null;
		onopen?: () => void;
	}
	let { item, outcome = null, note = null, ondecided, onopen }: Props = $props();

	let open = $state(false);
	let off = $state<string[]>([]);
	let busy = $state(false);
	let sendError = $state<string | null>(null);
	const selected = $derived(item.items.filter((i) => !off.includes(i.id)).map((i) => i.id));
	const labels = $derived(selectionLabels(selected.length, item.count));
	const rest = $derived(openRestText(selected.length, item.count));
	const result = $derived(outcome ? bundleOutcome(outcome.decision, outcome.results) : null);

	const left = $derived(outcome ? leftOpenText(item, outcome.results) : null);

	function toggle(id: string, keep: boolean) {
		off = keep ? off.filter((s) => s !== id) : [...off, id];
	}
	async function check(ids: string[], decision: Decision, error: ApiError) {
		const reason = error.status === 0 ? describeError(error) : t('bundle.error.server');
		try {
			const requests = [];
			for (let at = 0; at < ids.length; at += 10) requests.push(...(await Promise.all(ids.slice(at, at + 10).map((id) => api.actionRequest(id)))));
			const results = checkedResults(ids, requests);
			if (results.every((r) => r.code === 'server_error')) sendError = nothingDecidedText(decision, reason, ids.length, item.count);
			else ondecided(item, decision, results);
		} catch {
			sendError = uncheckedText(reason, ids.length);
		}
	}
	async function decide(decision: Decision) {
		if (busy || selected.length === 0) return;
		busy = true;
		sendError = null;
		const ids = selected;
		const results: DecisionResult[] = [];
		try {
			// The server takes 500 per call.
			for (let at = 0; at < ids.length; at += 500) results.push(...(await api.decideActionRequests(decision, ids.slice(at, at + 500))).results);
			ondecided(item, decision, results);
		} catch (e) {
			if (e instanceof ApiError && e.isUnauthorized) auth.user = null;
			// Server or network failure: part of it may have run, so ask before saying anything.
			else if (e instanceof ApiError && (e.status === 0 || e.status >= 500)) await check(ids, decision, e);
			else sendError = t('confirm.error.send', { reason: describeError(e) });
		} finally {
			busy = false;
		}
	}
</script>

{#snippet head()}
	<Badge variant="destructive">{t('bundle.kind')}</Badge>
	<span class="text-muted-foreground text-xs">{t('confirm.by', { agent: item.agentLabel || t('confirm.agentFallback') })}</span>
	<span id="bundle-t-{item.items[0]?.id}" class="text-base leading-snug font-semibold" data-testid="bundle-title">{bundleTitle(outcome ? decidedBundle(item, outcome.results) : item)}</span>
	<span class="text-muted-foreground text-xs">{item.projectName}</span>
{/snippet}

<Card role="article" class="flex flex-col gap-3 [overflow-wrap:anywhere]" data-testid="bundle-card" data-tool={item.tool} data-state={outcome ? 'decided' : 'pending'}>
	{#if onopen}
		<Button variant="ghost" class="-m-1.5 h-auto w-[calc(100%+0.75rem)] min-w-0 flex-col items-start justify-start gap-1 p-1.5 text-left font-normal whitespace-normal" aria-labelledby="bundle-t-{item.items[0]?.id}" onclick={onopen}>{@render head()}</Button>
	{:else}
		<div class="flex w-full min-w-0 flex-col items-start gap-1">{@render head()}</div>
	{/if}

	{#if !outcome}
		{#if note}
			<p class="bg-destructive/10 text-destructive flex items-start gap-2 rounded-lg px-3 py-2 text-sm" role="status" data-testid="bundle-note">
				<CircleAlert class="mt-0.5 size-4 shrink-0" aria-hidden="true" />
				<span class="min-w-0">{note.text} {againText(note.decision, selected.length, item.count)}</span>
			</p>
		{/if}
		{#if item.reason}
			<p class="border-l-2 pl-2 text-sm whitespace-pre-wrap" data-testid="bundle-reason"><span class="text-muted-foreground block text-xs">{t('confirm.reason')}</span>„{item.reason}“</p>
		{/if}
		<Button variant="ghost" size="sm" class="hit-area self-start" aria-expanded={open} data-testid="bundle-toggle" onclick={() => (open = !open)}>
			<ChevronRight class={['size-4 transition-transform', open && 'rotate-90']} aria-hidden="true" />
			{open ? t('bundle.hideList') : t('bundle.showList', { count: item.count })}
		</Button>
		{#if open}
			<p class="text-muted-foreground text-xs" data-testid="bundle-hint" aria-hidden="true">{t('bundle.listLegend')}</p>
			<fieldset class="max-h-96 min-w-0 overflow-y-auto rounded-lg border" disabled={busy} data-testid="bundle-list">
				<legend class="sr-only" id="bundle-hint-{item.items[0]?.id}">{t('bundle.listLegend')}</legend>
				{#each item.items as entry (entry.id)}
					<div class="flex min-w-0 items-center border-b last:border-b-0">
						<label class="flex min-h-11 min-w-0 flex-1 items-center gap-2 px-2 py-1 text-sm">
							<Checkbox checked={!off.includes(entry.id)} onchange={(e) => toggle(entry.id, e.currentTarget.checked)} />
							<span class={['min-w-0', off.includes(entry.id) && 'text-muted-foreground']}>{entry.name}</span>
						</label>
						{#if entry.attachmentID}
							<a class="mr-2 my-1 shrink-0" href={api.attachmentPreviewURL(entry.attachmentID)} target="_blank" rel="noopener" aria-label={t('bundle.preview', { name: entry.name })} data-testid="bundle-preview">
								{#if entry.mediaType?.startsWith('image/')}
									<img class="bg-muted h-11 w-16 rounded-md border object-cover" src={api.attachmentPreviewURL(entry.attachmentID)} alt="" loading="lazy" />
								{:else}
									<span class="bg-muted flex h-11 w-16 items-center justify-center rounded-md border"><FileText class="size-5" aria-hidden="true" /></span>
								{/if}
							</a>
						{/if}
					</div>
				{/each}
			</fieldset>
		{/if}
		<span class="text-muted-foreground text-xs">{t('bundle.final', { when: formatWhen(item.expiresAt) })}</span>
		<div class="flex flex-wrap items-center gap-2">
			<Button variant="destructive" disabled={busy || selected.length === 0} onclick={() => decide('confirm')} data-testid="bundle-confirm">{busy ? t('confirm.busy') : labels.confirm}</Button>
			<Button variant="outline" disabled={busy || selected.length === 0} onclick={() => decide('reject')} data-testid="bundle-reject">{labels.reject}</Button>
			{#if rest}<span class="text-muted-foreground text-sm" role="status" data-testid="bundle-rest">{rest}</span>{/if}
		</div>
	{:else if result}
		<p
			class={['flex items-start gap-2 rounded-lg px-3 py-2 text-sm', result.tone === 'success' ? 'bg-success-soft text-foreground' : result.tone === 'error' ? 'bg-destructive/10 text-destructive' : 'bg-muted text-foreground']}
			role="status"
			data-testid="bundle-outcome"
			data-tone={result.tone}
		>
			{#if result.tone === 'success'}<CircleCheck class="text-success mt-0.5 size-4 shrink-0" aria-hidden="true" />{:else if result.tone === 'error'}<CircleAlert class="mt-0.5 size-4 shrink-0" aria-hidden="true" />{:else}<CircleMinus class="text-muted-foreground mt-0.5 size-4 shrink-0" aria-hidden="true" />{/if}
			<span class="min-w-0">{result.text}</span>
		</p>
		{#if left}<p class="text-muted-foreground text-sm" data-testid="bundle-left">{left}</p>{/if}
	{/if}
	{#if sendError && !outcome}
		<p class="text-destructive flex items-start gap-2 text-sm" role="alert" data-testid="bundle-error">
			<CircleAlert class="mt-0.5 size-4 shrink-0" aria-hidden="true" />
			<span class="min-w-0">{sendError}</span>
		</p>
	{/if}
</Card>
