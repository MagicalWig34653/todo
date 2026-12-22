/**
 * Moves the node to the end of <body> while it exists. The large card window does the same and makes everything else in <body>
 * inert; what must work on top of an open card (the conversation, its consent and explanation, card 18ADA170) is therefore
 * mounted when it is needed, after the card, and placed behind it in the DOM so it is on top and not inert.
 */
export function portal(node: HTMLElement) {
	document.body.appendChild(node);
	return { destroy: () => node.remove() };
}
