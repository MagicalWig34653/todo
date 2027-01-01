/*
 * The Zerg movements of the approved draft (card E0F78191): little critters running across a Zerg card, and the swarm that
 * storms a card when Zerg is started. Callers skip all of it when the person asks for reduced motion.
 */
export const calmMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** A canvas cannot read `var()`: the Zerg colours are taken from the stylesheet. */
function palette() {
	const style = getComputedStyle(document.documentElement);
	const read = (name: string) => style.getPropertyValue(`--zerg-${name}`).trim();
	return { lime: read('lime'), pink: read('pink'), violet: read('violet'), ink: read('ink') };
}

/** One critter: three dots for the body, six quick legs. */
function critter(g: CanvasRenderingContext2D, x: number, y: number, angle: number, size: number, time: number, colour: string) {
	g.save();
	g.translate(x, y);
	g.rotate(angle);
	g.scale(size, size);
	g.strokeStyle = g.fillStyle = colour;
	g.lineWidth = 0.7;
	g.beginPath();
	for (let i = -1; i < 2; i++) {
		const w = Math.sin(time * 38 + i * 2) * 1.3;
		g.moveTo(i * 1.7, 0);
		g.lineTo(i * 1.7 + w, 3.3);
		g.moveTo(i * 1.7, 0);
		g.lineTo(i * 1.7 - w, -3.3);
	}
	g.stroke();
	g.beginPath();
	g.arc(2.6, 0, 1.5, 0, 7);
	g.arc(0, 0, 1.9, 0, 7);
	g.arc(-3, 0, 2.4, 0, 7);
	g.fill();
	g.restore();
}

function fit(canvas: HTMLCanvasElement) {
	const ratio = Math.min(devicePixelRatio || 1, 2);
	const width = canvas.clientWidth;
	const height = canvas.clientHeight;
	canvas.width = width * ratio;
	canvas.height = height * ratio;
	const g = canvas.getContext('2d');
	g?.setTransform(ratio, 0, 0, ratio, 0, 0);
	return { g, width, height };
}

/** Critters crossing the strip of a Zerg card; a single still picture when nothing may move. */
export function runners(canvas: HTMLCanvasElement) {
	const pack = Array.from({ length: 38 }, () => ({
		x: Math.random(),
		lane: Math.random(),
		speed: 0.1 + Math.random() * 0.22,
		size: 0.9 + Math.random() * 1.1,
		offset: Math.random() * 9
	}));
	const calm = calmMotion();
	const colour = palette();
	let frame = 0;
	let box = fit(canvas);
	const draw = (ms: number) => {
		const { g, width, height } = box;
		if (!g) return;
		const t = calm ? 0 : ms / 1000;
		g.clearRect(0, 0, width, height);
		for (const r of pack) {
			const x = (((r.x + t * r.speed) % 1.1) - 0.05) * width;
			const y = 9 + r.lane * (height - 18) + Math.sin(t * 5 + r.offset) * 3;
			critter(g, x, y, Math.cos(t * 5 + r.offset) * 0.25, r.size, t + r.offset, r.size > 1.6 ? colour.ink : colour.lime);
		}
		if (!calm) frame = requestAnimationFrame(draw);
	};
	const observer = new ResizeObserver(() => {
		cancelAnimationFrame(frame);
		box = fit(canvas);
		// `fit` empties the canvas, so draw in the same step: a strip must never stand blank.
		draw(performance.now());
	});
	observer.observe(canvas);
	return () => {
		cancelAnimationFrame(frame);
		observer.disconnect();
	};
}

const wait = (ms: number) => new Promise<void>((done) => setTimeout(done, ms));

/**
 * The start of a Zerg: the swarm pours in from all sides onto `target`, the neighbours jolt, "ZERG" slams down. `commit`
 * is called under the slam, so the card changes while it is covered. Lives in the surrounding dialog, which is on top.
 */
