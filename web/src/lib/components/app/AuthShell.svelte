<script lang="ts">
	import type { Snippet } from 'svelte';
	import { Card } from '#lib/components/ui/card/index.js';
	import { t } from '#lib/i18n/index.js';
	import { cn } from '#lib/utils.js';

	/** Frame of the pages outside the workspace (login, setup, recovery, consent): device casing, dot screen with the logo, one module. */
	let { title, testid, wide = false, children }: { title: string; testid?: string; wide?: boolean; children?: Snippet } = $props();
</script>

<main class="bg-canvas flex min-h-dvh flex-col items-center justify-center px-3 py-6 sm:px-4 sm:py-10">
	<div class={cn('device flex w-full min-w-0 flex-col gap-2 p-2.5 sm:p-3', wide ? 'max-w-xl' : 'max-w-sm')} data-testid="auth-casing">
		<div class="surface-screen relative isolate m-[5px] flex items-center justify-center gap-3 rounded-2xl px-4 py-3.5" data-testid="auth-screen">
			<span class="dots absolute inset-0 -z-10 rounded-[inherit]" aria-hidden="true" data-testid="auth-dots"></span>
			<img src="/logo.svg?v=4" alt="" class="size-18" data-testid="app-logo" />
			<span class="text-3xl font-extralight tracking-[-0.03em]">{t('app.name')}</span>
		</div>
		<Card class="flex flex-col gap-5 p-5 sm:p-6 [&_[data-slot=button]]:min-h-11 [&_input:not([type=checkbox])]:min-h-11">
			<h1 class="text-[1.75rem] leading-tight font-light tracking-tight [overflow-wrap:anywhere]" data-testid={testid}>{title}</h1>
			{@render children?.()}
		</Card>
	</div>
</main>

<style>
	/* The dot grid of the screen, in the dot colour of the theme. */
	.dots {
		background: radial-gradient(circle, var(--screen-dot) 1.3px, transparent 1.6px) 50% 50% / 9px 9px;
		/* The dots fade out behind logo and name, so the name stays easy to read. */
		mask-image: radial-gradient(ellipse 62% 100% at 50% 50%, transparent 62%, var(--screen-dot) 100%);
	}
	/* A visible scrollbar reserves a strip beside the page: give it the same ground. */
	:global(html:has([data-testid='auth-casing'])) {
		background: var(--canvas);
	}
</style>
