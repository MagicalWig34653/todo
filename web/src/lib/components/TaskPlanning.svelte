<script lang="ts">
	import LoadFailed from './app/LoadFailed.svelte';
	import { Card } from '#lib/components/ui/card/index.js';
	import { uniqueKeys } from '#lib/keys.js';
	import { Select } from '#lib/components/ui/select/index.js';
	import RecurrenceFields from './RecurrenceFields.svelte';
	import { describeRecurrence, type RecurrenceBasis } from '#lib/recurrence.js';
	import { api, ApiError, type PlanningTask, type Task } from '#lib/api.js';
	import { t, type MessageKey } from '#lib/i18n/index.js';
	import { instant } from '#lib/instant.svelte.js';
	import { taskKey } from '#lib/taskChanges.js';
	import { workspace } from '#lib/workspace.svelte.js';
	import { attempt } from '#lib/notice.svelte.js';
	import {
		PRIORITIES,
		addReminder,
		buildRecurrence,
		formatWhen,
		fromLocalInput,
		recurrenceNeedsDate,
		removeReminder,
		toLocalInput,
		type Frequency
	} from '#lib/planning.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import { Input } from '#lib/components/ui/input/index.js';
	import { Label } from '#lib/components/ui/label/index.js';
	import { onMount, untrack, type Snippet } from 'svelte';
	import Flag from '@lucide/svelte/icons/flag';
	import X from '@lucide/svelte/icons/x';
	import SideSection from './card/SideSection.svelte';
	import AutoStartToggle from './AutoStartToggle.svelte';
	import { priorityTag, priorityTone } from '#lib/planning.js';
	import { startLiveRefresh } from '#lib/liveRefresh.js';
	import { rememberView, seenView, viewStamp } from '#lib/viewCache.js';
	import { mergePlanning, planningForm, type PlanningField, type PlanningForm } from '#lib/planning-merge.js';

	const FIELD_LABELS: Record<PlanningField, MessageKey> = {
		due: 'planning.due',
		planned: 'planning.planned',
		priority: 'planning.priority',
		frequency: 'planning.recurrence',
		interval: 'planning.recurrence',
		until: 'planning.recurrence',
		weekdays: 'planning.recurrence.weekdays',
		basis: 'planning.recurrence.basis',
		monthDay: 'planning.recurrence.monthDay',
		reminders: 'planning.reminders'
	};

	/**
	 * `side`: the card detail sidebar layout (blocks with "+", every change saves at once); `between` is rendered
	 * between priority and reminders there (the labels block). Default: the form with one save button.
	 */
	let {
		taskID,
		onsaved,
		side = false,
		between,
		readonly = false,
		phoneMore = true
	}: { taskID: string; onsaved: () => unknown; side?: boolean; between?: Snippet; readonly?: boolean; phoneMore?: boolean } = $props();
	/** Side layout: `readonly` shows the values without "+", "x" or editors; `phoneMore` false hides reminders, recurrence and the automatic start on phones. */
	let editDate = $state(false);
	let editRecur = $state(false);
	let editRem = $state(false);

	let current = $state<PlanningTask | null>(null);
	let due = $state('');
	let planned = $state('');
	let priority = $state(0);
	let frequency = $state<Frequency>('none');
	let interval = $state(1);
	let until = $state('');
	let weekdays = $state<number[]>([]);
	let basis = $state<RecurrenceBasis>('due');
	let monthDay = $state<number | null>(null);
	let reminders = $state<string[]>([]);
	let newReminder = $state('');
	let invalid = $state(false);
	let conflictText = $state('');

	const extrasNow = () => ({ weekdays, basis, monthDay });
	const recurrenceNow = (timeZone?: string) => buildRecurrence(frequency, interval, until, timeZone, extrasNow());
	const summary = $derived(describeRecurrence(frequency, interval, { weekdays, basis, monthDay }));

	/** What the form was last synchronised with; the base for the three-way merge with newer server state. */
	let base: PlanningForm | null = null;

	const formNow = (): PlanningForm => ({ due, planned, priority, frequency, interval, until, weekdays: [...weekdays], basis, monthDay, reminders: [...reminders] });
	function apply(f: PlanningForm) {
		due = f.due;
		planned = f.planned;
		priority = f.priority;
		frequency = f.frequency as Frequency;
		interval = f.interval;
		until = f.until;
		weekdays = [...f.weekdays];
		basis = f.basis;
		monthDay = f.monthDay;
		reminders = [...f.reminders];
	}
	/** Replaces the whole form with the stored planning (first load, after a save). */
	function adopt(pt: PlanningTask) {
		current = pt;
		base = planningForm(pt);
		apply(base);
		invalid = false;
		conflictText = '';
	}
	/** Takes newer server state into untouched fields and keeps local edits; returns the fields changed on both sides. */
	function sync(pt: PlanningTask): PlanningField[] {
		if (!base) {
			adopt(pt);
			return [];
		}
		const merged = mergePlanning(base, formNow(), planningForm(pt));
		current = pt;
		base = merged.base;
		apply(merged.form);
		return merged.conflicts;
	}
	function announceConflicts(fields: PlanningField[]) {
		const names = [...new Set(fields.map((f) => t(FIELD_LABELS[f])))].join(', ');
		// Inline instead of the global notice: other loads on the page clear that one before it can be read.
		conflictText = t('planning.conflict', { fields: names });
	}

	/** Primitive on purpose: a list refresh hands in a new task object with the same id; only another id may reload the form. */
	const planningID = $derived(taskID);
	const viewKey = () => `task-planning:${planningID}`;
	let loadSeq = 0;
	let failed = $state(false);
	async function load() {
		const my = ++loadSeq;
		// Reads the derived key, not the prop: load() runs inside the effect and must not subscribe it to the task object.
		failed = false;
		const stamp = viewStamp();
		try {
			const pt = await api.getPlanning(planningID);
			// A newer load or a save superseded this answer: adopting it would overwrite what the user has entered since.
			// Merged, not adopted: a value edited on the planning kept from the last visit stays.
			if (my !== loadSeq) return;
			rememberView(viewKey(), pt, stamp);
			const conflicts = sync(pt);
			if (conflicts.length > 0) announceConflicts(conflicts);
		} catch (e) {
			// Said in the section itself, with its own way to try again (no invented date or priority).
			if (my === loadSeq) failed = true;
			if (e instanceof ApiError && e.isUnauthorized) throw e;
		}
	}
	// Before the DOM is drawn: a planning seen before is on screen at once, the fresh answer follows.
	$effect.pre(() => {
		void planningID;
		untrack(() => {
			current = null;
			base = null;
			conflictText = '';
			const seen = seenView<PlanningTask>(viewKey());
			if (seen) adopt(seen);
			void attempt(load);
		});
	});

	/** Live refresh: merge what others saved into untouched fields (no guardEditing, the merge protects local edits). */
	async function refreshQuiet() {
		if (!current) {
			if (failed) await load().catch(() => undefined);
			return;
		}
		const my = ++loadSeq;
		try {
			const pt = await api.getPlanning(planningID);
			if (my !== loadSeq) return;
			const conflicts = sync(pt);
			if (conflicts.length > 0) announceConflicts(conflicts);
		} catch {
			/* silent refresh: keep what the form shows */
		}
	}
	// The card sidebar is the only planning place (UX step 2): it follows other clients inside the open window, too.
	onMount(() => startLiveRefresh(refreshQuiet, { allowInDialog: side }));

	let saving = false;
	let saveAgain = false;
	/**
	 * One save at a time. A change made while a save is in flight (e.g. a second weekday tapped at once) is not sent
	 * in parallel, which would report the first save as a conflict; it triggers one more save with the latest form.
	 */
	async function save() {
		if (saving) {
			saveAgain = true;
			return;
		}
		saving = true;
		try {
			do {
				saveAgain = false;
				await saveOnce();
			} while (saveAgain);
		} finally {
			saving = false;
		}
	}
	async function saveOnce() {
		if (!current) return;
		invalid = recurrenceNeedsDate(recurrenceNow(current.recurrence?.timeZone), due, planned);
		if (invalid) return;
		const my = ++loadSeq;
		let held = false;
		let heldFields: PlanningField[] = [];
		// The form already shows the change; the lists behind the card get it with this patch.
		const summary = { dueAt: fromLocalInput(due), plannedAt: fromLocalInput(planned), priority, hasRecurrence: frequency !== 'none', reminderCount: reminders.length };
		const send = async () => {
			// Re-read first: fields untouched here follow what others saved meanwhile, and a field edited on both sides
			// is reported instead of silently overwritten (the planning route has no revision to check against).
			const conflicts = sync(await api.getPlanning(taskID));
			if (conflicts.length > 0) {
				held = true;
				heldFields = conflicts;
				return;
			}
			// Keep the stored time zone of an existing rule; new rules use the browser's.
			const recurrence = recurrenceNow(current?.recurrence?.timeZone);
			invalid = recurrenceNeedsDate(recurrence, due, planned);
			if (invalid) {
				held = true;
				return;
			}
			const sentForm = JSON.stringify(formNow());
			const saved = await api.putPlanning(taskID, {
				dueAt: fromLocalInput(due),
				plannedAt: fromLocalInput(planned),
				priority,
				recurrence,
				reminders
			});
			rememberView(viewKey(), saved, viewStamp());
			if (my === loadSeq) {
				// A newer change is waiting, or a value was typed while the answer was on its way (its change event
				// follows): keep the form as the user left it, only move the merge base forward.
				if (saveAgain || JSON.stringify(formNow()) !== sentForm) {
					current = saved;
					base = planningForm(saved);
				} else adopt(saved);
			} else {
				// A refresh started while the save was in flight and may have read the state from before it. The saved state is
				// still the newest we know: merge it, or the base stays old and the next change is reported as a conflict.
				sync(saved);
			}
		};
		const ok = await instant.run<Task, void>(taskKey(taskID), {
			what: current.task.title,
			patch: (shown) => ({ ...shown, planning: { position: 0, ...shown.planning, ...summary } }),
			queue: `planning:${taskID}`,
			send,
			refresh: [onsaved, workspace.refreshTasks, workspace.refreshOpenProject]
		});
		// Refused: back to what is stored, unless a newer change is already waiting to be saved.
		if (!ok && !saveAgain && base) apply(base);
		if (held) {
			if (heldFields.length > 0) announceConflicts(heldFields);
		}
	}
