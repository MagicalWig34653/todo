import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { api } from '../src/lib/api.js';
import { galleryOf } from '../src/lib/cardRef.js';

// Card 2ECC9F8C with 0192C7E4: small pictures come as the server's thumbnail, never as the original.
describe('attachment thumbnails', () => {
	it('asks the server for the small version', () => {
		expect(api.attachmentThumbURL('att-1')).toBe('/v1/attachments/att-1/preview?size=small');
	});

	it.each(['TaskAttachments', 'TaskComments', 'overview/DeletionBundleCard', 'overview/ReviewFiles'])('%s uses it for its small pictures', (name) => {
		expect(readFileSync(`src/lib/components/${name}.svelte`, 'utf8')).toContain('attachmentThumbURL');
	});
});

// The gallery of a card with many pictures: its small strip must not load the originals (card 0192C7E4).
describe('gallery strip', () => {
	it('gets the small version of every picture, builds included', () => {
		const items = galleryOf(
			[{ attachmentID: 'a1', previewURL: '/v1/attachments/a1/preview', filename: 'x.png' }],
			[{ id: 'a2', filename: 'y.png', mediaType: 'image/png' }],
			api.attachmentPreviewURL,
			api.attachmentThumbURL
		);
		expect(items.map((i) => i.thumb)).toEqual([api.attachmentThumbURL('a1'), api.attachmentThumbURL('a2')]);
	});

	it('draws the strip from it', () => {
		expect(readFileSync('src/lib/components/card/ImageGallery.svelte', 'utf8')).toContain('src={image.thumb ?? image.url}');
		expect(readFileSync('src/lib/components/card/CardDetailBody.svelte', 'utf8')).toContain('api.attachmentThumbURL');
	});
});
