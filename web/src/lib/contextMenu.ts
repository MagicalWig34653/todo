import type { Attachment } from 'svelte/attachments';

export interface Point {
	x: number;
	y: number;
}

/**
 * Right click, menu key and Shift+F10 open the row's own menu instead of the browser's. A right click passes the
 * pointer position, the keys pass null (the menu stays at its "⋯"). The keys are handled here because macOS sends
 * no contextmenu event for them.
 */
export function contextMenu(open: (at: Point | null) => void): Attachment<HTMLElement> {
	return (node) => {
		const show = (e: Event, at: Point | null) => {
			e.preventDefault();
			open(at);
		};
		const click = (e: MouseEvent) => show(e, { x: e.clientX, y: e.clientY });
		const key = (e: KeyboardEvent) => {
			if (e.key === 'ContextMenu' || (e.shiftKey && e.key === 'F10')) show(e, null);
		};
		node.addEventListener('contextmenu', click);
		node.addEventListener('keydown', key);
		return () => {
			node.removeEventListener('contextmenu', click);
			node.removeEventListener('keydown', key);
		};
	};
}
