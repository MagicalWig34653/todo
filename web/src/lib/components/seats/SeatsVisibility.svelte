<script lang="ts">
	import { api, type SeatsTeamVisibility } from '#lib/api.js';
	import { t } from '#lib/i18n/index.js';
	import { teamLabel, visibleToText } from '#lib/seats.js';
	import Popover from '../app/Popover.svelte';

	/**
	 * The owner's line "Sichtbar für: …" with "Ändern": one switch per team (ADR 0049, P1). Each switch saves at once and takes over
	 * the server's answer; the server decides who sees what.
	 */
	let { list, onchange }: { list: SeatsTeamVisibility[]; onchange: (next: SeatsTeamVisibility[]) => void } = $props();

	const text = $derived(visibleToText(list));
	let open = $state(false);
	let busy = $state<string | null>(null);
	let info = $state('');
	let error = $state('');

	/** The switch stays enabled (disabling it would drop the keyboard focus); while one save runs, a further flip is undone. */
	async function toggle(team: SeatsTeamVisibility, input: HTMLInputElement) {
		const visible = input.checked;
		if (busy) {
			input.checked = !visible;
			return;
		}
		busy = team.teamID;
		error = '';
		info = '';
		try {
			const res = await api.setSeatsVisibility(team.teamID, visible);
			onchange(res.visibleTo);
			const name = t('seats.team', { name: team.teamName });
			info = visible ? t('seats.visibility.on', { team: name }) : t('seats.visibility.off', { team: name });
		} catch {
			input.checked = team.visible;
			error = t('seats.visibility.error');
		} finally {
			busy = null;
		}
	}
</script>

{#if text}
	<div class="text-muted-foreground mt-1 text-sm [overflow-wrap:anywhere]" data-testid="seats-visible-to">
		<span data-testid="seats-visible-to-text">{text}</span>
		<Popover
			label={t('seats.visibility.changeLabel')}
			bind:open
			class="text-ui-accent-ink focus-visible:ring-ring/60 max-menu:-my-3 max-menu:inline-block max-menu:min-h-11 max-menu:py-3 max-menu:leading-5 rounded-sm font-medium whitespace-nowrap underline-offset-2 hover:underline focus-visible:ring-2 focus-visible:outline-none"
			panelClass="w-80 max-w-[calc(100vw-16px)] p-3"
			testid="seats-visibility-change"
		>
			{#snippet trigger()}{t('seats.visibility.change')}{/snippet}
			{#snippet children()}
				<div class="flex flex-col gap-2 text-sm" data-testid="seats-visibility-panel">
					<p class="font-semibold">{t('seats.visibility.title')}</p>
					<ul class="flex flex-col gap-1">
						{#each list as team (team.teamID)}
							{@const id = `seats-visibility-${team.teamID}`}
							<li>
								<label class="hover:bg-accent max-menu:min-h-11 flex cursor-pointer items-center gap-2 rounded-lg px-1.5 py-1.5" for={id}>
									<input
										{id}
										type="checkbox"
										role="switch"
										class="focus-visible:ring-ring size-4 shrink-0 rounded focus-visible:ring-2 focus-visible:outline-none"
										checked={team.visible}
										aria-busy={busy === team.teamID}
										data-testid="seats-visibility-switch"
										data-team={team.teamName}
										onchange={(ev) => toggle(team, ev.currentTarget as HTMLInputElement)}
									/>
									<span class="min-w-0 [overflow-wrap:anywhere]">{teamLabel(team.teamName, team.memberCount)}</span>
								</label>
							</li>
						{/each}
					</ul>
					<p class="text-muted-foreground text-xs">{t('seats.visibility.hint')}</p>
					<p class="min-h-4 text-xs" role="status" aria-live="polite" data-testid="seats-visibility-info">{info}</p>
					{#if error}<p class="text-destructive text-xs" role="alert" data-testid="seats-visibility-error">{error}</p>{/if}
				</div>
			{/snippet}
		</Popover>
	</div>
{/if}
