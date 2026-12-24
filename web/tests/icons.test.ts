import { existsSync, readFileSync } from 'node:fs';
import { inflateSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';

const file = (name: string) => readFileSync(new URL(`../static/${name}`, import.meta.url));
const apple = (name: string) => readFileSync(new URL(`../../design/icon/apple/${name}`, import.meta.url));

type Rgba = [number, number, number, number];
const rgb = (hex: string): Rgba => [...[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)), 255] as Rgba;

// Card AB57FEDE: B2 (dot grid, two rows under the check) is the logo, B (one row) replaces it at small sizes.
const SMALL_MAX = 64; // pixels
// Card 37259666: the tip is the app accent. PNGs carry a Display P3 profile, so their raw values are P3 values;
// the orange is color(display-p3 0.979 0.401 0.006), the neutrals are the same numbers in both spaces.
const COLOURS = {
	light: { background: rgb('#E9EAED'), dot: rgb('#1A1A1C'), faint: rgb('#B9BBC0'), accent: rgb('#FA6602') },
	dark: { background: rgb('#121214'), dot: rgb('#F5F4F0'), faint: rgb('#3A3A3D'), accent: rgb('#FA6602') },
	tinted: { background: rgb('#000000'), dot: rgb('#FFFFFF'), faint: rgb('#3A3A3A'), accent: rgb('#A0A0A0') }
};
// Upper lit row of each grid column; B2 also lights the row below.
const LARGE = { box: 100, start: 17.6, pitch: 7.2, rows: [5, 6, 7, 8, 7, 6, 5, 4, 3, 2], accentFrom: 7 };
const SMALL = { box: 16, start: 2, pitch: 3, rows: [2, 3, 2, 1, 0], accentFrom: 3 };

