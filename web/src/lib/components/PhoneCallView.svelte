<script lang="ts">
	import { phoneEntry } from '#lib/phoneEntry.svelte.js';
	import { onDestroy, onMount } from 'svelte';
	import { t } from '#lib/i18n/index.js';
	import { capsuleTone, euro, euroSpoken, phase, routeName, type PhoneFailure, type PhoneFocus } from '#lib/phoneCall.js';
	import { PhoneSession } from '#lib/phoneSession.svelte.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import Cloud from '@lucide/svelte/icons/cloud';
	import TriangleAlert from '@lucide/svelte/icons/triangle-alert';
	import LoaderCircle from '@lucide/svelte/icons/loader-circle';
	import Lock from '@lucide/svelte/icons/lock';
	import WifiOff from '@lucide/svelte/icons/wifi-off';
	import AudioLines from '@lucide/svelte/icons/audio-lines';
	import Volume2 from '@lucide/svelte/icons/volume-2';
	import Ellipsis from '@lucide/svelte/icons/ellipsis';
	import MicOff from '@lucide/svelte/icons/mic-off';
	import Keyboard from '@lucide/svelte/icons/keyboard';
	import PhoneOff from '@lucide/svelte/icons/phone-off';
	import Check from '@lucide/svelte/icons/check';
	import Forward from '@lucide/svelte/icons/forward';
	import Clock from '@lucide/svelte/icons/clock';
	import Info from '@lucide/svelte/icons/info';
	import X from '@lucide/svelte/icons/x';

	/**
	 * Conversation screen, variant A "Plakette oben" (concept 046BF783 3.2 to 3.7, first stage of PR #35: only the route
	 * OpenAI). Covers the brain view; title and duration on top, the route capsule below, hints, the status in the middle with
	 * the current agenda entry, three round buttons at the bottom. `onclose` returns to #brain.
	 */
	let { onclose, focus }: { onclose: () => void; focus?: PhoneFocus } = $props();

	let call = $state(new PhoneSession());
	const view = $derived(call.view);
	const now = $derived(phase(view));
	const ended = $derived(now === 'ended');
	const usage = $derived(view.usage);
	const tone = $derived(capsuleTone(usage));
	const rest = $derived(usage ? Math.max(0, usage.limitCents - usage.usedCents) : 0);
	let hintClosed = $state(false);
	let typing = $state(false);
	let typed = $state('');
	let seconds = $state(0);
	let field = $state<HTMLTextAreaElement>();
	let root = $state<HTMLElement>();

	// The route comes from the server (`route`), never fixed here: the local route will appear at the same place.
	const route = $derived(routeName(call.conversation?.route));
	const capsuleText = $derived(now === 'connecting' ? t('phone.badge.connecting') : usage ? `${route} · ${usage.label}` : route);
	const capsuleLabel = $derived(
		now === 'connecting'
			? t('phone.badge.connecting')
			: !usage
				? t('phone.badge.a11yUnknown', { route })
				: tone === 'warning'
					? t('phone.badge.a11yWarning', { route, used: euroSpoken(usage.usedCents), limit: euroSpoken(usage.limitCents), rest: euroSpoken(rest) })
					: t('phone.badge.a11y', { route, used: euroSpoken(usage.usedCents), limit: euroSpoken(usage.limitCents) })
	);
	const status = $derived.by(() => {
		if (view.muted && !ended) return { icon: MicOff, text: t('phone.status.muted') };
		switch (now) {
			case 'connecting':
				return { icon: Ellipsis, text: t('phone.status.connecting') };
			case 'speaking':
				return { icon: Volume2, text: t('phone.status.speaking') };
			case 'waiting':
				return { icon: Ellipsis, text: t('phone.status.waiting') };
			case 'reconnecting':
				return { icon: WifiOff, text: t('phone.status.reconnecting') };
			default:
				return { icon: AudioLines, text: t('phone.status.listening') };
		}
	});
	const failureText = (f: PhoneFailure) => t(`phone.failure.${f}`);
	const timer = $derived(`${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`);

	let tick: ReturnType<typeof setInterval> | undefined;
	onMount(() => {
		root?.focus();
		void call.start(focus);
		// The duration starts with Z2 (concept 3.2, Ladezustand).
		tick = setInterval(() => {
			if (!ended && now !== 'connecting') seconds += 1;
		}, 1000);
		const esc = (e: KeyboardEvent) => e.key === 'Escape' && ended && onclose();
		window.addEventListener('keydown', esc);
		return () => window.removeEventListener('keydown', esc);
	});
	onDestroy(() => {
		clearInterval(tick);
		call.close();
	});

	/** After a failure: a fresh call, same screen. */
	function retry() {
		call.close();
		call = new PhoneSession();
		seconds = 0;
		void call.start();
	}

	async function sendTyped() {
		const text = typed;
		typed = '';
		typing = false;
		await call.answer(text);
	}
	function toggleKeyboard() {
		typing = !typing;
		if (typing) queueMicrotask(() => field?.focus());
	}
