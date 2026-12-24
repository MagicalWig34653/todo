<script lang="ts">
	import { t, type MessageKey } from '#lib/i18n/index.js';
	import { Badge, type BadgeVariant } from '#lib/components/ui/badge/index.js';

	/** `plain`: the rows of the comparison, as approved (767067B2): a small word above the file name, coloured only for a conflict. */
	let { status, plain: inRow = false }: { status: string; plain?: boolean } = $props();

	const muted: BadgeVariant = 'default';
	const warning: BadgeVariant = 'warning';
	const conflict: BadgeVariant = 'conflict';
	const danger: BadgeVariant = 'destructive';
	const plain: BadgeVariant = 'outline';
	const statuses: Record<string, { label: MessageKey; colors: BadgeVariant } | undefined> = {
		held: { label: 'deploy.variant.held', colors: muted },
		same: { label: 'deploy.variant.same', colors: muted },
		new: { label: 'deploy.variant.new', colors: 'success' },
		changed: { label: 'deploy.variant.changed', colors: warning },
		unverified: { label: 'deploy.variant.unverified', colors: warning },
		conflict: { label: 'deploy.variant.conflict', colors: conflict },
		drift: { label: 'deploy.plans.chip.drift', colors: danger },
		serverOnly: { label: 'deploy.variant.serverOnly', colors: plain },
		older: { label: 'deploy.variant.older', colors: muted },
		restore: { label: 'deploy.plans.reason.restore', colors: plain },
		remove: { label: 'deploy.plans.reason.remove', colors: danger }
	};
	const appearance = $derived(Object.hasOwn(statuses, status) ? statuses[status] : undefined);
</script>

{#if appearance && inRow}
	<span class={['block text-xs font-semibold', status === 'conflict' ? 'text-conflict' : 'text-text-2']}>{t(appearance.label)}</span>
{:else if appearance}
	<Badge class="mr-1" variant={appearance.colors}>{t(appearance.label)}</Badge>
{/if}
