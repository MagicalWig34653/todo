<script lang="ts">
	import type { DeviceLimits } from '#lib/api.js';
	import { DISK_STEPS, SHARE_STEPS, stepOf, TIMES } from '#lib/devices.js';
	import { t } from '#lib/i18n/index.js';
	import { Segmented } from '#lib/components/ui/segmented/index.js';
	import { TickSlider } from '#lib/components/ui/tick-slider/index.js';

	/** The four limits; `max` caps what can be chosen (from Todolino they can only be lowered). */
	let { value = $bindable(), max }: { value: DeviceLimits; max?: DeviceLimits } = $props();

	const rows = [
		{ key: 'cpu', label: 'devices.cpu', steps: SHARE_STEPS, unit: '%' },
		{ key: 'ram', label: 'devices.ram', steps: SHARE_STEPS, unit: '%' },
		{ key: 'disk', label: 'devices.diskSpace', steps: DISK_STEPS, unit: 'GB' }
	] as const;
	const stepsFor = (steps: readonly number[], key: 'cpu' | 'ram' | 'disk') => {
		const top = max?.[key];
		return top === undefined ? [...steps] : [...steps.filter((step) => step < top), top];
	};
	const times = $derived(TIMES.filter((time) => time !== 'night-idle' || value.when === time || max?.when === time));
</script>

<div class="grid gap-3">
	{#each rows as row (row.key)}
		{@const steps = stepsFor(row.steps, row.key)}
		<div data-testid="device-limit-{row.key}">
			<p class="mb-1 flex justify-between gap-2"><span>{t(row.label)}</span><b>{value[row.key]} {row.unit}</b></p>
			<TickSlider
				max={steps.length - 1}
				bind:value={() => stepOf(steps, value[row.key]), (step) => (value = { ...value, [row.key]: steps[step] })}
				aria-label={t(row.label)}
				aria-valuetext="{value[row.key]} {row.unit}"
			/>
		</div>
	{/each}
	<div>
		<p class="mb-1">{t('devices.when')}</p>
		<Segmented
			label={t('devices.when')}
			wrap={times.length > 3}
			options={times.map((time) => ({ value: time, label: t(`devices.when.${time}`), testid: `device-when-${time}` }))}
			bind:value={() => value.when, (when) => (value = { ...value, when: when ?? value.when })}
		/>
	</div>
</div>
