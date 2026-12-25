<script lang="ts">
	import LoadingPlaceholder from '#lib/components/LoadingPlaceholder.svelte';
	import { onMount } from 'svelte';
	import { api } from '#lib/api.js';
	import { statusOf } from '#lib/adminSettings.js';
	import { adminUsers, loadAdminUsers } from '#lib/adminUsers.svelte.js';
	import { t } from '#lib/i18n/index.js';
	import { attempt } from '#lib/notice.svelte.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import { Checkbox } from '#lib/components/ui/checkbox/index.js';
	import Panel from '../app/Panel.svelte';

	/** Which accounts may use the API way of the assistant (card 152C59C9). The server checks every call. */
	let allowed = $state<Set<string> | null>(null);
	let failed = $state(false);
	let busy = $state(false);
	let message = $state<{ ok: boolean; text: string } | null>(null);
	const users = $derived(adminUsers.list.filter((u) => statusOf(u) === 'active').sort((a, b) => a.displayName.localeCompare(b.displayName, 'de')));

	async function load() {
		failed = false;
		try {
			const res = await api.assistantApiAccounts();
			allowed = new Set(res.userIDs.map((id) => id.toLowerCase()));
		} catch {
			failed = true;
		}
	}
	onMount(() => {
		void attempt(loadAdminUsers);
		void load();
	});

	async function set(id: string, name: string, input: HTMLInputElement) {
		const on = input.checked;
		busy = true;
		message = null;
		try {
			await (on ? api.allowAssistantApi(id) : api.denyAssistantApi(id));
			message = { ok: true, text: t(on ? 'assistantChat.apiAccounts.allowed' : 'assistantChat.apiAccounts.denied', { name }) };
		} catch {
			message = { ok: false, text: t('assistantChat.apiAccounts.saveFailed') };
		}
		await load();
		// A refused change must not stay ticked.
		input.checked = !!allowed?.has(id.toLowerCase());
		busy = false;
	}
</script>

<Panel title={t('assistantChat.apiAccounts.title')} description={t('assistantChat.apiAccounts.hint')}>
	<div data-testid="assistant-api-accounts" class="flex flex-col gap-2">
		{#if failed}
			<p class="text-destructive text-sm" role="alert">{t('assistantChat.apiAccounts.failed')}</p>
			<div><Button size="sm" variant="outline" class="min-h-11 menu:min-h-8" onclick={load}>{t('assistant.retry')}</Button></div>
		{:else if allowed === null}
			<LoadingPlaceholder label={t('assistantChat.apiAccounts.loading')} testid="assistant-api-accounts-loading" blocks={['col-span-2 h-10']} />
		{:else if users.length === 0}
			<p class="text-muted-foreground text-sm">{t('assistantChat.apiAccounts.empty')}</p>
		{:else}
			<ul class="flex flex-col divide-y divide-dotted">
				{#each users as u (u.id)}
					<li>
						<label class="flex min-h-11 cursor-pointer items-center gap-3 py-1 text-sm">
							<Checkbox checked={allowed.has(u.id.toLowerCase())} disabled={busy} data-testid="assistant-api-account" data-id={u.id} onchange={(e) => void set(u.id, u.displayName, e.currentTarget)} />
							<span class="min-w-0 flex-1 [overflow-wrap:anywhere]">{u.displayName}</span>
						</label>
					</li>
				{/each}
			</ul>
		{/if}
		{#if message}<p class="text-sm {message.ok ? 'text-muted-foreground' : 'text-destructive'}" role={message.ok ? 'status' : 'alert'} data-testid="assistant-api-saved">{message.text}</p>{/if}
	</div>
</Panel>