</script>

<div
	bind:this={root}
	class="bg-background fixed inset-0 z-[70] flex flex-col overflow-y-auto outline-none"
	role="dialog"
	aria-modal="true"
	aria-labelledby="phone-title"
	tabindex="-1"
	data-testid="phone-call"
	data-state={view.state}
	data-playing={call.playing ? 'true' : 'false'}
	data-conversation={call.conversation?.id ?? ''}
>
	<div class="mx-auto flex w-full max-w-xl flex-1 flex-col gap-4 px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1rem,env(safe-area-inset-bottom))] sm:px-6 sm:pt-8">
		<header class="flex items-baseline justify-between gap-3">
			<h2 id="phone-title" class="text-2xl font-semibold tracking-tight">{t('phone.title')}</h2>
			{#if !ended}<span class="text-muted-foreground font-mono text-sm tabular-nums" data-testid="phone-timer">{timer}</span>{/if}
		</header>

		{#if !ended}
			<div class="flex justify-center">
				<div
					class={[
						'inline-flex max-w-full items-center gap-2 rounded-tag border px-3.5 py-1.5 text-sm font-medium',
						tone === 'warning' ? 'border-warning/50 bg-warning-soft text-warning-ink' : 'bg-card text-foreground'
					]}
					role="status"
					aria-label={capsuleLabel}
					data-testid="phone-badge"
					data-tone={tone}
				>
					{#if now === 'connecting'}
						<LoaderCircle class="size-4 shrink-0 animate-spin motion-reduce:animate-none" aria-hidden="true" />
					{:else if tone === 'warning'}
						<TriangleAlert class="text-warning-ink size-4 shrink-0" aria-hidden="true" />
					{:else}
						<Cloud class="text-call size-4 shrink-0" aria-hidden="true" />
					{/if}
					<span class="truncate" aria-hidden="true">{capsuleText}</span>
				</div>
			</div>

			<div class="flex flex-col gap-2 empty:hidden">
				{#if usage?.warning && !hintClosed}
					<button
						type="button"
						class="text-muted-foreground hover:bg-accent flex w-full items-start gap-2 rounded-lg px-2 py-1.5 text-left text-[0.8125rem]"
						aria-label={`${t('phone.hint.limit', { rest: euro(rest) })} ${t('phone.hint.dismiss')}`}
						data-testid="phone-hint-limit"
						onclick={() => (hintClosed = true)}
					>
						<TriangleAlert class="text-warning-ink mt-0.5 size-4 shrink-0" aria-hidden="true" />
						<span class="flex-1">{t('phone.hint.limit', { rest: euro(rest) })}</span>
						<X class="mt-0.5 size-3.5 shrink-0 opacity-60" aria-hidden="true" />
					</button>
				{/if}
				{#if call.conversation?.localOnlyNotice && call.conversation.localOnlyNoticeText}
					<p class="text-muted-foreground flex items-start gap-2 px-2 text-[0.8125rem]" data-testid="phone-hint-kubus">
						<Lock class="mt-0.5 size-4 shrink-0" aria-hidden="true" />{call.conversation.localOnlyNoticeText}
					</p>
				{/if}
				{#if (call.conversation?.agenda?.localOnlySkipped ?? 0) > 0}
					<p class="text-muted-foreground flex items-start gap-2 px-2 text-[0.8125rem]" data-testid="phone-hint-skipped">
						<Lock class="mt-0.5 size-4 shrink-0" aria-hidden="true" />{t('phone.hint.skipped', { count: call.conversation?.agenda?.localOnlySkipped ?? 0 })}
					</p>
				{/if}
				{#if call.actionFailed}
					<p class="text-destructive flex items-start gap-2 px-2 text-[0.8125rem]" role="alert">
						<WifiOff class="mt-0.5 size-4 shrink-0" aria-hidden="true" />{t('phone.hint.actionFailed')}
					</p>
				{/if}
			</div>
		{/if}

		<div class="flex flex-1 flex-col items-center gap-5 py-2">
			{#if ended}
				<div class="flex w-full flex-col items-center gap-3 pt-6 text-center" data-testid="phone-ended">
					{#if view.failure}
						<TriangleAlert class="text-warning-ink size-11" aria-hidden="true" />
						<h3 class="text-lg font-semibold" data-testid="phone-failure-title">{t(`phone.failure.title.${view.failure}`)}</h3>
						<p class="max-w-md" role="alert" data-testid="phone-failure">{failureText(view.failure)}</p>
						{#if view.failureDetail}
							<p class="text-muted-foreground text-sm select-text" data-testid="phone-failure-detail">{t('phone.failure.detail', { detail: view.failureDetail })}</p>
						{/if}
					{:else}
						<PhoneOff class="text-call size-11" aria-hidden="true" />
						<h3 class="text-lg font-semibold">{t('phone.ended.title')}</h3>
						{#if view.endReason === 'grenze'}<p class="max-w-md">{t('phone.ended.limit')}</p>{/if}
						<p class="text-muted-foreground text-sm">{t('phone.ended.counts', { saved: view.savedCount, later: view.laterCount })}</p>
						{#if view.summary}
							<p class="bg-card w-full rounded-xl border p-3.5 text-left text-sm whitespace-pre-wrap" data-testid="phone-summary">{view.summary}</p>
							<p class="text-muted-foreground text-[0.8125rem]">{t('phone.ended.inBrain')}</p>
						{/if}
					{/if}
				</div>
			{:else}
				{@const Icon = status.icon}
				<div class="flex flex-col items-center gap-2 pt-2">
					<Icon
						class={['text-call size-11', !view.muted && (now === 'listening' || now === 'speaking') && 'motion-safe:animate-pulse']}
						aria-hidden="true"
					/>
					<p class="text-center text-base font-semibold" role="status" aria-live="polite" data-testid="phone-status">{status.text}</p>
					<p class="text-muted-foreground text-center text-[0.8125rem]" data-testid="phone-hint-ask">{t(view.answer && view.orderPending ? 'phone.order.hint' : 'phone.hint.ask')}</p>
					{#if phoneEntry.macOffline}<p class="text-muted-foreground text-center text-[0.8125rem]" data-testid="phone-hint-mac">{t('phone.entry.note.macOffline')}</p>{/if}
				</div>

				<!-- The region exists before the text, so a screen reader announces a new answer also when the voice is muted. -->
				<div class="w-full empty:hidden" aria-live="polite">
					{#if view.answer}
						<article class="bg-card shadow-card flex w-full flex-col gap-1.5 rounded-2xl border p-4 [overflow-wrap:anywhere]" data-testid="phone-answer">
							{#if view.question}<p class="text-muted-foreground text-[0.8125rem]" data-testid="phone-asked">{t('phone.asked', { question: view.question })}</p>{/if}
							<p class="text-muted-foreground text-[0.8125rem] font-semibold">{t('phone.answer')}</p>
							<p class="whitespace-pre-wrap">{view.answer}</p>
							{#if view.orderPending}
								<div class="flex flex-wrap gap-2 pt-1">
									<Button size="lg" data-testid="phone-order-yes" onclick={() => call.control('confirm_order')}>{t('phone.order.yes')}</Button>
									<Button size="lg" variant="outline" data-testid="phone-order-no" onclick={() => call.control('reject_order')}>{t('phone.no')}</Button>
								</div>
							{/if}
						</article>
					{/if}
				</div>
				{#if view.answer && view.item}
					<!-- One thing at a time: the answer and the open entry never stand next to each other. -->
					<Button variant="outline" size="lg" data-testid="phone-answer-back" onclick={() => call.closeAnswer()}>{t('phone.answer.back')}</Button>
				{:else if !view.item && now !== 'connecting' && now !== 'reconnecting' && (call.conversation?.agenda?.open ?? 0) > 0}
					<Button variant="outline" size="lg" data-testid="phone-agenda-start" onclick={() => call.control('next')}>
						<Forward class="size-4" aria-hidden="true" />{t('phone.agenda.start')}
					</Button>
				{/if}

				{#if view.item && !view.answer}
					{@const item = view.item}
					<article class="bg-card shadow-card flex w-full flex-col gap-2.5 rounded-2xl border p-4 [overflow-wrap:anywhere]" data-testid="phone-item">
						<p class="text-muted-foreground text-[0.8125rem]">{[item.project, item.task].filter(Boolean).join(' · ')}</p>
						{#if item.total > 0}
							<p class="text-muted-foreground text-[0.8125rem] font-semibold">
								{t(item.kind === 'review' ? 'phone.item.review' : 'phone.item.question', { position: item.position, total: item.total })}
							</p>
						{/if}
						<p class="font-semibold" data-testid="phone-item-text">{item.text}</p>
						{#if view.saved}
							<p class="flex items-center gap-1.5 text-sm font-medium text-success" data-testid="phone-saved">
								<Check class="size-4" aria-hidden="true" />{t('phone.saved')}
							</p>
						{:else if view.proposal}
							<p data-testid="phone-proposal">{view.proposal}</p>
							<div class="flex flex-wrap gap-2">
								<Button size="lg" onclick={() => call.confirm()}>{t('phone.yes')}</Button>
								<Button size="lg" variant="outline" onclick={() => call.reject()}>{t('phone.no')}</Button>
							</div>
						{:else}
							<ul class="flex flex-col gap-2">
								{#each item.options as option (option.key)}
									{@const recommended = option.key === item.recommended}
									<li>
										<button
											type="button"
											class="hover:bg-accent focus-visible:ring-ring flex min-h-11 w-full items-baseline gap-2.5 rounded-xl border px-3.5 py-2.5 text-left text-sm focus-visible:ring-2 focus-visible:outline-none"
											data-testid={`phone-option-${option.key}`}
											data-recommended={recommended ? 'true' : 'false'}
											onclick={() => call.choose(option.key)}
										>
											<span class="font-bold">{option.key}</span>
											<span class="flex flex-1 flex-col">
												<span>{option.label}</span>
												{#if recommended && !/empfehlung/i.test(option.label)}
													<span class="text-muted-foreground text-[0.75rem]">{t('phone.recommended')}</span>
												{/if}
											</span>
										</button>
									</li>
								{/each}
							</ul>
						{/if}
						<div class="flex flex-wrap gap-2 pt-1">
							<Button variant="outline" size="sm" data-testid="phone-control-next" onclick={() => call.control('next')}>
								<Forward class="size-4" aria-hidden="true" />{t('phone.next')}
							</Button>
							<Button variant="outline" size="sm" data-testid="phone-control-later" onclick={() => call.control('later')}>
								<Clock class="size-4" aria-hidden="true" />{t('phone.later')}
							</Button>
							<Button variant="outline" size="sm" data-testid="phone-control-explain" onclick={() => call.control('explain')}>
								<Info class="size-4" aria-hidden="true" />{t('phone.explain')}
							</Button>
						</div>
					</article>
				{/if}
			{/if}
		</div>

		{#if ended}
			{#if view.failure}
				<!-- Same two ways as the app: retry (not without the right, against an old server or without a sign-in) and write. -->
				{@const canRetry = view.failure !== 'notAllowed' && view.failure !== 'serverTooOld' && view.failure !== 'signedOut'}
				{#if canRetry}
					<Button size="lg" class="w-full" data-testid="phone-retry" onclick={retry}>{t('phone.retry')}</Button>
				{/if}
				<!-- Signed out nothing can be written, so that screen only closes. -->
				<Button size="lg" variant={canRetry ? 'outline' : 'default'} class="w-full" onclick={onclose}>{t(view.failure === 'signedOut' ? 'phone.done' : 'phone.write')}</Button>
			{:else}
				<Button size="lg" class="w-full" onclick={onclose}>{t('phone.done')}</Button>
			{/if}
		{:else}
			{#if typing}
				<form class="flex items-end gap-2" onsubmit={(e) => { e.preventDefault(); void sendTyped(); }}>
					<textarea
						bind:this={field}
						bind:value={typed}
						rows="2"
						class="border-input bg-background focus-visible:ring-ring min-h-11 flex-1 resize-none rounded-lg border px-3 py-2 text-sm focus-visible:ring-2 focus-visible:outline-none"
						placeholder={t('phone.type.placeholder')}
						aria-label={t('phone.type.placeholder')}
						data-testid="phone-type"
					></textarea>
					<Button type="submit" disabled={!typed.trim() || !view.item}>{t('phone.type.send')}</Button>
				</form>
			{/if}
			<div class="flex items-start justify-center gap-6 pt-2">
				{@render round(t('phone.mute'), view.muted ? t('phone.mute.off') : t('phone.mute.on'), MicOff, view.muted, false, now === 'connecting', () => call.toggleMute(), 'phone-mute')}
				{@render round(t('phone.keyboard'), t('phone.keyboard.a11y'), Keyboard, typing, false, now === 'connecting' || !view.item, toggleKeyboard, 'phone-keyboard')}
				{@render round(t('phone.hangup'), t('phone.hangup.a11y'), PhoneOff, true, true, false, () => void call.end(), 'phone-hangup')}
			</div>
		{/if}
	</div>
</div>

{#snippet round(title: string, label: string, Icon: typeof MicOff, filled: boolean, danger: boolean, disabled: boolean, onclick: () => void, testid: string)}
	<div class="flex min-w-18 flex-col items-center gap-1.5">
		<button
			type="button"
			class={[
				'focus-visible:ring-ring flex size-16 items-center justify-center rounded-full transition-colors focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-40',
				danger ? 'bg-destructive hover:bg-destructive/90 text-white dark:text-background' : filled ? 'bg-foreground text-background' : 'bg-muted text-foreground hover:bg-accent'
			]}
			aria-label={label}
			aria-pressed={danger ? undefined : filled}
			{disabled}
			data-testid={testid}
			{onclick}
		>
			<Icon class="size-6" aria-hidden="true" />
		</button>
		<span class="text-[0.75rem]" aria-hidden="true">{title}</span>
	</div>
{/snippet}
