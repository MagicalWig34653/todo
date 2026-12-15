<script lang="ts">
	import { onMount } from 'svelte';
	import { api, type NotifyMode, type ProjectNotify } from '#lib/api.js';
	import { t, type MessageKey } from '#lib/i18n/index.js';
	import { attemptLoad, notice } from '#lib/notice.svelte.js';
	import { choiceBody, CUSTOM_SWITCHES, NOTIFY_CHANGED, NOTIFY_MODES, onTabReturn, shownMode, statusLine, switchOn } from '#lib/projectNotify.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import { Checkbox } from '#lib/components/ui/checkbox/index.js';

	/**
	 * Notification choice of one project (all / only what concerns me / muted / custom). The same component sits at the project
	 * (dialog from the header) and in the settings list; both read and write the same endpoint. It reads the server when it opens and
 * tells the header chip and the list what it read.
	 *
	 * Every tap is shown at once and sent in order: nothing typed while an earlier change is still being saved is dropped. When the
	 * last request is through the screen shows what the server answered; after a failure it shows what the server holds.
	 */
	let {
		projectID,
		initial,
		onchange
	}: { projectID: string; initial?: ProjectNotify | null; onchange?: (next: ProjectNotify) => void } = $props();

	const uid = $props.id();
	let item = $state<ProjectNotify | null>(null);
	let failed = $state(false);
	let saving = $state(false);
	let saved = $state(false);
	// What was tapped but is not answered yet.
	let modeTap = $state<NotifyMode | null>(null);
	let switchTap = $state<Record<string, boolean>>({});
	let pending = 0;
	let errored = false;
	let taps = 0;
	let last: ProjectNotify | null = null;
	let tail: Promise<void> = Promise.resolve();

	/** Reads what the server holds; null when it could not be read (the screen then keeps what it shows). */
	async function load(): Promise<ProjectNotify | null> {
		failed = false;
		const before = taps;
		try {
			const next = await api.projectNotify(projectID);
			// Tapped meanwhile: the answer of that save is newer than this read.
			return before === taps ? (item = next) : null;
		} catch {
			if (!item) failed = true;
			return null;
		}
	}
	/** Reads the server and passes it on; while a save is on its way that save reports the state. */
	async function refresh() {
		if (pending > 0) return;
		const held = await load();
		if (held) announce(held);
	}
	onMount(() => {
		if (initial) item = initial;
		void refresh();
		// In the list the row follows the list, which reads again itself.
		if (!initial)
			return onTabReturn(() => {
				saved = false; // "Gespeichert." belonged to what was shown before
				void refresh();
			});
	});
	// The list reloads after every change (a change at a parent also changes its subprojects): follow it while nothing is in flight.
	$effect(() => {
		if (initial && pending === 0) item = initial;
	});

	/** Tells the header chip and the settings list what the server holds, so they never show an older state than this dialog. */
	function announce(next: ProjectNotify) {
		item = next;
		onchange?.(next);
		window.dispatchEvent(new CustomEvent<ProjectNotify>(NOTIFY_CHANGED, { detail: next }));
	}
	function publish(next: ProjectNotify) {
		saved = true;
		announce(next);
	}
	function submit(action: () => Promise<ProjectNotify>, tap: () => void) {
		if (pending === 0) notice.clear();
		tap();
		taps++;
		pending++;
		saving = true;
		saved = false;
		tail = tail.then(async () => {
			if (!(await attemptLoad(async () => void (last = await action())))) errored = true;
			if (--pending > 0) return;
			saving = false;
			modeTap = null;
			switchTap = {};
			if (errored) {
				errored = false;
				// What the server holds, not what was tapped; the header and the list get it too (a save may have gone through
				// although its answer was lost, or the first of two taps may have been saved while the second failed).
				await refresh();
			} else if (last) publish(last);
		});
	}
	const choose = (mode: NotifyMode) => submit(() => api.setProjectNotify(projectID, choiceBody(mode)), () => (modeTap = mode));
	const flip = (key: (typeof CUSTOM_SWITCHES)[number], on: boolean) =>
		submit(() => api.setProjectNotify(projectID, choiceBody('custom', { key, on })), () => (switchTap = { ...switchTap, [key]: on }));
	const reset = () => submit(() => api.resetProjectNotify(projectID), () => (modeTap = null));

	const shown = $derived(modeTap ?? (item ? shownMode(item) : null));
	const status = $derived(item ? statusLine(item) : null);
	const isOn = (key: (typeof CUSTOM_SWITCHES)[number]) => (item ? (switchTap[key] ?? switchOn(item, key)) : false);
	const row = 'min-h-11';
