/**
 * Geometry of the profile picture crop (card B03E21B4). The frame is a square of side 1; the picture covers it at zoom 1.
 * `x`/`y` move the picture, in frame sides.
 */
export interface Crop {
	zoom: number;
	x: number;
	y: number;
}

export interface PictureSize {
	width: number;
	height: number;
}

export const MAX_ZOOM = 3;
export const OUTPUT_SIZE = 512;

/** Keeps the frame filled: the picture can be moved only as far as it sticks out. */
export function clampCrop(crop: Crop, picture: PictureSize): Crop {
	const short = Math.min(picture.width, picture.height) || 1;
	const zoom = Math.max(1, Math.min(MAX_ZOOM, crop.zoom));
	const limit = (side: number) => ((side / short) * zoom - 1) / 2;
	const within = (value: number, max: number) => Math.max(-max, Math.min(max, value));
	return { zoom, x: within(crop.x, limit(picture.width)), y: within(crop.y, limit(picture.height)) };
}

/** The square of the original that the frame shows. */
export function sourceSquare(crop: Crop, picture: PictureSize): { left: number; top: number; side: number } {
	const short = Math.min(picture.width, picture.height);
	const { zoom, x, y } = clampCrop(crop, picture);
	const side = short / zoom;
	return { left: picture.width / 2 - (x * short) / zoom - side / 2, top: picture.height / 2 - (y * short) / zoom - side / 2, side };
}

/** Draws the chosen square into a small JPEG and returns it as base64 (what `PUT /v1/me/avatar` takes). */
export function renderCrop(image: HTMLImageElement, crop: Crop): string {
	const canvas = document.createElement('canvas');
	canvas.width = canvas.height = OUTPUT_SIZE;
	const context = canvas.getContext('2d');
	if (!context) throw new Error('canvas');
	const { left, top, side } = sourceSquare(crop, { width: image.naturalWidth, height: image.naturalHeight });
	// Transparent parts become white, as the server would do.
	context.fillStyle = 'white';
	context.fillRect(0, 0, OUTPUT_SIZE, OUTPUT_SIZE);
	context.imageSmoothingQuality = 'high';
	context.drawImage(image, left, top, side, side, 0, 0, OUTPUT_SIZE, OUTPUT_SIZE);
	return canvas.toDataURL('image/jpeg', 0.9).split(',')[1];
}
