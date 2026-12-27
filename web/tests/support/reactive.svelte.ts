/** Props a test can change after mounting. */
export function reactive<T extends object>(initial: T): T {
	const state = $state(initial);
	return state;
}
/** Every value a view would have shown; `stop` ends watching. */
export function watched<T>(read: () => T): { seen: T[]; stop: () => void } {
	const seen: T[] = [];
	const stop = $effect.root(() => {
		$effect(() => void seen.push(read()));
	});
	return { seen, stop };
}
