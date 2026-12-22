import { error } from '@sveltejs/kit';
import { dev } from '$app/env';

/* The component catalog is a development tool: it does not exist in a built app and nothing in the app links to it. */
export function load() {
	if (!dev) error(404, 'Not found');
}
