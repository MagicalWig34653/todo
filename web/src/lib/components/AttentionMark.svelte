<script lang="ts">
	import { t } from '#lib/i18n/index.js';
	import { markParts, type Mark } from '#lib/sidebarAttention.js';
	import { workspace } from '#lib/workspace.svelte.js';
	import OctagonAlert from '@lucide/svelte/icons/octagon-alert';
	import MessageCircleQuestion from '@lucide/svelte/icons/message-circle-question-mark';
	import ClipboardCheck from '@lucide/svelte/icons/clipboard-check';
	import MessagesSquare from '@lucide/svelte/icons/messages-square';

	interface Props {
		mark: Mark;
		testid: string;
		class?: string;
		/** "Für dich": everything that waits for the person (also plans, confirmations, access requests), not only questions and reviews. */
		all?: boolean;
		/** Small version on the phone tab bar. */
		small?: boolean;
	}
	let { mark, testid, class: cls = '', all = false, small = false }: Props = $props();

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
	const part = $derived(['inline-flex shrink-0 items-center justify-center rounded-full leading-none', small ? 'h-4 min-w-4 gap-px px-1 text-[10px]' : 'h-5 min-w-5 gap-0.5 px-1 text-xs']);
	const icon = $derived(small ? 'size-2.5 shrink-0' : 'size-3.5 shrink-0');
</script>

{#if mark.count > 0}
	<span
		class={['inline-flex shrink-0 items-center gap-0.5 transition-opacity', stale && 'opacity-50', cls]}
		title={label}
		data-testid={testid}
		data-blocking={blocking ? 'true' : 'false'}
		data-count={mark.count}
		data-stale={stale ? 'true' : 'false'}
		data-tabular
	>
		{#if blocking}
			<!-- Its own colour and its own shape: an octagon, not only red. -->
			<span class={[part, 'bg-destructive text-background font-semibold']} data-part="blocking">
				<OctagonAlert class={icon} aria-hidden="true" data-icon="blocking" />
				<span aria-hidden="true">{parts.blocking}</span>
			</span>
		{/if}
		{#if parts.open > 0}
			{#if all}
				<!-- "Für dich" counts more than questions and reviews: filled, without their icons, so it does not read like a project mark. -->
				<span class={[part, 'bg-ui-accent text-ui-accent-foreground font-semibold']} data-part="open" data-kind="total">
					<span aria-hidden="true">{parts.open}</span>
				</span>
			{:else}
				<span class={[part, 'text-ui-accent-ink ring-ui-accent/45 font-medium ring-1 ring-inset']} data-part="open" data-kind="project">
					{#if parts.icon === 'review'}<ClipboardCheck class={icon} aria-hidden="true" data-icon="review" />{:else if parts.icon === 'mixed'}<MessagesSquare class={icon} aria-hidden="true" data-icon="mixed" />{:else}<MessageCircleQuestion class={icon} aria-hidden="true" data-icon="question" />{/if}
					<span aria-hidden="true">{parts.open}</span>
				</span>
			{/if}
		{/if}
		<span class="sr-only">{label}</span>
	</span>
{/if}
