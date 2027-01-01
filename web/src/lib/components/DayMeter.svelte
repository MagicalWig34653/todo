<script lang="ts">
	import { api } from '#lib/api.js';
	import { Ticks } from './ui/ticks/index.js';
	import Popover from './app/Popover.svelte';
	import MenuItem from './app/MenuItem.svelte';
	import { useSeatsData } from '#lib/seatsData.svelte.js';
	import { isStale, withInstant } from '#lib/seats.js';
	import { apportion, loadPercent, RAIL_GAUGES, seatTally, type RailGauge } from '#lib/railGauge.js';
	import { clockTime } from '#lib/clockTime.js';
	import { theme } from '#lib/theme.svelte.js';
	import { dayProgress } from '#lib/counts.js';
	import { filledDots } from '#lib/dotMeter.js';
	import { t } from '#lib/i18n/index.js';
	import { workspace } from '#lib/workspace.svelte.js';

	/**
	 * Day gauge: how much of today's work is done, as black ticks with a yellow one for "now". On the device rail a column
	 * filling from the bottom, and a key: the person chooses what it shows (today, the agents' seats or their load; card A7041CE6).
	 * `strip`: the lying form for phones, `count` ticks wide, display only. The numbers are the accessible name.
	 */
	let { strip = false, count = 36 }: { strip?: boolean; count?: number } = $props();
	/** The rail shows as many ticks as fit, up to the 44 of the draft (4 px each, 5 px apart). */
	const MAX = 44;
	let room = $state(0);
	const ticks = $derived(strip ? count : Math.max(0, Math.min(MAX, Math.floor((room + 5) / 9))));
	// The day changes under an open app: read the clock again every minute.
	let now = $state(new Date());
	$effect(() => {
		const timer = setInterval(() => (now = new Date()), 60_000);
		return () => clearInterval(timer);
	});
	const day = $derived(dayProgress(workspace.tasks, now));
	const percent = $derived(day.total ? (day.done / day.total) * 100 : 0);
	const loaded = $derived(workspace.tasksLoaded);
	/** The yellow tick stands on the first open one; a finished day has none. */
	const marks = $derived<Record<number, 'signal'>>(loaded && day.total > 0 && day.done < day.total ? { [filledDots(percent, ticks)]: 'signal' } : {});
	const label = $derived(!loaded ? t('common.loading') : day.total ? t('day.label', { done: day.done, total: day.total }) : t('day.labelNone'));

	// The rail only: the phone strip reads no seats. The first read waits for the first content of the page.
	// svelte-ignore state_referenced_locally
	const seats = strip ? null : useSeatsData({ deferred: true });
	// The gauge is not part of the first screen (cold start budget), so it reads once that is through. Outside the effect's
	// tracking: load() reads the data it then writes, and every answer would ask again.
	$effect(() => {
		if (seats && loaded) void api.whenQuiet().then(() => seats.load());
	});
	const snapshot = $derived(seats?.data?.snapshot ?? null);
	const tally = $derived(snapshot ? seatTally(seats?.data?.instant ? withInstant(snapshot.seats, seats.data.instant) : snapshot.seats, snapshot.header) : null);
	const reported = $derived(!!tally && tally.total > 0);
	/** Loading keeps the chosen view with pending ticks; without reported seats the rail shows today. */
	const waiting = $derived(!!seats && theme.gauge !== 'day' && !seats.data && !seats.failed);
	const shown = $derived<RailGauge>(reported || waiting ? theme.gauge : 'day');
	const stale = $derived(shown !== 'day' && !!snapshot && (isStale(snapshot, seats!.ref) || seats!.failed));

	const counted = (key: 'working' | 'waiting' | 'stuck', n: number) => t(n === 1 ? `gauge.${key}.one` : `gauge.${key}`, { count: n });
	const seatLabel = $derived.by(() => {
		if (!tally) return t('gauge.seatsLoading');
		const text =
			shown === 'load'
				? t('gauge.loadLabel', { percent: loadPercent(tally) })
				: [counted('working', tally.working), counted('waiting', tally.waiting), counted('stuck', tally.stuck), t('gauge.free', { count: tally.free }), ...(tally.blocked ? [t('gauge.blocked', { count: tally.blocked })] : [])].join(', ');
		return stale ? `${text}. ${t('gauge.stale', { time: clockTime(snapshot!.updatedAt, seats!.ref) })}` : text;
	});
	const railLabel = $derived(t('gauge.choose', { label: shown === 'day' ? label : seatLabel }));

	/** Agents: two ticks per row, one per seat, from the bottom: at work, waiting, stuck, free (blocked ones are pale too). */
	const agentTicks = $derived.by(() => {
		if (!tally) return { count: ticks, marks: {} as Record<number, 'ok' | 'signal' | 'alert'> };
		const [ok, wait, bad, off] = apportion([tally.working, tally.waiting, tally.stuck, tally.free + tally.blocked], Math.max(1, Math.floor((room + 5) / 9)) * 2);
		const tones = [...Array<'ok'>(ok!).fill('ok'), ...Array<'signal'>(wait!).fill('signal'), ...Array<'alert'>(bad!).fill('alert')];
		return { count: tones.length + off!, marks: Object.fromEntries(tones.map((tone, i) => [i, tone])) as Record<number, 'ok' | 'signal' | 'alert'> };
	});

	const options = $derived(reported ? RAIL_GAUGES : RAIL_GAUGES.slice(0, 1));
	/** Arrow keys walk through the choices; the checked one has the focus when the menu opens. */
	function menuKeys(e: KeyboardEvent) {
		const items = [...(e.currentTarget as HTMLElement).querySelectorAll<HTMLElement>('[role="menuitemradio"]')];
		const at = items.indexOf(document.activeElement as HTMLElement);
		const to = { ArrowDown: at + 1, ArrowUp: at - 1, Home: 0, End: items.length - 1 }[e.key];
		if (to === undefined) return;
		e.preventDefault();
		items[(to + items.length) % items.length]?.focus();
	}
	function focusChecked(menu: HTMLElement) {
		// The panel is placed one or more frames later, and focus() on a hidden item does nothing: try until it sits.
		// While the seats load the chosen view is not among the choices: then the first one has the focus.
		let frame = 0;
		const grab = (left: number) => {
			const item = menu.querySelector<HTMLElement>('[aria-checked="true"]') ?? menu.querySelector<HTMLElement>('[role="menuitemradio"]');
			item?.focus();
			if (document.activeElement !== item && left > 0) frame = requestAnimationFrame(() => grab(left - 1));
		};
		frame = requestAnimationFrame(() => grab(60));
		return () => cancelAnimationFrame(frame);
	}
