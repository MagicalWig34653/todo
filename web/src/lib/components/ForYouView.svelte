<script lang="ts">
	import LoadFailed from './app/LoadFailed.svelte';
	import { readForYou, type ForYouShown } from '#lib/pageReads.js';
	import { Ticks } from '#lib/components/ui/ticks/index.js';
	import { Badge } from '#lib/components/ui/badge/index.js';
	import { Status } from '#lib/components/ui/status/index.js';
	import { Card } from '#lib/components/ui/card/index.js';
	import { Segmented } from '#lib/components/ui/segmented/index.js';
	import type { RouteView } from '#lib/routing.js';
	import ReviewActions from './overview/ReviewActions.svelte';
	import ForYouMore from './ForYouMore.svelte';
	import Timestamp from './Timestamp.svelte';
	import { onDestroy, onMount, tick, untrack } from 'svelte';
	import { api, ApiError, type ForMe, type Question, type Review, type RoleAsk, type AssistantAdminOverview } from '#lib/api.js';
	import { defaultSegment, forMeCount, MAX_LIST_LIMIT, mineDecisions, minePlans, needResponsibility, settleForMe, type Segment } from '#lib/assignment.js';
	import { decideLock } from '#lib/lockSentences.js';
	import { auth } from '#lib/auth.svelte.js';
	import { cardDetail } from '#lib/cardDetail.svelte.js';
	import DecisionStack from './decisions/DecisionStack.svelte';
	import type { StackRef } from '#lib/decisionStack.js';
	import { requestRefs } from '#lib/stackRequests.js';
	import { theme } from '#lib/theme.svelte.js';
	import { Switch } from '#lib/components/ui/switch/index.js';
	import { cardOfConfirmation, cardOfNeed, cardOfPost, cardTabOfNeed, cardTabOfPost, uniqueCards, type CardRef } from '#lib/cardRef.js';
	import { actionRequest, appendPosts, mergeFirstPage, needDetailText, needInputKind, previewParts, needKindKey, postTitleKey, type ActionRequest, type ForYouAccessRequest, type ForYouAction, type ForYouConfirmation, type ForYouImage, type ForYouNeed, type ForYouPage, type ForYouPost } from '#lib/forYou.js';
	import { type MessageKey, t } from '#lib/i18n/index.js';
	import { attempt, attemptLoad, notice } from '#lib/notice.svelte.js';
	import { startLiveRefresh, sameList } from '#lib/liveRefresh.js';
	import { rememberView, seenView, viewStamp } from '#lib/viewCache.js';
	import { formatWhen } from '#lib/planning.js';
	import { previewText } from '#lib/previewText.js';
	import { variantsOf } from '#lib/reviewVariants.js';
	import { workspace } from '#lib/workspace.svelte.js';
	import { motionMs, settle, settleKey } from '#lib/settle.svelte.js';
	import { slide } from 'svelte/transition';
	import SettleSlot from './SettleSlot.svelte';
	import { Button } from '#lib/components/ui/button/index.js';
	import { Input } from '#lib/components/ui/input/index.js';
	import PageHeader from './app/PageHeader.svelte';
	import ChatForYou from './chat/ChatForYou.svelte';
	import { EmptyState } from '#lib/components/ui/empty-state/index.js';
	import QuestionAnswer from './overview/QuestionAnswer.svelte';
	import { Choices } from '#lib/components/ui/question/index.js';
	import ConfirmationCard from './overview/ConfirmationCard.svelte';
	import DeletionBundleCard from './overview/DeletionBundleCard.svelte';
	import { bundleOutcome, stillOpen, type Decision, type DecisionResult, type DeletionBundle } from '#lib/deletionBundles.js';
	import AccessRequestCard from './overview/AccessRequestCard.svelte';
	import RoleAskCard from './chat/RoleAskCard.svelte';
	import AssistantAskCard from './assistant/AssistantAskCard.svelte';
	import { Dialog } from '#lib/components/ui/dialog/index.js';
	import BuildStatusBadge from './BuildStatusBadge.svelte';
	import PhoneEntryButton from './PhoneEntryButton.svelte';
	import Responsibility from './Responsibility.svelte';
	import ReviewDecision from './overview/ReviewDecision.svelte';
	import { buildEventHead, buildStatusOf } from '#lib/now.js';
	import WaitingDeploys from './deploy/WaitingDeploys.svelte';
	import { waitingOf } from '#lib/waitingDeploys.js';
	import Sparkles from '@lucide/svelte/icons/sparkles';

	let { onview, onchat }: { onview?: (v: RouteView) => void; onchat?: (projectID: string, key: string) => void } = $props();
	const chatCount = $derived(workspace.chatUnread?.forYou.length ?? 0);

	/** What this page showed last (`viewCache`): on screen at once on the next visit, replaced by the fresh answer (card 0923C344). */
	const seen = seenView<ForYouShown>('forYou');
	let needs = $state<ForYouNeed[]>(seen?.needs ?? []);
	let needsTotal = $state(seen?.needsTotal ?? 0);
	let cutPlans = $state<ForYouNeed[]>(seen?.cutPlans ?? []);
	let confirmations = $state<ForYouConfirmation[]>(seen?.confirmations ?? []);
	/** Requests decided on this page stay visible with their outcome until the page is left. */
	let decided = $state<Record<string, { item: ForYouConfirmation; result: ActionRequest }>>({});
	/** Card DCF70AB8: after a server error the open rest stays this bundle, instead of coming back as single cards. */
	let failedBundles = $state<{ item: DeletionBundle; note: { decision: Decision; text: string } }[]>([]);
	const confirmationCards = $derived([
		...confirmations.filter((c) => !decided[c.id] && !failedBundles.some((f) => f.item.items.some((i) => i.id === c.id))).map((item) => ({ item, result: null as ActionRequest | null })),
		...Object.values(decided).map((d) => ({ item: d.item, result: d.result as ActionRequest | null }))
	]);
	let bundles = $state<DeletionBundle[]>(seen?.bundles ?? []);
	/** Decided bundles stay with their outcome until the page is left; what was left open comes back as its own entry. */
	let decidedBundles = $state<{ id: string; item: DeletionBundle; outcome: { decision: Decision; results: DecisionResult[] } }[]>([]);
	/** A decided card keeps its place (and its outcome) in the stack; what is still open of the same bundle gets an id of its own. */
	const openID = (key: string) => {
		const before = decidedBundles.filter((d) => d.item.key === key).length;
		return before ? `${key}:${before}` : key;
	};
	const bundleCards = $derived([
		...decidedBundles.map((d) => ({ id: d.id, item: d.item, outcome: d.outcome, note: null })),
		...failedBundles.map((f) => ({ id: openID(f.item.key), item: f.item, outcome: null, note: f.note })),
		...bundles.filter((b) => !failedBundles.some((f) => f.item.key === b.key)).map((item) => ({ id: openID(item.key), item, outcome: null, note: null }))
	]);
	let accessRequests = $state<ForYouAccessRequest[]>(seen?.accessRequests ?? []);
	/** Role requests of people in projects this account manages (card Chat 10a, N1). */
	let roleAsks = $state<RoleAsk[]>(seenView('forYou:roleAsks') ?? []);
	const loadRoleAsks = () => {
		const stamp = viewStamp();
		return api.roleAsks().then((l) => { rememberView('forYou:roleAsks', l, stamp); if (!sameList(roleAsks, l)) roleAsks = l; }).catch(() => undefined);
	};
	onMount(() => void loadRoleAsks());
	/** Open requests for the assistant (concept 10.7); only administrators may read them. */
	let assistantAsks = $state<AssistantAdminOverview['requests']>(seenView('forYou:assistantAsks') ?? []);
	const loadAssistantAsks = () => {
		if (!auth.user?.isAdmin) return;
		const stamp = viewStamp();
		void api.assistantAdmin().then((o) => { rememberView('forYou:assistantAsks', o.requests, stamp); if (!sameList(assistantAsks, o.requests)) assistantAsks = o.requests; }).catch(() => undefined);
	};
	onMount(loadAssistantAsks);
	function onAssistantAskDone(id: string) {
		assistantAsks = assistantAsks.filter((a) => a.id !== id);
		loadAssistantAsks();
	}
	function onRoleAskDone(item: RoleAsk) {
		roleAsks = roleAsks.filter((a) => !(a.projectID === item.projectID && a.userID === item.userID));
		void loadRoleAsks();
		void attempt(() => workspace.refreshLive());
	}
	let posts = $state<ForYouPost[]>(seen?.posts ?? []);
	/** "Für mich" (`GET /v1/for-me`); null on servers without it, then only "Alle" exists. */
	let mine = $state<ForMe | null>(seen?.mine ?? null);
	/** Waiting plans of own cards: the feed entry itself, `GET /v1/for-me` has no plans. */
	const myPlans = $derived(minePlans([...needs, ...cutPlans], mine));
	const mineCount = $derived(forMeCount(mine, myPlans));
	const decisions = $derived(mineDecisions(mine, myPlans));
	/** Chosen once the first answer is there and only changed by the person afterwards. */
	let chosen = $state<Segment | null>(seen?.mine ? defaultSegment(forMeCount(seen.mine, minePlans([...seen.needs, ...(seen.cutPlans ?? [])], seen.mine))) : null);
	const segment = $derived<Segment>(mine ? (chosen ?? 'all') : 'all');
	/** The last view's default only paints the first frame: the first fresh answer decides, unless the person picked. */
	let settled = false;
	/** The open questions and pending reviews behind the cards of "Alle": who they are for and who may decide. */
	let questions = $state<Question[]>(seen?.questions ?? []);
	let reviews = $state<Review[]>(seen?.reviews ?? []);
	const mineCards = $derived<CardRef[]>(
		mine ? [...decisions.map((d) => (d.kind === 'question' ? { type: 'question' as const, id: d.item.id } : d.kind === 'review' ? { type: 'review' as const, id: d.item.taskID } : cardOfNeed(d.item))), ...mine.tasks.map((x) => ({ type: 'task' as const, id: x.id }))] : []
	);
	/** Questions, reviews and plans are in the stack; blocked and due work is not a decision. */
	const otherNeeds = $derived(needs.filter((n) => n.kind !== 'question' && n.kind !== 'review' && n.kind !== 'plan'));
	const myTasks = $derived(mine?.tasks ?? []);
	/** Requests with controls of their own take their place in the stack by their time. */
	const extras = $derived<StackRef[]>([
		...requestRefs({
			confirmations: confirmationCards.map((c) => ({ item: c.item, done: !!c.result })),
			bundles: bundleCards.map((b) => ({ id: b.id, item: b.item, done: !!b.outcome })),
			access: accessRequests,
			roles: roleAsks
		}),
		...assistantAsks.map((a) => ({ id: `assistant:${a.id}`, createdAt: a.createdAt, label: t('stack.request.assistant') }))
	]);
	/** Whether the stack shows anything; null until it has loaded. */
	let stackShows = $state<boolean | null>(null);
	const besideStack = $derived(otherNeeds.length > 0 || myTasks.length > 0 || (!!onchat && chatCount > 0));
	const extraShows = $derived(extras.length > 0);
	/** Nothing anywhere: one word for the whole page, the stack stays mounted underneath. */
	const quiet = $derived(
		posts.length === 0 && !extraShows && waitingOf(workspace.attention).length === 0 &&
			(theme.decisionStack ? stackShows === false && !besideStack : needs.length === 0 && mineCount === 0 && chatCount === 0)
	);
	/** The cards in display order: what the window's up/down arrows step through. */
	const orderedCards = $derived(uniqueCards([
		...confirmationCards.map((c) => cardOfConfirmation(c.item)),
		...(theme.decisionStack
			? [...otherNeeds.map(cardOfNeed), ...myTasks.map((x) => ({ type: 'task' as const, id: x.id }))]
			: [...bundleCards.map((b) => ({ type: 'task' as const, id: b.item.taskID })), ...(segment === 'mine' ? mineCards : needs.map(cardOfNeed))]),
		...posts.map(cardOfPost)
	]));
	const responsibilityOf = (n: ForYouNeed) => needResponsibility(n, questions.find((q) => q.id === n.questionID), reviews.find((r) => r.id === n.reviewID));
	/** Stripes mark a review that comes with files or variants to look at. */
	const hasSomethingToSee = (r: Review | undefined) => !!r && (!!r.attachmentIDs?.length || variantsOf(r).length > 0);
	const contextOf = (x: { taskTitle?: string | null; projectName?: string | null }) => t('cc.question.in', { task: x.taskTitle ?? '', project: x.projectName ?? '' });
	const projectName = (id: string) => workspace.projects.find((p) => p.id === id)?.name ?? '';
	let next = $state<string | null>(seen?.next ?? null);
	let loaded = $state(!!seen);
	/** The records behind the list are there; without them a decision somebody else has to take would flash up. */
	let listReady = $state(seen?.listed ?? false);
	const ready = $derived(loaded && (theme.decisionStack || listReady));
	let unsupported = $state(false);
	let loading = $state(false);
	let busy = $state<Set<string>>(new Set());
	let texts = $state<Record<string, string>>({});
	let noteFor = $state<string | null>(null);
	/** Entries whose mandatory comment (plan changes) is still missing. */
	let missing = $state<Set<string>>(new Set());
	let sentinel = $state<HTMLElement | null>(null);
	let zoom = $state<ForYouImage | null>(null);
	let zoomOpen = $state(false);

	function adopt(page: ForYouPage) {
		if (!sameList(needs, page.needsYou)) needs = page.needsYou;
		needsTotal = page.needsYouTotal;
		if (!sameList(cutPlans, page.cutPlans ?? [])) cutPlans = page.cutPlans ?? [];
		if (!sameList(confirmations, page.confirmations ?? [])) confirmations = page.confirmations ?? [];
		if (!sameList(bundles, page.confirmationBundles ?? [])) bundles = page.confirmationBundles ?? [];
		if (!sameList(accessRequests, page.accessRequests ?? [])) accessRequests = page.accessRequests ?? [];
		const merged = mergeFirstPage(posts, page.posts);
		if (!sameList(posts, merged.posts)) posts = merged.posts;
		if (!merged.keepCursor) next = page.nextCursor ?? null;
		void loadRoleAsks();
		loadAssistantAsks();
		loaded = true;
	}
	/**
	 * One load at a time (card 82DC34E0): a call while one runs is not dropped and does not discard the running one, it asks
	 * for one more run afterwards and waits for it. Before, every live refresh discarded the load still on its way, so with a
	 * slow server and frequent changes no load ever landed and a handed-over question stayed in sight.
	 */
	let running: Promise<void> | null = null;
	let again = false;
	function load(): Promise<void> {
		if (running) {
			again = true;
			return running;
		}
		running = (async () => {
			try {
				do {
					again = false;
					await loadOnce();
				} while (again);
			} finally {
				running = null;
			}
		})();
		return running;
	}
	async function loadOnce() {
		try {
			const stamp = viewStamp();
			const lists = !theme.decisionStack;
			const { page, own, failure, questions: qs, reviews: rs } = await readForYou(api, { lists, fallback: { questions, reviews } });
			// A card decided while this was under way first finishes collapsing, else it vanishes and the next one jumps up.
			await settle.collapsed();
			if (!sameList(questions, qs)) questions = qs;
			if (!sameList(reviews, rs)) reviews = rs;
			if (own !== undefined && JSON.stringify(own && { ...own, generatedAt: '' }) !== JSON.stringify(mine && { ...mine, generatedAt: '' })) mine = own;
			if (own && !settled) {
				chosen = defaultSegment(forMeCount(own, minePlans([...page.needsYou, ...(page.cutPlans ?? [])], own)));
				settled = true;
			}
			adopt(page);
			listReady = lists;
			unsupported = false;
			rememberView('forYou', { needs, needsTotal, cutPlans, confirmations, bundles, accessRequests, posts, next, mine, questions, reviews, listed: lists } satisfies ForYouShown, stamp);
			// Reported by the caller, after the feed is shown.
			if (failure) throw failure;
		} catch (e) {
			if (e instanceof ApiError && e.status === 404) unsupported = true;
			else throw e;
		}
	}
	/** After an answer, a decision or a handover: reload both segments and the counter. */
	async function changed() {
		await attemptLoad(load);
		void attemptLoad(() => workspace.refreshLive());
	}
	async function more() {
		if (!next || loading) return;
		loading = true;
		try {
			const page = await api.forYou({ cursor: next, limit: 30 });
			posts = appendPosts(posts, page.posts);
			next = page.nextCursor ?? null;
		} finally {
			loading = false;
		}
	}
	/** Live refresh must not disturb a text being typed. */
	const typing = () => busy.size > 0 || Object.values(texts).some((v) => v.trim() !== '');
	onMount(() => startLiveRefresh(() => (typing() ? undefined : load())));
	/** The first load failed: say so with a retry instead of placeholders that never end. */
	let failed = $state(false);
	let reason = $state<string | null>(null);
	async function firstLoad() {
		failed = false;
		failed = !(await attempt(load));
		// Said once, next to the button that repeats it, not a second time in the page notice.
		if (failed && !ready) {
			reason = notice.text;
			notice.clear();
		}
	}
	onMount(() => void firstLoad());
	// Another device or an agent (MCP) may have changed how this page is shown.
	onMount(() => void theme.refresh());
	/** Switched to the list: load what only the list shows. */
	$effect(() => {
		if (!theme.decisionStack && loaded && !listReady) untrack(() => void firstLoad());
	});
	function showAsStack(on: boolean) {
		stackShows = null;
		theme.setDecisionStack(on);
	}

	let observer: IntersectionObserver | null = null;
	$effect(() => {
		observer?.disconnect();
		observer = null;
		if (!sentinel || typeof IntersectionObserver === 'undefined') return;
		observer = new IntersectionObserver((entries) => {
			if (entries.some((e) => e.isIntersecting) && next && !loading) attempt(more);
		}, { rootMargin: '300px' });
		observer.observe(sentinel);
	});
	onDestroy(() => observer?.disconnect());
	$effect(() => {
		void posts.length;
		void next;
		if (!next || !sentinel) return;
		tick().then(() => {
			if (next && !loading && sentinel && sentinel.getBoundingClientRect().top < window.innerHeight + 300) attempt(more);
		});
	});

	async function run(item: ForYouNeed, action: ForYouAction) {
		const req = actionRequest(action, texts[item.id] ?? '');
		if (!req && needInputKind(action) === 'comment') {
			missing = new Set(missing).add(item.id);
			await tick();
			document.getElementById(`need-i-${item.id}`)?.focus();
		}
		if (!req || busy.has(item.id)) return;
		busy = new Set(busy).add(item.id);
		// Confirmed at once, the card collapses while the server works; a failure brings it back (card E6895483).
		// Keyed by what it settles, so the counters in the sidebar drop with it (card 2ECC9F8C).
		const key = item.kind === 'question' && item.questionID ? settleKey.question(item.questionID) : item.kind === 'review' && item.taskID ? settleKey.review(item.taskID) : settleKey.need(item.id);
		const ok = await settle.run(key, t('settle.action', { action: action.label }), () =>
			attempt(async () => {
				try {
					await api.performAction(req.method, req.path, req.body);
				} finally {
					const b = new Set(busy);
					b.delete(item.id);
					busy = b;
				}
			}),
			undefined,
			item.projectID
		);
		if (ok) {
			needs = needs.filter((n) => n.id !== item.id);
			cutPlans = cutPlans.filter((n) => n.id !== item.id);
			needsTotal = Math.max(0, needsTotal - 1);
			texts[item.id] = '';
			noteFor = null;
		}
		// Not `attempt`: it would wipe the message of a refused action (for example a plan that changed in the meantime).
		await attemptLoad(load);
		void attemptLoad(() => workspace.refreshLive());
		settle.release(key);
	}
	/** Answered through the shared question controls (options or own text): drop the card, then reload. */
	async function answered(item: ForYouNeed, ok: boolean) {
		if (ok) {
			needs = needs.filter((n) => n.id !== item.id);
			cutPlans = cutPlans.filter((n) => n.id !== item.id);
			needsTotal = Math.max(0, needsTotal - 1);
		}
		// Not `attempt`: it would wipe the message of a refused answer.
		await attemptLoad(load);
		void attemptLoad(() => workspace.refreshLive());
	}
	function click(item: ForYouNeed, action: ForYouAction) {
		const kind = needInputKind(action);
		if ((kind === 'note' || kind === 'comment') && noteFor !== item.id) {
			noteFor = item.id;
			if (kind === 'comment') void tick().then(() => document.getElementById(`need-i-${item.id}`)?.focus());
		} else void run(item, action);
	}
	/** The comment of a plan change is mandatory, the note of a review optional: they ask with different words. */
	const asksComment = (item: ForYouNeed) => item.actions.some((a) => needInputKind(a) === 'comment');
	function onDecided(item: ForYouConfirmation, result: ActionRequest) {
		decided[item.id] = { item, result };
		confirmations = confirmations.filter((c) => c.id !== item.id);
		void attempt(load);
		void attempt(() => workspace.refreshLive());
	}
	function onBundleDecided(item: DeletionBundle, decision: Decision, results: DecisionResult[]) {
		decidedBundles.push({ id: openID(item.key), item, outcome: { decision, results } });
		bundles = bundles.filter((b) => b.key !== item.key);
		failedBundles = failedBundles.filter((f) => f.item.key !== item.key);
		const rest = stillOpen(item, results);
		if (rest) {
			decidedBundles.pop();
			failedBundles.push({ item: rest, note: { decision, text: bundleOutcome(decision, results).text } });
		}
		void attempt(load);
		void attempt(() => workspace.refreshLive());
	}
	function onAccessDone(item: ForYouAccessRequest) {
		accessRequests = accessRequests.filter((a) => a.id !== item.id);
		void attempt(load);
		void attempt(() => workspace.refreshLive());
	}
	/** A feed entry hides with its own action and with the question or review it stands for. */
	const needKeys = (item: ForYouNeed) => [settleKey.need(item.id), item.questionID && settleKey.question(item.questionID), item.kind === 'review' && item.taskID && settleKey.review(item.taskID)];
	function actor(p: ForYouPost): string {
		return p.actor.name ?? t(p.actor.type === 'Person' ? 'forYou.someone' : 'forYou.agent');
	}

	/** Traffic light: red is late, yellow waits for your decision, grey is a task that is simply open. */
	const needState = (kind: ForYouNeed['kind']) => (kind === 'overdue' || kind === 'blocked' ? 'late' : kind === 'question' || kind === 'review' || kind === 'plan' ? 'waiting' : 'open');
