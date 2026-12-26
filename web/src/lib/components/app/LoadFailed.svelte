<script lang="ts">
	import { Button } from '#lib/components/ui/button/index.js';
	import { Message } from '#lib/components/ui/message/index.js';
	import { t } from '#lib/i18n/index.js';

	/** A load that failed, said where the content would be: red lamp, what happened and the way out. */
	let { text, detail, onretry, testid, retryTestid, class: className }: { text: string; detail?: string; onretry: () => unknown; testid?: string; retryTestid?: string; class?: string } = $props();
</script>

<Message tone="error" title={detail ? text : undefined} data-testid={testid} class={className}>
	{detail ?? text}
	{#snippet action()}
		<Button variant="outline" size="sm" class="max-menu:h-11" data-testid={retryTestid} onclick={() => void onretry()}>{t('common.retry')}</Button>
	{/snippet}
</Message>
