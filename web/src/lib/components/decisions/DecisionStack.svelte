<script lang="ts">
	import { onDestroy, onMount, tick, untrack, type Snippet } from 'svelte';
	import { api, ApiError } from '#lib/api.js';
	import { cardDetail } from '#lib/cardDetail.svelte.js';
	import { cardOfNeed, cardTabOfNeed, type CardRef } from '#lib/cardRef.js';
	import { DecisionHolds, HOLD_MS, keyAction, orderStack, yesNo, type DecisionItem, type DecisionStackPage, type StackRef } from '#lib/decisionStack.js';
	import { describeError } from '#lib/errors.js';
	import { t } from '#lib/i18n/index.js';
	import { instant, isUnanswered } from '#lib/instant.svelte.js';
	import { startLiveRefresh, sameList } from '#lib/liveRefresh.js';
	import { attempt, notice, refusedAnswer } from '#lib/notice.svelte.js';
	import { settle, settleKey } from '#lib/settle.svelte.js';
	import { rememberView, seenView, viewStamp } from '#lib/viewCache.js';
	import { workspace } from '#lib/workspace.svelte.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import { Card } from '#lib/components/ui/card/index.js';
	import { DotGlyph } from '#lib/components/ui/dot-glyph/index.js';
	import { previewText } from '#lib/previewText.js';
	import { EmptyState } from '#lib/components/ui/empty-state/index.js';
	import { SwipeDeck } from '#lib/components/ui/swipe-deck/index.js';
	import { Toast } from '#lib/components/ui/toast/index.js';
	import type { ViewedFile } from '#lib/attachments.js';
	import LoadFailed from '../app/LoadFailed.svelte';
	import FileViewer from '../files/FileViewer.svelte';
	import DecisionCard, { type ReplyMode } from './DecisionCard.svelte';
	import Undo2 from '@lucide/svelte/icons/undo-2';

	/**
	 * The decision stack (card 8D7100AF): one card at a time, newest on top. "Für dich" shows it for everything, the
	 * overview of a project for that project. `extras` are requests with controls of their own (deletion, connection,
	 * access): they take their place in the same pile and are only ever decided by tapping their own buttons.
	 */
	interface Props {
		projectID?: string;
		extras?: StackRef[];
		extra?: Snippet<[string]>;
		/** Something was decided or handed over: counters and the rest of the page reload. */
		onchanged?: () => void | Promise<unknown>;
		/** Once loaded: how many wait, and whether the stack has anything to show (also a step to take back). */
		oncount?: (waiting: number, shows: boolean) => void;
		/** Say that nothing waits; off where the page has its own word for an empty state. */
		showEmpty?: boolean;
		/** Every answer of the server, for the requests it sends along for a project. */
		onpage?: (page: DecisionStackPage) => void;
	}
	let { projectID, extras = [], extra, onchanged, oncount, showEmpty = true, onpage }: Props = $props();

	const cacheKey = untrack(() => `stack:${projectID ?? 'all'}`);
	const seen = seenView<DecisionStackPage>(cacheKey);
	let items = $state<DecisionItem[]>(seen?.items ?? []);
	let total = $state(seen?.total ?? 0);
	let loaded = $state(!!seen);
	let failed = $state(false);

	/** All of this lives in the running view only: "Später" and "Rückgängig" tell the server nothing. */
	let later = $state<string[]>([]);
	let front = $state<string | null>(null);
	let held = $state<string[]>([]);
	/** Outcomes the person has read and moved past. */
	let dismissed = $state<string[]>([]);
	type Step = { kind: 'later' | 'held' | 'sent'; id: string; item?: DecisionItem };
	let history = $state<Step[]>([]);
	/** The card in front once the person works on it: a newer one must not slide under a finger or a half written answer. */
	let pinned = $state<string | null>(null);
	let drafts = $state<Record<string, string>>({});
	let modes = $state<Record<string, ReplyMode | null>>({});
	/** What was decided in this view, newest last ("Gerade entschieden"). */
	type Recent = { id: string; title: string; project: string; answer: string };
	let recent = $state<Recent[]>([]);
	let toast = $state<{ text: string; key: number; undo: boolean } | null>(null);
	let sending = $state(false);
	let announce = $state('');
	let root = $state<HTMLElement>();
	/** The picture on the card opens in the one viewer for attachments, with the other pictures of the entry beside it. */
	let pictures = $state<ViewedFile[]>([]);
	let viewing = $state<ViewedFile | null>(null);
	const holds = new DecisionHolds();
	/** Decisions on their way to the server: "Rückgängig" must not claim to have caught one of them. */
	const inFlight = new Map<string, Promise<void>>();

	/**
	 * The second click of a double click must not reach what moved under the pointer when the decided card left: it
	 * could decide the next card as well.
	 */
	let decidedAt = 0;
	onMount(() => {
		const guard = (e: MouseEvent) => {
			if (e.detail < 2 || Date.now() - decidedAt > 600) return;
			e.preventDefault();
			e.stopPropagation();
		};
		window.addEventListener('click', guard, true);
		return () => window.removeEventListener('click', guard, true);
	});

	if (seen) untrack(() => onpage?.(seen));
	async function load() {
		const stamp = viewStamp();
		const page = await api.decisionStack(projectID);
		rememberView(cacheKey, page, stamp);
		if (!sameList(items, page.items)) items = page.items;
		total = page.total;
		loaded = true;
		onpage?.(page);
	}
	async function firstLoad() {
		failed = false;
		failed = !(await attempt(load));
		if (failed && !loaded) notice.clear();
	}
	onMount(() => void firstLoad());
	onMount(() => startLiveRefresh(() => load()));
	/** Read again in the background after a change (card AC2D6402): no key waits for it. */
	const reload = () => Promise.all([load(), onchanged?.(), workspace.refreshLive()]);
	const refresh = () => instant.refresh([reload]);

	/** What the server holds, with the decisions on their way laid over it. */
	const shown = $derived(instant.show(cacheKey, items));
	const byID = $derived(new Map(shown.map((i) => [i.id, i])));
	/** The key every view shares for one question, review or waiting plan: answered anywhere, gone everywhere. */
	const keyOf = (i: DecisionItem) => (i.kind === 'question' ? settleKey.question(i.questionID!) : i.kind === 'review' ? settleKey.review(i.taskID) : settleKey.need(i.id));
	const waitingItems = $derived(shown.filter((i) => !settle.gone([keyOf(i)])));
	const open = $derived<StackRef[]>([...waitingItems, ...extras].filter((e) => !held.includes(e.id) && !dismissed.includes(e.id)));
	const order = $derived(orderStack(open, later, front));
	const current = $derived(pinned && order.includes(pinned) ? pinned : (order[0] ?? null));
	const newer = $derived(current ? order.indexOf(current) : 0);
	const item = $derived(current ? byID.get(current) : undefined);
	const settled = $derived(extras.filter((e) => e.done).map((e) => e.id));
	/** Entries the server holds beyond the ones it sent. */
	const beyond = $derived(Math.max(0, total - items.length));
	const count = $derived(order.filter((id) => !settled.includes(id)).length + beyond);
	$effect(() => {
		if (!loaded) return;
		const n = count;
		const shows = order.length > 0 || history.length > 0 || recent.length > 0;
		untrack(() => oncount?.(n, shows));
	});
	$effect(() => {
		const i = item;
		const n = count;
		if (i) announce = t('stack.announce', { count: n, title: i.title.slice(0, 200) });
	});

	/** Typed text the server refused waits with the component, also across a reload, until it is sent or emptied. */
	type Typed = 'answer' | 'changes';
	const unsentKey = (id: string, mode: Typed) => `stack:${mode}:${id}`;
	const forgetTyped = (id: string) => (['answer', 'changes'] as const).forEach((mode) => instant.unsent(unsentKey(id, mode)).forEach((u) => instant.take(unsentKey(id, mode), u.text)));
	$effect(() => {
		const i = item;
		if (!i) return;
		for (const mode of ['answer', 'changes'] as const) {
			const kept = instant.unsent(unsentKey(i.id, mode)).at(-1);
			if (kept) untrack(() => drafts[i.id] === undefined && ((drafts[i.id] = kept.text), (modes[i.id] = mode)));
		}
	});
	function setDraft(id: string, value: string) {
		drafts[id] = value;
		if (!value) forgetTyped(id);
	}

	/** After an action the next card comes up, with the focus if it was in the stack. */
	async function next(hadFocus: boolean) {
		pinned = null;
		if (!hadFocus) return;
		await tick();
		root?.querySelector<HTMLElement>('[data-testid="decision-title"], [data-testid="stack-extra"]')?.focus({ preventScroll: true });
	}
	const focused = () => !!root && root.contains(document.activeElement);

	function say(text: string, undo: boolean) {
		toast = { text, undo, key: Date.now() };
	}

	function postpone() {
		if (!current) return;
		const id = current;
		const hadFocus = focused();
		later = [...later.filter((x) => x !== id), id];
		if (front === id) front = null;
		history = [...history, { kind: 'later', id }];
		say(t('stack.postponed'), true);
		void next(hadFocus);
	}

	/** A decision waits `HOLD_MS` before it reaches the server; until then "Rückgängig" just drops it. */
	function decide(target: DecisionItem, label: string, send: () => Promise<unknown>, typed?: Typed) {
		const id = target.id;
		const hadFocus = focused();
		decidedAt = Date.now();
		held = [...held, id];
		if (front === id) front = null;
		history = [...history.filter((s) => s.id !== id), { kind: 'held', id, item: target }];
		say(t('stack.held', { action: label }), true);
		recent = [...recent.filter((r) => r.id !== id), { id, title: target.taskTitle, project: target.projectName, answer: label }];
		const text = typed ? (drafts[id] ?? '').trim() : '';
		const deliver = async () => {
			const key = keyOf(target);
			// `instant` sends it (card AC2D6402); `settle` tells the other views and the counters. Both start at once, also
			// while the page is closing.
			const ok = await settle.run(
				key,
				label,
				() =>
					instant.run<DecisionItem[], unknown>(cacheKey, {
						what: target.title,
						queue: key,
						patch: (list) => list.filter((x) => x.id !== id),
						send,
						adopt: () => {
							items = items.filter((x) => x.id !== id);
							total = Math.max(0, total - 1);
						},
						refresh: [reload],
						text: typed ? { key: unsentKey(id, typed), value: text } : undefined,
						// A refused answer is named with its question (card 2ECC9F8C); a lost one the component calls unclear.
						onrefused:
							target.kind === 'question'
								? (e) => {
										if (isUnanswered(e)) return false;
										notice.text = refusedAnswer(target.title, label, describeError(e));
										notice.conflict = e instanceof ApiError && e.isConflict;
									}
								: undefined
					}),
				undefined,
				target.projectID
			);
			if (ok) {
				forgetTyped(id);
				delete drafts[id];
				delete modes[id];
				// Only the decision about a review can be taken back afterwards (ADR 0027).
				history = history.flatMap((s) => (s.id !== id ? [s] : target.kind === 'review' ? [{ ...s, kind: 'sent' as const }] : []));
			} else {
				recent = recent.filter((r) => r.id !== id);
				history = history.filter((s) => s.id !== id);
				front = id;
				pinned = null;
			}
			held = held.filter((x) => x !== id);
			settle.release(key);
		};
		holds.hold(id, () => {
			const sent = deliver().finally(() => inFlight.delete(id));
			inFlight.set(id, sent);
		}, HOLD_MS);
		void next(hadFocus);
	}

	async function undo() {
		const last = history.at(-1);
		const sent = last?.kind === 'held' ? inFlight.get(last.id) : undefined;
		if (sent) {
			await sent;
			// A sent answer cannot be taken back; a review stays on top of the history and is undone on the server.
			if (history.at(-1)?.id !== last!.id) return;
		}
		const step = history.at(-1);
		if (!step) return;
		history = history.slice(0, -1);
		const id = step.id;
		if (step.kind !== 'later') recent = recent.filter((r) => r.id !== id);
		if (step.kind === 'later') later = later.filter((x) => x !== id);
		else if (step.kind === 'held') {
			holds.undo(id);
			held = held.filter((x) => x !== id);
		} else if (step.item) {
			const taskID = step.item.taskID;
			if (!(await attempt(() => api.undoReviewDecision(taskID)))) return;
			settle.forget(settleKey.review(taskID));
			refresh();
		}
		front = id;
		pinned = null;
		say(t('stack.undone'), false);
	}

	const answer = (i: DecisionItem, value: string, own = false) =>
		decide(i, value, () => api.answerQuestion(i.questionID!, value, own && i.options.length > 0), own ? 'answer' : undefined);
	function yes() {
		if (!item) return;
		const pair = yesNo(item);
		if (item.kind === 'review' && !(item.variants?.length) && !drafts[item.id]?.trim()) {
			const taskID = item.taskID;
			decide(item, t('cc.review.accept'), () => api.decideReview(taskID, 'accept'));
		} else if (pair && item.kind === 'question') answer(item, pair.yes);
	}
	function no() {
		if (!item) return;
		const pair = yesNo(item);
		if (!pair) return;
		if (item.kind === 'question') answer(item, pair.no);
		else void openField(item, 'changes');
	}
	async function openField(i: DecisionItem, mode: ReplyMode | null) {
		modes[i.id] = mode;
		pinned = i.id;
		if (!mode) return;
		await tick();
		root?.querySelector<HTMLElement>('[data-testid="decision-field"]')?.focus();
	}
	function variant(id: string) {
		if (!item || drafts[item.id]?.trim()) return;
		const taskID = item.taskID;
		const label = item.variants?.find((v) => v.id === id)?.label ?? id;
		decide(item, label, () => api.decideReview(taskID, 'accept', undefined, id));
	}
	function approve() {
		if (!item || item.kind !== 'plan' || drafts[item.id]?.trim()) return;
		const { taskID, planVersion } = item;
		decide(item, t('stack.approvePlan'), () => api.decidePlan(taskID, { decision: 'approve', version: planVersion! }));
	}
	/** "Antworten": an own answer to a question, a comment or a change request on the card of this very entry. */
	async function write() {
		const i = item;
		if (!i || sending) return;
		const text = (drafts[i.id] ?? '').trim();
		const mode = modes[i.id] ?? (i.kind === 'question' ? 'answer' : null);
		if (!text || !mode) return;
		if (mode === 'answer') answer(i, text, true);
		else if (mode === 'changes') {
			const { taskID, planVersion } = i;
			decide(i, t('cc.review.changes'), () =>
				i.kind === 'plan' ? api.decidePlan(taskID, { decision: 'request_changes', version: planVersion!, comment: text }) : api.decideReview(taskID, 'request_changes', text), 'changes');
		} else {
			sending = true;
			const ok = await attempt(() => api.createComment(i.taskID, text, i.reviewID ? { reviewID: i.reviewID } : undefined));
			sending = false;
			if (!ok) return;
			drafts[i.id] = '';
			modes[i.id] = null;
			say(t('stack.commented'), false);
		}
	}

	function swipe(action: 'yes' | 'no' | 'later') {
		if (action === 'later') postpone();
		else if (action === 'yes') yes();
		else no();
	}

	const cards = $derived<CardRef[]>(
		order.flatMap((id) => {
			const i = byID.get(id);
			return i ? [ref(i)] : [];
		})
	);
	const ref = (i: DecisionItem): CardRef => cardOfNeed(i);

	function onkeydown(e: KeyboardEvent) {
		if (e.defaultPrevented || e.repeat || cardDetail.ref || document.querySelector('[role="dialog"]')) return;
		const target = e.target as HTMLElement | null;
		// In a text field every key, Cmd+Z included, belongs to the text.
		if (target?.closest('input, textarea, select, [contenteditable="true"]')) return;
		const inside = !!target && !!root?.contains(target);
		const action = keyAction(e, inside);
		if (!action) return;
		if (action === 'undo') {
			if (!history.length) return;
			e.preventDefault();
			void undo();
			return;
		}
		if (!inside && target !== document.body) return;
		if (action === 'later') {
			if (!current) return;
			e.preventDefault();
			postpone();
			return;
		}
		// Upload, deletion and cost take a deliberate tap: no key decides them.
		if (!item || (item.tapOnly && action !== 'reply')) return;
		e.preventDefault();
		if (action === 'yes') yes();
		else if (action === 'no') no();
		else if (action === 'reply') void openField(item, item.kind === 'question' ? 'answer' : 'comment');
		else if (item.variants?.length) {
			const v = item.variants[action.choose];
			if (v) variant(v.id);
		} else if (item.options[action.choose]) answer(item, item.options[action.choose]);
	}
	onMount(() => {
		const leave = () => holds.flush();
		window.addEventListener('pagehide', leave);
		return () => window.removeEventListener('pagehide', leave);
	});
	// Leaving the view sends what still waits.
	onDestroy(() => holds.flush());

	const countText = $derived(count === 1 ? t('stack.count.one') : t('stack.count.many', { count, minutes: Math.ceil(count * 0.4) }));
	const extraByID = $derived(new Map(extras.map((e) => [e.id, e])));
	/** "Danach": the entries behind the card in front, in their order. */
	const upNext = $derived(
		order
			.filter((id) => id !== current && !settled.includes(id))
			.map((id) => {
				const i = byID.get(id);
				const e = extraByID.get(id);
				return { id, title: i?.taskTitle ?? e?.label ?? '', project: i?.projectName ?? e?.project ?? '' };
			})
	);
	/** Names exactly the keys that act on the card in front. */
	const keyHint = $derived.by(() => {
		const keys: string[] = [];
		if (item && !item.tapOnly) {
			const pair = yesNo(item);
			const choices = item.variants?.length || (pair ? 0 : item.options.length);
			if (pair) keys.push(`J ${labels.yes}`, `N ${labels.no}`);
			else if (choices) keys.push(`${choices > 1 ? `1–${Math.min(9, choices)}` : '1'} ${t('stack.keys.choose')}`);
		}
		keys.push(`S ${t('stack.later')}`);
		if (item) keys.push(`A ${t('stack.reply')}`);
		if (history.length) keys.push(`Z ${t('stack.undo')}`);
		return t('stack.keys', { keys: keys.join(' · ') });
	});
	const labels = $derived.by(() => {
		if (!item) return { later: t('stack.later') };
		const pair = yesNo(item);
		return {
			yes: pair ? (item.kind === 'review' ? t('cc.review.accept') : pair.yes) : undefined,
			no: pair ? (item.kind === 'review' ? t('stack.key.changes') : pair.no) : undefined,
			later: t('stack.later')
		};
	});
