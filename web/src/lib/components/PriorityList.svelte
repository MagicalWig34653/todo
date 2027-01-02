<script lang="ts">
	import { onMount, tick } from 'svelte';
	import { api, ApiError, type PriorityChange, type PriorityGroup, type Project } from '#lib/api.js';
	import { applyMove, dropPlace, listGroups, placeOf, PRIORITY_GROUPS, stepPlace, type Place } from '#lib/priorityList.js';
	import { workspace } from '#lib/workspace.svelte.js';
	import { ui } from '#lib/ui.svelte.js';
	import { chatTime } from '#lib/chat.js';
	import { describeError } from '#lib/errors.js';
	import { t } from '#lib/i18n/index.js';
	import { isUnanswered } from '#lib/instant.svelte.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import { Card } from '#lib/components/ui/card/index.js';
	import { Message } from '#lib/components/ui/message/index.js';
	import { Toast } from '#lib/components/ui/toast/index.js';
	import ChevronDown from '@lucide/svelte/icons/chevron-down';
	import ChevronRight from '@lucide/svelte/icons/chevron-right';
	import ChevronUp from '@lucide/svelte/icons/chevron-up';
	import GripVertical from '@lucide/svelte/icons/grip-vertical';

	/**
	 * The priority list (docs/konzepte/projekt-prioliste.md): all projects under each other in four groups, moved by the grip
	 * or the arrows. A move shows at once, is saved in order and can be taken back.
	 */
	let { onproject }: { onproject: (id: string) => void } = $props();

	const TOAST_MS = 8000;
	const groups = $derived(listGroups(workspace.projects));
	const parentName = (p: Project) => (p.parentID ? workspace.projects.find((x) => x.id === p.parentID)?.name : undefined);

	let online = $state(navigator.onLine);
	let toast = $state<{ text: string; id: string; back: Place } | null>(null);
	let problem = $state<{ kind: 'conflict' } | { kind: 'refused'; text: string } | { kind: 'unconfirmed'; id: string; place: Place } | null>(null);
	let history = $state<PriorityChange[]>([]);
	let historyOpen = $state(false);
	let root = $state<HTMLElement>();

	async function loadHistory() {
		try {
			history = (await api.listPriorityChanges()).items;
		} catch {
			/* the list stands without its history */
		}
	}
	onMount(() => void loadHistory());

	/** A refused or unanswered move springs back (`instant`); the list itself says what happened. */
	function save(id: string, place: Place) {
		void workspace
			.placeProject(id, place.group, place.after, (failure) => {
				toast = null;
				if (failure instanceof ApiError && failure.isUnauthorized) return false;
				if (failure instanceof ApiError && failure.reason === 'priority_conflict') problem = { kind: 'conflict' };
				else if (isUnanswered(failure)) problem = { kind: 'unconfirmed', id, place };
				else problem = { kind: 'refused', text: describeError(failure) };
			})
			.then((saved) => {
				if (saved) void loadHistory();
			});
	}

	/** Moves at once; `announce` offers the way back. */
	function move(id: string, place: Place, announce = true) {
		const back = placeOf(groups, id);
		const project = workspace.projects.find((p) => p.id === id);
		if (!back || !project || !online) return;
		problem = null;
		const rank = applyMove(workspace.projects, id, place.group, place.after).find((p) => p.id === id)?.priorityRank ?? 0;
		toast = announce
			? {
					id,
					back,
					text:
						back.group === place.group
							? t('priority.moved', { name: project.name, rank })
							: t('priority.movedGroup', { name: project.name, group: t(`priority.group.${place.group}`), rank })
				}
			: null;
		save(id, place);
	}

	async function step(id: string, direction: -1 | 1) {
		const place = stepPlace(groups, id, direction);
		if (!place) return;
		move(id, place);
		// In another group the row is a new element: the focus stays with the project.
		await tick();
		const key = (d: number) => root?.querySelector<HTMLButtonElement>(`[data-row="${id}"] [data-step="${d}"]`);
		const same = key(direction);
		(same && !same.disabled ? same : key(-direction))?.focus();
	}

	interface Drag {
		id: string;
		pointer: number;
		y: number;
		offset: number;
		left: number;
		width: number;
		target: { group: PriorityGroup; index: number };
	}
	let drag = $state<Drag | null>(null);
	let frame = 0;
	let scroller: Element | null = null;

	/** The group under the pointer and the row it would stand before, counted without the dragged one. */
	function targetAt(y: number, id: string): Drag['target'] {
		const sections = [...root!.querySelectorAll<HTMLElement>('[data-group]')];
		const section = sections.findLast((s) => s.getBoundingClientRect().top <= y) ?? sections[0];
		const rows = [...section.querySelectorAll<HTMLElement>('[data-row]')].filter((r) => r.dataset.row !== id);
		const index = rows.filter((r) => {
			const box = r.getBoundingClientRect();
			return box.top + box.height / 2 < y;
		}).length;
		return { group: section.dataset.group as PriorityGroup, index };
	}

	function scrollParent(node: Element): Element {
		for (let el = node.parentElement; el; el = el.parentElement) {
			if (/auto|scroll/.test(getComputedStyle(el).overflowY) && el.scrollHeight > el.clientHeight) return el;
		}
		return document.scrollingElement!;
	}

	// Near the top or bottom edge the list rolls along, so one drag reaches any place.
	function roll() {
		if (!drag || !scroller) return;
		const box = scroller === document.scrollingElement ? { top: 0, bottom: window.innerHeight } : scroller.getBoundingClientRect();
		const up = box.top + 72 - drag.y;
		const down = drag.y - (Math.min(box.bottom, window.innerHeight) - (ui.wide ? 72 : 150));
		const speed = up > 0 ? -Math.min(up, 72) / 5 : down > 0 ? Math.min(down, 72) / 5 : 0;
		if (speed) {
			scroller.scrollBy(0, speed);
			drag.target = targetAt(drag.y, drag.id);
		}
		frame = requestAnimationFrame(roll);
	}

	function lift(e: PointerEvent, id: string) {
		if (e.button !== 0 || !online || drag) return;
		const row = (e.currentTarget as HTMLElement).closest<HTMLElement>('[data-row]')!;
		const box = row.getBoundingClientRect();
		e.preventDefault();
		scroller = scrollParent(root!);
		drag = { id, pointer: e.pointerId, y: e.clientY, offset: e.clientY - box.top, left: box.left, width: box.width, target: targetAt(e.clientY, id) };
		frame = requestAnimationFrame(roll);
	}

	function end() {
		cancelAnimationFrame(frame);
		drag = null;
	}
	function pointermove(e: PointerEvent) {
		if (!drag || e.pointerId !== drag.pointer) return;
		drag.y = e.clientY;
		drag.target = targetAt(e.clientY, drag.id);
	}
	function pointerup(e: PointerEvent) {
		if (!drag || e.pointerId !== drag.pointer) return;
		const { id, target } = drag;
		end();
		const place = dropPlace(groups, id, target.group, target.index);
		if (place) move(id, place);
	}
	onMount(() => () => cancelAnimationFrame(frame));

	/** Position of the drop line in a group: before which row, or behind the last one. */
	const lineAt = (group: PriorityGroup) => {
		if (!drag || drag.target.group !== group) return null;
		const rows = groups[group].filter((p) => p.id !== drag!.id);
		return rows[drag.target.index]?.id ?? 'end';
	};
	const dragged = $derived(drag ? workspace.projects.find((p) => p.id === drag!.id) : undefined);

	const who = (c: PriorityChange) => (c.actorType === 'person' ? t('priority.you') : (c.actorName ?? ''));
	const when = (c: PriorityChange) => chatTime(c.createdAt).replace(/^Heute/, 'heute').replace(/^Gestern/, 'gestern');
	/** Keys of a row: 44 px where a finger presses them, 32 px for the mouse. */
	const key = $derived(ui.wide ? 'icon-sm' : 'icon-lg');
	const touch = '[@media(pointer:coarse)]:size-11';
