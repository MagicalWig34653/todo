<script lang="ts" module>
	import { tv, type VariantProps } from 'tailwind-variants';
	export const badgeVariants = tv({
		base: 'inline-flex items-center gap-1 rounded-tag px-2 py-0.5 font-mono text-xs font-medium whitespace-nowrap [&_svg]:size-3',
		variants: {
			variant: {
				default: 'bg-muted text-muted-foreground',
				accent: 'bg-ui-accent-soft text-ui-accent-ink',
				destructive: 'bg-destructive/10 text-destructive',
				success: 'bg-success-soft text-success',
				/* A file changed on both sides, waiting for a choice. */
				conflict: 'bg-conflict/10 text-conflict',
				warning: 'bg-warning-soft text-warning',
				outline: 'border text-foreground',
				/* A count that waits for you ("2"). */
				count: 'bg-signal text-signal-ink h-6 min-w-6 justify-center font-semibold',
				/* A date or short fact, set into the card. */
				chip: 'bg-well text-muted-foreground px-[9px] py-1 leading-[1.05rem]'
			}
		},
		defaultVariants: { variant: 'default' }
	});
	export type BadgeVariant = VariantProps<typeof badgeVariants>['variant'];
</script>

<script lang="ts">
	import type { HTMLAttributes } from 'svelte/elements';
	import { cn } from '#lib/utils.js';
	let {
		class: className,
		variant = 'default',
		children,
		...rest
	}: HTMLAttributes<HTMLSpanElement> & { variant?: BadgeVariant } = $props();
</script>

<span data-slot="badge" class={cn(badgeVariants({ variant }), className)} {...rest}>{@render children?.()}</span>
