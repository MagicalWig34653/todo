<script lang="ts">
	import { t } from '#lib/i18n/index.js';
	import { CHANGELOG_URL, DOCS_URL, ISSUES_URL } from '#lib/helpNav.js';
	import { instance, type HealthReady } from '#lib/instance.js';
	import { Badge } from '#lib/components/ui/badge/index.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import Panel from '../app/Panel.svelte';

	let health = $state<HealthReady | null>(null);
	let failed = $state(false);
	$effect(() => {
		instance.health().then(
			(h) => (health = h),
			() => (failed = true)
		);
	});
	const links = [
		[DOCS_URL, 'help.docs'],
		[CHANGELOG_URL, 'about.changes'],
		[ISSUES_URL, 'about.report']
	] as const;
</script>

<div class="flex flex-col gap-4" data-testid="about">
	<Panel title={t('about.server')}>
		<dl class="grid grid-cols-[auto_1fr] items-center text-sm [&>*]:flex [&>*]:min-h-11 [&>*]:items-center [&>*]:border-b [&>*]:border-dotted [&>dt]:pr-4">
			<dt class="text-muted-foreground">{t('about.origin')}</dt>
			<dd class="min-w-0 break-all" data-testid="about-origin">{window.location.origin}</dd>
			<dt class="text-muted-foreground">{t('about.status')}</dt>
			<dd data-testid="about-status">
				{#if health}<Badge variant="success">{t('settings.admin.system.ok')}</Badge>
				{:else if failed}<Badge variant="destructive">{t('settings.admin.system.fail')}</Badge>
				{:else}<Badge>{t('common.loading')}</Badge>{/if}
			</dd>
			<dt class="text-muted-foreground">{t('about.pwa')}</dt>
			<dd>{t('about.version', { version: __APP_VERSION__ })}</dd>
		</dl>
		<p class="text-muted-foreground text-xs">{t('about.servernote')}</p>
	</Panel>
	<Panel title={t('about.docs')}>
		<ul class="flex flex-wrap gap-2.5">
			{#each links as [href, label] (href)}
				<li><Button variant="outline" {href} target="_blank" rel="noopener noreferrer">{t(label)}</Button></li>
			{/each}
		</ul>
		<p class="text-muted-foreground text-xs">{t('about.changes.note')}</p>
	</Panel>
</div>