/** Decodes the 8 bit RGB/RGBA, non interlaced PNGs this project ships. */
function png(buf: Buffer) {
	expect(buf.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a');
	const w = buf.readUInt32BE(16);
	const h = buf.readUInt32BE(20);
	const colorType = buf[25];
	const chunks: string[] = [];
	const data: Buffer[] = [];
	for (let at = 8; at < buf.length; at += buf.readUInt32BE(at) + 12) {
		const type = buf.toString('ascii', at + 4, at + 8);
		chunks.push(type);
		if (type === 'IDAT') data.push(buf.subarray(at + 8, at + 8 + buf.readUInt32BE(at)));
	}
	const opaque = colorType === 2 && !chunks.includes('tRNS');
	const pixels = () => {
		expect([buf[24], buf[28]]).toEqual([8, 0]);
		const bpp = colorType === 6 ? 4 : 3;
		expect([2, 6]).toContain(colorType);
		const raw = inflateSync(Buffer.concat(data));
		const stride = w * bpp;
		const out = Buffer.alloc(stride * h);
		for (let y = 0; y < h; y++) {
			const filter = raw[y * (stride + 1)];
			for (let x = 0; x < stride; x++) {
				const a = x >= bpp ? out[y * stride + x - bpp] : 0;
				const b = y ? out[(y - 1) * stride + x] : 0;
				const c = y && x >= bpp ? out[(y - 1) * stride + x - bpp] : 0;
				const p = a + b - c;
				const paeth = Math.abs(p - a) <= Math.abs(p - b) && Math.abs(p - a) <= Math.abs(p - c) ? a : Math.abs(p - b) <= Math.abs(p - c) ? b : c;
				out[y * stride + x] = (raw[y * (stride + 1) + 1 + x] + [0, a, b, (a + b) >> 1, paeth][filter]) & 255;
			}
		}
		return (x: number, y: number): Rgba => {
			const i = y * stride + x * bpp;
			return [out[i], out[i + 1], out[i + 2], bpp === 4 ? out[i + 3] : 255];
		};
	};
	return { w, h, opaque, pixels };
}

/** Red primary (XYZ) of the embedded ICC profile; Display P3 and sRGB differ clearly here. */
function redPrimary(buf: Buffer) {
	for (let at = 8; at < buf.length; at += buf.readUInt32BE(at) + 12) {
		if (buf.toString('ascii', at + 4, at + 8) !== 'iCCP') continue;
		const chunk = buf.subarray(at + 8, at + 8 + buf.readUInt32BE(at));
		const icc = inflateSync(chunk.subarray(chunk.indexOf(0) + 2));
		for (let tag = 132; tag < 132 + icc.readUInt32BE(128) * 12; tag += 12)
			if (icc.toString('ascii', tag, tag + 4) === 'rXYZ') return [0, 4, 8].map((i) => icc.readInt32BE(icc.readUInt32BE(tag + 4) + 8 + i) / 65536);
	}
	return [];
}

function expectDisplayP3(buf: Buffer, label: string) {
	const red = redPrimary(buf);
	expect(red, label).toHaveLength(3);
	for (const [i, value] of [0.5151, 0.2412, -0.0011].entries()) expect(Math.abs(red[i] - value), `${label}: ${red}`).toBeLessThan(0.002);
}

const distance = (a: Rgba, b: Rgba) => Math.max(...a.map((v, i) => Math.abs(v - b[i])));

function icoEntries() {
	const ico = file('favicon.ico');
	expect(ico.readUInt16LE(2)).toBe(1);
	return Array.from({ length: ico.readUInt16LE(4) }, (_, i) => {
		const at = 6 + i * 16;
		const offset = ico.readUInt32LE(at + 12);
		return { size: ico[at], buf: ico.subarray(offset, offset + ico.readUInt32LE(at + 8)) };
	});
}

/** Samples every grid cell of a shipped raster: the check must be B below SMALL_MAX and B2 above it. */
function expectMark(buf: Buffer, label: string, size: number, scale = 1, theme: keyof typeof COLOURS = 'light') {
	const image = png(buf);
	expect(image, label).toMatchObject({ w: size, h: size });
	const at = image.pixels();
	const small = size <= SMALL_MAX;
	const grid = small ? SMALL : LARGE;
	const colours = COLOURS[theme];
	const px = (unit: number) => Math.floor((unit / grid.box) * size * scale + (size * (1 - scale)) / 2);
	expectDisplayP3(buf, label);
	// The tile above the first dot row, and on large drawings the first faint dot.
	expect(distance(at(px(grid.box / 2), px(grid.box * 0.04)), colours.background), `${label} tile`).toBeLessThanOrEqual(2);
	if (size >= 180) expect(distance(at(px(grid.start), px(grid.start)), colours.faint), `${label} faint dot`).toBeLessThanOrEqual(3);
	for (let column = 0; column < grid.rows.length; column++)
		for (let row = 0; row < grid.rows.length; row++) {
			const lit = row === grid.rows[column] || (!small && row === grid.rows[column] + 1);
			const pixel = at(px(grid.start + column * grid.pitch), px(grid.start + row * grid.pitch));
			const expected = column >= grid.accentFrom ? colours.accent : colours.dot;
			const where = `${label} column ${column} row ${row}: ${pixel}`;
			if (lit) expect(distance(pixel, expected), where).toBeLessThan(size >= 180 ? 4 : 50);
			else expect(Math.min(distance(pixel, colours.dot), distance(pixel, colours.accent)), where).toBeGreaterThan(50);
		}
}

describe('PWA icons', () => {
	const manifest = JSON.parse(file('manifest.webmanifest').toString());

	it('declares identity and de language', () => {
		expect(manifest).toMatchObject({ id: '/', name: 'Todolino', lang: 'de', scope: '/', start_url: '/' });
	});

	it('lists any and maskable icons whose files exist with the declared size', () => {
		const purposes = new Set(manifest.icons.map((i: { purpose: string }) => i.purpose));
		expect(purposes).toEqual(new Set(['any', 'maskable']));
		for (const icon of manifest.icons as { src: string; sizes: string; type: string }[]) {
			// Chrome treats icon URLs as immutable: installed apps only notice new artwork under a new URL.
			expect(icon.src).toMatch(/^\/[\w-]+\.png\?v=4$/);
			const buf = file(icon.src.slice(1).split('?')[0]);
			expect(icon.type).toBe('image/png');
			const [w, h] = icon.sizes.split('x').map(Number);
			expect(png(buf), icon.src).toMatchObject({ w, h });
		}
	});

	it('shows B2 on the large app icons, opaque', () => {
		for (const [name, size, scale] of [['apple-touch-icon.png', 180, 1], ['icon-192.png', 192, 1], ['icon-512.png', 512, 1], ['maskable-512.png', 512, 0.8]] as const) {
			expect(png(file(name)).opaque, name).toBe(true);
			expectMark(file(name), name, size, scale);
		}
	});

	it('shows the single row B in favicon.ico 16/32/48', () => {
		const entries = icoEntries();
		expect(entries.map((e) => e.size)).toEqual([16, 32, 48]);
		for (const { size, buf } of entries) expectMark(buf, `favicon.ico ${size}`, size);
	});

	it('draws favicon.svg as B and logo.svg as B2, both following the colour scheme', () => {
		for (const [name, lit] of [['favicon.svg', [3, 2]], ['logo.svg', [14, 6]]] as const) {
			const svg = file(name).toString();
			expect([svg.match(/<circle class="dot"/g)?.length, svg.match(/<circle class="accent"/g)?.length], name).toEqual(lit);
			const [light, rest] = svg.split('@media (prefers-color-scheme:dark)');
			const [dark, wide] = rest.split('@media (color-gamut:p3)');
			for (const colour of ['#E9EAED', '#1A1A1C', '#B9BBC0', '#ff6a1a']) expect(light, name).toContain(colour);
			for (const colour of ['#121214', '#F5F4F0', '#ff6a1a']) expect(dark, name).toContain(colour);
			expect(wide, name).toContain('.accent{fill:color(display-p3 0.979 0.401 0.006)}');
			expect(svg, name).not.toMatch(/C2410C|FF6B35|ECEAE5|BDBAB3/i);
		}
	});

	it('links exactly these icons in app.html and nowhere else', () => {
		const html = readFileSync(new URL('../src/app.html', import.meta.url), 'utf8');
		for (const needle of ['favicon.svg?v=4', 'favicon.ico?v=4', 'sizes="16x16 32x32 48x48"', 'apple-touch-icon.png?v=4', 'prefers-color-scheme: light', 'prefers-color-scheme: dark']) {
			expect(html).toContain(needle);
		}
		// The layout used to add the Svelte logo as a further tab icon.
		expect(readFileSync(new URL('../src/routes/+layout.svelte', import.meta.url), 'utf8')).not.toContain('rel="icon"');
		expect(existsSync(new URL('../src/lib/assets/favicon.svg', import.meta.url))).toBe(false);
	});
});

describe('logo in the PWA', () => {
	const source = (path: string) => readFileSync(new URL(`../src/lib/components/${path}`, import.meta.url), 'utf8');

	it('shows the double-row B2 on the sign-in shell, and in the sidebar', () => {
		expect(source('app/AuthShell.svelte')).toContain('src="/logo.svg?v=4"');
		expect(source('Sidebar.svelte')).toContain('src="/logo.svg?v=4"');
		expect(source('Sidebar.svelte')).not.toContain('favicon.svg');
	});

	// The logo draws its own rounded tile; a second rounding on the image cuts off the tip of the check.
	it('does not round the logo images a second time', () => {
		for (const file of ['app/AuthShell.svelte', 'Sidebar.svelte'])
			for (const tag of source(file).match(/<img [^>]*\.svg\?v=4[^>]*>/g) ?? []) expect(tag, file).not.toMatch(/rounded|clip-path/);
	});
});

describe('Apple app icon design/icon/apple', () => {
	type Entry = { filename: string; size: string; scale?: string; idiom: string; platform?: string; appearances?: { value: 'dark' | 'tinted' }[] };
	const entries = (): Entry[] => JSON.parse(apple('AppIcon.appiconset/Contents.json').toString()).images;
	const pixels = (e: Entry) => Number(e.size.split('x')[0]) * Number((e.scale ?? '1x').replace('x', ''));

	it('covers iOS (light, dark, tinted), macOS and watchOS from 40/16/44 px to 1024', () => {
		const sizes = (platform: string) => new Set(entries().filter((e) => (e.platform ?? e.idiom) === platform).map(pixels));
		for (const [platform, needed] of [['ios', [40, 58, 60, 80, 87, 120, 180, 1024]], ['mac', [16, 32, 64, 128, 256, 512, 1024]], ['watchos', [48, 55, 58, 80, 88, 1024]]] as const)
			for (const size of needed) expect(sizes(platform), `${platform} ${size}`).toContain(size);
		expect(new Set(entries().filter((e) => e.platform === 'ios').map((e) => e.appearances?.[0].value))).toEqual(new Set([undefined, 'dark', 'tinted']));
	});

	it('draws B up to 64 px and B2 above, in every entry', () => {
		for (const e of entries()) {
			const size = pixels(e);
			const small = size <= SMALL_MAX;
			const scale = e.idiom === 'mac' ? (small ? 1 : 0.805) : e.platform === 'watchos' ? (small ? 0.88 : 0.95) : 1;
			expectMark(apple(`AppIcon.appiconset/${e.filename}`), e.filename, size, scale, e.appearances?.[0].value);
		}
	});

	// SVG import knows no display-p3 colours, so the sign-in logo ships as P3 PNGs (shown at up to 144 pt).
	it('ships the in-app logo as B2 in light and dark, 1x to 3x', () => {
		type Image = { filename: string; scale: string; appearances?: { value: 'dark' }[] };
		const images = JSON.parse(apple('Logo.imageset/Contents.json').toString()).images as Image[];
		expect(images.map((i) => `${i.appearances?.[0].value ?? 'light'} ${i.scale}`)).toEqual(['light 1x', 'light 2x', 'light 3x', 'dark 1x', 'dark 2x', 'dark 3x']);
		for (const image of images) {
			const size = 144 * Number(image.scale.replace('x', ''));
			const buf = apple(`Logo.imageset/${image.filename}`);
			expect(png(buf).pixels()(0, 0)[3], image.filename).toBe(0);
			expectMark(buf, image.filename, size, 1, image.appearances?.[0].value);
		}
	});
});
