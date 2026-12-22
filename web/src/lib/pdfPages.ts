import { t } from '#lib/i18n/index.js';

/**
 * Renders a PDF into one canvas per page, inside the app (card 4667F414: a named concept PDF must be viewable on the phone,
 * where browsers either download PDFs or show only the first page of an embedded one). pdf.js loads on first use only.
 */
export async function renderPdf(url: string, into: HTMLElement, width: number, signal: AbortSignal): Promise<number> {
	const [pdfjs, worker] = await Promise.all([import('pdfjs-dist'), import('pdfjs-dist/build/pdf.worker.min.mjs?url')]);
	pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
	const res = await fetch(url, { credentials: 'same-origin', signal });
	if (!res.ok) throw new Error(`pdf ${res.status}`);
	const doc = await pdfjs.getDocument({ data: new Uint8Array(await res.arrayBuffer()), isEvalSupported: false }).promise;
	try {
		const ratio = Math.min(window.devicePixelRatio || 1, 2);
		for (let n = 1; n <= doc.numPages && !signal.aborted; n++) {
			const page = await doc.getPage(n);
			const base = page.getViewport({ scale: 1 });
			const viewport = page.getViewport({ scale: (width / base.width) * ratio });
			const canvas = document.createElement('canvas');
			canvas.width = Math.floor(viewport.width);
			canvas.height = Math.floor(viewport.height);
			canvas.className = 'w-full rounded-md bg-white shadow-sm';
			canvas.dataset.testid = 'pdf-page';
			canvas.setAttribute('role', 'img');
			canvas.setAttribute('aria-label', t('files.viewer.page', { n, count: doc.numPages }));
			// Visible page number under each page (Abnahme Runde 3 B5); on the phone the page can be zoomed with two fingers.
			const figure = document.createElement('figure');
			figure.className = 'flex flex-col gap-1';
			const caption = document.createElement('figcaption');
			caption.className = 'text-muted-foreground text-center text-xs';
			caption.setAttribute('aria-hidden', 'true');
			caption.dataset.testid = 'pdf-page-label';
			caption.textContent = t('files.viewer.page', { n, count: doc.numPages });
			figure.append(canvas, caption);
			into.appendChild(figure);
			await page.render({ canvasContext: canvas.getContext('2d')!, viewport }).promise;
		}
		return doc.numPages;
	} finally {
		void doc.destroy();
	}
}

/** Number of pages of a PDF (card BE8064D1: the variant tile says "2 Seiten"). Loads pdf.js like `renderPdf`, draws nothing. */
export async function pdfPageCount(url: string): Promise<number> {
	const [pdfjs, worker] = await Promise.all([import('pdfjs-dist'), import('pdfjs-dist/build/pdf.worker.min.mjs?url')]);
	pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
	const res = await fetch(url, { credentials: 'same-origin' });
	if (!res.ok) throw new Error(`pdf ${res.status}`);
	const doc = await pdfjs.getDocument({ data: new Uint8Array(await res.arrayBuffer()), isEvalSupported: false }).promise;
	try {
		return doc.numPages;
	} finally {
		void doc.destroy();
	}
}
