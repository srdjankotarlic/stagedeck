// Paints the picture the audience already sees, then reports that it is on screen.
const frame = document.getElementById('frame');
window.cover.onImage(async source => {
  if (source) {
    frame.src = source;
    try { await frame.decode(); frame.hidden = false; } catch { frame.hidden = true; }
  } else frame.hidden = true;
  requestAnimationFrame(() => requestAnimationFrame(() => window.cover.painted()));
});
