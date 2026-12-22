<script lang="ts">
	import { t, type MessageKey } from '#lib/i18n/index.js';
	import { Badge, type BadgeVariant } from '#lib/components/ui/badge/index.js';

	let { status }: { status: string } = $props();

	const muted: BadgeVariant = 'default';
	const warning: BadgeVariant = 'warning';
	const conflict: BadgeVariant = 'destructive';
	const accent: BadgeVariant = 'accent';
	const statuses: Record<string, { label: MessageKey; colors: BadgeVariant } | undefined> = {
		held: { label: 'deploy.variant.held', colors: muted },
		same: { label: 'deploy.variant.same', colors: muted },
		new: { label: 'deploy.variant.new', colors: 'success' },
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
	<Badge class="mr-1" variant={appearance.colors}>{t(appearance.label)}</Badge>
{/if}