</script>

{#if !side}
<div class="grid gap-2 sm:grid-cols-3" data-testid="planning-form">
	<div class="flex flex-col gap-1">
		<Label for="due-{taskID}">{t('planning.due')}</Label>
		<Input id="due-{taskID}" type="datetime-local" disabled={!current} bind:value={due} />
	</div>
	<div class="flex flex-col gap-1">
		<Label for="planned-{taskID}">{t('planning.planned')}</Label>
		<Input id="planned-{taskID}" type="datetime-local" disabled={!current} bind:value={planned} />
	</div>
	<div class="flex flex-col gap-1">
		<Label for="prio-{taskID}">{t('planning.priority')}</Label>
		<Select
			id="prio-{taskID}"
			disabled={!current}
			bind:value={priority}
		>
			{#each PRIORITIES as p (p)}
				<option value={p}>{t(`planning.priority.${p}` as MessageKey)}</option>
			{/each}
		</Select>
	</div>
</div>
<fieldset class="mt-2 flex flex-col gap-1" data-testid="recurrence-form">
	<legend class="text-sm font-medium">{t('planning.recurrence')}</legend>
	<RecurrenceFields
		class="flex flex-wrap items-end gap-2"
		{taskID}
		disabled={!current}
		bind:frequency
		bind:interval
		bind:until
		bind:weekdays
		bind:basis
		bind:monthDay
	/>
	{#if summary}<p class="text-muted-foreground text-xs" data-testid="recurrence-summary">{summary}</p>{/if}
</fieldset>
{#if conflictText}
	<p class="text-warning mt-1 text-xs" role="status" data-testid="planning-conflict">{conflictText}</p>
{/if}
{#if invalid}
	<p class="text-destructive mt-1 text-xs" role="alert" data-testid="recurrence-error">{t('planning.recurrence.needsDate')}</p>
{/if}

<div class="mt-2 flex flex-col gap-1" data-testid="reminders">
	<h4 class="text-sm font-medium">{t('planning.reminders')}</h4>
	{#if reminders.length === 0}<p class="text-muted-foreground text-xs">{t('planning.reminders.empty')}</p>{/if}
	<ul class="flex flex-wrap gap-1">
		{#each uniqueKeys(reminders, (x) => x) as { item: r, key } (key)}
			<li class="surface-well flex items-center gap-1 rounded-tag px-2 py-0.5 text-xs" data-testid="reminder">
				{formatWhen(r)}
				<Button variant="ghost" size="icon-xs" class="text-muted-foreground hit-area size-5" aria-label={t('planning.reminders.remove', { when: formatWhen(r) })} onclick={() => (reminders = removeReminder(reminders, r))}>×</Button>
			</li>
		{/each}
	</ul>
	<div class="flex gap-2">
		<Input
			type="datetime-local"
			class="max-w-60"
			aria-label={t('planning.reminders.new')}
			disabled={!current}
			bind:value={newReminder}
		/>
		<Button
			size="sm"
			variant="outline"
			disabled={!current || !fromLocalInput(newReminder)}
			onclick={() => {
				reminders = addReminder(reminders, newReminder);
				newReminder = '';
			}}>{t('planning.reminders.add')}</Button
		>
	</div>
	<p class="text-muted-foreground text-xs">{t('planning.reminders.hint')}</p>
</div>

<div class="mt-2 flex flex-wrap items-center gap-2">
	<Button size="sm" disabled={!current} onclick={save}>{t('planning.save')}</Button>
	<Button
		size="sm"
		variant="ghost"
		onclick={() => {
			due = '';
			planned = '';
			priority = 0;
			frequency = 'none';
			interval = 1;
			until = '';
			weekdays = [];
			basis = 'due';
			monthDay = null;
			reminders = [];
		}}>{t('planning.clear')}</Button
	>
</div>
{:else}
	<div class="flex flex-col" data-testid="planning-side">
		{#if !current}
			<SideSection title={t('card.side.datePriority')}>
				{#if failed}
					<LoadFailed text={t('common.loadFailed')} onretry={() => attempt(load)} testid="planning-failed" />
				{:else}
					<div role="status" aria-label={t('common.loading')} data-testid="planning-loading"><Card loading /></div>
				{/if}
			</SideSection>
		{:else}
		<SideSection title={t('card.side.date')} addLabel={t('card.side.dateEdit')} onadd={readonly ? undefined : () => (editDate = !editDate)} active={editDate} testid="side-date">
			{#if due || planned}
				<ul class="flex flex-col gap-1">
					{#if due}<li class="flex items-center justify-between gap-2" data-testid="side-due"><span>{t('planning.due')}: {formatWhen(fromLocalInput(due))}</span>{#if !readonly}<Button variant="ghost" size="icon-xs" class="text-muted-foreground hit-area" aria-label={t('card.side.clear', { name: t('planning.due') })} onclick={() => { due = ''; void save(); }}><X class="size-3.5" aria-hidden="true" /></Button>{/if}</li>{/if}
					{#if planned}<li class="flex items-center justify-between gap-2" data-testid="side-planned"><span>{t('planning.planned')}: {formatWhen(fromLocalInput(planned))}</span>{#if !readonly}<Button variant="ghost" size="icon-xs" class="text-muted-foreground hit-area" aria-label={t('card.side.clear', { name: t('planning.planned') })} onclick={() => { planned = ''; void save(); }}><X class="size-3.5" aria-hidden="true" /></Button>{/if}</li>{/if}
				</ul>
			{/if}
			{#if editDate}
				<div class="flex flex-col gap-1">
					<Label for="due-{taskID}">{t('planning.due')}</Label>
					<Input id="due-{taskID}" type="datetime-local" disabled={!current} bind:value={due} onchange={() => void save()} />
				</div>
				<div class="flex flex-col gap-1">
					<Label for="planned-{taskID}">{t('planning.planned')}</Label>
					<Input id="planned-{taskID}" type="datetime-local" disabled={!current} bind:value={planned} onchange={() => void save()} />
				</div>
			{/if}
		</SideSection>

		<SideSection title={t('planning.priority')} testid="side-priority">
			<label class="flex min-h-8 items-center gap-2">
				<Flag class={['size-4 shrink-0', priorityTone(priority)]} aria-hidden="true" />
				<Select
					class="min-w-0 flex-1"
					aria-label={t('planning.priority')}
					disabled={!current || readonly}
					value={priority}
					onchange={(e) => { priority = Number(e.currentTarget.value); void save(); }}
					data-testid="side-priority-select"
				>
					{#each PRIORITIES as p (p)}
						<option value={p}>{priorityTag(p)} · {t(`planning.priority.${p}` as MessageKey)}</option>
					{/each}
				</Select>
			</label>
		</SideSection>

		{/if}
		<!-- Once for both states: a second place would mount the labels anew and read them again. -->
		{@render between?.()}
		{#if current}

		<div class={['contents', !phoneMore && 'max-md:hidden']}>
		<SideSection title={t('planning.reminders')} addLabel={t('card.side.reminderAdd')} onadd={readonly ? undefined : () => (editRem = !editRem)} active={editRem} testid="side-reminders">
			{#if reminders.length > 0}
				<ul class="flex flex-wrap gap-1">
					{#each uniqueKeys(reminders, (x) => x) as { item: r, key } (key)}
						<li class="surface-well flex items-center gap-1 rounded-tag py-0.5 pr-1 pl-2.5 text-xs" data-testid="reminder">
							{formatWhen(r)}
							{#if !readonly}<Button variant="ghost" size="icon-xs" class="text-muted-foreground hit-area size-5" aria-label={t('planning.reminders.remove', { when: formatWhen(r) })} onclick={() => { reminders = removeReminder(reminders, r); void save(); }}><X class="size-3" aria-hidden="true" /></Button>{/if}
						</li>
					{/each}
				</ul>
			{/if}
			{#if editRem}
				<div class="flex flex-wrap items-center gap-2">
					<Input type="datetime-local" class="min-w-0 flex-1" aria-label={t('planning.reminders.new')} disabled={!current} bind:value={newReminder} />
					<Button size="sm" variant="outline" disabled={!current || !fromLocalInput(newReminder)} onclick={() => { reminders = addReminder(reminders, newReminder); newReminder = ''; void save(); }}>{t('planning.reminders.add')}</Button>
				</div>
				<p class="text-muted-foreground text-xs">{t('planning.reminders.hint')}</p>
			{/if}
		</SideSection>

		<SideSection title={t('planning.recurrence')} addLabel={t('card.side.recurrenceEdit')} onadd={readonly ? undefined : () => (editRecur = !editRecur)} active={editRecur} testid="side-recurrence">
			{#if summary}
				<p data-testid="side-recurrence-value">{summary}</p>
			{/if}
			{#if editRecur}
				<div data-testid="recurrence-form">
				<RecurrenceFields
					class="flex flex-col gap-2"
					{taskID}
					disabled={!current}
					bind:frequency
					bind:interval
					bind:until
					bind:weekdays
					bind:basis
					bind:monthDay
					onchange={() => void save()}
				/>
				</div>
			{/if}
		</SideSection>
		{#if current && !readonly}
			<div class="border-t pt-3" data-testid="side-autostart">
				<AutoStartToggle
					{taskID}
					projectID={current.task.projectID}
					version={current.task.version}
					status={current.task.status}
					plannedAt={current.plannedAt}
					plannedAllDay={current.plannedAllDay ?? false}
					autoStart={current.autoStart ?? false}
					onchanged={(pt) => { current = pt; instant.refresh([onsaved]); }}
				/>
			</div>
		{/if}
		</div>
		{#if conflictText}
			<p class="text-warning pt-2 text-xs" role="status" data-testid="planning-conflict">{conflictText}</p>
		{/if}
		{#if invalid}
			<p class="text-destructive pt-2 text-xs" role="alert" data-testid="recurrence-error">{t('planning.recurrence.needsDate')}</p>
		{/if}
		{/if}
	</div>
{/if}
