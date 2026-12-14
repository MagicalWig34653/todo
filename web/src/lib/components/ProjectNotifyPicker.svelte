<script lang="ts">
	import { onMount } from 'svelte';
	import { api, type NotifyMode, type ProjectNotify } from '#lib/api.js';
	import { t, type MessageKey } from '#lib/i18n/index.js';
	import { attempt } from '#lib/notice.svelte.js';
	import { choiceBody, CUSTOM_SWITCHES, NOTIFY_CHANGED, NOTIFY_MODES, shownMode, statusLine, switchOn } from '#lib/projectNotify.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import { Checkbox } from '#lib/components/ui/checkbox/index.js';

	/**
	 * Notification choice of one project (all / only what concerns me / muted / custom). The same component sits at the project
	 * (header, chat) and in the settings list; both read and write the same endpoint, so each shows the current state when it opens.
	 */
	let {
		projectID,
		initial,
		compact = false,
		onchange
	}: { projectID: string; initial?: ProjectNotify | null; compact?: boolean; onchange?: (next: ProjectNotify) => void } = $props();

	const uid = $props.id();
	let item = $state<ProjectNotify | null>(null);
	let failed = $state(false);
	let saving = $state(false);
	let saved = $state(false);

	async function load() {
		failed = false;
		try {
			item = await api.projectNotify(projectID);
		} catch {
			if (!item) failed = true;
		}
	}
	onMount(() => {
		if (initial) item = initial;
		else void load();
	});

	function apply(next: ProjectNotify) {
		item = next;
		saved = true;
		onchange?.(next);
		window.dispatchEvent(new CustomEvent<ProjectNotify>(NOTIFY_CHANGED, { detail: next }));
	}
	async function run(action: () => Promise<ProjectNotify>) {
		if (saving) return;
		saving = true;
		saved = false;
		try {
			await attempt(async () => apply(await action()));
		} finally {
			saving = false;
		}
	}
	const choose = (mode: NotifyMode) => run(() => api.setProjectNotify(projectID, choiceBody(mode)));
	const flip = (key: (typeof CUSTOM_SWITCHES)[number], on: boolean) => run(() => api.setProjectNotify(projectID, choiceBody('custom', { key, on })));
	const reset = () => run(() => api.resetProjectNotify(projectID));

	const shown = $derived(item ? shownMode(item) : null);
	const status = $derived(item ? statusLine(item) : null);
	const row = $derived(compact ? 'min-h-11 sm:min-h-9' : 'min-h-11');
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
						<Checkbox checked={switchOn(item, key)} onchange={(e) => flip(key, e.currentTarget.checked)} data-testid="notify-switch-{key}" />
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
				<Button variant="outline" size="sm" class="min-h-11 sm:min-h-8" disabled={saving} onclick={reset} data-testid="notify-reset">{t('pnotify.reset')}</Button>
			{/if}
			<span class="sr-only" role="status">{saved ? t('pnotify.saved') : ''}</span>
		</div>
	{/if}
</div>
