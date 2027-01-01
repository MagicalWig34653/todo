<script lang="ts">
	import { api, ApiError } from '#lib/api.js';
	import { auth } from '#lib/auth.svelte.js';
	import { describeError } from '#lib/errors.js';
	import { confirmGate, failureText, nameMatches, outcomeKey, outcomeTone, quotedList, splitSummary, type ActionRequest, type ForYouConfirmation } from '#lib/forYou.js';
	import { type MessageKey, t } from '#lib/i18n/index.js';
	import { formatWhen } from '#lib/planning.js';
	import CircleAlert from '@lucide/svelte/icons/circle-alert';
	import CircleCheck from '@lucide/svelte/icons/circle-check';
	import CircleMinus from '@lucide/svelte/icons/circle-minus';
	import { Button } from '#lib/components/ui/button/index.js';
	import { Checkbox } from '#lib/components/ui/checkbox/index.js';
	import { Input } from '#lib/components/ui/input/index.js';
	import { Badge } from '#lib/components/ui/badge/index.js';
	import { Card } from '#lib/components/ui/card/index.js';
	import { Choices } from '#lib/components/ui/question/index.js';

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
	const excess = $derived(item.tool === 'connect_service' ? (item.impact.excess ?? []) : []);
	const parts = $derived(splitSummary(item.summary, excess));
	// Card 5DE65616 V2 (Lino 4.12.: „Keine Sperrliste, du streichst im Antrag“): the requested projects with a tick each;
	// the struck ones go with the tap and the connection does not get them.
	const projects = $derived(item.tool === 'connect_service' ? (item.impact.projects ?? []) : []);
	let struck = $state<string[]>([]);
	const struckNames = $derived(quotedList(projects.filter((p) => struck.includes(p.id)).map((p) => p.name)));
	function toggle(id: string, keep: boolean) {
		struck = keep ? struck.filter((s) => s !== id) : [...struck, id];
	}
	/** The decision did not get through: what happened and what to do, at the card instead of a page banner. */
	let sendError = $state<string | null>(null);
	/** Held at the tap: after it the request only lists the kept projects, so the struck names would vanish. */
	let struckAtTap = $state('');

	async function decide(kind: 'confirm' | 'reject') {
		if (busy) return;
		busy = true;
		sendError = null;
		try {
			const names = struckNames;
			const result = kind === 'confirm' ? await api.confirmActionRequest(item.id, struck) : await api.rejectActionRequest(item.id);
			struckAtTap = names;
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
		const text = t(outcomeKey(r) as MessageKey, { name: item.impact.targetName });
		return r.state === 'executed' && struckAtTap ? `${text} ${t('confirm.done.struck', { names: struckAtTap })}` : text;
	}
	const tone = $derived(outcome ? outcomeTone(outcome) : null);
</script>

{#snippet head()}
	<Badge variant={oneTap && !excess.length ? 'warning' : 'destructive'}>{t(kindKey as MessageKey)}</Badge>
	<!-- A connection request already starts with "Das Brain möchte …"; the lead line would repeat it. -->
	{#if item.tool !== 'connect_service'}<span class="text-muted-foreground text-xs" data-testid="confirm-by">{t('confirm.by', { agent: item.agentLabel || t('confirm.agentFallback') })}</span>{/if}
	<span id="confirm-t-{item.id}" class="flex flex-col gap-1" data-testid="confirm-summary">
		<span class="text-base leading-snug font-semibold">{parts.consequence}</span>
		{#if parts.quote}
			<!-- A span, not a blockquote: the header can be a button, which only takes phrasing content. -->
			<span class="block border-l-2 pl-2 text-sm whitespace-pre-wrap" data-testid="confirm-quote"><span class="text-muted-foreground block text-xs">{t('confirm.reason')}</span>„{parts.quote}“</span>
		{/if}
	</span>
	{#if !outcome}<span class="text-muted-foreground text-xs">{t('confirm.expires', { when: formatWhen(item.expiresAt) })}</span>{/if}
{/snippet}

<Card role="article" class="flex flex-col gap-3 [overflow-wrap:anywhere]" data-testid="confirm-card" data-tool={item.tool} data-state={outcome?.state ?? 'pending'}>
	{#if onopen}
		<Button variant="ghost" class="-m-1.5 h-auto w-[calc(100%+0.75rem)] min-w-0 flex-col items-start justify-start gap-1 p-1.5 text-left font-normal whitespace-normal" aria-labelledby="confirm-t-{item.id}" onclick={onopen}>{@render head()}</Button>
	{:else}
		<div class="flex w-full min-w-0 flex-col items-start gap-1">{@render head()}</div>
	{/if}

	{#if !outcome && excess.length > 0}
		<div class="bg-destructive/10 flex min-w-0 items-start gap-2 rounded-lg px-3 py-2 text-sm" data-testid="confirm-excess">
			<CircleAlert class="text-destructive mt-0.5 size-4 shrink-0" aria-hidden="true" />
			<div class="flex min-w-0 flex-col gap-1">
				<strong class="text-destructive">{t('confirm.excess.title')}</strong>
				<ul class="list-disc pl-4">
					{#each excess as line (line)}<li>{line}</li>{/each}
				</ul>
				<span class="text-muted-foreground text-xs">{t('confirm.excess.hint')}</span>
			</div>
		</div>
	{/if}

	{#if !outcome && projects.length > 0}
		<fieldset class="flex min-w-0 flex-col gap-1.5 text-sm" disabled={busy} data-testid="confirm-projects">
			<legend class="text-muted-foreground mb-1 text-xs">{t('confirm.projects.legend')}</legend>
			{#each projects as p (p.id)}
				{@const off = struck.includes(p.id)}
				<!-- R5 nit: the whole row is the tap target, 44 px high on the phone. -->
				<label class="flex min-h-11 min-w-0 items-center gap-2 sm:min-h-8" data-testid="confirm-project" data-struck={off}>
					<Checkbox checked={!off} onchange={(e) => toggle(p.id, e.currentTarget.checked)} />
					<span class={['min-w-0', off && 'text-muted-foreground line-through']}>{p.name}</span>
					{#if off}<span class="text-muted-foreground text-xs">{t('confirm.projects.struck')}</span>{/if}
				</label>
			{/each}
			{#if struckNames}<p class="text-foreground text-sm font-medium" data-testid="confirm-projects-without">{t('confirm.projects.without', { names: struckNames })}</p>{/if}
		</fieldset>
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
		<Choices
			class="gap-2"
			disabled={busy}
			items={[{ key: 'confirm', label: t(excess.length ? 'confirm.confirm.connectExcess' : item.tool === 'connect_service' ? 'confirm.confirm.connect' : 'confirm.confirm'), primary: oneTap && !excess.length }, { key: 'reject', label: t('confirm.reject') }]}
			onpick={(k) => (k === 'confirm' ? (oneTap ? void decide('confirm') : (step = 'confirm')) : void decide('reject'))}
		/>
	{:else}
		<div class="surface-well ring-destructive/40 flex min-w-0 flex-col gap-2 rounded-lg p-2 ring-1" data-testid="confirm-step">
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
</Card>
