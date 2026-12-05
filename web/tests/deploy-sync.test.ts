import { describe, expect, it, vi } from 'vitest';
import { api } from '../src/lib/api.js';
import { buildTree, compareBy, sideBySide, type CompareFile } from '../src/lib/deploy.js';

/** Card EABB035C: the sync view acts like PhpStorm's "Diff Between" (an action per file, deleting only by a click, a diff). */
const files: CompareFile[] = [
	{ path: 'index.php', serverPath: 'index.php', status: 'changed', repoSize: 10, serverSize: 12 },
	{ path: 'neu.php', serverPath: 'neu.php', status: 'new', repoSize: 3 },
	{ path: 'css/app.css', serverPath: 'css/app.css', status: 'same', repoSize: 5, serverSize: 5 },
	{ path: '', serverPath: 'css/terminanfrage.css', status: 'serverOnly', serverSize: 7, serverModified: '2026-11-30T10:00:00Z' },
	{ path: 'gross.bin', serverPath: 'gross.bin', status: 'unverified', repoSize: 9, serverSize: 9 }
];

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
		expect(equal.files?.map((f) => f.status)).toEqual(['same']);
	});
});

describe('file tree (card EABB035C)', () => {
	it('puts folders before files and keeps the hold of files that are never transferred', () => {
		const held: CompareFile = { path: 'css/id_rsa', serverPath: 'css/id_rsa', status: 'new', repoSize: 1, held: 'secret_name' };
		const tree = buildTree([...files, held]);
		expect(tree.children.map((c) => c.name)).toEqual(['css', 'gross.bin', 'index.php', 'neu.php']);
		const css = tree.children[0];
		if (css.kind !== 'dir') throw new Error('no folder');
		expect(css.children.find((c) => c.name === 'id_rsa')).toMatchObject({ held: 'secret_name' });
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