</script>

{#snippet stackSwitch()}
	<label class="flex min-h-9 cursor-pointer items-center gap-2 text-sm font-medium">
		{t('forYou.stackSwitch')}
		<Switch checked={theme.decisionStack} onchange={(e) => showAsStack(e.currentTarget.checked)} data-testid="for-you-stack-switch" />
	</label>
{/snippet}

{#snippet needCard(item: ForYouNeed)}
	<!-- Agents write Markdown: a short plain preview here (headline + clamped rest), the card window renders the original. -->
	{@const preview = previewParts(item.title)}
	{@const detail = item.detail ? previewText(needDetailText(item)) : ''}
	{@const who = responsibilityOf(item)}
	{@const record = item.kind === 'review' ? reviews.find((r) => r.id === item.reviewID) : undefined}
	<Card role="article" hatched={hasSomethingToSee(record)} class="flex flex-col gap-3" data-testid="needs-card" data-kind={item.kind}>
		<Button variant="ghost" class="-m-1 h-auto w-[calc(100%+0.5rem)] min-w-0 flex-col items-start justify-start gap-0.5 p-1 text-left font-normal whitespace-normal [overflow-wrap:anywhere]" aria-labelledby="need-t-{item.id}" aria-describedby="need-r-{item.id} need-d-{item.id}" onclick={() => cardDetail.open(cardOfNeed(item), orderedCards, cardTabOfNeed(item))}>
			<span class="flex w-full min-w-0 flex-wrap items-center gap-2">
				<Status state={item.alarm ? 'late' : needState(item.kind)} class="py-0.5">{item.alarm ? t('question.alarm') : t(needKindKey(item.kind))}</Status>
				{#if item.kind === 'question' && item.blocking}<span class="text-xs font-semibold" data-testid="need-blocking">{t('cc.question.blocking')}</span>{/if}
				<span class="text-muted-foreground min-w-0 truncate text-xs" data-tabular><Timestamp value={item.createdAt} label={item.kind === 'question' ? 'time.asked' : item.kind === 'review' ? 'time.requested' : 'time.created'} /></span>
			</span>
			<span id="need-t-{item.id}" class="line-clamp-2 text-base leading-snug font-semibold" data-testid="need-title">{preview.lead}</span>
			<span id="need-r-{item.id}" class={['text-muted-foreground line-clamp-3 text-sm', !preview.rest && !detail && 'hidden']} data-testid="need-preview">{[preview.rest, detail].filter(Boolean).join(' ')}</span>
			{#if record?.attachmentIDs?.length}<span class="text-xs font-semibold" data-testid="need-look-at">{t('forYou.review.lookAt', { count: record.attachmentIDs.length })}</span>{/if}
			<span id="need-d-{item.id}" class="text-muted-foreground text-xs">
				{[item.projectName, item.kind === 'question' || item.kind === 'review' ? item.taskTitle : '', item.dueAt ? formatWhen(item.dueAt) : ''].filter(Boolean).join(' · ')}
			</span>
		</Button>
		{#if who}
			<Responsibility kind={who.kind} id={who.id} projectID={item.projectID} assigneeID={who.assigneeID} assigneeName={who.assigneeName} onchanged={changed} />
		{/if}
		{#if item.kind === 'review' && item.taskID}
			<!-- The same controls as under "Nur an mich": one word and one way for one decision. -->
			<ReviewActions taskID={item.taskID} projectID={item.projectID} variants={record?.variants} reviewerID={who?.assigneeID} reviewerName={who?.assigneeName} ondecided={changed} />
		{:else if item.actions.length > 0}
			{@const free = item.actions.length === 1 && item.actions[0].requiresInput && item.actions[0].inputField === 'answer'}
			{#if item.kind === 'question' && item.questionID && (item.options.length > 0 || decideLock(workspace.projects.find((p) => p.id === item.projectID), { kind: 'question', }))}
				<QuestionAnswer bare id={item.questionID} countsIn={item.projectID} prompt={item.title} options={item.options} onanswered={(ok) => answered(item, ok)} />
			{:else if free}
				<form class="flex gap-2" onsubmit={(e) => { e.preventDefault(); void run(item, item.actions[0]); }}>
					<Input class="min-w-0 flex-1" placeholder={t('forYou.answerPlaceholder')} aria-label={t('forYou.answerPlaceholder')} bind:value={texts[item.id]} />
					<Button type="submit" disabled={busy.has(item.id) || !(texts[item.id] ?? '').trim()}>{t('forYou.send')}</Button>
				</form>
				{#if item.kind === 'question' && item.questionID}<PhoneEntryButton variant="card" focus={{ kind: 'question', id: item.questionID }} />{/if}
			{:else}
				<Choices
					class="gap-2"
					items={item.actions.map((a, i) => ({ key: String(i), label: a.label, primary: i === 0 }))}
					disabled={busy.has(item.id)}
					onpick={(i) => click(item, item.actions[Number(i)])}
				/>
				{#if noteFor === item.id}
					{@const comment = asksComment(item)}
					<Input
						id="need-i-{item.id}"
						placeholder={t(comment ? 'forYou.planCommentPlaceholder' : 'forYou.notePlaceholder')}
						aria-label={t(comment ? 'forYou.planCommentPlaceholder' : 'forYou.notePlaceholder')}
						aria-invalid={comment && missing.has(item.id) && !(texts[item.id] ?? '').trim() ? 'true' : undefined}
						aria-describedby={comment && missing.has(item.id) ? `need-p-${item.id}` : undefined}
						oninput={() => { if (missing.has(item.id)) { const m = new Set(missing); m.delete(item.id); missing = m; } }}
						bind:value={texts[item.id]}
					/>
					{#if comment && missing.has(item.id)}
						<p class="text-destructive text-xs font-medium" role="alert" id="need-p-{item.id}">{t('forYou.planCommentRequired')}</p>
					{/if}
				{/if}
			{/if}
		{/if}
	</Card>
{/snippet}

<!-- Requests with controls of their own, as entries of the stack: they are decided by tapping their buttons only. -->
{#snippet extraCard(id: string)}
	{@const c = confirmationCards.find((x) => `confirmation:${x.item.id}` === id)}
	{@const b = bundleCards.find((x) => `bundle:${x.id}` === id)}
	{@const a = accessRequests.find((x) => `access:${x.id}` === id)}
	{@const s = assistantAsks.find((x) => `assistant:${x.id}` === id)}
	{@const r = roleAsks.find((x) => `role:${x.projectID}:${x.userID}` === id)}
	{#if c}<ConfirmationCard item={c.item} outcome={c.result} ondecided={onDecided} onopen={() => cardDetail.open(cardOfConfirmation(c.item), orderedCards)} />
	{:else if b}<DeletionBundleCard item={b.item} outcome={b.outcome} note={b.note} ondecided={onBundleDecided} onopen={() => cardDetail.open({ type: 'task', id: b.item.taskID }, orderedCards)} />
	{:else if a}<AccessRequestCard item={a} ondone={onAccessDone} />
	{:else if s}<AssistantAskCard item={s} ondone={onAssistantAskDone} />
	{:else if r}<RoleAskCard item={r} ondone={onRoleAskDone} />{/if}
{/snippet}

<!-- At the computer one column of at most 720 px (card 5F92BD16): long lines and far-apart buttons are hard to read. -->
<section class="mx-auto flex w-full max-w-[720px] flex-col gap-4" data-testid="for-you">
	<PageHeader title={t('forYou.title')} description={t('forYou.hint')} testid="view-heading" actions={unsupported ? undefined : stackSwitch} beside />
	<WaitingDeploys />
	{#if unsupported}
		<EmptyState title={t('forYou.unsupported')} icon={Sparkles} />
		{#if onview}<ForYouMore {onview} />{/if}
	{:else if !ready && failed}
		<LoadFailed text={reason ?? t('common.loadFailed')} onretry={firstLoad} testid="for-you-failed" />
	{:else if !ready}
		<div class="skeleton-wait flex flex-col gap-3" role="status" aria-busy="true" aria-label={t('common.loading')} data-testid="for-you-loading">
			<Card loading aria-hidden="true" />
			<Card loading aria-hidden="true" />
		</div>
	{:else}
		{#if quiet}<EmptyState title={t('forYou.empty')} icon={Sparkles}><p>{t('forYou.emptyHint')}</p></EmptyState>{/if}
		{#if theme.decisionStack}
			<div class={['flex flex-col gap-3', stackShows === false && !extraShows && !besideStack && 'hidden']} data-testid="needs-you">
				{#if !stackShows && !extraShows}<h3 class="label-mono">{t('forYou.needsYou')}</h3>{/if}
				<DecisionStack {extras} extra={extraCard} onchanged={changed} oncount={(_, shows) => (stackShows = shows)} />
				<!-- Not decisions: blocked and due work, and cards handed to this person. -->
				{#each otherNeeds as item (item.id)}
					<SettleSlot keys={needKeys(item)}>{@render needCard(item)}</SettleSlot>
				{/each}
				{#each myTasks as task (task.id)}
					<Card class="flex flex-col items-start gap-1 [overflow-wrap:anywhere]" data-testid="for-me-card" data-kind="task" onclick={() => cardDetail.open({ type: 'task', id: task.id }, orderedCards)}>
						<Badge>{t('forYou.kind.task')}</Badge>
						<span class="line-clamp-2 text-base leading-snug font-semibold">{task.title}</span>
						<span class="text-muted-foreground text-xs">{[projectName(task.projectID), t(`status.${task.status}`), task.planning?.dueAt ? formatWhen(task.planning.dueAt) : ''].filter(Boolean).join(' · ')}</span>
					</Card>
				{/each}
				{#if mine?.truncated}<p class="text-muted-foreground text-xs">{t('forYou.mineTruncated')}</p>{/if}
				{#if onchat}<ChatForYou onopen={onchat} />{/if}
			</div>
		{:else if needs.length > 0 || mineCount > 0 || extraShows || (onchat && chatCount > 0)}
			<div class="flex flex-col gap-3" data-testid="needs-you">
				<div class="flex min-h-9 flex-wrap items-center justify-between gap-2">
					<h3 class="label-mono flex items-baseline gap-2">
						{t('forYou.needsYou')}
						{#if segment === 'all' && needsTotal > needs.length}<span class="font-normal normal-case">{t('forYou.needsYouMore', { count: needsTotal - needs.length })}</span>{/if}
					</h3>
					{#if mine}
						<Segmented
							label={t('forYou.segment')}
							options={(['mine', 'all'] as const).map((id) => ({ value: id, label: t(`forYou.segment.${id}`) }))}
							value={segment}
							onchange={(id) => ((chosen = id), (settled = true))}
						/>
					{/if}
				</div>
				{#each confirmationCards as c (c.item.id)}
					<ConfirmationCard item={c.item} outcome={c.result} ondecided={onDecided} onopen={() => cardDetail.open(cardOfConfirmation(c.item), orderedCards)} />
				{/each}
				{#each bundleCards as b (b.id)}
					<DeletionBundleCard item={b.item} outcome={b.outcome} note={b.note} ondecided={onBundleDecided} onopen={() => cardDetail.open({ type: 'task', id: b.item.taskID }, orderedCards)} />
				{/each}
				{#each accessRequests as a (a.id)}
					<AccessRequestCard item={a} ondone={onAccessDone} />
				{/each}
				{#each assistantAsks as a (a.id)}
				<AssistantAskCard item={a} ondone={onAssistantAskDone} />
			{/each}
			{#each roleAsks as r (`${r.projectID}:${r.userID}`)}
					<RoleAskCard item={r} ondone={onRoleAskDone} />
				{/each}
				{#if segment === 'mine' && mine}
					<div class="flex flex-col gap-3" data-testid="for-me">
						{#if mineCount === 0 && confirmationCards.length === 0 && bundleCards.length === 0 && accessRequests.length === 0}
							<Card class="text-muted-foreground text-center text-sm">{t('forYou.mineEmpty')}</Card>
						{/if}
						{#each decisions as d (`${d.kind}:${d.item.id}`)}
							{#if d.kind === 'question'}
								{@const q = d.item}
								<SettleSlot keys={[settleKey.question(q.id)]}><div class="min-w-0" data-testid="for-me-card" data-kind="question">
									<QuestionAnswer alarm={q.alarm} createdAt={q.createdAt} id={q.id} prompt={q.prompt} options={q.options} blocking={q.blocking} askedBy={q.askedByLabel ?? q.askedByName} context={contextOf(q)} projectID={q.projectID} assigneeID={q.assigneeID} assigneeName={q.assigneeName} handoverLeaves onopen={() => cardDetail.open({ type: 'question', id: q.id }, orderedCards)} onanswered={changed} />
								</div></SettleSlot>
							{:else if d.kind === 'review'}
								{@const r = d.item}
								<SettleSlot keys={[settleKey.review(r.taskID)]}><div class="min-w-0" data-testid="for-me-card" data-kind="review">
									<ReviewDecision createdAt={r.createdAt} taskID={r.taskID} summary={r.summary} requestedBy={r.requestedByLabel} brainRecommended={r.brainRecommended} variants={r.variants} attachmentIDs={r.attachmentIDs} reviewID={r.id} projectID={r.projectID} reviewerID={r.reviewerID} assigneeName={r.assigneeName} hatched={hasSomethingToSee(r)} handoverLeaves context={contextOf(r)} onopen={() => cardDetail.open({ type: 'review', id: r.taskID }, orderedCards)} ondecided={changed} />
								</div></SettleSlot>
							{:else}
								<SettleSlot keys={needKeys(d.item)}>{@render needCard(d.item)}</SettleSlot>
							{/if}
						{/each}
						{#each mine.tasks as task (task.id)}
							<Card class="flex flex-col items-start gap-1 [overflow-wrap:anywhere]" data-testid="for-me-card" data-kind="task" onclick={() => cardDetail.open({ type: 'task', id: task.id }, orderedCards)}>
									<Badge>{t('forYou.kind.task')}</Badge>
									<span class="line-clamp-2 text-base leading-snug font-semibold">{task.title}</span>
									<span class="text-muted-foreground text-xs">{[projectName(task.projectID), t(`status.${task.status}`), task.planning?.dueAt ? formatWhen(task.planning.dueAt) : ''].filter(Boolean).join(' · ')}</span>
						</Card>
						{/each}
						{#if mine.truncated}<p class="text-muted-foreground text-xs">{t('forYou.mineTruncated')}</p>{/if}
					</div>
				{/if}
				{#each segment === 'all' ? needs : [] as item (item.id)}
					<SettleSlot keys={needKeys(item)}>{@render needCard(item)}</SettleSlot>
				{/each}
				<!-- Inside "Braucht dich" (concept 10.10), not above it. -->
				{#if onchat}<ChatForYou onopen={onchat} />{/if}
			</div>
		{/if}
		<!-- Further views below "Braucht dich", above the feed (B5). -->
		{#if onview}<ForYouMore {onview} />{/if}

		{#if posts.length > 0}
			<div class="flex flex-col gap-3" data-testid="posts">
				<h3 class="label-mono">{t('forYou.posts')}</h3>
				{#each posts as post (post.id)}
					<!-- A new post (for example the one an answer creates) slides in instead of pushing the feed down at once (card E6895483). -->
					<div in:slide={{ duration: motionMs(200) }}>
						<Card role="article" class="flex flex-col gap-2" data-testid="post-card" data-kind={post.kind}>
							<Button variant="ghost" class="-m-1.5 h-auto w-[calc(100%+0.75rem)] min-w-0 flex-col items-start justify-start gap-1 p-1.5 text-left font-normal whitespace-normal [overflow-wrap:anywhere]" aria-labelledby="post-t-{post.id}" aria-describedby="post-d-{post.id}" onclick={() => cardDetail.open(cardOfPost(post), orderedCards, cardTabOfPost(post))}>
								<span id="post-t-{post.id}" class="text-sm font-semibold">{actor(post)} {t(postTitleKey(post) as MessageKey)}</span>
								{#if post.event === 'build.status_changed' && buildStatusOf(post.status)}
									<span class="inline-flex flex-wrap items-center gap-1 text-sm" data-testid="post-build-status">{t(...buildEventHead(post.text))} <BuildStatusBadge status={post.status} /></span>
								{:else if post.text}<span class="line-clamp-3 text-sm" data-testid="post-text">{previewText(post.text)}</span>{/if}
								{#if post.detail}<span class="text-muted-foreground line-clamp-2 text-sm">→ {previewText(post.detail)}</span>{/if}
								<span id="post-d-{post.id}" class="text-muted-foreground text-xs">{[post.projectName, post.taskTitle].filter(Boolean).join(' · ')}{#if post.createdAt}{' · '}<Timestamp value={post.createdAt} />{/if}</span>
							</Button>
							{#if post.percent != null}
								<div class="flex items-center gap-3">
									<Ticks percent={post.percent} count={20} aria-label={post.taskTitle ?? post.projectName} />
									<span class="text-muted-foreground text-xs" data-tabular>{post.percent} %</span>
								</div>
							{/if}
							{#if post.images.length > 0}
								<div class="flex gap-2 overflow-x-auto">
									{#each post.images as image (image.attachmentID)}
										<Button variant="ghost" class="h-auto shrink-0 surface-well overflow-hidden rounded-xl p-1" aria-label="{t('forYou.image')}: {image.label ?? image.filename}" onclick={() => { zoom = image; zoomOpen = true; }}>
											<img src={image.previewURL} alt={image.label ?? image.filename} loading="lazy" class="h-48 w-64 max-w-[70vw] rounded-lg object-cover" />
										</Button>
									{/each}
								</div>
							{/if}
						</Card>
					</div>
				{/each}
				<div bind:this={sentinel} aria-hidden="true"></div>
				{#if next}<Button variant="outline" class="self-center" onclick={() => attempt(more)} disabled={loading}>{t('forYou.loadMore')}</Button>{/if}
			</div>
		{/if}
	{/if}
</section>

<Dialog bind:open={zoomOpen} title={zoom?.label ?? zoom?.filename ?? ''} class="max-w-4xl" testid="image-dialog">
	{#if zoom}<img src={zoom.previewURL} alt={zoom.label ?? zoom.filename} class="mx-auto max-h-[75vh] w-auto max-w-full" />{/if}
</Dialog>
