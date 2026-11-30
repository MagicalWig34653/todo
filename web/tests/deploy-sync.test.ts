import { describe, expect, it, vi } from 'vitest';
import { api } from '../src/lib/api.js';
import { approveLabel, buildTree, compareBy, eolLabel, folderChoice, nextSyncAction, sideBySide, syncActions, syncSelection, syncVisible, type CompareFile } from '../src/lib/deploy.js';

/** Card EABB035C: the sync view acts like PhpStorm's "Diff Between" (an action per file, deleting only by a click, a diff). */
const files: CompareFile[] = [
	{ path: 'index.php', serverPath: 'index.php', status: 'changed', repoSize: 10, serverSize: 12 },
	{ path: 'neu.php', serverPath: 'neu.php', status: 'new', repoSize: 3 },
	{ path: 'css/app.css', serverPath: 'css/app.css', status: 'same', repoSize: 5, serverSize: 5 },
	{ path: '', serverPath: 'css/terminanfrage.css', status: 'serverOnly', serverSize: 7, serverModified: '2026-11-30T10:00:00Z' },
	{ path: 'gross.bin', serverPath: 'gross.bin', status: 'unverified', repoSize: 9, serverSize: 9 }
];

describe('sync actions (card EABB035C)', () => {
	it('proposes uploading differences, never deleting; a click goes through the possible actions', () => {
		expect(syncActions('new')).toEqual(['upload', 'skip']);
		expect(syncActions('changed')).toEqual(['upload', 'fetch', 'skip']);
		// Files only on the server stay unless the person picks "delete" (terminanfrage.css stays by default).
		expect(syncActions('serverOnly')).toEqual(['skip', 'delete', 'fetch']);
		expect(syncActions('same')).toEqual(['skip']);
		expect(syncActions('unverified')).toEqual(['skip', 'upload']);
		expect(nextSyncAction('changed', 'upload')).toBe('fetch');
		expect(nextSyncAction('changed', 'skip')).toBe('upload');
		expect(nextSyncAction('serverOnly', 'skip')).toBe('delete');
		expect(nextSyncAction('same', 'skip')).toBe('skip');
	});

	it('turns the chosen actions into one plan (server paths) and one pull request (repo paths)', () => {
		expect(syncSelection(files, {})).toEqual({ only: ['index.php', 'neu.php'], deletes: [], fetch: [] });
		expect(syncSelection(files, { 'index.php': 'fetch', 'css/terminanfrage.css': 'delete', 'neu.php': 'skip', 'gross.bin': 'upload' })).toEqual({
			only: ['gross.bin'], deletes: ['css/terminanfrage.css'], fetch: ['index.php']
		});
		// A file only on the server is fetched under its repo path (the server path when the compare names none).
		expect(syncSelection(files, { 'css/terminanfrage.css': 'fetch' }).fetch).toEqual(['css/terminanfrage.css']);
		// An action that does not fit the status (stale choice after a new compare) counts as the default.
		expect(syncSelection(files, { 'css/app.css': 'delete' })).toEqual({ only: ['index.php', 'neu.php'], deletes: [], fetch: [] });
	});

	it('shows only the chosen kinds and names matching the filter', () => {
		const all = new Set(['new', 'changed', 'same', 'serverOnly'] as const);
		expect(files.filter(syncVisible(all, '')).length).toBe(5);
		expect(files.filter(syncVisible(new Set(['serverOnly'] as const), '')).map((f) => f.serverPath)).toEqual(['css/terminanfrage.css']);
		expect(files.filter(syncVisible(all, 'CSS')).map((f) => f.serverPath)).toEqual(['css/app.css', 'css/terminanfrage.css']);
		// Unverified files show with "different" (their content may differ).
		expect(files.filter(syncVisible(new Set(['changed'] as const), '')).map((f) => f.serverPath)).toEqual(['index.php', 'gross.bin']);
		const tree = buildTree(files, syncVisible(new Set(['serverOnly'] as const), ''));
		expect(tree.total).toBe(1);
	});
});

describe('compare by content or size (card EABB035C)', () => {
	const result = { ok: true, summary: { same: 1, new: 1, changed: 1, serverOnly: 1, unverified: 1 }, files };

	it('keeps the server answer for "content"', () => {
		expect(compareBy(result, 'content')).toEqual(result);
	});

	it('takes files of equal size as equal for "size", so they are not proposed', () => {
		const sized = compareBy(result, 'size');
		expect(sized.files?.map((f) => f.status)).toEqual(['changed', 'new', 'same', 'serverOnly', 'same']);
		expect(sized.summary).toEqual({ same: 2, new: 1, changed: 1, serverOnly: 1, unverified: 0 });
		// A file the contents call different with the same size counts as equal here.
		const equal = compareBy({ ok: true, files: [{ path: 'a', serverPath: 'a', status: 'changed', repoSize: 4, serverSize: 4 }] }, 'size');
		expect(syncSelection(equal.files!, {})).toEqual({ only: [], deletes: [], fetch: [] });
	});
});

describe('files that are never transferred (card EABB035C)', () => {
	it('offers no action for them, not even through a folder or a stale choice', () => {
		const held: CompareFile = { path: 'css/id_rsa', serverPath: 'css/id_rsa', status: 'new', repoSize: 1, held: 'secret_name' };
		expect(syncSelection([held], { 'css/id_rsa': 'upload' })).toEqual({ only: [], deletes: [], fetch: [] });
		const css = buildTree([held]).children[0];
		if (css.kind !== 'dir') throw new Error('no folder');
		expect(folderChoice(css, 'upload')).toEqual({});
		expect(css.children[0]).toMatchObject({ held: 'secret_name' });
	});
});

