<script lang="ts">
	import { onMount } from 'svelte';
	import { t } from '#lib/i18n/index.js';
	import { phoneEntry } from '#lib/phoneEntry.svelte.js';
	import type { PhoneFocus } from '#lib/phoneCall.js';
	import { TalkKey } from './ui/talk-key/index.js';
	import Phone from '@lucide/svelte/icons/phone';

	/**
	 * "Mit dem Brain sprechen" (card 18ADA170). `rail` and `bar`: the round talk key of the device rail (desktop) and of the
	 * day strip (phone); `card`: on an open question, talks about exactly that one (`focus`); `head`: head of #brain. When
	 * something is missing the key carries a dot, the rail names it in a word, and it is said on hover, to screen readers and on the tap; no line of warning
	 * stands in the navigation. The entries of rail, bar and #brain are never hidden (the tap explains); a question offers the
	 * button only when a conversation can start (card 5D150E0E).
	 */
	interface Props {
		variant: 'rail' | 'bar' | 'card' | 'head';
		focus?: PhoneFocus;
	}
	let { variant, focus }: Props = $props();

	onMount(() => void phoneEntry.load());

	const blocked = $derived(phoneEntry.state !== 'ready');
	const hasNote = $derived(variant === 'rail' && phoneEntry.note !== null);
	// Unknown (still loading) is not "possible" here: the button must not appear and then vanish.
	const hidden = $derived(variant === 'card' && (phoneEntry.settings === null || blocked));
	const noteID = $derived(`phone-entry-note-${variant}-${focus?.id ?? 'x'}`);
	const talk = $derived(variant === 'rail' || variant === 'bar');
	const macOfflineBar = $derived(variant === 'bar' && phoneEntry.state === 'ready' && phoneEntry.macOffline);
	const label = $derived(variant === 'card' ? t('phone.button.question.a11y') : t('phone.button.a11y'));
	const classes = $derived(
		{
			rail: 'w-full',
			bar: 'shrink-0',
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
			short={hasNote ? t(`phone.button.short.${phoneEntry.state === 'ready' ? 'macOffline' : phoneEntry.state}`) : t('phone.button.short')}
			small={variant === 'bar'}
			warning={hasNote || macOfflineBar}
			aria-describedby={hasNote || macOfflineBar ? noteID : undefined}
			title={hasNote ? `${t('phone.button')}: ${t(phoneEntry.note as 'phone.entry.note.macOffline')}` : macOfflineBar ? `${t('phone.button')}: ${t('phone.entry.note.macOffline')}` : t('phone.button')}
			onclick={() => phoneEntry.open(focus)}
		/>
		{#if hasNote}<span id={noteID} class="sr-only" data-testid="phone-entry-note" data-state={phoneEntry.state}>{t(phoneEntry.note as 'phone.entry.note.macOffline')}</span>{/if}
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
{:else}
	{@render button()}
{/if}
