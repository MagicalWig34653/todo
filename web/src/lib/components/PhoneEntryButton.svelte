<script lang="ts">
	import { onMount } from 'svelte';
	import { t } from '#lib/i18n/index.js';
	import { phoneEntry } from '#lib/phoneEntry.svelte.js';
	import type { PhoneFocus } from '#lib/phoneCall.js';
	import Phone from '@lucide/svelte/icons/phone';
	import TriangleAlert from '@lucide/svelte/icons/triangle-alert';

	/**
	 * "Mit dem Brain sprechen" (card 18ADA170). `sidebar`: row above the areas with the state line below; `header`: phone head,
	 * a pill with the words (`compact`: icon only when a project toolbar needs the room); `card`: on an open question, talks
	 * about exactly that one (`focus`); `head`: head of #brain. Only the sidebar says in a line what is missing. The entries of
	 * sidebar, header and #brain are never hidden (the tap explains); a question offers the button only when a conversation
	 * can start (card 5D150E0E).
	 */
	interface Props {
		variant: 'sidebar' | 'header' | 'card' | 'head';
		focus?: PhoneFocus;
		compact?: boolean;
	}
	let { variant, focus, compact = false }: Props = $props();

	onMount(() => void phoneEntry.load());

	const blocked = $derived(phoneEntry.state !== 'ready');
	const showNote = $derived(variant === 'sidebar' && phoneEntry.note !== null);
	// Unknown (still loading) is not "possible" here: the button must not appear and then vanish.
	const hidden = $derived(variant === 'card' && (phoneEntry.settings === null || blocked));
	const noteID = $derived(`phone-entry-note-${variant}-${focus?.id ?? 'x'}`);
	const label = $derived(variant === 'card' ? t('phone.button.question.a11y') : t('phone.button.a11y'));
	const classes = $derived(
		{
			sidebar: 'text-ui-accent-ink border-ui-accent/40 hover:bg-ui-accent-soft flex min-h-10 w-full items-center gap-2.5 rounded-lg border px-2.5 text-left text-sm font-semibold',
			header:
				'text-ui-accent-ink border-ui-accent/40 hover:bg-ui-accent-soft focus-visible:ring-ring/60 inline-flex min-h-[min(2.5rem,40px)] min-w-[min(2.5rem,40px)] items-center justify-center gap-2 rounded-full border px-[min(0.75rem,12px)] max-[359px]:px-0 text-sm font-semibold leading-tight outline-none focus-visible:ring-2 menu:hidden',
			card: 'text-ui-accent-ink border-ui-accent/40 hover:bg-ui-accent-soft inline-flex min-h-9 max-w-full items-center gap-2 rounded-lg border px-2.5 text-sm font-medium',
			head: 'text-ui-accent-ink border-ui-accent/40 hover:bg-ui-accent-soft inline-flex min-h-9 items-center gap-2 rounded-lg border px-3 text-sm font-medium'
		}[variant]
	);
</script>

{#snippet button()}
	<button
		type="button"
		class={classes}
		data-testid={variant === 'card' ? 'question-talk' : variant === 'head' ? 'brain-call' : 'phone-entry'}
		data-state={phoneEntry.state}
		aria-label={label}
		aria-describedby={showNote ? noteID : undefined}
		title={variant === 'header' ? t('phone.button') : undefined}
		onclick={() => phoneEntry.open(focus)}
	>
		<span class="relative shrink-0">
			<Phone class="size-[18px]" aria-hidden="true" />
			{#if variant === 'header' && phoneEntry.state === 'ready' && phoneEntry.macOffline}<span class="bg-warning absolute -top-0.5 -right-0.5 hidden size-2 rounded-full max-[359px]:block" aria-hidden="true"></span>{/if}
		</span>
		{#if !(variant === 'header' && compact)}
			<span class="flex min-w-0 flex-col items-start">
				<!-- Phone head: two lines, so "Assistent" fits beside it; below 360 px only the symbol and "Mac offline". -->
				<span class={['min-w-0', variant === 'header' ? 'text-left min-[360px]:max-sm:w-[5.5rem] max-sm:text-xs max-sm:leading-[1.15] max-[359px]:sr-only sm:truncate' : 'text-left [overflow-wrap:anywhere]']}>{t(variant === 'card' ? 'phone.button.question' : 'phone.button')}</span>
				{#if variant === 'header' && phoneEntry.state === 'ready' && phoneEntry.macOffline}<span class="text-muted-foreground text-xs font-normal max-[359px]:sr-only" data-testid="phone-entry-mac">{t('phone.entry.note.macOfflineShort')}</span>{/if}
			</span>
		{/if}
	</button>
{/snippet}

{#if hidden}
	<!-- no second button that cannot start a conversation -->
{:else if variant === 'sidebar' || variant === 'card'}
	<div class={['flex min-w-0 flex-col gap-1', variant === 'sidebar' && 'w-full']}>
		{@render button()}
		{#if showNote}
			<p id={noteID} class={['flex items-start gap-1.5 px-1 text-xs', blocked ? 'text-foreground/80' : 'text-muted-foreground']} data-testid="phone-entry-note" data-state={phoneEntry.state}>
				{#if blocked}<TriangleAlert class="text-warning mt-px size-3.5 shrink-0" aria-hidden="true" />{/if}
				<span>{t(phoneEntry.note as 'phone.entry.note.macOffline')}</span>
			</p>
		{/if}
	</div>
{:else}
	{@render button()}
{/if}
