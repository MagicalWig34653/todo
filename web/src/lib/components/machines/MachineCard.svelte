<script lang="ts">
	import type { Machine } from '#lib/api.js';
	import { clockTime } from '#lib/clockTime.js';
	import { t } from '#lib/i18n/index.js';
	import { machineStatus } from '#lib/machines.js';
	import { Ticks } from '#lib/components/ui/ticks/index.js';

	/** One machine with what it last reported; a missing or old value reads "unbekannt" and its ticks stay empty. */
	let { machine, ref }: { machine: Machine; ref: Date } = $props();

	const COUNT = 24;
	const status = $derived(machineStatus(machine));
	const statusText = $derived(
		status === 'never' ? t('machines.statusNever')
		: status === 'stale' ? t('machines.statusStale', { time: clockTime(machine.reportedAt, ref) })
		: status === 'diskLow' ? t('machines.statusDiskLow')
		: machine.note || t(machine.kind === 'cloud' ? 'machines.statusCloud' : 'machines.statusOk')
	);
	const share = (used: number | undefined, total: number | undefined) => (used === undefined || !total ? null : Math.min(100, Math.round((used / total) * 100)));
	const round = (n: number) => Math.round(n).toLocaleString('de-DE');
	type Row = { label: string; percent: number | null; text: string | null; alert?: boolean };
	const rows = $derived.by((): Row[] => {
		const m = machine;
		if (m.kind === 'cloud') {
			return [{ label: t('machines.slots'), percent: share(m.slotsUsed, m.slotsTotal), text: m.slotsUsed === undefined ? null : m.slotsTotal ? `${m.slotsUsed}/${m.slotsTotal}` : `${m.slotsUsed}` }];
		}
		return [
			{ label: t('machines.cpu'), percent: m.cpuPercent === undefined ? null : Math.round(m.cpuPercent), text: m.cpuPercent === undefined ? null : `${Math.round(m.cpuPercent)} %` },
			{ label: t('machines.memory'), percent: share(m.memoryUsedGB, m.memoryTotalGB), text: m.memoryUsedGB === undefined ? null : m.memoryTotalGB === undefined ? `${round(m.memoryUsedGB)} GB` : `${round(m.memoryUsedGB)}/${round(m.memoryTotalGB)} GB` },
			{ label: t('machines.disk'), percent: share(m.diskFreeGB, m.diskTotalGB), text: m.diskFreeGB === undefined ? null : `${round(m.diskFreeGB)} GB`, alert: status === 'diskLow' }
		];
	});
	/** A low disk paints its remaining free ticks as an alarm; at least one, so that it is seen. */
	const alerts = (percent: number): Record<number, 'alert'> =>
		Object.fromEntries(Array.from({ length: Math.max(1, Math.round((percent / 100) * COUNT)) }, (_, i) => [i, 'alert' as const]));
</script>

<li class="surface-module @container min-w-0 rounded-[18px] p-3.5" data-testid="machine-card" data-machine={machine.key} data-status={status}>
	<h4 class="text-base font-semibold [overflow-wrap:anywhere]">{machine.name}</h4>
	<p class={['mb-2 text-[0.8125rem] [overflow-wrap:anywhere]', status === 'diskLow' ? 'text-destructive font-semibold' : 'text-muted-foreground']} data-testid="machine-status">{statusText}</p>
	<dl class="grid gap-1">
		{#each rows as row (row.label)}
			<div class="grid min-h-6 grid-cols-[4.75rem_minmax(0,1fr)_minmax(4.25rem,auto)] items-center gap-2 text-[0.8125rem] @max-[14rem]:grid-cols-[minmax(0,1fr)_auto]">
				<dt>{row.label}</dt>
				<dd class="min-w-0 @max-[14rem]:order-last @max-[14rem]:col-span-2">
					<Ticks percent={row.percent ?? 0} count={COUNT} marks={row.alert ? alerts(row.percent ?? 0) : {}} class="surface-well overflow-hidden rounded-[5px] px-1 py-0.5"
						aria-label={`${machine.name}: ${row.label}`} aria-valuetext={row.text ?? t('machines.unknown')} />
				</dd>
				<dd class={['text-right font-mono whitespace-nowrap', row.text === null && 'text-muted-foreground']}>{row.text ?? t('machines.unknown')}</dd>
			</div>
		{/each}
	</dl>
</li>