describe('folder actions (card EABB035C)', () => {
	it('sets an action for every file below the folder it can apply to', () => {
		const css = buildTree(files).children.find((c) => c.name === 'css');
		if (css?.kind !== 'dir') throw new Error('no folder');
		expect(folderChoice(css, 'delete')).toEqual({ 'css/terminanfrage.css': 'delete' });
		expect(folderChoice(css, 'skip')).toEqual({ 'css/app.css': 'skip', 'css/terminanfrage.css': 'skip' });
		expect(folderChoice(css, 'upload')).toEqual({});
	});
});

describe('side-by-side diff (card EABB035C)', () => {
	it('pairs changed lines, counts the differences and ignores line endings', () => {
		const d = sideBySide('a\nb\nc\nd\n', 'a\r\nB\r\nc\r\nd\r\ne\r\n')!;
		expect(d.blocks).toBe(2);
		expect(d.rows.map((r) => r.kind)).toEqual(['same', 'changed', 'same', 'same', 'added']);
		expect(d.rows[1]).toMatchObject({ left: { n: 2, text: 'b' }, right: { n: 2, text: 'B' }, block: 0 });
		expect(d.rows[4]).toMatchObject({ left: undefined, right: { n: 5, text: 'e' }, block: 1 });
		expect(sideBySide('x\n', 'x\r\n')!.blocks).toBe(0);
	});

	it('shows a file only on one side as all added or all removed', () => {
		expect(sideBySide(undefined, 'a\nb')!.rows.map((r) => r.kind)).toEqual(['added', 'added']);
		expect(sideBySide('a\n', undefined)!).toMatchObject({ blocks: 1, rows: [{ kind: 'removed', left: { n: 1, text: 'a' } }] });
	});

	it('gives up on very large differences instead of freezing the page', () => {
		const a = Array.from({ length: 5000 }, (_, i) => `a${i}`).join('\n');
		const b = Array.from({ length: 5000 }, (_, i) => `b${i}`).join('\n');
		expect(sideBySide(a, b)).toBeNull();
		// Large but mostly equal files are fine (common start and end are cut off first).
		expect(sideBySide(`${a}\nx`, `${a}\ny`)!.blocks).toBe(1);
	});

	it('names line endings like PhpStorm', () => {
		expect(eolLabel('lf')).toBe('LF');
		expect(eolLabel('crlf')).toBe('CRLF');
		expect(eolLabel('mixed')).toBe('LF und CRLF gemischt');
		expect(eolLabel('none')).toBe('ohne Zeilenende');
		expect(eolLabel(undefined)).toBe('');
	});
});

describe('sync calls (contracts/deploy.yaml 1.9.0)', () => {
	it('plans the chosen files, reads one diff and opens the pull request for fetched files', async () => {
		const calls: { url: string; method: string; body: unknown }[] = [];
		vi.stubGlobal('fetch', async (url: string, init: RequestInit = {}) => {
			calls.push({ url: String(url), method: init.method ?? 'GET', body: init.body ? JSON.parse(String(init.body)) : undefined });
			return new Response(JSON.stringify({ ok: true }), { status: 200, headers: { 'Content-Type': 'application/json' } });
		});
		await api.createDeployPlan('t 1', { repository: 'acme/site', ref: 'main', only: ['index.php'], deletes: ['alt.css'] });
		await api.createDeployPlan('t 1', {});
		await api.deployDiff('t 1', { serverPath: 'index.php', repository: 'acme/site', ref: 'main' });
		await api.deployPullRequest('t 1', { repository: 'acme/site', paths: ['index.php'] });
		vi.unstubAllGlobals();
		expect(calls.map((c) => `${c.method} ${c.url.replace(/^.*\/v1/, '')}`)).toEqual([
			'POST /deploy-targets/t%201/plans',
			'POST /deploy-targets/t%201/plans',
			'POST /deploy-targets/t%201/diff',
			'POST /deploy-targets/t%201/pull-request'
		]);
		expect(calls[0].body).toEqual({ repository: 'acme/site', ref: 'main', only: ['index.php'], deletes: ['alt.css'] });
		expect(calls[1].body).toEqual({});
		expect(calls[2].body).toEqual({ serverPath: 'index.php', repository: 'acme/site', ref: 'main' });
		expect(calls[3].body).toEqual({ repository: 'acme/site', paths: ['index.php'] });
	});
});

describe('what the approval button does (card EABB035C)', () => {
	const plan = (kind: string, upload: number, del: number) => ({ kind, summary: { upload, delete: del, unchanged: 0, serverOnly: 0 } }) as Parameters<typeof approveLabel>[0];
	it('names upload, deletion or both', () => {
		expect(approveLabel(plan('upload', 3, 0))).toBe('Jetzt hochladen');
		expect(approveLabel(plan('upload', 0, 1))).toBe('Jetzt löschen');
		expect(approveLabel(plan('upload', 2, 1))).toBe('Jetzt hochladen und löschen');
		expect(approveLabel(plan('rollback', 2, 0))).toBe('Freigeben und zurücknehmen');
	});
});
