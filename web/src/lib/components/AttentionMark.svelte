<script lang="ts">
	import { t } from '#lib/i18n/index.js';
	import type { Mark } from '#lib/sidebarAttention.js';
	import OctagonAlert from '@lucide/svelte/icons/octagon-alert';
	import MessageCircleQuestion from '@lucide/svelte/icons/message-circle-question-mark';

	interface Props {
		mark: Mark;
		testid: string;
		/** Test id of the visible number alone (kept for older specs: `nav-count-forYou`). */
		countTestid?: string;
		class?: string;
		/** Words for everything that waits for the person ("Für dich"), not only questions and reviews. */
		all?: boolean;
	}
	let { mark, testid, countTestid, class: cls = '', all = false }: Props = $props();

	// Card 24F7DABC: blocking questions get their own colour plus an icon and their own words; the rest stays quiet.
	const blocking = $derived(mark.blocking > 0);
	const label = $derived(
		all
			? blocking
				? t('sidebar.attention.allBlocking', { count: mark.count, blocking: mark.blocking })
				: t('sidebar.attention.all', { count: mark.count })
			: blocking
				? t('sidebar.attention.blocking', { count: mark.count, blocking: mark.blocking })
				: t('sidebar.attention.open', { count: mark.count })
	);
</script>

{#if mark.count > 0}
	<span
		class={[
			'inline-flex h-5 min-w-5 shrink-0 items-center justify-center gap-0.5 rounded-full px-1.5 text-xs leading-none',
			blocking ? 'bg-destructive text-background font-semibold' : 'text-ui-accent-ink ring-ui-accent/45 font-medium ring-1 ring-inset',
			cls
		]}
		title={label}
		data-testid={testid}
		data-blocking={blocking ? 'true' : 'false'}
		data-tabular
	>
		<!-- The icon tells it apart from the grey task count next to it; blocking has its own shape, not only its own colour. -->
		{#if blocking}<OctagonAlert class="size-3.5 shrink-0" aria-hidden="true" data-icon="blocking" />{:else}<MessageCircleQuestion class="size-3 shrink-0" aria-hidden="true" data-icon="open" />{/if}
		<span aria-hidden="true" data-testid={countTestid}>{mark.count}</span>
		<span class="sr-only">{label}</span>
	</span>
{/if}
