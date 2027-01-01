<script lang="ts" module>
	import { type VariantProps, tv } from 'tailwind-variants';
	import { cn, type WithElementRef } from '#lib/utils.js';
	import type { HTMLAnchorAttributes, HTMLButtonAttributes } from 'svelte/elements';

	/* Keys (default, outline, secondary, destructive) stand above the casing; ghost and link are flat. Movement: theme/motion.css. */
	const neutral = 'tactile surface-key text-foreground';

	export const buttonVariants = tv({
		base: "focus-visible:ring-ring/50 aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40 aria-invalid:border-destructive relative rounded-[0.75rem] border border-transparent bg-origin-border text-sm font-semibold focus-visible:ring-3 aria-invalid:ring-3 [&_svg:not([class*='size-'])]:size-4 group/button inline-flex shrink-0 items-center justify-center whitespace-nowrap outline-none select-none disabled:pointer-events-none disabled:not-aria-busy:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0",
		variants: {
			variant: {
				default: 'tactile bg-[var(--primary-bottom)] bg-[linear-gradient(180deg,var(--primary-top),var(--primary-bottom))] text-[var(--primary-text)] [--rim-color:var(--primary-rim)]',
				outline: neutral,
				secondary: neutral,
				/* The orange of the talk key, for answering in one's own words. Dark writing: white is too weak on this orange. */
				talk: 'tactile bg-[var(--talk-bottom)] bg-[linear-gradient(180deg,var(--talk-top),var(--talk-bottom))] text-(--signal-ink) [--rim-color:var(--talk-rim)]',
				destructive: `${neutral} text-(--bad-key)`,
				ghost: 'tactile-flat hover:bg-accent hover:text-foreground data-[state=hover]:bg-accent aria-expanded:bg-accent aria-expanded:text-foreground',
				link: 'tactile-flat text-primary underline-offset-4 hover:underline'
			},
			size: {
				default: 'h-9 gap-1.5 px-3.5 has-data-[icon=inline-end]:pr-2 has-data-[icon=inline-start]:pl-2',
				xs: "tactile-sm h-6 gap-1 rounded-[0.4375rem] px-2 text-xs has-data-[icon=inline-end]:pr-1.5 has-data-[icon=inline-start]:pl-1.5 [&_svg:not([class*='size-'])]:size-3",
				sm: "tactile-sm h-8 gap-1 rounded-[0.5625rem] px-2.5 text-[0.8rem] has-data-[icon=inline-end]:pr-1.5 has-data-[icon=inline-start]:pl-1.5 [&_svg:not([class*='size-'])]:size-3.5",
				lg: 'h-11 gap-2 px-4',
				icon: 'size-9',
				'icon-xs': "tactile-sm size-6 rounded-[0.4375rem] [&_svg:not([class*='size-'])]:size-3",
				'icon-sm': 'tactile-sm size-8 rounded-[0.5625rem]',
				'icon-lg': 'size-11'
			}
		},
		defaultVariants: {
			variant: 'default',
			size: 'default'
		}
	});

	export type ButtonVariant = VariantProps<typeof buttonVariants>['variant'];
	export type ButtonSize = VariantProps<typeof buttonVariants>['size'];

	export type ButtonProps = WithElementRef<HTMLButtonAttributes> &
		WithElementRef<HTMLAnchorAttributes> & {
			variant?: ButtonVariant;
			size?: ButtonSize;
			/** Waiting for an answer: three dots over the label, no second press. The width stays. */
			loading?: boolean;
			/** For what has to wait for the server (deleting, rights): `loading` for as long as the promise of `onclick` runs. */
			waits?: boolean;
		};
</script>

<script lang="ts">
	let {
		class: className,
		variant = 'default',
		size = 'default',
		ref = $bindable(null),
		href = undefined,
		type = 'button',
		disabled,
		loading: isLoading = false,
		waits = false,
		onclick,
		children,
		...restProps
	}: ButtonProps = $props();
	let waiting = $state(false);
	const loading = $derived(isLoading || waiting);
	const off = $derived(disabled || loading);
	type Press = ((e: MouseEvent) => unknown) | null | undefined;
	async function pressAndWait(e: MouseEvent) {
		const answer = (onclick as Press)?.(e);
		if (!(answer instanceof Promise)) return;
		waiting = true;
		await answer.finally(() => (waiting = false));
	}
	const press = $derived((waits ? pressAndWait : onclick) as typeof onclick);
</script>

{#snippet content()}
	{#if loading}
		<span class="inline-flex items-center gap-[inherit] opacity-0">{@render children?.()}</span>
		<span class="absolute inset-0 flex items-center justify-center gap-1" aria-hidden="true">
			{#each { length: 3 }, i (i)}<i class="busy-dot size-1.5 rounded-full bg-current" style:--i={i}></i>{/each}
		</span>
	{:else}
		{@render children?.()}
	{/if}
{/snippet}

{#if href}
	<a
		bind:this={ref}
		data-slot="button"
		class={cn(buttonVariants({ variant, size }), className)}
		href={off ? undefined : href}
		aria-disabled={off || undefined}
		aria-busy={loading || undefined}
		role={off ? 'link' : undefined}
		tabindex={off ? -1 : undefined}
		onclick={press}
		{...restProps}
	>
		{@render content()}
	</a>
{:else}
	<button bind:this={ref} data-slot="button" class={cn(buttonVariants({ variant, size }), className)} {type} disabled={off} aria-busy={loading || undefined} onclick={press} {...restProps}>
		{@render content()}
	</button>
{/if}
