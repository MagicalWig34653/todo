// @vitest-environment happy-dom
import { flushSync, mount, unmount } from 'svelte';
import { expect, test, vi } from 'vitest';
import { Button } from '#lib/components/ui/button/index.js';

// Card AC2D6402: what has to wait for the server (deleting, rights) shows the press at once and takes no second one.
test('a key with `waits` shows the press until its action is through', async () => {
	let done!: () => void;
	const onclick = vi.fn(() => new Promise<void>((r) => (done = r)));
	const key = mount(Button, { target: document.body, props: { waits: true, onclick } });
	const button = document.querySelector('button')!;
	button.click();
	flushSync();
	expect(button.getAttribute('aria-busy')).toBe('true');
	button.click();
	expect(onclick).toHaveBeenCalledTimes(1);
	done();
	await new Promise((r) => setTimeout(r));
	flushSync();
	expect(button.getAttribute('aria-busy')).toBeNull();
	void unmount(key);
});
