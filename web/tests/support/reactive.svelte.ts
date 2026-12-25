/** Props a test can change after mounting. */
export function reactive<T extends object>(initial: T): T {
	const state = $state(initial);
	return state;
}