export async function launchSwarm(target: HTMLElement, commit: () => unknown) {
	const host = target.closest('dialog') ?? document.body;
	const canvas = document.createElement('canvas');
	canvas.dataset.testid = 'zerg-swarm';
	canvas.setAttribute('aria-hidden', 'true');
	canvas.className = 'zerg-swarm';
	const slam = document.createElement('div');
	slam.setAttribute('aria-hidden', 'true');
	slam.className = 'zerg-slam';
	slam.textContent = 'ZERG';
	host.append(canvas, slam);
	const panel = target.closest('[data-testid="card-detail"]');
	panel?.classList.add('zerg-quake');
	const { g, width, height } = fit(canvas);
	const colour = palette();
	const r = target.getBoundingClientRect();
	const centre = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
	const count = width < 500 ? 190 : 320;
	const bugs = Array.from({ length: count + 60 }, (_, i) => {
		const tx = r.left + Math.random() * r.width;
		const ty = r.top + Math.random() * r.height;
		const size = 1.3 + Math.random() * 2.2;
		const offset = Math.random() * 9;
		const speed = 380 + Math.random() * 420;
		if (i >= count) {
			const a = Math.random() * 7;
			const reach = 150 + Math.random() * width * 0.5;
			return { ...centre, tx: centre.x + Math.cos(a) * reach, ty: centre.y + Math.sin(a) * reach, size, offset, speed: speed + 120, angle: a, colour: i % 2 ? colour.pink : colour.lime };
		}
		const far = 30 + Math.random() * 160;
		const q = Math.random();
		const [x, y] = [[-far, q * height], [width + far, q * height], [q * width, -far], [q * width, height + far]][i % 4];
		return { x, y, tx, ty, size, offset, speed, angle: 0, colour: [colour.lime, colour.lime, colour.pink, colour.violet, colour.ink][i % 5] };
	});
	let start = 0;
	let last = 0;
	const step = (ms: number) => {
		if (!g) return;
		start ||= ms;
		const t = (ms - start) / 1000;
		const dt = Math.min(0.04, (ms - (last || ms)) / 1000);
		last = ms;
		g.clearRect(0, 0, width, height);
		g.globalAlpha = t < 1.35 ? 1 : Math.max(0, 1 - (t - 1.35) / 0.45);
		for (const b of bugs) {
			const dx = b.tx - b.x;
			const dy = b.ty - b.y;
			const d = Math.hypot(dx, dy);
			if (d > 5) {
				b.angle = Math.atan2(dy, dx) + Math.sin(t * 9 + b.offset) * 0.75;
				const v = Math.min(b.speed, d * 7 + 40) * dt;
				b.x += Math.cos(b.angle) * v;
				b.y += Math.sin(b.angle) * v;
			} else b.angle += Math.sin(t * 20 + b.offset) * 0.3;
			critter(g, b.x, b.y, b.angle, b.size, t + b.offset, b.colour);
		}
		if (t < 1.8) requestAnimationFrame(step);
		else canvas.remove();
	};
	requestAnimationFrame(step);
	const neighbours = [...(target.parentElement?.children ?? [])].filter((e): e is HTMLElement => e !== target && e instanceof HTMLElement);
	neighbours.forEach((e, i) => {
		e.style.setProperty('--zerg-k', `${i % 2 ? 26 : -26}px`);
		e.style.setProperty('--zerg-r', `${i % 2 ? 2.4 : -2.4}deg`);
		e.classList.add('zerg-hit');
	});
	try {
		await wait(330);
		slam.style.top = `${Math.max(20, centre.y - 70)}px`;
		slam.classList.add('on');
		await wait(480);
		await commit();
		await wait(800);
	} finally {
		slam.remove();
		panel?.classList.remove('zerg-quake');
		neighbours.forEach((e) => e.classList.remove('zerg-hit'));
		// A frame loop in a hidden tab may never finish.
		setTimeout(() => canvas.remove(), 600);
	}
}
