// Writes the PWA icons (web/static) and the Apple icon assets (design/icon/apple) from design/icon/logo.mjs.
// Usage (repo root): SHARP_MODULE=/opt/homebrew/lib/node_modules/sharp node web/scripts/build-icons.mjs
// Outputs are committed; sharp is deliberately not a project dependency. When the artwork changes, raise the `?v=` number in
// web/static/manifest.webmanifest and web/src/app.html: installed apps treat icon URLs as immutable.
import { createRequire } from 'node:module';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { LARGE_MARK, SMALL_MARK, SMALL_MAX, iconSvg, logoSvg } from '../../design/icon/logo.mjs';

const require = createRequire(import.meta.url);
const sharp = require(process.env.SHARP_MODULE || 'sharp');
const here = path.dirname(fileURLToPath(import.meta.url));
const web = path.join(here, '../static');
const apple = path.join(here, '../../design/icon/apple');

function raster(size, options = {}) {
	const image = sharp(Buffer.from(iconSvg(size, options)));
	return (options.rounded ? image.ensureAlpha() : image.removeAlpha()).png({ compressionLevel: 9 }).toBuffer();
}

/** ICO container with PNG-compressed entries. */
function ico(entries) {
	const head = Buffer.alloc(6);
	head.writeUInt16LE(1, 2);
	head.writeUInt16LE(entries.length, 4);
	let offset = 6 + 16 * entries.length;
	const dirs = entries.map(({ size, png }) => {
		const d = Buffer.alloc(16);
		d[0] = size;
		d[1] = size;
		d.writeUInt16LE(1, 4);
		d.writeUInt16LE(32, 6);
		d.writeUInt32LE(png.length, 8);
		d.writeUInt32LE(offset, 12);
		offset += png.length;
		return d;
	});
	return Buffer.concat([head, ...dirs, ...entries.map((e) => e.png)]);
}

const files = {
	'icon-192.png': await raster(192),
	'icon-512.png': await raster(512),
	// Maskable: the whole grid stays within r = 40 % of the side.
	'maskable-512.png': await raster(512, { scale: 0.8 }),
	'apple-touch-icon.png': await raster(180),
	'favicon.svg': logoSvg(SMALL_MARK, 16),
	'logo.svg': logoSvg(LARGE_MARK, 100),
	// The ICO wants RGBA entries.
	'favicon.ico': ico(await Promise.all([16, 32, 48].map(async (size) => ({ size, png: await sharp(Buffer.from(iconSvg(size, { rounded: true }))).ensureAlpha().png().toBuffer() }))))
};
for (const [name, data] of Object.entries(files)) await writeFile(path.join(web, name), data);

// Xcode "all sizes" app icon: every size has its own drawing, so small ones can use B (Icon Composer cannot).
const IOS = [20, 29, 38, 40, 60, 64].flatMap((pt) => [[pt, 2], [pt, 3]]).concat([[68, 2], [76, 2], [83.5, 2], [1024, 1]]);
const MAC = [16, 32, 128, 256, 512].flatMap((pt) => [[pt, 1], [pt, 2]]);
const WATCH = [22, 24, 27.5, 29, 30, 32, 33, 40, 43.5, 44, 46, 50, 51, 54, 86, 98, 108, 117, 129].map((pt) => [pt, 2]).concat([[1024, 1]]);

const iconset = path.join(apple, 'AppIcon.appiconset');
const logoset = path.join(apple, 'Logo.imageset');
await rm(apple, { recursive: true, force: true });
await mkdir(iconset, { recursive: true });
await mkdir(logoset, { recursive: true });

const images = [];
async function add(entry, [pt, scale], filename, options) {
	await writeFile(path.join(iconset, filename), await raster(pt * scale, options));
	// actool wants the store size without a scale, else it reports it missing and drops the fallback PNGs.
	images.push({ ...entry, filename, ...(pt === 1024 ? {} : { scale: `${scale}x` }), size: `${pt}x${pt}` });
}
for (const theme of ['light', 'dark', 'tinted']) {
	for (const [pt, scale] of IOS) {
		const appearance = theme === 'light' ? {} : { appearances: [{ appearance: 'luminosity', value: theme }] };
		await add({ idiom: 'universal', platform: 'ios', ...appearance }, [pt, scale], `ios-${theme}-${pt}@${scale}x.png`, { theme });
	}
}
for (const [pt, scale] of MAC) {
	// macOS draws no mask of its own: rounded tile on the 824/1024 grid, full size where every pixel counts.
	const rounded = { rounded: true, scale: pt * scale <= SMALL_MAX ? 1 : 0.805 };
	await add({ idiom: 'mac' }, [pt, scale], `mac-${pt}@${scale}x.png`, rounded);
}
for (const [pt, scale] of WATCH) {
	// Circle mask: keep the grid corners inside it.
	await add({ idiom: 'universal', platform: 'watchos' }, [pt, scale], `watch-${pt}@${scale}x.png`, { scale: pt * scale <= SMALL_MAX ? 0.88 : 0.95 });
}

const json = (value) => `${JSON.stringify(value, null, 2)}\n`;
const info = { author: 'xcode', version: 1 };
await writeFile(path.join(iconset, 'Contents.json'), json({ images, info }));
for (const theme of ['light', 'dark']) await writeFile(path.join(logoset, `logo-${theme}.svg`), logoSvgFlat(theme));
await writeFile(path.join(logoset, 'Contents.json'), json({
	images: [
		{ filename: 'logo-light.svg', idiom: 'universal' },
		{ filename: 'logo-dark.svg', idiom: 'universal', appearances: [{ appearance: 'luminosity', value: 'dark' }] }
	],
	info,
	properties: { 'preserves-vector-representation': true }
}));

/** Xcode's SVG importer ignores stylesheets: inline the class colours as attributes. */
function logoSvgFlat(theme) {
	const svg = logoSvg(LARGE_MARK, 100, theme);
	const fills = Object.fromEntries([...svg.matchAll(/\.(\w+)\{fill:(#\w+)\}/g)].map((m) => [m[1], m[2]]));
	return svg.replace(/<style>.*<\/style>/, '').replace(/class="(\w+)"/g, (_, name) => `fill="${fills[name]}"`);
}
console.log(`web/static: ${Object.keys(files).length} files; AppIcon.appiconset: ${images.length} images`);
