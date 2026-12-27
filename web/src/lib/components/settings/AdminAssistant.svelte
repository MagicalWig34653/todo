<script lang="ts">
	import LoadingPlaceholder from '#lib/components/LoadingPlaceholder.svelte';
	import { Checkbox } from '#lib/components/ui/checkbox/index.js';
	import { Select } from '#lib/components/ui/select/index.js';
	import { onMount, untrack } from 'svelte';
	import { api, type AssistantAdminOverview } from '#lib/api.js';
	import { statusOf } from '#lib/adminSettings.js';
	import { adminUsers, loadAdminUsers } from '#lib/adminUsers.svelte.js';
	import { t } from '#lib/i18n/index.js';
	import { formatWhen } from '#lib/planning.js';
	import { attempt } from '#lib/notice.svelte.js';
	import { runnerGap, grantableUsers } from '#lib/sideAssistant.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import Panel from '../app/Panel.svelte';

	/** Einstellungen › Verwaltung › Assistent: who may use the assistant in the sidebar, and the open requests (spec 10b). The server checks every call. */
	let overview = $state<AssistantAdminOverview | null>(null);
	const users = $derived(adminUsers.list);
	/** An own device is paired but cannot answer: the empty runner panel says what is missing (ECBA4F15). */
	let gap = $state<{ name: string; disabled: boolean } | null>(null);
	let pick = $state('');
	let busy = $state(false);
	let info = $state<string | null>(null);
	/** Which panel the confirmation belongs to: it stands next to what was just done. */
	let infoAt = $state<'accounts' | 'runner'>('accounts');

	const candidates = $derived(overview ? grantableUsers(users, overview.accounts) : []);

	const load = () =>
		attempt(async () => {
			overview = await api.assistantAdmin();
			gap = overview.runners.length === 0 ? runnerGap(await api.listDevices().catch(() => [])) : null;
		});
	onMount(() => void attempt(loadAdminUsers));
	// Loaded once, and again after a lock or anonymization in "Konten": names and access shown here come from the server.
	const lockedKey = $derived(users.filter((u) => statusOf(u) !== 'active').map((u) => `${u.id}:${statusOf(u)}`).join());
	$effect(() => {
		void lockedKey;
		untrack(() => void load());
	});

	async function run(action: () => Promise<unknown>, message: string, at: 'accounts' | 'runner' = 'accounts') {
		busy = true;
		info = null;
		infoAt = at;
		if (await attempt(action, load)) {
			info = message;
			await load();
		}
		busy = false;
	}
	const add = () => {
		const u = users.find((x) => x.id === pick);
		if (!u) return;
		void run(() => api.grantAssistantAccount(u.id), t('assistantChat.admin.added', { name: u.displayName })).then(() => (pick = ''));
	};
</script>

