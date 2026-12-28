<script lang="ts">
	import type { RoleAsk } from '#lib/api.js';
	import { cardDetail } from '#lib/cardDetail.svelte.js';
	import { cardOfConfirmation } from '#lib/cardRef.js';
	import type { DecisionStackPage } from '#lib/decisionStack.js';
	import { bundleOutcome, stillOpen, type Decision, type DecisionResult, type DeletionBundle } from '#lib/deletionBundles.js';
	import type { ActionRequest, ForYouAccessRequest, ForYouConfirmation } from '#lib/forYou.js';
	import { requestRefs } from '#lib/stackRequests.js';
	import { instant } from '#lib/instant.svelte.js';
	import { sameList } from '#lib/liveRefresh.js';
	import { workspace } from '#lib/workspace.svelte.js';
	import RoleAskCard from '../chat/RoleAskCard.svelte';
	import AccessRequestCard from '../overview/AccessRequestCard.svelte';
	import ConfirmationCard from '../overview/ConfirmationCard.svelte';
	import DeletionBundleCard from '../overview/DeletionBundleCard.svelte';
	import DecisionStack from './DecisionStack.svelte';

	/** The stack of one project's overview, with the same requests "Für dich" shows for it (card 8D7100AF). */
	let { projectID, onchanged, oncount }: { projectID: string; onchanged: () => void | Promise<unknown>; oncount: (waiting: number) => void } = $props();

	let confirmations = $state<ForYouConfirmation[]>([]);
	let bundles = $state<DeletionBundle[]>([]);
	let access = $state<ForYouAccessRequest[]>([]);
	let roles = $state<RoleAsk[]>([]);
	/** Decided here: stays with its outcome until "Weiter". */
	let decided = $state<Record<string, { item: ForYouConfirmation; result: ActionRequest }>>({});
	let decidedBundles = $state<{ item: DeletionBundle; outcome: { decision: Decision; results: DecisionResult[] } | null; note: { decision: Decision; text: string } | null }[]>([]);

	function onpage(page: DecisionStackPage) {
		if (!sameList(confirmations, page.confirmations ?? [])) confirmations = page.confirmations ?? [];
		if (!sameList(bundles, page.confirmationBundles ?? [])) bundles = page.confirmationBundles ?? [];
		if (!sameList(access, page.accessRequests ?? [])) access = page.accessRequests ?? [];
		if (!sameList(roles, page.roleAsks ?? [])) roles = page.roleAsks ?? [];
	}

	const confirmationCards = $derived([
		...confirmations.filter((c) => !decided[c.id]).map((item) => ({ item, result: null as ActionRequest | null })),
		...Object.values(decided).map((d) => ({ item: d.item, result: d.result as ActionRequest | null }))
	]);
	const bundleCards = $derived([
		...bundles.filter((b) => !decidedBundles.some((d) => d.note && d.item.key === b.key)).map((item) => ({ id: item.key, item, outcome: null, note: null })),
		...decidedBundles.map((d) => ({ id: d.note ? d.item.key : `${d.item.key}:${d.outcome?.results[0]?.id}`, item: d.item, outcome: d.outcome, note: d.note }))
	]);
	const extras = $derived(
		requestRefs({
			confirmations: confirmationCards.map((c) => ({ item: c.item, done: !!c.result })),
			bundles: bundleCards.map((b) => ({ id: b.id, item: b.item, done: !!b.outcome })),
			access,
			roles
		})
	);

	const changed = () => onchanged();
	const refreshLive = () => workspace.refreshLive();
	const reload = () => instant.refresh([changed, refreshLive]);
	function onDecided(item: ForYouConfirmation, result: ActionRequest) {
		decided[item.id] = { item, result };
		confirmations = confirmations.filter((c) => c.id !== item.id);
		reload();
	}
	function onBundleDecided(item: DeletionBundle, decision: Decision, results: DecisionResult[]) {
		bundles = bundles.filter((b) => b.key !== item.key);
		decidedBundles = decidedBundles.filter((d) => !(d.note && d.item.key === item.key));
		// After a server error the open rest stays this bundle, with what went wrong.
		const rest = stillOpen(item, results);
		decidedBundles.push(rest ? { item: rest, outcome: null, note: { decision, text: bundleOutcome(decision, results).text } } : { item, outcome: { decision, results }, note: null });
		reload();
	}
</script>

{#snippet extraCard(id: string)}
	{@const c = confirmationCards.find((x) => `confirmation:${x.item.id}` === id)}
	{@const b = bundleCards.find((x) => `bundle:${x.id}` === id)}
	{@const a = access.find((x) => `access:${x.id}` === id)}
	{@const r = roles.find((x) => `role:${x.projectID}:${x.userID}` === id)}
	{#if c}<ConfirmationCard item={c.item} outcome={c.result} ondecided={onDecided} onopen={() => cardDetail.open(cardOfConfirmation(c.item))} />
	{:else if b}<DeletionBundleCard item={b.item} outcome={b.outcome} note={b.note} ondecided={onBundleDecided} onopen={() => cardDetail.open({ type: 'task', id: b.item.taskID })} />
	{:else if a}<AccessRequestCard item={a} ondone={() => ((access = access.filter((x) => x.id !== a.id)), reload())} />
	{:else if r}<RoleAskCard item={r} ondone={() => ((roles = roles.filter((x) => !(x.projectID === r.projectID && x.userID === r.userID))), reload())} />{/if}
{/snippet}

<DecisionStack {projectID} {extras} extra={extraCard} {onchanged} {oncount} {onpage} />
