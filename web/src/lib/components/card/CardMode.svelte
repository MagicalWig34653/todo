<script lang="ts">
	import { api, type Task, type TaskMode, type TaskModeState } from '#lib/api.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import { LockNote } from '#lib/components/ui/lock-note/index.js';
	import { Message } from '#lib/components/ui/message/index.js';
	import { Segmented } from '#lib/components/ui/segmented/index.js';
	import { calmMotion, launchSwarm, ZergButton, ZergPanel, ZergSurface } from '#lib/components/ui/task-mode/index.js';
	import { t } from '#lib/i18n/index.js';
	import { attempt } from '#lib/notice.svelte.js';
	import { formatWhen } from '#lib/planning.js';

	/** Mode of a card (contracts/task-modes.yaml): Normal, fast lane or Zerg. The one place where it is chosen. */
	let { task, onchanged }: { task: Task; onchanged: () => unknown } = $props();

	let known = $state<TaskModeState | null>(null);
	let busy = $state(false);
	/** The last read failed: the keys stay locked, so the card says why and offers another try. */
	let failed = $state(false);
	let tries = $state(0);
	let charging = $state(false);
	/** Set for the moment after the start: the purple ground floods in. */
	let flood = $state(false);
	let root = $state<HTMLElement>();

	// Read again whenever the card itself says something new about its mode (another device, an agent).
	const stamp = $derived(`${task.id} ${task.status} ${task.mode ?? ''} ${task.zerg?.reportedAt ?? ''}`);
	$effect(() => {
		void stamp;
		void tries;
		let current = true;
		void api.taskMode(task.id).then(
			(next) => current && ((known = next), (failed = false)),
			() => current && ((known = null), (failed = true))
		);
		return () => (current = false);
	});

	const mode = $derived<TaskMode>(known?.mode ?? task.mode ?? 'normal');
	const zerg = $derived(known ? known.zerg : task.zerg);

	async function set(next: TaskMode) {
		if (busy) return false;
		busy = true;
		let answer: TaskModeState | null = null;
		const ok = await attempt(async () => (answer = await api.setTaskMode(task.id, next)));
		if (ok && answer) known = answer;
		busy = false;
		if (ok) void onchanged();
		return ok;
	}

	async function start() {
		if (calmMotion() || !root) return void (await set('zerg'));
		charging = true;
		await new Promise((done) => setTimeout(done, 400));
		await launchSwarm(root, async () => {
			flood = true;
			await set('zerg');
		});
		charging = false;
		flood = false;
	}
</script>

{#if task.status !== 'done'}
	<section bind:this={root} class={['relative isolate flex shrink-0 flex-col gap-3 rounded-2xl p-4', mode !== 'zerg' && 'surface-module max-md:gap-2 max-md:p-2']} aria-label={t('mode.label')} data-testid="card-mode" data-mode={mode} data-zerg={mode === 'zerg' ? '' : undefined}>
		{#if mode === 'zerg'}
			<ZergSurface {flood} />
			<ZergPanel
				agents={zerg?.agents}
				quotaPercent={zerg?.quotaPercent}
				note={zerg ? t('mode.reported', { time: formatWhen(zerg.reportedAt) }) : undefined}
				lock={known && !known.canChange ? t('mode.lock.zerg') : undefined}
				busy={busy}
				onend={known?.canChange ? () => void set('normal') : undefined}
			/>
		{:else}
			<div class="flex flex-wrap items-center gap-3">
				<div class="min-w-0 flex-[1_1_11rem] md:basis-56">
					<Segmented
						label={t('mode.label')}
						class="w-full"
						value={mode}
						disabled={!known?.canChange}
						loading={busy && !charging}
						options={[
							{ value: 'normal', label: t('mode.normal'), testid: 'mode-normal' },
							{ value: 'fast', label: t('mode.fast'), testid: 'mode-fast' }
						]}
						onchange={(next) => void set(next as TaskMode)}
					/>
				</div>
				{#if known?.canZerg}
					<ZergButton beside class="flex-[0_0_auto] md:flex-[1_1_12rem]" label={t('mode.zergButton')} {charging} disabled={busy || charging} data-testid="zerg-start" onclick={() => void start()} />
				{/if}
			</div>
			<!-- Phone: one row only, so the description stays on the first screen (card-window-acceptance R2-B5). -->
			<p class="text-muted-foreground text-sm max-md:hidden">{t(mode === 'fast' ? 'mode.hint.fast' : 'mode.hint.normal')}</p>
			{#if known && !known.canChange}<LockNote sentence={t('mode.lock.edit')} testid="mode-lock" />{/if}
		{/if}
		{#if failed}
			<Message tone="error" data-testid="mode-failed">
				{t('mode.loadFailed')}
				{#snippet action()}<Button variant="outline" size="sm" onclick={() => tries++}>{t('common.retry')}</Button>{/snippet}
			</Message>
		{/if}
	</section>
{/if}
