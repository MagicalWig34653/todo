import { describe, expect, it } from 'vitest';
import { attentionCount } from '../src/lib/commandCenter';
import { attentionByProject, markOf, markParts } from '../src/lib/sidebarAttention';
import { buildPath, parseRoute } from '../src/lib/routing';
import { ApiError } from '../src/lib/api';
import type { DeployPlan } from '../src/lib/deploy';
import { approvalResult, approvalState, countsOf, fromDeployTab, planHref, shownDeploys, standOf, targetHref, waitingOf, type WaitingDeploy } from '../src/lib/waitingDeploys';

// Card 6F74579B: waiting deploys on "Für dich", "Überblick" and "Jetzt".
const now = Date.parse('2026-12-17T12:00:00Z');
const deploy = (over: Partial<WaitingDeploy> = {}): WaitingDeploy => ({
	planID: 'plan0001', targetID: 'target01', targetName: 'WH26 Test', stage: 'test', kind: 'upload', projectID: 'project1', projectName: 'Kubus Website',
	upload: 2, delete: 1, blocked: false, requestedAt: '2026-12-17T11:00:00Z', ownProposal: false, expiresAt: '2026-12-18T11:00:00Z', cards: [], ...over
});

describe('waiting deploys', () => {
	it('leaves out expired plans and filters by project', () => {
		const summary = { waitingDeploys: [deploy(), deploy({ planID: 'old', expiresAt: '2026-12-17T11:59:00Z' }), deploy({ planID: 'p2', projectID: 'project2' })] };
		expect(waitingOf(summary, now).map((d) => d.planID)).toEqual(['plan0001', 'p2']);
		expect(waitingOf(summary, now, new Set(['project2'])).map((d) => d.planID)).toEqual(['p2']);
		expect(waitingOf({}, now)).toEqual([]);
		expect(waitingOf(null, now)).toEqual([]);
	});
	it('counts them in the sidebar and tab bar number', () => {
		const base = { openQuestions: 1, pendingReviews: 0 };
		const far = '2999-01-01T00:00:00Z';
		expect(attentionCount({ ...base, waitingDeploys: [deploy({ expiresAt: far }), deploy({ planID: 'b', expiresAt: far })] })).toBe(3);
		expect(attentionCount(base)).toBe(1);
	});
	it('marks the project row with its own part', () => {
		const far = '2999-01-01T00:00:00Z';
		const m = attentionByProject({
			concerningByProject: [{ projectID: 'project1', questions: 1, reviews: 1, blocking: 1 }],
			waitingDeploys: [deploy({ expiresAt: far }), deploy({ planID: 'b', projectID: 'project2', expiresAt: far })]
		});
		expect(m.get('project1')).toEqual({ count: 3, blocking: 1, reviews: 1, deploys: 1 });
		expect(m.get('project2')).toEqual({ count: 1, blocking: 0, reviews: 0, deploys: 1 });
		expect(markOf(m, m.keys())).toEqual({ count: 4, blocking: 1, reviews: 1, deploys: 2 });
		expect(markParts(m.get('project1')!)).toEqual({ blocking: 1, open: 1, icon: 'review' });
		expect(markParts(m.get('project2')!)).toEqual({ blocking: 0, open: 0, icon: 'question' });
	});
	it('keeps a decided or running entry visible after it left the list, oldest request first', () => {
		const first = deploy(), later = deploy({ planID: 'later', requestedAt: '2026-12-17T11:30:00Z' });
		expect(shownDeploys([later], { [first.planID]: first }).map((d) => d.planID)).toEqual(['plan0001', 'later']);
		expect(shownDeploys([first], { [first.planID]: first })).toHaveLength(1);
		expect(shownDeploys([], {})).toEqual([]);
	});
	it('names the state: tag or branch, short commit, title', () => {
		expect(standOf(deploy({ ref: 'v2.4.0', commitTitle: 'Neue Startseite' }))).toBe('v2.4.0 · Neue Startseite');
		expect(standOf(deploy({ ref: 'a'.repeat(40) }))).toBe('aaaaaaaa');
		expect(standOf(deploy({ commitTitle: 'Neue Startseite' }))).toBe('Neue Startseite');
		expect(standOf(deploy())).toBeNull();
		expect(standOf(deploy({ ref: 'v2.4.0', refClaimed: true }))).toBe('v2.4.0 (vom Antragsteller angegeben, nicht geprüft)');
		// Short form for the entry; the confirmation keeps the long one.
		expect(standOf(deploy({ ref: 'v2.4.0', refClaimed: true }), true)).toBe('v2.4.0 (ungeprüft)');
	});
	it('offers no approval for a locked plan and a second question for Prod', () => {
		expect(approvalState(deploy())).toBe('once');
		expect(approvalState(deploy({ stage: 'prod' }))).toBe('twice');
		expect(approvalState(deploy({ blocked: true }))).toBe('locked');
	});
	it('links to exactly this plan and the route keeps it', () => {
		const href = planHref(deploy());
		expect(href).toBe('/project/project1/deploy?target=target01&plan=plan0001');
		const url = new URL(href, 'http://x.invalid');
		const route = parseRoute(url.pathname, url.search);
		expect(route).toMatchObject({ view: 'project', projectID: 'project1', sub: 'deploy', deployPlan: { target: 'target01', plan: 'plan0001' } });
		expect(buildPath(route)).toBe(href);
		expect(parseRoute('/project/project1/deploy', '?plan=x').deployPlan).toBeUndefined();
		expect(parseRoute('/project/project1/list', url.search).deployPlan).toBeUndefined();
	});
});

