<script lang="ts">
	import { t } from '#lib/i18n/index.js';

	const KEYS = [['Q', 'help.keys.q'], ['⌘K / Strg K', 'help.keys.search'], ['?', 'help.keys.question'], ['Esc', 'help.keys.esc']] as const;
</script>

<dl class="text-sm" data-testid="shortcut-list">
	{#each KEYS as [key, label] (key)}
		<div class="rule-dotted flex items-center gap-4 py-2.5 first:bg-none">
			<dt class="w-28 shrink-0"><kbd class="surface-module inline-grid h-8 min-w-9 place-items-center rounded-lg px-2 font-mono text-xs font-medium">{key}</kbd></dt>
			<dd class="min-w-0">{t(label)}</dd>
		</div>
	{/each}
</dl>
