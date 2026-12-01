import { describe, expect, it } from 'vitest';
import type { OAuthGrant } from '../src/lib/api';
import type { BrainMandate } from '../src/lib/brainMandate';
import { accessChoices, checkedByDefault, sharePlan } from '../src/lib/newProjectAccess';
import { de } from '../src/lib/i18n/de';

// Card 72C56880: share a new project with Brain and Wächter right in the "Projekt anlegen" dialog.
const grant = (id: string, name: string, extra: Partial<OAuthGrant> = {}): OAuthGrant => ({
	id, client_id: `c-${id}`, name, scopes: [], project_ids: ['old'], revoked: false, ...extra
});
const mandate = (grantID: string, extra: Partial<BrainMandate> = {}): BrainMandate => ({
	grantID, grantName: null, projectIDs: ['old'], active: true, createdAt: '', updatedAt: '', revokedAt: null, lastUsedAt: null, ...extra
});

const brain = grant('B', 'Brain (Mac)');
const waechter = grant('W', 'Wächter (Mac)');
const codex = grant('C', 'Codex');
const gone = grant('X', 'Alt', { revoked: true });
const everything = grant('A', 'Alles', { selection: { mode: 'all_except', projectIDs: [], groupIDs: [], excludedProjectIDs: [], excludedGroupIDs: [] } });

describe('accessChoices', () => {
	it('lists the living connections by name, marks the brain and those that get new projects anyway', () => {
		const choices = accessChoices([waechter, gone, codex, brain, everything], [mandate('B'), mandate('C', { active: false, revokedAt: 'x' })]);
		expect(choices.map((c) => c.grantID)).toEqual(['A', 'B', 'C', 'W']);
		expect(choices.find((c) => c.grantID === 'B')).toMatchObject({ name: 'Brain (Mac)', brain: true, automatic: false });
		expect(choices.find((c) => c.grantID === 'C')?.brain, 'revoked mandate').toBe(false);
		expect(choices.find((c) => c.grantID === 'A')?.automatic, '"alle außer …" covers new projects').toBe(true);
	});

	it('a brain whose mandate covers all projects except some is automatic as well', () => {
		const all = mandate('B', { selection: { mode: 'all_except', projectIDs: [], groupIDs: [], excludedProjectIDs: [], excludedGroupIDs: [] } });
		const [b] = accessChoices([brain], [all]);
		expect(b.automatic, 'the connection itself still needs the project').toBe(false);
		expect(b.brain).toBe(true);
	});
});

describe('checkedByDefault', () => {
	const choices = accessChoices([brain, waechter, codex], [mandate('B')]);
	it('first time: the connections with a brain mandate', () => {
		expect(checkedByDefault(choices, null)).toEqual(['B']);
	});
	it('afterwards the last choice, as far as the connections still exist', () => {
		expect(checkedByDefault(choices, { known: ['B', 'C', 'W', 'gone'], checked: ['W', 'B', 'gone'] })).toEqual(['B', 'W']);
		expect(checkedByDefault(choices, { known: ['B', 'C', 'W'], checked: [] }), 'nothing chosen last time stays nothing').toEqual([]);
	});
	it('a connection that is new since then starts like the first time: a brain that signed in again stays checked', () => {
		expect(checkedByDefault(choices, { known: ['B-before', 'C', 'W'], checked: ['B-before', 'W'] })).toEqual(['B', 'W']);
	});
});

describe('sharePlan', () => {
	it('adds the project to every checked connection and to the mandate of a checked brain', () => {
		const plan = sharePlan('new', ['B', 'W'], [brain, waechter, codex], [mandate('B', { explicitProjectIDs: ['old'] })], ['old', 'new']);
		expect(plan.connect).toEqual(['B', 'W']);
		expect(plan.mandates).toEqual([{ grantID: 'B', selection: { mode: 'selected', projectIDs: ['old', 'new'], groupIDs: [], excludedProjectIDs: [], excludedGroupIDs: [] } }]);
	});

	it('leaves out projects of the mandate the person can no longer read (the server refuses the whole mandate with them)', () => {
		const plan = sharePlan('new', ['B'], [brain], [mandate('B', { explicitProjectIDs: ['OLD', 'deleted'] })], ['old', 'new']);
		expect(plan.mandates[0].selection.projectIDs).toEqual(['OLD', 'new']);
	});

	it('keeps the rule of the mandate and leaves out what covers the project anyway', () => {
		const groups = mandate('B', { explicitProjectIDs: ['old'], selection: { mode: 'selected', projectIDs: ['old'], groupIDs: ['g'], excludedProjectIDs: [], excludedGroupIDs: [] } });
		const plan = sharePlan('new', ['B', 'A'], [brain, everything], [groups, mandate('A', { selection: { mode: 'all_except', projectIDs: [], groupIDs: [], excludedProjectIDs: [], excludedGroupIDs: [] } })], ['old', 'new']);
		expect(plan.connect, '"alle außer …" gets the project anyway').toEqual(['B']);
		expect(plan.mandates).toEqual([{ grantID: 'B', selection: { mode: 'selected', projectIDs: ['old', 'new'], groupIDs: ['g'], excludedProjectIDs: [], excludedGroupIDs: [] } }]);
	});

	it('nothing checked or only unknown and revoked connections: nothing to do', () => {
		expect(sharePlan('new', [], [brain], [mandate('B')], ['new'])).toEqual({ connect: [], mandates: [] });
		expect(sharePlan('new', ['X', 'zz'], [gone], [], ['new'])).toEqual({ connect: [], mandates: [] });
	});

	it('an inactive mandate is not brought back by creating a project', () => {
		expect(sharePlan('new', ['B'], [brain], [mandate('B', { active: false, revokedAt: 'x' })], ['new']).mandates).toEqual([]);
	});
});

it('German texts of the dialog exist', () => {
	for (const key of ['newProjectAccess.title', 'newProjectAccess.hint', 'newProjectAccess.brain', 'newProjectAccess.automatic'])
		expect(de[key as keyof typeof de], key).toBeTruthy();
});