</script>

<svelte:window {onkeydown} />

{#if failed && !loaded}
	<LoadFailed text={t('common.loadFailed')} onretry={firstLoad} testid="stack-failed" />
{:else if !loaded}
	<div class="skeleton-wait" role="status" aria-busy="true" aria-label={t('common.loading')} data-testid="stack-loading"><Card loading aria-hidden="true" /></div>
{:else if current || history.length || recent.length || showEmpty}
	<!-- svelte-ignore a11y_no_static_element_interactions -->
	<section bind:this={root} class="@container min-w-0" aria-label={t('stack.label')} data-testid="decision-stack" onpointerdown={() => (pinned = current)} onfocusin={() => (pinned = current)}>
		<div class={['grid min-w-0 items-start gap-5', (upNext.length || recent.length) && '@[38rem]:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]']}>
			<div class="flex min-w-0 flex-col gap-2">
				{#if current}
					<div class="flex min-h-6 flex-wrap items-center justify-between gap-2">
						<p class="text-muted-foreground text-[0.8125rem]" data-testid="stack-count">{countText}</p>
						{#if newer > 0}<Button variant="outline" size="sm" data-testid="stack-newer" onclick={() => ((pinned = null), (front = null))}>{t('stack.newer', { count: newer })}</Button>{/if}
					</div>
					{#key current}
						{#if item}
							<DecisionCard
								{item}
								bind:draft={() => drafts[item.id] ?? '', (v) => setDraft(item.id, v)}
								mode={modes[item.id] ?? null}
								{sending}
								behind={Math.min(2, order.length - 1)}
								{labels}
								onswipe={swipe}
								canUndo={history.length > 0}
								onundo={undo}
								onmode={(m) => void openField(item, m)}
								onyes={yes}
								onno={no}
								onoption={(o) => answer(item, o)}
								onvariant={variant}
								onapprove={approve}
								onsend={write}
								onlater={postpone}
								onopen={() => cardDetail.open(ref(item), cards, cardTabOfNeed(item))}
								onzoom={(images) => ((pictures = images.map((i) => ({ id: i.attachmentID, filename: i.filename, mediaType: i.mediaType }))), (viewing = pictures[0]))}
								onchanged={refresh}
							/>
						{:else}
							<div class="flex min-w-0 flex-col gap-2" tabindex="-1" data-testid="stack-extra">
								<SwipeDeck behind={Math.min(2, order.length - 1)} labels={{ later: t('stack.later') }} onswipe={swipe}>
									<div>{@render extra?.(current)}</div>
								</SwipeDeck>
								<div class="grid grid-cols-2 gap-2">
									<Button variant="outline" size="lg" class="min-h-13.5" data-testid="stack-undo" disabled={!history.length} aria-keyshortcuts="Z Meta+Z Control+Z" onclick={undo}>{t('stack.undo')}</Button>
									{#if settled.includes(current)}
										<Button variant="outline" size="lg" class="min-h-13.5" data-testid="decision-done" onclick={() => ((dismissed = [...dismissed, current]), (pinned = null))}>{t('stack.next')}</Button>
									{:else}
										<Button variant="outline" size="lg" class="min-h-13.5" data-testid="decision-later" aria-keyshortcuts="S" onclick={postpone}>{t('stack.later')}</Button>
									{/if}
								</div>
							</div>
						{/if}
					{/key}
					<p class="text-muted-foreground text-center text-xs max-sm:hidden" data-testid="stack-keys">{keyHint}</p>
				{:else}
					{#if recent.length}
						<div class="surface-screen flex flex-col items-center gap-2 rounded-[1.625rem] px-5 py-11 text-center" data-testid="stack-done">
							<span class="text-(--ok-screen)"><DotGlyph name="check" class="size-28" /></span>
							<h3 class="text-2xl">{t('stack.done.title')}</h3>
							<p class="text-(--screen-ink-2)">{t('stack.done.text')}</p>
						</div>
					{:else}
						<EmptyState title={t('stack.empty')} />
					{/if}
					{#if history.length}<Button variant="outline" size="lg" class="min-h-13.5" data-testid="stack-undo" aria-keyshortcuts="Z Meta+Z Control+Z" onclick={undo}><Undo2 aria-hidden="true" />{t('stack.undo')}</Button>{/if}
				{/if}
			</div>
			{#if upNext.length || recent.length}
				<div class="flex min-w-0 flex-col gap-5">
					{#if upNext.length}
						<div class="flex flex-col gap-2" data-testid="stack-up-next">
							<h3 class="px-1 text-base font-medium">{t('stack.upNext')}</h3>
							<Card class="py-1">
								<ul class="divide-y">
									{#each upNext.slice(0, 5) as row (row.id)}
										<li class="py-2.5 leading-snug [overflow-wrap:anywhere]" data-testid="stack-up-next-row">
											<span class="block font-medium">{row.title}</span>
											<span class="text-muted-foreground block text-[0.8125rem]">{row.project}</span>
										</li>
									{/each}
								</ul>
								{#if upNext.length > 5}<p class="text-muted-foreground border-t py-2 text-[0.8125rem]">{t('stack.upNextMore', { count: upNext.length - 5 })}</p>{/if}
							</Card>
						</div>
					{/if}
					{#if recent.length}
						<div class="flex flex-col gap-2" data-testid="stack-recent">
							<h3 class="px-1 text-base font-medium">{t('stack.recent')}</h3>
							<Card class="py-1">
								<ul class="divide-y">
									{#each recent.slice(-5).reverse() as row (row.id)}
										<li class="grid grid-cols-[minmax(0,1fr)_auto] gap-3 py-2.5 leading-snug [overflow-wrap:anywhere]" data-testid="stack-recent-row">
											<span><span class="block font-medium">{row.title}</span><span class="text-muted-foreground block text-[0.8125rem]">{row.project}</span></span>
											<span class="max-w-32 text-right">{previewText(row.answer)}</span>
										</li>
									{/each}
								</ul>
							</Card>
						</div>
					{/if}
				</div>
			{/if}
		</div>
		<p class="sr-only" aria-live="polite">{announce}</p>
	</section>
{/if}

{#if toast}
	{@const shown = toast}
	<!-- On the phone at the top: at the bottom it would lie on the keys of the card. -->
	<div class="pointer-events-none fixed inset-x-0 top-[calc(0.5rem+env(safe-area-inset-top))] z-40 flex justify-center px-4 menu:top-auto menu:bottom-4">
		{#key shown.key}
			<Toast class="pointer-events-auto" duration={shown.undo ? HOLD_MS : 2500} onclose={() => (toast = null)} data-testid="stack-toast">{shown.text}</Toast>
		{/key}
	</div>
{/if}

<FileViewer bind:file={viewing} siblings={pictures} />
