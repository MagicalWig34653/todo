import { expect, test } from './support/systemprotokolle';
import { readFileSync } from 'node:fs';
import { signedInPage } from './support/session';

// Card 42EBA1D0, acceptance f-4db85d4a (B1): a throwaway instance takes the report exactly as the running reporter
// (`tools/seats.py`) writes it, without `invalid_seats`. Opt-in, because the report is not in the repository:
//   E2E_SEATS_REAL_REPORT=<path to the JSON> scripts/web-check.sh seats-real-report
const REPORT = process.env.E2E_SEATS_REAL_REPORT ?? '';
test.use({ serviceWorkers: 'block' });

test('the reporter\'s report is taken unchanged and the verdicts arrive', async ({ browser }) => {
	test.skip(!REPORT, 'E2E_SEATS_REAL_REPORT not set');
	const report = JSON.parse(readFileSync(REPORT, 'utf8')) as { seats: { verdict?: { code?: string } }[] };
	const page = await signedInPage(browser, 'Lino');
	const res = await page.request.put('/v1/seats', { headers: { 'Content-Type': 'application/json' }, data: report });
	const body = await res.text();
	console.log(`PUT /v1/seats: ${res.status()} ${body.includes('invalid_seats') ? 'invalid_seats' : 'kein invalid_seats'}`);
	expect(res.ok(), body).toBeTruthy();
	const got = (await (await page.request.get('/v1/seats')).json()) as { snapshot: { seats: { verdict?: { kind?: string } }[] } };
	const sent = report.seats.filter((s) => s.verdict?.code).length;
	const kinds = got.snapshot.seats.map((s) => s.verdict?.kind).filter(Boolean);
	console.log(`Plätze gesendet ${report.seats.length}, angekommen ${got.snapshot.seats.length}; Urteile gesendet ${sent}, angekommen ${kinds.length}: ${[...new Set(kinds)].join(', ')}`);
	expect(got.snapshot.seats).toHaveLength(report.seats.length);
	expect(kinds).toHaveLength(sent);
});
