<script lang="ts">
	import { t, type MessageKey } from '#lib/i18n/index.js';

	let { status }: { status: string } = $props();

	const muted = 'bg-muted text-muted-foreground';
	const warning = 'bg-warning-soft text-warning';
	const conflict = 'bg-destructive/10 text-red-800 dark:text-red-300';
	const accent = 'bg-ui-accent/10 text-ui-accent-ink';
	const statuses: Record<string, { label: MessageKey; colors: string } | undefined> = {
		held: { label: 'deploy.variant.held', colors: muted },
		same: { label: 'deploy.variant.same', colors: muted },
		new: { label: 'deploy.variant.new', colors: 'bg-success-soft text-success' },
		changed: { label: 'deploy.variant.changed', colors: warning },
		unverified: { label: 'deploy.variant.unverified', colors: warning },
		conflict: { label: 'deploy.variant.conflict', colors: conflict },
		drift: { label: 'deploy.plans.chip.drift', colors: conflict },
		serverOnly: { label: 'deploy.variant.serverOnly', colors: accent },
		older: { label: 'deploy.variant.older', colors: muted },
		restore: { label: 'deploy.plans.reason.restore', colors: accent },
		remove: { label: 'deploy.plans.reason.remove', colors: conflict }
	};
	const appearance = $derived(Object.hasOwn(statuses, status) ? statuses[status] : undefined);
</script>

{#if appearance}
	<span class={['mr-1 inline-block rounded-full px-2 py-0.5 text-xs font-medium', appearance.colors]}>{t(appearance.label)}</span>
{/if}
