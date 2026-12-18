// Draws a PDF once, off screen, for every destination: the page and the next one.
// A hidden window gets no animation frames, which PDF.js waits for.
window.requestAnimationFrame = callback => setTimeout(() => callback(performance.now()), 0);
const pdfjs = await import('../../node_modules/pdfjs-dist/build/pdf.mjs');
pdfjs.GlobalWorkerOptions.workerSrc = new URL('../../node_modules/pdfjs-dist/build/pdf.worker.mjs', location.href).href;
let doc, page = 1, busy = false, again = false;
async function picture(number, width, height) {
  const source = await doc.getPage(number), raw = source.getViewport({ scale: 1 });
  const viewport = source.getViewport({ scale: Math.min(width / raw.width, height / raw.height) });
  const canvas = document.createElement('canvas'); canvas.width = Math.round(viewport.width); canvas.height = Math.round(viewport.height);
  await source.render({ canvasContext: canvas.getContext('2d', { alpha: false }), viewport }).promise;
  return new Uint8Array(await (await new Promise(done => canvas.toBlob(done, 'image/jpeg', .92))).arrayBuffer());
}
async function render() {
  if (busy) { again = true; return; }
  busy = true;
  try {
    do {
      again = false; const target = page;
      window.source.frame('slides', await picture(target, 2560, 1600));
      window.source.position(target, doc.numPages);
      if (!again) window.source.frame('next', target < doc.numPages ? await picture(target + 1, 960, 600) : null);
    } while (again);
  } catch (error) { window.source.failed(error.message); } finally { busy = false; }
}
window.source.onCommand(command => {
  const next = Math.max(1, Math.min(doc?.numPages || 1, page + (command === 'next' ? 1 : command === 'previous' ? -1 : 0)));
  if (doc && next !== page) { page = next; render(); }
});
try { doc = await pdfjs.getDocument({ data: new Uint8Array(await window.source.readPdf(new URLSearchParams(location.search).get('id'))), isEvalSupported: false }).promise; await render(); } catch (error) { window.source.failed(error.message); }
