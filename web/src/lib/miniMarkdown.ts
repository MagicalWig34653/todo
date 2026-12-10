/** Tiny, safe Markdown subset (no HTML is ever produced; the view renders blocks as text). */
export type MdInline =
	| { kind: 'text' | 'code'; text: string }
	/** `children` only when the text carries markup itself. */
	| { kind: 'strong' | 'em'; text: string; children?: MdInline[] }
	| { kind: 'link'; text: string; href: string; children?: MdInline[] };
export type MdBlock =
	| { kind: 'heading'; level: 1 | 2 | 3 | 4 | 5 | 6; inline: MdInline[] }
	| { kind: 'paragraph'; inline: MdInline[] }
	| { kind: 'list'; items: MdInline[][]; ordered?: true; start?: number }
	| { kind: 'table'; head: MdInline[][]; rows: MdInline[][][] }
	| { kind: 'code'; text: string };

// In this order: code, [label](address), **bold**, *italic*, _italic_, a bare web address. Italic needs a word boundary
// outside and no blank inside, so snake_case, "2 * 3" and "*.log" stay text.
const INLINE =
	/`([^`]+)`|\[([^[\]\n]+)\]\(((?:[^\s()]|\([^\s()]*\))*)\)|\*\*((?:`[^`]*`|[^*`]|\*(?!\*))+?)\*\*|(?<![\p{L}\p{N}*])\*(?![\s*.])([^*\n]*?[^\s*])\*(?![\p{L}\p{N}*])|(?<![\p{L}\p{N}_])_(?![\s_])([^_\n]*?[^\s_])_(?![\p{L}\p{N}_])|(https?:\/\/[^\s<>()[\]"'`]*[^\s<>()[\]"'`.,;:!?*_“”„])/gu;

/** The only addresses that become a link; anything else (javascript:, data:, relative) stays as written. */
function safeHref(href: string): boolean {
	try {
		return ['http:', 'https:', 'mailto:'].includes(new URL(href).protocol);
	} catch {
		return false;
	}
}

function nested(inner: string): { text: string; children?: MdInline[] } {
	const children = parseInline(inner);
	return children.some((c) => c.kind !== 'text') ? { text: inner, children } : { text: inner };
}

export function parseInline(s: string): MdInline[] {
	const out: MdInline[] = [];
	let last = 0;
	const plain = (to: number) => {
		if (to > last) out.push({ kind: 'text', text: s.slice(last, to) });
	};
	for (const m of s.matchAll(INLINE)) {
		const [whole, code, label, href, strong, star, underscore, url] = m;
		// A link we do not follow stays part of the surrounding text.
		if (label !== undefined && !safeHref(href!)) continue;
		plain(m.index);
		if (code !== undefined) out.push({ kind: 'code', text: code });
		else if (label !== undefined) out.push({ kind: 'link', href: href!, ...nested(label) });
		else if (strong !== undefined) out.push({ kind: 'strong', ...nested(strong) });
		else if (url !== undefined) out.push({ kind: 'link', text: url, href: url });
		else out.push({ kind: 'em', ...nested((star ?? underscore)!) });
		last = m.index + whole.length;
	}
	plain(s.length);
	return out;
}

const TABLE_RULE = /^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/;
const cells = (line: string) =>
	line
		.trim()
		.replace(/^\||(?<!\\)\|$/g, '')
		.split(/(?<!\\)\|/)
		.map((c) => parseInline(c.trim().replaceAll('\\|', '|')));

/**
 * `ordered`: also read numbered lists (plans); without it numbered lines stay paragraph text.
 * `breaks`: a line break inside a paragraph stays one (chat answers); without it wrapped lines are joined.
 */
export function parseMarkdown(src: string, { ordered = false, breaks = false }: { ordered?: boolean; breaks?: boolean } = {}): MdBlock[] {
	const blocks: MdBlock[] = [];
	const lines = src.replace(/\r\n/g, '\n').split('\n');
	let para: string[] = [];
	let list: Extract<MdBlock, { kind: 'list' }> | null = null;
	const flush = () => {
		if (para.length) blocks.push({ kind: 'paragraph', inline: parseInline(para.join(breaks ? '\n' : ' ')) });
		if (list) blocks.push(list);
		para = [];
		list = null;
	};
	for (let i = 0; i < lines.length; i++) {
		const line = lines[i]!;
		if (line.trimStart().startsWith('```')) {
			flush();
			const code: string[] = [];
			for (i++; i < lines.length && !lines[i]!.trimStart().startsWith('```'); i++) code.push(lines[i]!);
			blocks.push({ kind: 'code', text: code.join('\n') });
			continue;
		}
		const next = lines[i + 1] ?? '';
		if (line.includes('|') && next.includes('|') && TABLE_RULE.test(next)) {
			flush();
			const head = cells(line);
			const rows: MdInline[][][] = [];
			for (i += 2; i < lines.length && lines[i]!.includes('|'); i++) {
				const row = cells(lines[i]!);
				rows.push(head.map((_, c) => row[c] ?? []));
			}
			i--;
			blocks.push({ kind: 'table', head, rows });
			continue;
		}
		const h = /^(#{1,6})\s+(.*)$/.exec(line);
		if (h) {
			flush();
			blocks.push({ kind: 'heading', level: h[1]!.length as 1 | 2 | 3 | 4 | 5 | 6, inline: parseInline(h[2]!) });
			continue;
		}
		const li = /^\s*[-*]\s+(.*)$/.exec(line);
		const num = ordered && !li ? /^\s*(\d{1,9})[.)]\s+(.*)$/.exec(line) : null;
		if (li || num) {
			if (para.length || (list && !!list.ordered !== !!num)) flush();
			list ??= num ? { kind: 'list', ordered: true, start: Number(num[1]), items: [] } : { kind: 'list', items: [] };
			list.items.push(parseInline(num ? num[2]! : li![1]!));
			continue;
		}
		if (line.trim() === '') {
			flush();
			continue;
		}
		if (list) flush();
		para.push(line.trim());
	}
	flush();
	return blocks;
}