const plan = (over: Partial<DeployPlan>): DeployPlan => ({ state: 'failed', code: 'deploy_plan_stale', written: [], files: [], ...over }) as DeployPlan;

describe('rework after review (card 6F74579B)', () => {
	it('names deletions only when something is deleted', () => {
		expect(countsOf(deploy({ upload: 3, delete: 0 }))).toBe('3 Dateien hochladen');
		expect(countsOf(deploy({ upload: 1, delete: 1 }))).toBe('1 Datei hochladen · 1 Datei löschen');
		expect(countsOf(deploy({ upload: 2, delete: 2 }))).toBe('2 Dateien hochladen · 2 Dateien löschen');
	});
	it('says first whether anything reached the server', () => {
		expect(approvalResult(plan({})).text).toMatch(/^Nicht deployed\. .*veraltet/);
		expect(approvalResult(plan({ written: ['a.php'] })).text).toMatch(/^Deploy fehlgeschlagen\. /);
	});
	it('reads the plan after a lost answer instead of offering it again', () => {
		const lost = new TypeError('Failed to fetch');
		expect(approvalResult(plan({ state: 'running' }), lost)).toMatchObject({ name: 'running', text: expect.stringContaining('läuft noch') });
		expect(approvalResult(plan({ state: 'succeeded', written: ['a.php'] }), lost).name).toBe('done');
		expect(approvalResult(plan({ written: ['a.php'] }), lost).name).toBe('failed');
		// Still "requested", or unreadable: nobody knows yet whether the request arrived.
		expect(approvalResult(plan({ state: 'requested' }), lost).text).toContain('unklar');
		expect(approvalResult(null, lost).text).toContain('unklar');
	});
	it('says "Nicht deployed." when the server refused the approval', () => {
		const refused = new ApiError(409, 'deploy_target_busy');
		expect(approvalResult(plan({ state: 'requested' }), refused).text).toMatch(/^Nicht deployed\. /);
		expect(approvalResult(null, refused).text).toMatch(/^Nicht deployed\. /);
	});
});

describe('rework after acceptance (f-e2a81ec2)', () => {
	it('drops the internal step name and offers a new plan', () => {
		const stale = approvalResult(plan({ failedStep: 'read' }));
		expect(stale).toEqual({ name: 'failed', text: 'Nicht deployed. Der Plan ist veraltet: Server oder Ziel haben sich seit dem Plan geändert.', replan: true });
		expect(approvalResult(plan({ code: 'deploy_write_denied', failedStep: 'write', written: ['a.php'] })).text).not.toContain('Beim Schreiben');
		expect(approvalResult(plan({ state: 'requested' }), new ApiError(409, 'deploy_plan_stale'))).toEqual(stale);
		expect(approvalResult(null, new TypeError('Failed to fetch')).replan).toBeUndefined();
		expect(approvalResult(plan({ state: 'succeeded', written: ['a.php'] })).replan).toBeUndefined();
	});
	it('knows where a new plan comes from: the Deploy tab for GitHub plans and rollbacks, otherwise the requester', () => {
		expect(fromDeployTab(deploy({ kind: 'sync', ref: 'main' }))).toBe(true);
		expect(fromDeployTab(deploy({ kind: 'rollback' }))).toBe(true);
		expect(fromDeployTab(deploy({ ref: 'v1', refClaimed: true }))).toBe(false);
		expect(fromDeployTab(deploy())).toBe(false);
	});
	it('links to a target without a plan: the comparison of that target', () => {
		const href = targetHref(deploy());
		expect(href).toBe('/project/project1/deploy?target=target01');
		const route = parseRoute('/project/project1/deploy', '?target=target01');
		expect(route.deployPlan).toEqual({ target: 'target01' });
		expect(buildPath(route)).toBe(href);
	});
});
