import { describe, expect, it } from 'vitest';
import { viaLabel } from '../src/lib/via.js';

describe('viaLabel', () => {
	it('labels only agent writes, with the connection name when known', () => {
		expect(viaLabel('mcp', 'Claude Code', 'created')).toBe('Von einem Agenten angelegt (Claude Code)');
		expect(viaLabel('mcp', 'Claude Code', 'event')).toBe('Über einen Agenten (Claude Code)');
		expect(viaLabel('mcp', ' ', 'created')).toBe('Von einem Agenten angelegt');
		expect(viaLabel('mcp', null, 'event')).toBe('Über einen Agenten');
	});
	it('shows nothing for the person and for older data', () => {
		for (const via of ['app', 'web', null, undefined] as const) expect(viaLabel(via, 'x', 'created')).toBeNull();
	});
});
