import { describe, expect, it, vi } from 'vitest';
import { agentStartSentence, mayStartAgents } from '#lib/agentStart.js';
import { ApiError, createApi } from '#lib/api.js';
import { describeError } from '#lib/errors.js';

const REFUSAL = 'Agenten starten darf hier nur Lea Sommer. Ändern kann das Lea Sommer im Projekt unter „Teilen“.';

describe('who may start agents (card 4F2C1AE5)', () => {
	it('follows the server, and the owner on servers without the right', () => {
		expect(mayStartAgents({ canStartAgent: true, isOwner: false })).toBe(true);
		expect(mayStartAgents({ canStartAgent: false, isOwner: false })).toBe(false);
		expect(mayStartAgents({ isOwner: true })).toBe(true);
		expect(mayStartAgents({ isOwner: false })).toBe(false);
	});

	it('says who may start and who can change it', () => {
		const lea = { ownerType: 'person', ownerName: 'Lea Sommer' } as const;
		expect(agentStartSentence({ ...lea, agentStart: 'owner' })).toBe(REFUSAL);
		expect(agentStartSentence(lea)).toBe(REFUSAL);
		expect(agentStartSentence({ ...lea, agentStart: 'manage' })).toBe('Agenten starten darf man hier ab der Rolle „Verwalten“. Ändern kann das Lea Sommer im Projekt unter „Teilen“.');
		expect(agentStartSentence({ ...lea, agentStart: 'edit' })).toBe('Agenten starten darf man hier ab der Rolle „Bearbeiten“. Ändern kann das Lea Sommer im Projekt unter „Teilen“.');
		expect(agentStartSentence({ ownerType: 'team', ownerName: 'Werkstatt', agentStart: 'owner' })).toBe(
			'Agenten starten dürfen hier nur die Admins des Teams „Werkstatt“. Ändern können das die Admins des Teams „Werkstatt“ im Projekt unter „Teilen“.'
		);
	});

	it('shows the sentence of a refusal instead of "no permission"', async () => {
		const fetchFn = vi.fn(async () => new Response(JSON.stringify({ error: true, reason: 'agent_start_not_allowed', sentence: REFUSAL }), { status: 403 }));
		const failed = await createApi(fetchFn as unknown as typeof fetch).listProjects().catch((e: unknown) => e);
		expect(failed).toBeInstanceOf(ApiError);
		expect(describeError(failed)).toBe(REFUSAL);
		expect(describeError(new ApiError(403, 'Forbidden'))).toBe('Dafür fehlt dir die Berechtigung.');
	});
});
