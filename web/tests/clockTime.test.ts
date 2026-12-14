import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { clockTime } from '../src/lib/clockTime';

const src = new URL('../src/', import.meta.url);
const read = (path: string) => readFileSync(new URL(path, src), 'utf8');

describe('clockTime', () => {
	const ref = new Date(2026, 11, 4, 12, 0);
	const older = new Date(2026, 11, 3, 14, 16).toISOString();
	it('adds the date only with a reference on another day', () => {
		expect(clockTime(older)).toBe('14:16');
		expect(clockTime(older, ref)).toBe('03.12., 14:16');
		expect(clockTime(new Date(2026, 11, 4, 0, 5).toISOString(), ref)).toBe('00:05');
		expect(clockTime(older, ref, () => 'own')).toBe('own');
	});
	it.each([null, undefined, '', 'kaputt'])('is empty for %s', (at) => {
		expect(clockTime(at, ref)).toBe('');
	});

	it('is defined once', () => {
		const files = readdirSync(src, { recursive: true, encoding: 'utf8' }).filter((f) => /\.(ts|svelte)$/.test(f));
		const defining = files.filter((f) => /\b(function|const|let)\s+clockTime\b/.test(read(f)));
		expect(defining).toEqual(['lib/clockTime.ts']);
	});
	it.each([
		'lib/chat.ts',
		'lib/sideAssistant.ts',
		'lib/seats.ts',
		'lib/oauth.ts',
		'lib/liveView.ts',
		'lib/components/chat/ChatConversation.svelte',
		'lib/components/pipeline/PipelineEntryFacts.svelte',
		'lib/components/pipeline/PipelineOverview.svelte',
		'lib/components/pipeline/PipelineVersions.svelte',
		'lib/components/pipeline/PipelineDeployments.svelte'
	])('%s uses it', (file) => {
		expect(read(file)).toMatch(/import \{[^}]*\bclockTime\b[^}]*\} from '(#lib|\.)\/clockTime\.js'/);
	});
});
