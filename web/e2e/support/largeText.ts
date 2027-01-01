import type { Page } from '@playwright/test';

/** Root font size of the browser at 200 %, as in the review. */
export const largeText = (page: Page, on: boolean) => page.evaluate((v) => (document.documentElement.style.fontSize = v), on ? '200%' : '');

/** The size of every element with text of its own, before the root font doubles. */
export const rememberSizes = (page: Page) =>
	page.evaluate(() => {
		for (const e of document.querySelectorAll<HTMLElement>('body *'))
			if ([...e.childNodes].some((n) => n.nodeType === Node.TEXT_NODE && n.textContent!.trim())) e.dataset.size = String(parseFloat(getComputedStyle(e).fontSize));
	});

/** Segment labels that are cut off, words broken across two lines and the sideways overflow of the page. */
export const largeTextProblems = (page: Page) =>
	page.evaluate(() => {
		const seen = (e: Element) => e.getBoundingClientRect().width > 1 && getComputedStyle(e).visibility !== 'hidden';
		const cut = [...document.querySelectorAll('[data-slot=segmented] button, [role=tab]')]
			.filter((b) => seen(b) && b.scrollWidth > b.clientWidth + 1)
			.map((b) => `${b.textContent!.trim()} (${b.scrollWidth} in ${b.clientWidth}, label ${b.querySelector('[data-label]')?.getBoundingClientRect().width.toFixed(1)}, stacked ${!!b.closest('[data-stacked]')})`);
		// The raised key behind the chosen segment holds the whole word.
		const loose = [...document.querySelectorAll('[data-slot=segmented]')].filter(seen).flatMap((well) => {
			const thumb = well.querySelector('.slide-thumb')?.getBoundingClientRect();
			const label = well.querySelector('button[aria-pressed=true] [data-label], button[aria-selected=true] [data-label]');
			if (!thumb || !label) return [];
			const range = document.createRange();
			range.selectNodeContents(label);
			const text = range.getBoundingClientRect();
			return text.top < thumb.top - 1 || text.bottom > thumb.bottom + 1 ? [`${label.textContent!.trim()} (${Math.round(text.height)} in ${Math.round(thumb.height)})`] : [];
		});
		// Every tab of a tab bar is on screen with text that grew with the rest.
		const tabs = [...document.querySelectorAll('[data-testid=tasks-segments] [role=tab]')]
			.filter((tab) => tab.getBoundingClientRect().right > innerWidth + 1 || parseFloat(getComputedStyle(tab).fontSize) < 26)
			.map((tab) => tab.textContent!.trim());
		const broken: string[] = [];
		const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
		for (let n = walker.nextNode(); n; n = walker.nextNode()) {
			const e = n.parentElement!;
			// An id in a code box may break anywhere. Hyphenated text breaks at syllables, not letter by letter.
			if (!seen(e) || e.closest('.sr-only,[aria-hidden=true],option,select,code') || getComputedStyle(e).hyphens === 'auto') continue;
			// Whole words of up to 12 letters; a longer compound may not fit on one line at this size and has to wrap.
			for (const m of n.textContent!.matchAll(/(?<!\p{L})\p{L}{2,12}(?!\p{L})/gu)) {
				const range = document.createRange();
				range.setStart(n, m.index);
				range.setEnd(n, m.index + m[0].length);
				if (new Set([...range.getClientRects()].map((r) => Math.round(r.top))).size > 1) broken.push(`${m[0]} in "${n.textContent!.trim().slice(0, 60)}"`);
			}
		}
		// Text that kept its size although the root font doubled (`rememberSizes`). The phone dock is a fixed bar, like a system tab bar.
		const fixed = [...document.querySelectorAll<HTMLElement>('[data-size]')]
			.filter((e) => seen(e) && e.checkVisibility() && !e.closest('[data-testid=phone-dock],.sr-only,[aria-hidden=true],code') && parseFloat(getComputedStyle(e).fontSize) <= Number(e.dataset.size))
			.map((e) => `${e.textContent!.trim().slice(0, 40)} (${e.dataset.size}px)`);
		// The names in the bar at the bottom stay inside their own tab.
		const nav = [...document.querySelectorAll('[data-testid=phone-dock] button[data-testid^=tab-] > span:last-child')]
			.filter((label) => {
				const tab = label.parentElement!.getBoundingClientRect();
				const name = label.getBoundingClientRect();
				return name.width > 0 && (name.left < tab.left - 0.5 || name.right > tab.right + 0.5);
			})
			.map((label) => label.textContent!.trim());
		const overflowX = Math.max(0, document.documentElement.scrollWidth - innerWidth);
		// The outermost elements that stick out on the right, so a failure names its cause.
		const sticks = (e: Element) => e.getBoundingClientRect().right > innerWidth + 1;
		// Inside a row that scrolls or clips sideways, sticking out is intended.
		const clipped = (e: Element) => {
			for (let p = e.parentElement; p && p !== document.body; p = p.parentElement) if (getComputedStyle(p).overflowX !== 'visible') return true;
			return false;
		};
		const wide = overflowX
			? [...document.body.querySelectorAll('*')]
					.filter((e) => seen(e) && sticks(e) && !sticks(e.parentElement!) && !clipped(e))
					.map((e) => `${e.tagName.toLowerCase()} ${e.getAttribute('data-testid') ?? ''} ${e.getAttribute('class')?.slice(0, 90) ?? ''} ${Math.round(e.getBoundingClientRect().right)}`)
					.slice(0, 6)
			: [];
		return { cut: [...new Set(cut)], loose, tabs, broken: [...new Set(broken)], overflowX, wide, fixed: [...new Set(fixed)], nav };
	});
