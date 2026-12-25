import { describe, expect, it } from 'vitest';
import { actionSlots, startsOpen, buildTree, deletionGroups, folderPick, folderSlots, folderValue, localFolders, treeRows, type CompareFile, type FolderLeaf } from '../src/lib/deploy.js';

const file = (serverPath: string, status: CompareFile['status'], extra: Partial<CompareFile> = {}): CompareFile => ({
	path: serverPath, serverPath, status, ...(status === 'new' ? {} : { serverSize: 1000 }), ...(status === 'serverOnly' ? {} : { repoSize: 1000 }), ...extra
});
const leaf = (state: string, action: FolderLeaf['action'] = 'skip', held = false, write = true, fetch = true): FolderLeaf => ({
	key: state, state, held, action, slots: actionSlots({ state, serverOnly: state === 'serverOnly', inPullRequest: false, write, fetch: fetch && state !== 'new' })
});

describe('folder rows', () => {
	const tree = buildTree([file('old/a.jpg', 'serverOnly'), file('old/sub/b.js', 'serverOnly'), file('css/c.css', 'changed'), file('index.html', 'changed')]);

	it('lists folders first and hides what a closed folder holds', () => {
		expect(treeRows(tree, () => true).map((row) => `${row.depth}:${row.node.path}`)).toEqual(
			['0:css', '1:css/c.css', '0:old', '1:old/sub', '2:old/sub/b.js', '1:old/a.jpg', '0:index.html']);
		expect(treeRows(tree, (dir) => dir.path !== 'old').map((row) => row.node.path)).toEqual(['css', 'css/c.css', 'old', 'index.html']);
	});

	it('knows which folders exist locally from every file, held ones included', () => {
		const local = localFolders([file('old/a.jpg', 'serverOnly'), file('old/key.env', 'serverOnly', { held: 'secret_name' }), file('css/deep/c.css', 'changed')]);
		expect([...local].sort()).toEqual(['css', 'css/deep']);
	});

	it('offers the trash only for a folder that does not exist locally', () => {
		const gone = [leaf('serverOnly'), leaf('serverOnly')];
		expect(folderSlots(gone, true).map((slot) => slot?.value ?? null)).toEqual(['fetch', 'skip', 'delete']);
		// A filter may show only the server files of a folder that exists locally: still no trash.
		expect(folderSlots(gone, false).map((slot) => slot?.value ?? null)).toEqual(['fetch', 'skip', null]);
		expect(folderSlots([leaf('changed'), leaf('serverOnly')], false).map((slot) => slot?.value ?? null)).toEqual(['fetch', 'skip', 'upload']);
		expect(folderSlots([leaf('new')], false).map((slot) => slot?.value ?? null)).toEqual([null, 'skip', 'upload']);
	});

	it('never decides a conflict or a protected file, and an upload leaves server files alone', () => {
		for (const action of ['fetch', 'skip', 'upload', 'delete'] as const) {
			expect(folderPick(leaf('conflict'), action)).toBeUndefined();
			expect(folderPick(leaf('serverOnly', 'skip', true), action)).toBeUndefined();
		}
		expect(folderPick(leaf('serverOnly'), 'upload')).toBeUndefined();
		expect(folderPick(leaf('serverOnly'), 'delete')).toBe('delete');
		expect(folderPick(leaf('new'), 'fetch')).toBeUndefined();
		expect(folderPick(leaf('changed'), 'upload')).toBe('upload');
	});

	it('starts as the sketch does: only top folders with a decision are open', () => {
		const files = [file('old/a.jpg', 'serverOnly'), file('old/js/b.js', 'serverOnly'), file('img/new.webp', 'new'), file('css/style.css', 'changed'), file('index.html', 'changed')];
		const root = buildTree(files);
		const open = (path: string) => {
			const find = (dir: typeof root): typeof root | undefined => dir.path === path ? dir
				: dir.children.flatMap((node) => (node.kind === 'dir' ? [find(node)] : [])).find((found) => found);
			return startsOpen(find(root)!, root, localFolders(files), new Set(['css']));
		};
		expect(['old', 'old/js', 'img', 'css'].map(open)).toEqual([true, false, false, true]);
		const lone = buildTree([file('public/a.txt', 'changed')]);
		expect(startsOpen(lone.children[0] as typeof lone, lone, new Set(['public']), new Set())).toBe(true);
	});

	it('offers no key where the folder could change nothing', () => {
		for (const leaves of [[leaf('conflict')], [leaf('serverOnly', 'skip', true)], []]) {
			const [fetch, , write] = folderSlots(leaves, false);
			expect([fetch, write]).toEqual([null, null]);
		}
		expect(folderSlots([leaf('conflict'), leaf('changed')], false).map((slot) => slot?.value ?? null)).toEqual(['fetch', 'skip', 'upload']);
	});

	it('colours the fetch sign of a folder like the signs of its files', () => {
		// Green where only the server has the files, also below a folder that exists locally.
		expect(folderSlots([leaf('serverOnly')], false)[0]?.tone).toBe('put');
		expect(folderSlots([leaf('serverOnly'), leaf('changed')], false)[0]?.tone).toBe('get');
	});

	it('presses no key for a mixed folder and lights the chosen signs', () => {
		const slots = folderSlots([leaf('changed'), leaf('serverOnly')], false);
		expect(folderValue([leaf('changed', 'upload'), leaf('serverOnly', 'skip')], slots)).toEqual({ value: undefined, lit: ['skip', 'upload'] });
		expect(folderValue([leaf('changed', 'upload'), leaf('new', 'upload'), leaf('serverOnly', 'skip', true)], slots)).toEqual({ value: 'upload', lit: [] });
		expect(folderValue([leaf('changed', 'upload'), leaf('conflict', 'skip')], slots)).toEqual({ value: undefined, lit: ['upload'] });
		expect(folderValue([leaf('conflict', 'overwrite')], slots)).toEqual({ value: 'upload', lit: [] });
	});

	it('names what gets deleted by folder, with size and protected files', () => {
		const files = [file('old/a.jpg', 'serverOnly'), file('old/sub/b.js', 'serverOnly'), file('old/key.env', 'serverOnly', { held: 'secret_name' }),
			file('img/kept.webp', 'changed'), file('img/gone.webp', 'serverOnly'), file('loose.txt', 'serverOnly')];
		expect(deletionGroups(files, ['old/a.jpg', 'old/sub/b.js', 'img/gone.webp', 'loose.txt'])).toEqual([
			{ label: 'old/', count: 2, bytes: 2000, held: 1 }, { label: 'img/', count: 1, bytes: 1000, held: 0 }, { label: 'loose.txt', count: 1, bytes: 1000, held: 0 }
		]);
	});
});