</script>

<div class="flex flex-col gap-3 text-sm" data-testid="project-notify" aria-busy={!item && !failed}>
	{#if failed}
		<div class="flex flex-col items-start gap-2" role="alert" data-testid="project-notify-failed">
			<p>{t('pnotify.loadFailed')}</p>
			<Button variant="outline" size="sm" class="min-h-11 sm:min-h-8" onclick={load}>{t('pnotify.retry')}</Button>
		</div>
	{:else if !item}
		<div class="skeleton-wait flex flex-col gap-2" role="status" data-testid="project-notify-loading">
			<span class="sr-only">{t('pnotify.loading')}</span>
			{#each [0, 1, 2, 3] as i (i)}<div class="bg-muted h-10 rounded-lg motion-safe:animate-pulse"></div>{/each}
		</div>
	{:else}
		<fieldset class="flex flex-col gap-1">
			<legend class="sr-only">{t('pnotify.group')}</legend>
			{#each NOTIFY_MODES as mode (mode)}
				<label class={['hover:bg-muted/60 has-[:focus-visible]:ring-ring/40 flex cursor-pointer items-start gap-3 rounded-lg px-2 py-2 has-[:focus-visible]:ring-2', row]}>
					<input
						type="radio"
						name="notify-{uid}"
						value={mode}
						checked={shown === mode}
						onchange={() => choose(mode)}
						class="accent-ui-accent mt-0.5 size-[18px] shrink-0 cursor-pointer"
						data-testid="notify-mode-{mode}"
					/>
					<span class="min-w-0 [overflow-wrap:anywhere]">
						<span class="block font-medium">{t(`pnotify.mode.${mode}` as MessageKey)}</span>
						<span class="text-muted-foreground block text-xs">{t(`pnotify.mode.${mode}.help` as MessageKey)}</span>
					</span>
				</label>
			{/each}
		</fieldset>

		{#if shown === 'custom'}
			<fieldset class="ml-2 flex flex-col gap-0.5 border-l pl-3 sm:ml-4" data-testid="notify-custom">
				<legend class="sr-only">{t('pnotify.custom.group')}</legend>
				{#each CUSTOM_SWITCHES as key (key)}
					<label class={['flex cursor-pointer items-center gap-3 py-1', row]}>
						<Checkbox checked={isOn(key)} onchange={(e) => flip(key, e.currentTarget.checked)} data-testid="notify-switch-{key}" />
						<span class="min-w-0 [overflow-wrap:anywhere]">{t(`pnotify.switch.${key}` as MessageKey)}</span>
					</label>
				{/each}
			</fieldset>
		{/if}

		<div class="flex flex-wrap items-center gap-x-3 gap-y-1" aria-live="polite" data-testid="notify-status">
			<p class="text-muted-foreground min-w-0 [overflow-wrap:anywhere]">
				{#if status?.kind === 'inherited'}
					{t('pnotify.status.inherited', { parent: status.parent, mode: t(`pnotify.chip.${status.mode}` as MessageKey) })}
				{:else if status?.kind === 'own'}
					{t('pnotify.status.own')}
				{:else}
					{t('pnotify.status.account')}
				{/if}
			</p>
			{#if status?.kind === 'own'}
				<Button variant="outline" size="sm" class="min-h-11 sm:min-h-8" onclick={reset} data-testid="notify-reset">{t('pnotify.reset')}</Button>
			{/if}
			<span class="text-muted-foreground text-xs" role="status" data-testid="notify-saved">{saving ? t('pnotify.saving') : saved ? t('pnotify.saved') : ''}</span>
		</div>
	{/if}
</div>