</script>

<svelte:window
	ononline={() => (online = true)}
	onoffline={() => {
		online = false;
		// "Moved elsewhere, try again" is no advice while nothing can be moved.
		if (problem?.kind === 'conflict') problem = null;
	}}
	onpointermove={pointermove}
	onpointerup={pointerup}
	onpointercancel={end}
	onkeydown={(e) => {
		if (drag && e.key === 'Escape') end();
	}}
/>

{#snippet face(p: Project)}
	<span class="text-muted-foreground w-5 shrink-0 text-right text-sm tabular-nums" data-testid="priority-rank">{p.priorityRank}</span>
	<span class="w-3.5 shrink-0 text-center font-semibold" style:color={workspace.colorOf(p.id)} aria-hidden="true">#</span>
{/snippet}

<div class="flex flex-col gap-3" bind:this={root} data-testid="priority-list">
	{#if !online}
		<Message data-testid="priority-offline">{t('priority.offline')}</Message>
	{/if}
	{#if problem?.kind === 'conflict'}
		<Message data-testid="priority-conflict">{t('priority.conflict')}</Message>
	{:else if problem?.kind === 'refused'}
		<Message tone="error" title={t('priority.refused')}>{problem.text}</Message>
	{:else if problem?.kind === 'unconfirmed'}
		{@const again = problem}
		<Message tone="error" title={t('priority.unconfirmed')} data-testid="priority-unconfirmed">
			{t('priority.unconfirmedText')}
			{#snippet action()}<Button variant="outline" size="sm" disabled={!online} onclick={() => move(again.id, again.place)}>{t('priority.retry')}</Button>{/snippet}
		</Message>
	{/if}

	{#each PRIORITY_GROUPS as group (group)}
		{@const rows = groups[group]}
		{@const line = lineAt(group)}
		<section data-group={group} aria-labelledby="priority-{group}">
			<Card class="flex flex-col gap-1 p-2 sm:p-3">
				<div class="flex flex-wrap items-baseline gap-x-2 px-1">
					<h2 class="label-mono" id="priority-{group}">{t(`priority.group.${group}`)}</h2>
					<span class="text-muted-foreground text-xs">{t(`priority.hint.${group}`)}</span>
				</div>
				{#if rows.length === 0}
					<p class={['surface-well text-muted-foreground rounded-xl px-3 py-4 text-center text-sm', line && 'ring-2 ring-(--signal)']}>{t('priority.emptyGroup')}</p>
				{:else}
					<ul class="divide-border flex flex-col divide-y divide-dotted">
						{#each rows as p (p.id)}
							{@const parent = parentName(p)}
							<li class={['relative flex min-h-13 flex-wrap items-center gap-1.5 py-1 menu:min-h-11', drag?.id === p.id && 'opacity-30']} data-row={p.id} data-testid="priority-row">
								{#if line === p.id}<div class="pointer-events-none absolute z-[60] inset-x-0 -top-0.5 h-1 rounded-full bg-(--signal) ring-1 ring-foreground/60" data-testid="priority-drop-line"></div>{/if}
								{#if line === 'end' && p.id === rows.at(-1)?.id}<div class="pointer-events-none absolute z-[60] inset-x-0 -bottom-0.5 h-1 rounded-full bg-(--signal) ring-1 ring-foreground/60" data-testid="priority-drop-line"></div>{/if}
								<Button variant="ghost" size={key} class={['text-muted-foreground w-8 shrink-0 cursor-grab touch-none [@media(pointer:coarse)]:h-11']} tabindex={-1} disabled={!online} aria-hidden="true" data-testid="priority-grip" onpointerdown={(e: PointerEvent) => lift(e, p.id)}>
									<GripVertical aria-hidden="true" />
								</Button>
								{@render face(p)}
								<Button variant="ghost" class="h-auto min-h-9 min-w-24 flex-1 flex-col items-start justify-center px-1 py-1 text-left font-medium whitespace-normal [@media(pointer:coarse)]:min-h-11" onclick={() => onproject(p.id)} data-testid="priority-name">
									<span class="max-w-full [overflow-wrap:anywhere]">{p.name}</span>
									{#if parent}<span class="text-muted-foreground max-w-full text-xs font-normal [overflow-wrap:anywhere]">{t('priority.inParent', { name: parent })}</span>{/if}
								</Button>
								<div class="ml-auto flex shrink-0 gap-1.5">
									<Button variant="outline" size={key} class={touch} disabled={!online || !stepPlace(groups, p.id, -1)} aria-label={t('priority.up', { name: p.name })} data-step="-1" onclick={() => step(p.id, -1)}><ChevronUp aria-hidden="true" /></Button>
									<Button variant="outline" size={key} class={touch} disabled={!online || !stepPlace(groups, p.id, 1)} aria-label={t('priority.down', { name: p.name })} data-step="1" onclick={() => step(p.id, 1)}><ChevronDown aria-hidden="true" /></Button>
								</div>
							</li>
						{/each}
					</ul>
				{/if}
			</Card>
		</section>
	{/each}

	{#if history.length > 0}
		<div class="flex flex-col gap-1" data-testid="priority-history">
			<Button variant="ghost" size="sm" class="text-muted-foreground h-auto min-h-9 justify-start gap-1.5 text-left whitespace-normal [@media(pointer:coarse)]:min-h-11" aria-expanded={historyOpen} onclick={() => (historyOpen = !historyOpen)}>
				<ChevronRight class={['transition-transform', historyOpen && 'rotate-90']} aria-hidden="true" />
				{historyOpen ? t('priority.history') : t('priority.historyLatest', { when: when(history[0]), who: who(history[0]) })}
			</Button>
			{#if historyOpen}
				<Card class="p-3 sm:p-4">
					<ul class="divide-border flex flex-col divide-y divide-dotted">
						<!-- No key: two moves of one project within a second share time and project. -->
						{#each history as c}
							<li class="flex flex-col py-1.5 text-sm">
								<span class="[overflow-wrap:anywhere]">{t('priority.change', { name: c.projectName, from: t(`priority.group.${c.fromGroup}`), fromRank: c.fromRank, to: t(`priority.group.${c.toGroup}`), toRank: c.toRank })}</span>
								<span class="text-muted-foreground text-xs">{t('priority.changeBy', { when: when(c), who: who(c) })}</span>
							</li>
						{/each}
					</ul>
				</Card>
			{/if}
		</div>
	{/if}
</div>

{#if drag && dragged}
	<div class="surface-module pointer-events-none fixed z-50 flex min-h-13 -rotate-1 items-center gap-1.5 rounded-xl px-1 shadow-2xl ring-2 ring-(--signal)" style:top="{drag.y - drag.offset}px" style:left="{drag.left + drag.width * 0.4}px" style:width="{drag.width * 0.6}px" aria-hidden="true" data-testid="priority-lifted">
		<span class="text-muted-foreground flex w-8 shrink-0 justify-center"><GripVertical class="size-4" /></span>
		{@render face(dragged)}
		<span class="min-w-0 flex-1 px-1 text-sm font-medium [overflow-wrap:anywhere]">{dragged.name}</span>
	</div>
{/if}

{#if toast}
	{@const now = toast}
	<div class="pointer-events-none fixed inset-x-3 bottom-[calc(4.25rem+var(--tabbar-extra)+var(--safe-bottom))] z-40 flex justify-center menu:bottom-4">
		{#key now}
			<Toast class="pointer-events-auto" duration={TOAST_MS} onclose={() => (toast = null)} data-testid="priority-toast">
				{now.text}
				{#snippet action()}<Button variant="secondary" size="sm" class="[@media(pointer:coarse)]:min-h-11" disabled={!online} onclick={() => move(now.id, now.back, false)}>{t('priority.undo')}</Button>{/snippet}
			</Toast>
		{/key}
	</div>
{/if}
