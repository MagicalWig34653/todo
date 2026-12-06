/** A small real PDF with one line of text per page (pdf.js must be able to draw it). */
export function makePdf(pages: string[][]): Buffer {
	const objs: string[] = ['<</Type/Catalog/Pages 2 0 R>>', '', '<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>'];
	const kids: string[] = [];
	for (const lines of pages) {
		const text = lines.map((l, i) => `BT /F1 ${i === 0 ? 22 : 13} Tf 50 ${780 - i * 30} Td (${l}) Tj ET`).join('\n');
		objs.push(`<</Length ${text.length}>>stream\n${text}\nendstream`);
		objs.push(`<</Type/Page/Parent 2 0 R/MediaBox[0 0 595 842]/Resources<</Font<</F1 3 0 R>>>>/Contents ${objs.length} 0 R>>`);
		kids.push(`${objs.length} 0 R`);
	}
	objs[1] = `<</Type/Pages/Kids[${kids.join(' ')}]/Count ${kids.length}>>`;
	let out = '%PDF-1.4\n';
	const offsets = objs.map((o, i) => {
		const at = out.length;
		out += `${i + 1} 0 obj${o}endobj\n`;
		return at;
	});
	const xref = out.length;
	out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}`;
	out += `trailer<</Size ${objs.length + 1}/Root 1 0 R>>\nstartxref\n${xref}\n%%EOF\n`;
	return Buffer.from(out, 'latin1');
}
