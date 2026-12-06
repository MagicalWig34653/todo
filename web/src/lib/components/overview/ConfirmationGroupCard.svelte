<script lang="ts">
	import { api, ApiError } from '#lib/api.js';
	import { auth } from '#lib/auth.svelte.js';
	import { describeError } from '#lib/errors.js';
	import { groupOutcome, type ActionRequest, type ForYouConfirmationGroup } from '#lib/forYou.js';
	import { type MessageKey, t } from '#lib/i18n/index.js';
	import { formatWhen } from '#lib/planning.js';
	import CircleAlert from '@lucide/svelte/icons/circle-alert';
	import CircleCheck from '@lucide/svelte/icons/circle-check';
	import { Button } from '#lib/components/ui/button/index.js';
	import { Checkbox } from '#lib/components/ui/checkbox/index.js';
	import OptionButtons from './OptionButtons.svelte';

	/**
	 * Card 5E80AD8D: many similar requests of one connection (e.g. 49 × „Anhang löschen“) as one row. „Ansehen“ lists them;
	 * alle bestätigen / alle ablehnen is one call. Irreversible ones ask for one tick for the whole group.
	 */
	interface Props {
		group: ForYouConfirmationGroup;
		/** Set once decided; the row then shows only the outcome. */
		outcome?: { kind: 'confirm' | 'reject'; results: ActionRequest[] } | null;
		ondecided: (group: ForYouConfirmationGroup, kind: 'confirm' | 'reject', results: ActionRequest[]) => void;
	}
	let { group, outcome = null, ondecided }: Props = $props();

	let open = $state(false);
	let step = $state<'ask' | 'confirm'>('ask');
	let understood = $state(false);
	let busy = $state(false);
	let sendError = $state<string | null>(null);
	const KNOWN = ['delete_project', 'delete_task', 'transfer_project_owner', 'connect_service'];
	const kindKey = $derived(KNOWN.includes(group.tool) ? `confirm.kind.${group.tool}` : 'confirm.kind.other');
	const ids = $derived(group.items.map((i) => i.id));
	const sums = $derived(outcome ? groupOutcome(outcome.results) : null);

	/** Only the parts that happened: „3 ausgeführt“, „2 ausgeführt, 1 fehlgeschlagen“. */
	function doneText(s: { done: number; failed: number; rejected: number; other: number }): string {
		const parts = (['done', 'failed', 'rejected', 'other'] as const).filter((k) => s[k] > 0).map((k) => t(`confirm.group.part.${k}` as MessageKey, { n: s[k] }));
		return parts.join(', ') + '.';
	}
	async function decide(kind: 'confirm' | 'reject') {
		if (busy) return;
		busy = true;
		sendError = null;
		try {
			ondecided(group, kind, await api.decideActionRequests(kind, ids));
		} catch (e) {
			if (e instanceof ApiError && e.isUnauthorized) auth.user = null;
			else sendError = t('confirm.error.send', { reason: describeError(e) });
		} finally {
			busy = false;
		}
	}
</script>

<article class="bg-card flex min-w-0 flex-col gap-2 rounded-xl border p-3 [overflow-wrap:anywhere]" data-testid="confirm-group" data-tool={group.tool} data-count={group.count} data-state={outcome ? 'decided' : 'pending'}>
	<span class={['text-xs font-semibold', group.destructive ? 'text-destructive' : 'text-ui-accent-ink']}>{t(kindKey as MessageKey)} · {t('confirm.group.title', { count: group.count })}</span>
	<span class="text-muted-foreground text-xs" data-testid="confirm-by">{t('confirm.group.by', { agent: group.agentLabel || t('confirm.agentFallback'), count: group.count })}</span>
	{#if !outcome}
		<span class="text-muted-foreground text-xs">{t('confirm.expires', { when: formatWhen(group.expiresAt) })}</span>
		<button type="button" class="text-ui-accent-ink min-h-9 self-start text-sm font-medium underline-offset-2 hover:underline" aria-expanded={open} data-testid="confirm-group-toggle" onclick={() => (open = !open)}>
			{open ? t('confirm.group.hide') : t('confirm.group.show', { count: group.count })}
		</button>
		{#if open}
			<ul class="mb-1 flex max-h-72 min-w-0 flex-col gap-1 overflow-y-auto border-l-2 pl-2 text-sm" data-testid="confirm-group-items">
				{#each group.items as item (item.id)}<li class="min-w-0">{item.summary}</li>{/each}
			</ul>
		{/if}
	{/if}

	{#if outcome && sums}
		<p class={['flex items-start gap-2 rounded-lg px-3 py-2 text-sm', sums.failed ? 'bg-destructive/10 text-destructive' : 'bg-success-soft text-foreground']} role="status" data-testid="confirm-group-outcome">
			{#if sums.failed}<CircleAlert class="mt-0.5 size-4 shrink-0" aria-hidden="true" />{:else}<CircleCheck class="text-success mt-0.5 size-4 shrink-0" aria-hidden="true" />{/if}
			<span class="min-w-0">{outcome.kind === 'reject' ? t('confirm.group.doneRejected', { rejected: sums.rejected }) : doneText(sums)}</span>
		</p>
	{:else if step === 'ask'}
		<OptionButtons
			class="gap-2"
			disabled={busy}
			items={[{ key: 'confirm', label: t('confirm.group.confirm', { count: group.count }) }, { key: 'reject', label: t('confirm.group.reject', { count: group.count }) }]}
			onpick={(k) => (k === 'confirm' ? (group.destructive ? (step = 'confirm') : void decide('confirm')) : void decide('reject'))}
		/>
	{:else}
		<div class="border-destructive/40 flex min-w-0 flex-col gap-2 rounded-lg border p-2" data-testid="confirm-group-step">
			<label class="flex items-start gap-2 text-sm">
				<Checkbox bind:checked={understood} data-testid="confirm-group-understood" />
				<span>{t('confirm.group.understood', { count: group.count })}</span>
			</label>
			<div class="flex flex-wrap gap-2">
				<Button variant="destructive" disabled={!understood || busy} onclick={() => decide('confirm')} data-testid="confirm-group-run">{busy ? t('confirm.busy') : t('confirm.group.run', { count: group.count })}</Button>
				<Button variant="outline" disabled={busy} onclick={() => { step = 'ask'; understood = false; }}>{t('confirm.cancel')}</Button>
			</div>
		</div>
	{/if}
	{#if sendError && !outcome}
		<p class="text-destructive flex items-start gap-2 text-sm" role="alert" data-testid="confirm-group-error">
			<CircleAlert class="mt-0.5 size-4 shrink-0" aria-hidden="true" />
			<span class="min-w-0">{sendError}</span>
		</p>
	{/if}
</article>
