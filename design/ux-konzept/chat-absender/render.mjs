// Renders png/<board>.png and wer-antwortet-r1.pdf from mockups.html and reports contrast and clipping problems.
// Run from a web/ folder with installed dependencies (uses its Playwright): node ../design/ux-konzept/chat-absender/render.mjs
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const { chromium } = createRequire(join(process.cwd(), 'x.js'))('@playwright/test');
const dir = fileURLToPath(new URL('.', import.meta.url));
const url = String(pathToFileURL(join(dir, 'mockups.html')));
mkdirSync(join(dir, 'png'), { recursive: true });
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 2000, height: 1200 }, deviceScaleFactor: 1.5 });
let problems = 0;
page.on('pageerror', (e) => { problems++; console.log('error', e.message); });
await page.goto(url);
const ids = await page.evaluate(() => window.BOARD_IDS);
for (const id of ids) {
	await page.goto(`${url}?board=${id}`);
	await page.locator('.board').screenshot({ path: join(dir, 'png', `${id}.png`) });
	const found = await page.evaluate(() => {
		const out = [];
		const rgb = (s) => s.match(/[\d.]+/g).map(Number);
		const lum = ([r, g, b]) => [r, g, b].map((c) => ((c /= 255) <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)).reduce((a, c, i) => a + c * [0.2126, 0.7152, 0.0722][i], 0);
		const bgOf = (e) => { for (; e; e = e.parentElement) { const c = rgb(getComputedStyle(e).backgroundColor); if (c.length < 4 || c[3] > 0) return c; } return [255, 255, 255]; };
		for (const e of document.querySelectorAll('.board *')) {
			const own = [...e.childNodes].filter((n) => n.nodeType === 3 && n.textContent.trim()).map((n) => n.textContent.trim()).join(' ');
			if (!own || e.closest('.status, .lights') || !e.getClientRects().length) continue;
			const r = e.getBoundingClientRect();
			const a = lum(rgb(getComputedStyle(e).color)), b = lum(bgOf(e)), ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
			// the small initials and the disabled send arrow are decoration next to a written name
			if (ratio < 4.5 && !e.closest('.ic, .send')) out.push(`contrast ${ratio.toFixed(2)} "${own}"`);
			const ui = e.closest('.ui');
			if (ui) {
				const u = ui.getBoundingClientRect();
				if (r.right > u.right + 1 || r.bottom > u.bottom + 1 || r.top < u.top - 1) out.push(`offscreen "${own}" ${Math.round(r.right - u.right)}/${Math.round(r.bottom - u.bottom)}`);
			}
		}
		for (const m of document.querySelectorAll('.msgs')) if (m.scrollHeight > m.clientHeight + 1) out.push(`messages overflow by ${m.scrollHeight - m.clientHeight}px`);
		return out;
	});
	if (found.length) { problems += found.length; console.log(`${id}:\n  ${found.slice(0, 10).join('\n  ')}`); }
}
// PDF for Lino: first page with recommendation and questions (fragen.html), then one board per page.
const imgs = ids.map((id) => `<div class="p"><img src="data:image/png;base64,${readFileSync(join(dir, 'png', `${id}.png`)).toString('base64')}"></div>`).join('');
const front = readFileSync(join(dir, 'fragen.html'), 'utf8');
const tmp = join(dir, 'png', '_pdf.html');
writeFileSync(tmp, front.replace('<!--boards-->', imgs));
const doc = await browser.newPage();
await doc.goto(String(pathToFileURL(tmp)));
await doc.pdf({ path: join(dir, 'wer-antwortet-r1.pdf'), format: 'A4', landscape: true, printBackground: true, preferCSSPageSize: true });
const { rmSync } = await import('node:fs');
rmSync(tmp);
await browser.close();
console.log(`problems: ${problems}`);
process.exitCode = problems ? 1 : 0;
