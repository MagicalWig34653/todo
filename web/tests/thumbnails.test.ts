import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { api } from '../src/lib/api.js';

// Card 2ECC9F8C with 0192C7E4: small pictures come as the server's thumbnail, never as the original.
describe('attachment thumbnails', () => {
	it('asks the server for the small version', () => {
		expect(api.attachmentThumbURL('att-1')).toBe('/v1/attachments/att-1/preview?size=small');
	});

	it.each(['TaskAttachments', 'TaskComments', 'overview/DeletionBundleCard', 'overview/ReviewFiles'])('%s uses it for its small pictures', (name) => {
		expect(readFileSync(`src/lib/components/${name}.svelte`, 'utf8')).toContain('attachmentThumbURL');
	});
});
