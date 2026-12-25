// @vitest-environment happy-dom
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { DotDisplay } from '#lib/components/ui/dot-display/index.js';
import { reactive } from './support/reactive.svelte.js';

// Card 7BFF59C3: the dots build up on the first showing and on a range switch, never because of a refresh.
// happy-dom has no canvas, layout or frame clock: all three are stand-ins, the component itself is real.

type Arc = string;
let now = 0;
let queue: FrameRequestCallback[] = [];
let painted: Arc[] = [];
let movingFrames = 0;
const mounted: ReturnType<typeof mount>[] = [];

const context = {
	setTransform() {},
	clearRect() {
		painted = [];
	},
	beginPath() {},
	arc(x: number, y: number, r: number) {
		painted.push(`${x} ${y} ${r.toFixed(1)}`);
	},
	moveTo() {},
	lineTo() {},
	fill() {},
	stroke() {},
	fillRect() {}
};

beforeEach(() => {
	now = 0;
	queue = [];
	movingFrames = 0;
	vi.spyOn(performance, 'now').mockImplementation(() => now);
	vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => queue.push(cb));
	vi.stubGlobal('cancelAnimationFrame', () => {});
	vi.stubGlobal('matchMedia', () => ({ matches: false }));
	vi.stubGlobal(
		'ResizeObserver',
		class {
			constructor(private callback: () => void) {}
			observe() {
				this.callback();
			}
			disconnect() {}
		}
	);
	vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(context as never);
	vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(500);
});
afterEach(() => {
	for (const component of mounted.splice(0)) void unmount(component);
	document.body.replaceChildren();
	vi.restoreAllMocks();
	vi.unstubAllGlobals();
});

/** Runs frames until nothing asks for one; returns the pictures and counts the frames that reported movement. */
function play(): Arc[][] {
	flushSync();
	const pictures: Arc[][] = [];
	for (let i = 0; queue.length && i < 500; i++) {
		now += 16;
		for (const callback of queue.splice(0)) callback(now);
		if (document.querySelector('canvas')?.dataset.moving === 'true') movingFrames++;
		pictures.push(painted);
	}
	return pictures;
}

function show(extra: { name?: string; period?: string } = {}) {
	// Forty entries, one column each: the last entry is the right end of the screen.
	const series = Array.from({ length: 40 }, (_, i) => (i % 5) + 1);
	const props = reactive({ series, planned: [] as number[], late: [] as number[], value: 120, label: 'done', ...extra });
	const component = mount(DotDisplay, { target: document.body, props });
	mounted.push(component);
	play();
	return { props, component };
}

test('a refresh with the same numbers moves nothing', () => {
	const { props } = show();
	expect(movingFrames, 'the first showing builds up').toBeGreaterThan(5);
	movingFrames = 0;
	props.series = [...props.series];
	props.planned = [];
	props.late = [];
	expect(play()).toEqual([]);
	expect(document.querySelector('canvas')!.dataset.moving).toBe('false');
});

test('a new number moves only its own dots', () => {
	const { props } = show();
	const before = painted;
	const left = (picture: Arc[]) => picture.filter((arc) => Number(arc.split(' ')[0]) < 250);
	movingFrames = 0;
	props.series = [...props.series.slice(0, -1), 9];
	const pictures = play();
	expect(movingFrames).toBeGreaterThan(0);
	for (const picture of pictures) expect(left(picture)).toEqual(left(before));
	expect(painted).not.toEqual(before);
});

test('a range switch builds up again, also with the same numbers', () => {
	const { props } = show({ period: 'month' });
	movingFrames = 0;
	props.period = 'week';
	play();
	expect(movingFrames).toBeGreaterThan(5);
});

test('a named screen stands at once when it comes back', () => {
	const { component } = show({ name: 'returning' });
	const atRest = painted;
	void unmount(component);
	document.body.replaceChildren();
	mounted.length = 0;
	movingFrames = 0;
	show({ name: 'returning' });
	expect(movingFrames).toBe(0);
	expect(painted).toEqual(atRest);
});
