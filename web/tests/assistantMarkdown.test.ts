import { describe, expect, it } from 'vitest';
import { parseInline, parseMarkdown } from '../src/lib/miniMarkdown.js';

// Card E3B9995F: the assistant answers in Markdown. It goes through the one renderer of the app, which never produces
// markup from the text; links are the only attribute it fills, and only with http, https and mailto addresses.
describe('markdown: what the assistant writes', () => {
	const links = (s: string) => parseInline(s).filter((p) => p.kind === 'link');

	it('reads italic, but leaves snake_case, calculations and file patterns alone', () => {
		expect(parseInline('Das ist *wichtig* und _eilig_.')).toEqual([
			{ kind: 'text', text: 'Das ist ' },
			{ kind: 'em', text: 'wichtig' },
			{ kind: 'text', text: ' und ' },
			{ kind: 'em', text: 'eilig' },
			{ kind: 'text', text: '.' }
		]);
		for (const plain of ['die_lange_datei_name', '2 * 3 * 4', 'lösche *.log und *.tmp', 'a_b und c_d'])
			expect(parseInline(plain)).toEqual([{ kind: 'text', text: plain }]);
	});

	it('keeps markup inside bold text', () => {
		expect(parseInline('**`sichtbar()` prüfen**')).toEqual([
			{ kind: 'strong', text: '`sichtbar()` prüfen', children: [{ kind: 'code', text: 'sichtbar()' }, { kind: 'text', text: ' prüfen' }] }
		]);
		expect(parseInline('`**roh**`')).toEqual([{ kind: 'code', text: '**roh**' }]);
	});

	it('turns web and mail addresses into links', () => {
		expect(parseInline('Siehe [die Anleitung](https://example.org/a_b?x=1) hier.')).toEqual([
			{ kind: 'text', text: 'Siehe ' },
			{ kind: 'link', text: 'die Anleitung', href: 'https://example.org/a_b?x=1' },
			{ kind: 'text', text: ' hier.' }
		]);
		expect(links('[Mail](mailto:anna@example.org)')).toHaveLength(1);
		expect(parseInline('Unter https://example.org/x_y_z, dann weiter.')).toEqual([
			{ kind: 'text', text: 'Unter ' },
			{ kind: 'link', text: 'https://example.org/x_y_z', href: 'https://example.org/x_y_z' },
			{ kind: 'text', text: ', dann weiter.' }
		]);
	});

	it('never links script, data or relative addresses', () => {
		for (const bad of [
			'[klick](javascript:alert(1))',
			'[klick](JavaScript:alert)',
			'[klick](data:text/html;base64,PHNjcmlwdD4=)',
			'[klick](vbscript:x)',
			'[klick](file:///etc/passwd)',
			'[klick](//evil.example)',
			'[klick](/v1/admin)'
		]) {
			expect(links(bad), bad).toEqual([]);
			// The person sees what was written instead of a link that hides it.
			expect(parseInline(bad).map((p) => p.text).join(''), bad).toBe(bad);
		}
	});

	it('leaves HTML as text', () => {
		const src = '<img src=x onerror=alert(1)> <script>alert(1)</script>';
		expect(parseMarkdown(src)).toEqual([{ kind: 'paragraph', inline: [{ kind: 'text', text: src }] }]);
	});

	it('reads a table with its head and rows', () => {
		const src = 'Stand:\n\n| Karte | Status |\n|---|:---:|\n| **Zelt** | fertig |\n| a \\| b | offen |\nDanach.';
		const blocks = parseMarkdown(src);
		expect(blocks.map((b) => b.kind)).toEqual(['paragraph', 'table', 'paragraph']);
		expect(blocks[1]).toEqual({
			kind: 'table',
			head: [[{ kind: 'text', text: 'Karte' }], [{ kind: 'text', text: 'Status' }]],
			rows: [
				[[{ kind: 'strong', text: 'Zelt' }], [{ kind: 'text', text: 'fertig' }]],
				[[{ kind: 'text', text: 'a | b' }], [{ kind: 'text', text: 'offen' }]]
			]
		});
	});

	it('takes a line with pipes for text when no separator follows', () => {
		expect(parseMarkdown('cat a | sort\nfertig').map((b) => b.kind)).toEqual(['paragraph']);
		expect(parseMarkdown('a | b\n---').map((b) => b.kind)).toEqual(['paragraph']);
	});

	it('reads headings of every level', () => {
		expect(parseMarkdown('#### Klein')).toEqual([{ kind: 'heading', level: 4, inline: [{ kind: 'text', text: 'Klein' }] }]);
	});

	it('keeps the line breaks of a chat answer, but not those of a wrapped description', () => {
		const src = 'Zwei Karten sind offen:\n• Zelt\n• Girlanden';
		expect(parseMarkdown(src, { breaks: true })).toEqual([{ kind: 'paragraph', inline: [{ kind: 'text', text: src }] }]);
		expect(parseMarkdown(src)).toEqual([{ kind: 'paragraph', inline: [{ kind: 'text', text: 'Zwei Karten sind offen: • Zelt • Girlanden' }] }]);
	});
});
