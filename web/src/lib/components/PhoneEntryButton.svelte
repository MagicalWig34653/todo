<script lang="ts">
	import { onMount } from 'svelte';
	import { t } from '#lib/i18n/index.js';
	import { phoneEntry } from '#lib/phoneEntry.svelte.js';
	import type { PhoneFocus } from '#lib/phoneCall.js';
	import Mic from '@lucide/svelte/icons/mic';
	import Phone from '@lucide/svelte/icons/phone';
	import TriangleAlert from '@lucide/svelte/icons/triangle-alert';

	/**
	 * "Mit dem Brain sprechen" (card 18ADA170). `rail`: the round talk key of the device rail (desktop); `note`: the line that
	 * says what is missing, shown at the top of the side panel; `header`: phone head,
	 * a round symbol button (the words are the accessible name and the tooltip, Lino 20.12.); `card`: on an open question, talks
	 * about exactly that one (`focus`); `head`: head of #brain. Only the side panel says in a line what is missing. The entries of
	 * rail, header and #brain are never hidden (the tap explains); a question offers the button only when a conversation
	 * can start (card 5D150E0E).
	 */
	interface Props {
		variant: 'rail' | 'note' | 'header' | 'card' | 'head';
		focus?: PhoneFocus;
	}
	let { variant, focus }: Props = $props();

	onMount(() => void phoneEntry.load());

	const blocked = $derived(phoneEntry.state !== 'ready');
	const hasNote = $derived((variant === 'rail' || variant === 'note') && phoneEntry.note !== null);
	// Unknown (still loading) is not "possible" here: the button must not appear and then vanish.
	const hidden = $derived(variant === 'card' && (phoneEntry.settings === null || blocked));
	// Rail key and note line are two places on screen for one control, so they share the id.
	const noteID = $derived(`phone-entry-note-${variant === 'note' ? 'rail' : variant}-${focus?.id ?? 'x'}`);
	const macOfflineHeader = $derived(variant === 'header' && phoneEntry.state === 'ready' && phoneEntry.macOffline);
	const label = $derived(variant === 'card' ? t('phone.button.question.a11y') : t('phone.button.a11y'));
	const classes = $derived(
		{
			rail: 'talk-key group focus-visible:ring-ring/60 flex w-full flex-col items-center gap-1.5 rounded-2xl outline-none focus-visible:ring-2',
			note: '',
			header:
				'text-ui-accent-ink border-ui-accent/40 hover:bg-ui-accent-soft focus-visible:ring-ring/60 inline-flex size-[min(2.5rem,40px)] items-center justify-center rounded-full border outline-none focus-visible:ring-2 menu:hidden',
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
		aria-describedby={hasNote || macOfflineHeader ? noteID : undefined}
		title={variant === 'header'
			? macOfflineHeader ? `${t('phone.button')}: ${t('phone.entry.note.macOffline')}` : t('phone.button')
			: variant === 'rail'
				? hasNote ? `${t('phone.button')}: ${t(phoneEntry.note as 'phone.entry.note.macOffline')}` : t('phone.button')
				: undefined}
		onclick={() => phoneEntry.open(focus)}
	>
		{#if variant === 'rail'}
			<span class="talk-cap tactile bg-ui-accent text-ui-accent-foreground relative inline-flex size-13 items-center justify-center rounded-full">
				<Mic class="size-5" aria-hidden="true" />
				{#if hasNote}<span class="bg-warning ring-background absolute top-0 right-0 size-3 rounded-full ring-2" aria-hidden="true" data-testid="talk-key-warning"></span>{/if}
			</span>
			<span class="sr-only">{t('phone.button')}</span>
			<span class="text-muted-foreground font-mono text-[11px]" aria-hidden="true">{t('phone.button.short')}</span>
		{:else}
		<span class="relative shrink-0">
			<Phone class="size-[18px]" aria-hidden="true" />
			{#if variant === 'header' && phoneEntry.state === 'ready' && phoneEntry.macOffline}<span class="bg-warning absolute -top-0.5 -right-0.5 size-2 rounded-full" aria-hidden="true"></span>{/if}
		</span>
		{#if variant === 'header'}
			<!-- Symbol only: the words are the accessible name; "Mac offline" stays readable for screen readers beside the dot. -->
			{#if macOfflineHeader}<span id={noteID} class="sr-only" data-testid="phone-entry-mac">{t('phone.entry.note.macOfflineShort')}</span>{/if}
		{:else}
			<span class="flex min-w-0 flex-col items-start">
				<span class="min-w-0 text-left [overflow-wrap:anywhere]">{t(variant === 'card' ? 'phone.button.question' : 'phone.button')}</span>
			</span>
		{/if}
		{/if}
	</button>
{/snippet}

{#if hidden}
	<!-- no second button that cannot start a conversation -->
{:else if variant === 'note'}
	{#if hasNote}
		<p id={noteID} class={['flex items-start gap-1.5 px-1 text-xs', blocked ? 'text-foreground/80' : 'text-muted-foreground']} data-testid="phone-entry-note" data-state={phoneEntry.state}>
			{#if blocked}<TriangleAlert class="text-warning mt-px size-3.5 shrink-0" aria-hidden="true" />{/if}
			<span>{t(phoneEntry.note as 'phone.entry.note.macOffline')}</span>
		</p>
	{/if}
{:else}
	{@render button()}
{/if}
