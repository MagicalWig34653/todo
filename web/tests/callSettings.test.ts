import { describe, expect, it } from 'vitest';
import { ApiError } from '../src/lib/api.js';
import { fetchCallSettings, quietSavedText, quietWindowProblem, saveCallSettings } from '../src/lib/callSettings.js';
import { describeError } from '../src/lib/errors.js';

const settings = { quietStart: '22:00', quietEnd: '07:00', timeZone: 'Europe/Berlin', updatedAt: null };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

describe('quiet window input', () => {
	it('accepts two different times, also over midnight', () => {
		expect(quietWindowProblem('22:00', '07:00')).toBeNull();
		expect(quietWindowProblem('12:00', '13:30')).toBeNull();
	});
	it('names an empty or incomplete field before anything else', () => {
		expect(quietWindowProblem('', '07:00')).toBe('incomplete');
		expect(quietWindowProblem('22:00', '')).toBe('incomplete');
		expect(quietWindowProblem('', '')).toBe('incomplete');
	});
	it('refuses equal times (contracts/calls.yaml: invalid_quiet_hours)', () => {
		expect(quietWindowProblem('08:00', '08:00')).toBe('equal');
	});
	it('says in German what was saved', () => {
		expect(quietSavedText(settings)).toBe('Gespeichert: Von 22:00 bis 07:00 Uhr klingelt nichts.');
	});
});

describe('GET and PUT /v1/me/call-settings', () => {
	it('reads with the session cookie', async () => {
		const seen: [string, RequestInit | undefined][] = [];
		const result = await fetchCallSettings(async (url, init) => (seen.push([url, init]), json(settings)));
		expect(result).toEqual(settings);
		expect(seen[0][0]).toBe('/v1/me/call-settings');
		expect(seen[0][1]).toMatchObject({ method: 'GET', credentials: 'same-origin' });
	});
	it('sends both times as JSON', async () => {
		let sent: RequestInit | undefined;
		await saveCallSettings({ quietStart: '23:00', quietEnd: '06:30' }, async (_, init) => ((sent = init), json(settings)));
		expect(sent).toMatchObject({ method: 'PUT', headers: { 'Content-Type': 'application/json' } });
		expect(JSON.parse(sent!.body as string)).toEqual({ quietStart: '23:00', quietEnd: '06:30' });
	});
	it('turns a refusal into an ApiError with a German text', async () => {
		const failed = await saveCallSettings({ quietStart: '08:00', quietEnd: '08:00' }, async () => json({ reason: 'invalid_quiet_hours' }, 400)).catch((e: unknown) => e);
		expect(failed).toBeInstanceOf(ApiError);
		expect(describeError(failed)).toBe('Beginn und Ende müssen verschieden sein.');
	});
});
