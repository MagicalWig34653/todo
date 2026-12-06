import { deflateSync } from 'node:zlib';

const crcTable = Array.from({ length: 256 }, (_, n) => {
	let c = n;
	for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
	return c >>> 0;
});
const crc32 = (buf: Buffer) => {
	let c = 0xffffffff;
	for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8);
	return (c ^ 0xffffffff) >>> 0;
};
const chunk = (type: string, data: Buffer) => {
	const head = Buffer.alloc(8);
	head.writeUInt32BE(data.length, 0);
	head.write(type, 4, 'latin1');
	const tail = Buffer.alloc(4);
	tail.writeUInt32BE(crc32(Buffer.concat([head.subarray(4), data])), 0);
	return Buffer.concat([head, data, tail]);
};

/**
 * A tall PNG like a phone screenshot of a long page: `width` x `height` px, grey bands of 100 px with a black bar at the
 * left whose length counts the band, so a screenshot of the viewer shows which part of the image is in view.
 */
export function longPng(width = 600, height = 4000): Buffer {
	const row = Buffer.alloc(1 + width * 3);
	const raw = Buffer.alloc(row.length * height);
	for (let y = 0; y < height; y++) {
		const band = Math.floor(y / 100);
		const shade = band % 2 ? 235 : 250;
		const o = y * row.length;
		raw[o] = 0;
		for (let x = 0; x < width; x++) {
			const bar = x < 20 + (band % 10) * 30 && y % 100 > 40 && y % 100 < 60;
			const v = bar ? 20 : shade;
			raw[o + 1 + x * 3] = v;
			raw[o + 2 + x * 3] = v;
			raw[o + 3 + x * 3] = bar ? 120 : v;
		}
	}
	const ihdr = Buffer.alloc(13);
	ihdr.writeUInt32BE(width, 0);
	ihdr.writeUInt32BE(height, 4);
	ihdr[8] = 8;
	ihdr[9] = 2;
	return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}