</script>

{#if strip}
	<!-- "Heute" goes first when the strip is narrow; the column never grows past its place. -->
	<div class="@container grid min-w-0 flex-1 cursor-default grid-cols-[minmax(0,1fr)] gap-[5px] select-none" role="img" aria-label={label} title={label} data-testid="day-meter">
		<span class="flex flex-wrap justify-between gap-x-2 font-mono text-[length:min(0.75rem,12px)] leading-tight" aria-hidden="true">
			<span class={['text-muted-foreground whitespace-nowrap', loaded && !day.total ? '@max-[9rem]:hidden' : '@max-[7rem]:hidden']}>{t('day.title')}</span>
			{#if loaded && day.total}<span class="text-foreground"><span data-testid="day-done">{day.done}</span>&nbsp;{t('day.of', { total: day.total })}</span>
			{:else if loaded}<span class="text-foreground">{t('day.none')}</span>{/if}
		</span>
		<Ticks class="justify-between gap-px [&_i]:h-3.5 [&_i]:w-[3.5px] max-[22rem]:[&_i]:w-[2.5px]" count={ticks} {percent} {marks} loading={!loaded} aria-hidden="true" />
	</div>
{:else}
	<div class="device-well flex min-h-0 w-12 flex-1 flex-col overflow-hidden select-none xl:w-[3.375rem]">
		<Popover
			label={railLabel}
			title={railLabel}
			beside
			testid="day-meter"
			class="hover:bg-accent aria-expanded:bg-accent flex min-h-0 w-full flex-1 cursor-pointer flex-col items-center gap-3 overflow-hidden rounded-[inherit] py-3.5"
			panelClass="w-64"
		>
			{#snippet trigger()}
				<span class="text-muted-foreground font-mono text-xs" aria-hidden="true">{shown === 'day' ? t('day.title') : shown === 'agents' ? t('gauge.agents') : t('gauge.load.caption')}</span>
				<!-- Bottom up: the first tick is the lowest one; a low window shows fewer. -->
				<span class={['flex min-h-0 w-full flex-1 items-center justify-center overflow-hidden', stale && 'opacity-45']} bind:clientHeight={room} aria-hidden="true">
					{#if shown === 'day'}
						<Ticks class="h-auto gap-[5px] [&_i]:h-1 [&_i]:w-[22px]" vertical count={ticks} {percent} {marks} loading={!loaded} />
					{:else if shown === 'load'}
						<Ticks class="h-auto gap-[5px] [&_i]:h-1 [&_i]:w-[22px]" vertical count={ticks} percent={tally ? loadPercent(tally) : 0} loading={!tally} />
					{:else}
						<Ticks class="h-auto w-[34px] flex-row flex-wrap-reverse content-center justify-start gap-x-1 gap-y-[5px] [&_i]:h-1 [&_i]:w-[15px]" vertical count={agentTicks.count} percent={0} marks={agentTicks.marks} loading={!tally} />
					{/if}
				</span>
				<span class={['flex flex-col items-center text-center leading-tight', stale && 'opacity-45']} aria-hidden="true">
					{#if shown === 'day'}
						{#if loaded && day.total}
							<span class="text-[1.375rem] leading-[1.1] font-light tabular-nums" data-testid="day-done">{day.done}</span>
							<span class="text-muted-foreground font-mono text-xs">{t('day.of', { total: day.total })}</span>
						{:else if loaded}
							<span class="text-muted-foreground font-mono text-xs">{t('day.none')}</span>
						{/if}
					{:else if tally}
						<span class="text-[1.375rem] leading-[1.1] font-light tabular-nums" data-testid="gauge-figure">{shown === 'load' ? loadPercent(tally) : tally.working}</span>
						<span class="text-muted-foreground font-mono text-xs">{shown === 'load' ? t('gauge.percent') : t('gauge.of', { total: tally.total })}</span>
					{/if}
				</span>
			{/snippet}
			{#snippet children(close)}
				<div role="menu" tabindex="-1" aria-label={t('gauge.question')} onkeydown={menuKeys} {@attach focusChecked}>
					<p class="px-2.5 py-1.5 text-sm font-semibold" role="presentation">{t('gauge.question')}</p>
					{#each options as option (option)}
						<MenuItem checked={shown === option} testid="gauge-{option}" onclick={() => { theme.setGauge(option); close(); }}>
							<span class="flex min-w-0 flex-1 flex-col py-1.5">
								<span>{t(`gauge.${option}`)}</span>
								<span class="text-muted-foreground text-[0.8125rem] leading-snug">{t(`gauge.${option}.hint`)}</span>
							</span>
						</MenuItem>
					{/each}
				</div>
				{#if !reported}
					<p class="text-muted-foreground px-2.5 py-1.5 text-[0.8125rem]" data-testid="gauge-hint">
						{seats?.failed ? t('gauge.failed') : seats?.data ? t('gauge.noSeats') : t('gauge.seatsLoading')}
					</p>
				{/if}
			{/snippet}
		</Popover>
	</div>
{/if}
