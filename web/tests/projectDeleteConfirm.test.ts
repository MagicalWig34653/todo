import { describe, expect, it } from 'vitest';
import { failureText } from '../src/lib/forYou';

// Card E4213909: an agent's confirmed deletion request hits the same refusal as the project menu and must say why.
describe('confirmed project deletion with open runner work', () => {
	it('names the reason and the way out instead of "unknown"', () => {
		const text = failureText({ tool: 'delete_project', result: { ok: false, code: 'project_has_open_agent_job' } }, 'Gartenplanung');
		expect(text).toContain('ist noch ein Auftrag für einen Rechner offen');
		expect(text).toContain('Agenten & Runner');
		expect(text).not.toContain('nicht bekannt');
	});
});