<Panel title={t('settings.verwaltung-assistent')} description={t('assistantChat.admin.hint')}>
	{#if info && infoAt === 'accounts'}<p class="text-sm" role="status" data-testid="assistant-admin-info">{info}</p>{/if}
	<h3 class="label-mono">{t('assistantChat.admin.accounts')}</h3>
	{#if overview === null}
		<LoadingPlaceholder label={t('assistantChat.admin.loading')} testid="admin-assistant-loading" blocks={['col-span-2 h-10']} />
	{:else if overview.accounts.length === 0}
		<p class="text-muted-foreground text-sm">{t('assistantChat.admin.accountsEmpty')}</p>
	{:else}
		<ul class="flex flex-col divide-y divide-dotted" data-testid="assistant-admin-accounts">
			{#each overview.accounts as a (a.userID)}
				<li class="flex flex-wrap items-center gap-2 py-2 text-sm" data-testid="assistant-admin-account" data-id={a.userID}>
					<span class="min-w-0 flex-1 [overflow-wrap:anywhere]">{a.name}</span>
					<Button size="xs" variant="outline" disabled={busy} aria-label={t('assistantChat.admin.removeLabel', { name: a.name })} data-testid="assistant-admin-remove" onclick={() => run(() => api.revokeAssistantAccount(a.userID), t('assistantChat.admin.removed', { name: a.name }))}>
							{t('assistantChat.admin.remove')}
					</Button>
				</li>
			{/each}
		</ul>
	{/if}

	{#if overview}
		<form
			class="flex flex-wrap items-end gap-2"
			onsubmit={(e) => {
				e.preventDefault();
				add();
			}}
		>
			<label class="flex min-w-0 flex-col gap-1 text-sm">
				<span class="font-medium">{t('assistantChat.admin.pick')}</span>
				<Select class="max-w-full" bind:value={pick} disabled={candidates.length === 0} data-testid="assistant-admin-pick">
					<option value="">{candidates.length === 0 ? t('assistantChat.admin.noCandidates') : t('assistantChat.admin.pickPlaceholder')}</option>
					{#each candidates as u (u.id)}<option value={u.id}>{u.displayName}</option>{/each}
				</Select>
			</label>
			<Button type="submit" size="sm" disabled={busy || !pick} data-testid="assistant-admin-add">{t('assistantChat.admin.addButton')}</Button>
		</form>
	{/if}
</Panel>

<Panel title={t('assistantChat.admin.runner')} description={t('assistantChat.admin.runnerHint')}>
	{#if overview && overview.runners.length === 0}
		<p class="text-muted-foreground text-sm" data-testid="assistant-admin-runner-none">{gap ? t(gap.disabled ? 'assistantChat.disabled.body' : 'assistantChat.unfit.body', { name: gap.name }) : t('assistantChat.admin.runnerNone')}</p>
	{:else if overview}
		<ul class="flex flex-col divide-y divide-dotted" data-testid="assistant-admin-runners">
			{#each overview.runners as r (r.deviceID)}
				<li class="flex flex-col gap-1 py-2 text-sm" data-testid="assistant-admin-runner">
					<span class="[overflow-wrap:anywhere]">{r.name} <span class="text-muted-foreground text-xs">· {t(r.online ? 'assistantChat.admin.runnerOnline' : 'assistantChat.admin.runnerOffline')}</span></span>
					<label class="flex min-h-11 items-center gap-2 menu:min-h-8">
						<Checkbox
							checked={r.shared}
							disabled={busy}
							data-testid="assistant-admin-share"
							onchange={(e) => {
								const on = e.currentTarget.checked;
								void run(() => api.shareAssistantRunner(r.deviceID, on), t(on ? 'assistantChat.admin.runnerShared' : 'assistantChat.admin.runnerUnshared', { name: r.name }), 'runner');
							}}
						/>
						<span>{t('assistantChat.admin.runnerShare')}</span>
					</label>
				</li>
			{/each}
		</ul>
		{#if info && infoAt === 'runner'}<p class="text-sm" role="status" data-testid="assistant-admin-runner-info">{info}</p>{/if}
	{/if}
</Panel>

<Panel title={t('assistantChat.admin.requests')}>
	{#if overview && overview.requests.length === 0}
		<p class="text-muted-foreground text-sm" data-testid="assistant-admin-requests-empty">{t('assistantChat.admin.requestsEmpty')}</p>
	{:else if overview}
		<ul class="flex flex-col divide-y divide-dotted" data-testid="assistant-admin-requests">
			{#each overview.requests as r (r.id)}
				<li class="flex flex-wrap items-center gap-2 py-2 text-sm" data-testid="assistant-admin-request" data-id={r.id}>
					<span class="min-w-0 flex-1 [overflow-wrap:anywhere]">{t('assistantChat.admin.requestFrom', { name: r.name, when: formatWhen(r.createdAt) })}</span>
					<Button size="xs" disabled={busy} aria-label={t('assistantChat.admin.approveLabel', { name: r.name })} data-testid="assistant-admin-approve" onclick={() => run(() => api.decideAssistantRequest(r.id, true), t('assistantChat.admin.approved', { name: r.name }))}>
						{t('assistantChat.admin.approve')}
					</Button>
					<Button size="xs" variant="outline" disabled={busy} aria-label={t('assistantChat.admin.declineLabel', { name: r.name })} data-testid="assistant-admin-decline" onclick={() => run(() => api.decideAssistantRequest(r.id, false), t('assistantChat.admin.declined', { name: r.name }))}>
						{t('assistantChat.admin.decline')}
					</Button>
				</li>
			{/each}
		</ul>
	{/if}
</Panel>
