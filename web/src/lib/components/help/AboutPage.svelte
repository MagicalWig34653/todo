<script lang="ts">
	import { t } from '#lib/i18n/index.js';
	import { CHANGELOG_URL, DOCS_URL, ISSUES_URL } from '#lib/helpNav.js';
	import { instance, type HealthReady } from '#lib/instance.js';
	import { Status } from '#lib/components/ui/status/index.js';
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
	const row = 'rule-dotted flex min-h-11 items-center gap-4 py-2 first:bg-none';
	const term = 'text-muted-foreground w-24 shrink-0';
</script>

<div class="flex flex-col gap-4" data-testid="about">
	<Panel title={t('about.server')}>
		<dl class="text-sm">
			<div class={row}>
				<dt class={term}>{t('about.origin')}</dt>
				<dd class="min-w-0 break-all" data-testid="about-origin">{window.location.origin}</dd>
			</div>
			<div class={row}>
				<dt class={term}>{t('about.status')}</dt>
				<dd data-testid="about-status">
					<Status state={health ? 'done' : failed ? 'late' : 'open'}>{health ? t('settings.admin.system.ok') : failed ? t('settings.admin.system.fail') : t('common.loading')}</Status>
				</dd>
			</div>
			<div class={row}>
				<dt class={term}>{t('about.pwa')}</dt>
				<dd>{t('about.version', { version: __APP_VERSION__ })}</dd>
			</div>
		</dl>
		<p class="text-muted-foreground text-xs">{t('about.servernote')}</p>
	</Panel>
	<Panel title={t('about.docs')}>
		<ul class="flex flex-wrap gap-2.5">
			{#each links as [href, label] (href)}
				<li><Button variant="outline" size="lg" {href} target="_blank" rel="noopener noreferrer">{t(label)}</Button></li>
			{/each}
		</ul>
		<p class="text-muted-foreground text-xs">{t('about.changes.note')}</p>
	</Panel>
</div>
