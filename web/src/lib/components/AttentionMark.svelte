<script lang="ts">
	import { t } from '#lib/i18n/index.js';
	import { capCount, markParts, type Mark } from '#lib/sidebarAttention.js';
	import { workspace } from '#lib/workspace.svelte.js';
	import OctagonAlert from '@lucide/svelte/icons/octagon-alert';
	import MessageCircleQuestion from '@lucide/svelte/icons/message-circle-question-mark';
	import ClipboardCheck from '@lucide/svelte/icons/clipboard-check';
	import CloudOff from '@lucide/svelte/icons/cloud-off';

	interface Props {
		mark: Mark;
		testid: string;
		class?: string;
		/** "Für dich": everything that waits for the person (also plans, confirmations, access requests), not only questions and reviews. */
		all?: boolean;
		/** Draw one total instead of two parts (crowded rows with a "n neu" pill); words for screen readers stay as they are. */
		sum?: boolean;
		/** Small version on the phone tab bar. */
		small?: boolean;
	}
	let { mark, testid, class: cls = '', all = false, sum = false, small = false }: Props = $props();
	const one = $derived(all || sum);

	// Card 24F7DABC: blocking questions get their own red part with an icon and their own words; the rest stays quiet.
	const parts = $derived(markParts(mark));
	const blocking = $derived(parts.blocking > 0);
	const stale = $derived(workspace.attentionStale);
	const label = $derived(
		(all
			? blocking
				? t('sidebar.attention.allBlocking', { count: mark.count, blocking: mark.blocking })
				: t('sidebar.attention.all', { count: mark.count })
			: blocking
				? t('sidebar.attention.blocking', { count: mark.count, blocking: mark.blocking })
				: t('sidebar.attention.open', { count: mark.count })) + (stale ? t('sidebar.attention.staleSuffix') : '')
	);
	// Phone tab: tighter padding, so "⚠9+" and "9+" fit beside the icon without reaching the next tab (acceptance round 4).
	// Linux draws the numbers about 2.5 px wider than macOS: the warning octagon sits right at the number (it has its own
	// white space) and the pill is only as wide as "9+" needs.
	const base = 'inline-flex shrink-0 items-center justify-center rounded-full leading-none';
	const part = $derived([base, small ? 'h-[18px] min-w-4 px-0.5 text-[11px]' : 'h-5 min-w-5 gap-0.5 px-1 text-xs']);
	const blockingPart = $derived(small ? [base, 'h-[18px] min-w-4 pr-0.5 pl-px text-[11px]'] : part);
	// Big numbers are capped (acceptance round 4): "9+" on the tab and in project rows (narrow: shared rows also carry the
	// owner and the task count), "99+" at "Für dich"; tooltip, screen reader words and the "Für dich" page keep the exact numbers.
	const max = $derived(small || !all ? 9 : 99);
	// Phone tab: 12px, the warning octagon was not recognisable at 10px (acceptance round 2).
	const icon = $derived(small ? 'size-3 shrink-0' : 'size-3.5 shrink-0');
</script>

{#if mark.count > 0}
	<span
		class={['inline-flex shrink-0 items-center', small ? 'gap-px' : 'gap-0.5', cls]}
		title={label}
		data-testid={testid}
		data-blocking={blocking ? 'true' : 'false'}
		data-count={mark.count}
		data-stale={stale ? 'true' : 'false'}
		data-tabular
	>
		{#if stale && all && !small}
			<!-- Not current (reload failed): one icon at full colour on "Für dich" beside the words below it; the numbers keep full
			     contrast (acceptance round 2, no fading). Project rows keep their width (shared rows must fit), their words say it. -->
			<CloudOff class={['text-muted-foreground', icon]} aria-hidden="true" data-icon="stale" />
		{/if}
		{#if blocking}
			<!-- Its own colour and its own shape: an octagon, not only red. -->
			<span class={[blockingPart, 'bg-destructive text-background font-semibold']} data-part="blocking">
				<OctagonAlert class={icon} aria-hidden="true" data-icon="blocking" />
				<span aria-hidden="true">{capCount(one ? mark.count : parts.blocking, max)}</span>
			</span>
		{/if}
		<!-- "Für dich": one sum (nach Konzept 10.10); the octagon says that something blocks, the screen reader names both numbers. -->
		{#if parts.open > 0 && !(one && blocking)}
			{#if all}
				<!-- "Für dich" counts more than questions and reviews: filled, without their icons, so it does not read like a project mark. -->
				<span class={[part, 'bg-ui-accent text-ui-accent-foreground font-semibold']} data-part="open" data-kind="total">
					<span aria-hidden="true">{capCount(parts.open, max)}</span>
				</span>
			{:else}
				<span class={[part, 'text-ui-accent-ink ring-ui-accent/45 font-medium ring-1 ring-inset']} data-part="open" data-kind="project">
					{#if parts.icon === 'review'}<ClipboardCheck class={icon} aria-hidden="true" data-icon="review" />{:else if parts.icon === 'mixed'}<!-- Both kinds wait: both icons (two speech bubbles read as "Chat", acceptance round 2). --><MessageCircleQuestion class={icon} aria-hidden="true" data-icon="question" /><ClipboardCheck class={icon} aria-hidden="true" data-icon="review" />{:else}<MessageCircleQuestion class={icon} aria-hidden="true" data-icon="question" />{/if}
					<span aria-hidden="true">{capCount(parts.open, max)}</span>
				</span>
			{/if}
		{/if}
		<span class="sr-only">{label}</span>
	</span>
{/if}
