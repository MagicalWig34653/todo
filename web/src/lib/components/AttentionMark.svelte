<script lang="ts">
	import { t } from '#lib/i18n/index.js';
	import { capCount, markParts, type Mark } from '#lib/sidebarAttention.js';
	import { workspace } from '#lib/workspace.svelte.js';
	import OctagonAlert from '@lucide/svelte/icons/octagon-alert';
	import MessageCircleQuestion from '@lucide/svelte/icons/message-circle-question-mark';
	import ClipboardCheck from '@lucide/svelte/icons/clipboard-check';
	import CloudOff from '@lucide/svelte/icons/cloud-off';
	import Rocket from '@lucide/svelte/icons/rocket';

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

	// Card 24F7DABC: blocking questions keep their own part with an octagon and their own words. Everything that waits is
	// yellow; red is kept for late (HITL 23.12.).
	const parts = $derived(markParts(mark));
	const blocking = $derived(parts.blocking > 0);
	const stale = $derived(workspace.attentionStale);
	// Card 6F74579B: waiting deploys have their own icon and words in a project row; "Für dich" counts them into its one number.
	const deploys = $derived(mark.deploys ?? 0);
	const asked = $derived(mark.count - deploys);
	const label = $derived(
		(all
			? blocking
				? t('sidebar.attention.allBlocking', { count: mark.count, blocking: mark.blocking })
				: t('sidebar.attention.all', { count: mark.count })
			: [
					asked === 0 ? '' : blocking ? t('sidebar.attention.blocking', { count: asked, blocking: mark.blocking }) : t('sidebar.attention.open', { count: asked }),
					deploys ? t('sidebar.attention.deploys', { count: deploys }) : ''
				].filter(Boolean).join('. ')) + (stale ? t('sidebar.attention.staleSuffix') : '')
	);
	const openShown = $derived(all ? mark.count - parts.blocking : parts.open);
	// Phone tab: tighter padding, so "⚠9+" and "9+" fit beside the icon without reaching the next tab (acceptance round 4).
	// Linux draws the numbers about 2.5 px wider than macOS: the warning octagon sits right at the number (it has its own
	// white space) and the pill is only as wide as "9+" needs.
	const base = 'inline-flex shrink-0 items-center justify-center rounded-full leading-none';
	const part = $derived([base, small ? 'h-[18px] min-w-4 px-0.5 text-[0.6875rem]' : all ? 'h-[25px] min-w-[25px] gap-0.5 px-[7px] font-mono text-[0.78125rem]' : 'h-5 min-w-5 gap-0.5 px-[3px] text-xs']);
	const blockingPart = $derived(small ? [base, 'h-[18px] min-w-4 pr-px text-[0.6875rem]'] : part);
	// Big numbers are capped (acceptance round 4): "9+" on the tab and in project rows (narrow: shared rows also carry the
	// owner and the task count), "99+" at "Für dich"; tooltip, screen reader words and the "Für dich" page keep the exact numbers.
	const max = $derived(small || !all ? 9 : 99);
	// Phone tab: 12px, the warning octagon was not recognisable at 10px (acceptance round 2).
	const icon = $derived(small || !all ? 'size-3 shrink-0' : 'size-3.5 shrink-0');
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
			<!-- Its own shape (an octagon) and its own words, not a colour of its own. -->
			<span class={[blockingPart, 'bg-signal text-signal-ink font-semibold']} data-part="blocking">
				<OctagonAlert class={icon} aria-hidden="true" data-icon="blocking" />
				<span aria-hidden="true">{capCount(all ? mark.count : one ? asked : parts.blocking, max)}</span>
			</span>
		{/if}
		<!-- "Für dich": one sum (nach Konzept 10.10); the octagon says that something blocks, the screen reader names both numbers. -->
		{#if openShown > 0 && !(one && blocking)}
			{#if all}
				<!-- "Für dich" counts more than questions and reviews: filled, without their icons, so it does not read like a project mark. -->
				<span class={[part, 'bg-signal text-signal-ink font-semibold']} data-part="open" data-kind="total">
					<span aria-hidden="true">{capCount(openShown, max)}</span>
				</span>
			{:else}
				<span class={[part, 'bg-signal text-signal-ink font-medium']} data-part="open" data-kind="project">
					{#if parts.icon === 'review'}<ClipboardCheck class={icon} aria-hidden="true" data-icon="review" />{:else if parts.icon === 'mixed'}<!-- Both kinds wait: both icons (two speech bubbles read as "Chat", acceptance round 2). --><MessageCircleQuestion class={icon} aria-hidden="true" data-icon="question" /><ClipboardCheck class={icon} aria-hidden="true" data-icon="review" />{:else}<MessageCircleQuestion class={icon} aria-hidden="true" data-icon="question" />{/if}
					<span aria-hidden="true">{capCount(openShown, max)}</span>
				</span>
			{/if}
		{/if}
		{#if deploys > 0 && !all}
			<span class={[part, 'text-foreground ring-foreground/40 font-semibold ring-1 ring-inset']} data-part="deploy">
				<Rocket class={icon} aria-hidden="true" data-icon="deploy" />
				<span aria-hidden="true">{capCount(deploys, max)}</span>
			</span>
		{/if}
		<span class="sr-only">{label}</span>
	</span>
{/if}
