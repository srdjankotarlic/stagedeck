// Windows: reads PowerPoint's windows as video and passes pictures to every
// destination. PowerPoint paints its window black for a moment when a show
// ends, so a black picture waits 250 ms and is dropped if the show has ended.
const BLACK_MS = 250, RATE = new URLSearchParams(location.search).get('rate') === '50' ? 50 : 60, FRAME_MS = 1000 / RATE;
async function capture(role, stream) {
  const reader = new MediaStreamTrackProcessor({ track: stream.getVideoTracks()[0] }).readable.getReader();
  const canvas = new OffscreenCanvas(16, 9), context = canvas.getContext('2d', { alpha: false });
  const probe = new OffscreenCanvas(64, 36).getContext('2d', { willReadFrequently: true });
  let blackSince = 0, shown = false, last = 0, timer;
  const post = async () => { const blob = await canvas.convertToBlob({ type: 'image/jpeg', quality: .88 }); window.source.frame(role, new Uint8Array(await blob.arrayBuffer())); };
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    const wait = FRAME_MS - (performance.now() - last);
    clearTimeout(timer);
    const width = value.displayWidth, height = value.displayHeight, scale = Math.min(1, 1920 / width);
    if (canvas.width !== Math.round(width * scale) || canvas.height !== Math.round(height * scale)) { canvas.width = Math.round(width * scale); canvas.height = Math.round(height * scale); }
    context.drawImage(value, 0, 0, canvas.width, canvas.height); value.close();
    probe.drawImage(canvas, 0, 0, 64, 36);
    const data = probe.getImageData(0, 0, 64, 36).data; let black = true;
    for (let i = 0; i < data.length && black; i += 4) black = data[i] <= 12 && data[i + 1] <= 12 && data[i + 2] <= 12;
    if (!black) blackSince = 0; else blackSince ||= performance.now();
    if (black && shown && performance.now() - blackSince < BLACK_MS) { timer = setTimeout(post, BLACK_MS); continue; }
    // The newest picture is always sent, even when the next one comes late.
    if (wait > 4) { timer = setTimeout(post, wait); continue; }
    last = performance.now(); shown = true; await post();
  }
  clearTimeout(timer);
  window.source.captureFailed('PowerPoint video', true);
}
try {
  // Each request takes the next window from StageDeck's queue, so they run in order.
  const streams = [];
  for (const role of new URLSearchParams(location.search).get('roles').split(','))
    streams.push([role, await navigator.mediaDevices.getDisplayMedia({ audio: false, video: { frameRate: { ideal: RATE, max: RATE } } })]);
  await Promise.all(streams.map(([role, stream]) => capture(role, stream)));
} catch (error) { window.source.captureFailed(error.message, false); }
