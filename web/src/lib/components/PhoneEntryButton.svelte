<script lang="ts">
	import { onMount } from 'svelte';
	import { t } from '#lib/i18n/index.js';
	import { phoneEntry } from '#lib/phoneEntry.svelte.js';
	import type { PhoneFocus } from '#lib/phoneCall.js';
	import { TalkKey } from './ui/talk-key/index.js';
	import Phone from '@lucide/svelte/icons/phone';
	import TriangleAlert from '@lucide/svelte/icons/triangle-alert';

	/**
	 * "Mit dem Brain sprechen" (card 18ADA170). `rail` and `bar`: the round talk key of the device rail (desktop)
	 * and of the bottom bar (phone); `note`: the line that says what is missing, shown at the top of the side panel; `card`: on an open question, talks
	 * about exactly that one (`focus`); `head`: head of #brain. Only the side panel says in a line what is missing. The entries of
	 * rail, bar and #brain are never hidden (the tap explains); a question offers the button only when a conversation
	 * can start (card 5D150E0E).
	 */
	interface Props {
		variant: 'rail' | 'bar' | 'note' | 'card' | 'head';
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
	const talk = $derived(variant === 'rail' || variant === 'bar');
	const macOfflineBar = $derived(variant === 'bar' && phoneEntry.state === 'ready' && phoneEntry.macOffline);
	const label = $derived(variant === 'card' ? t('phone.button.question.a11y') : t('phone.button.a11y'));
	const classes = $derived(
		{
			rail: 'w-full',
			bar: 'min-h-14 w-full justify-end',
			note: '',
			card: 'text-ui-accent-ink border-ui-accent/40 hover:bg-ui-accent-soft inline-flex min-h-9 max-w-full items-center gap-2 rounded-lg border px-2.5 text-sm font-medium',
			head: 'text-ui-accent-ink border-ui-accent/40 hover:bg-ui-accent-soft inline-flex min-h-9 items-center gap-2 rounded-lg border px-3 text-sm font-medium'
		}[variant]
	);
</script>

{#snippet button()}
	{#if talk}
		<TalkKey
			class={classes}
			data-testid="phone-entry"
			data-state={phoneEntry.state}
			{label}
			short={t('phone.button.short')}
			warning={hasNote || macOfflineBar}
			aria-describedby={hasNote || macOfflineBar ? noteID : undefined}
			title={hasNote ? `${t('phone.button')}: ${t(phoneEntry.note as 'phone.entry.note.macOffline')}` : macOfflineBar ? `${t('phone.button')}: ${t('phone.entry.note.macOffline')}` : t('phone.button')}
			onclick={() => phoneEntry.open(focus)}
		/>
		<!-- the bar has no room for the sentence; "Mac offline" stays readable for screen readers beside the dot -->
		{#if macOfflineBar}<span id={noteID} class="sr-only" data-testid="phone-entry-mac">{t('phone.entry.note.macOfflineShort')}</span>{/if}
	{:else}
		<button
			type="button"
			class={classes}
			data-testid={variant === 'card' ? 'question-talk' : 'brain-call'}
			data-state={phoneEntry.state}
			aria-label={label}
			onclick={() => phoneEntry.open(focus)}
		>
			<span class="relative shrink-0"><Phone class="size-[18px]" aria-hidden="true" /></span>
			<span class="flex min-w-0 flex-col items-start">
				<span class="min-w-0 text-left [overflow-wrap:anywhere]">{t(variant === 'card' ? 'phone.button.question' : 'phone.button')}</span>
			</span>
		</button>
	{/if}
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
