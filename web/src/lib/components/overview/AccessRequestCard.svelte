<script lang="ts">
	import { api } from '#lib/api.js';
	import type { ForYouAccessRequest } from '#lib/forYou.js';
	import { type MessageKey, t } from '#lib/i18n/index.js';
	import { attempt } from '#lib/notice.svelte.js';
	import { formatWhen } from '#lib/planning.js';
	import { Badge } from '#lib/components/ui/badge/index.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import { Card } from '#lib/components/ui/card/index.js';
	import Bot from '@lucide/svelte/icons/bot';

	/** Notice "a connection wanted a project" (ADR 0028). Allowing adds the project to the connection (the person's own click is the confirmation). */
	let { item, ondone }: { item: ForYouAccessRequest; ondone: (item: ForYouAccessRequest) => void } = $props();
	let busy = $state(false);

	async function decide(kind: 'allow' | 'ignore') {
		if (busy) return;
		busy = true;
		await attempt(async () => {
			try {
				if (kind === 'allow') await api.allowAccessRequest(item.id);
				else await api.ignoreAccessRequest(item.id);
				ondone(item);
			} finally {
				busy = false;
			}
		});
	}
</script>

<Card role="article" class="flex flex-col gap-2 [overflow-wrap:anywhere]" data-testid="access-card">
	<span class="flex flex-wrap items-center gap-1.5"><Badge variant="warning"><Bot aria-hidden="true" />{t('forYou.access.kind')}</Badge><Badge>{t('share.conn.badge')}</Badge></span>
	<span class="text-base leading-snug font-semibold" data-testid="access-title">{t('forYou.access.title', { name: item.connectionName, project: item.projectName })}</span>
	<span class="text-muted-foreground text-xs">{item.count > 1 ? t('forYou.access.many', { count: item.count, when: formatWhen(item.lastAt) }) : t('forYou.access.once', { when: formatWhen(item.lastAt) })}</span>
	<span class="text-muted-foreground text-xs">{t('forYou.access.hint', { role: t(`sharing.role.${item.role}` as MessageKey) })}</span>
	<div class="flex flex-wrap gap-2">
		<Button disabled={busy} onclick={() => decide('allow')} data-testid="access-allow">{t('forYou.access.allow')}</Button>
		<Button variant="outline" disabled={busy} onclick={() => decide('ignore')} data-testid="access-ignore">{t('forYou.access.ignore')}</Button>
	</div>
</Card>
