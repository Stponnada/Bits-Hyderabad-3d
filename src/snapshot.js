// "Take snapshot": saves the picture on screen as a PNG, without the panels and buttons. The browser clears the
// canvas once a frame has been shown, so the copy is made right after the next one is drawn.

let wanted = false;
/** Rooms skip drawing while nothing changes; they draw once more when this is true. */
export const snapshotWanted = () => wanted;
export function askSnapshot() { wanted = true; }

const pad = (n) => String(n).padStart(2, '0');
function fileName(d = new Date()) {
  return `bits-hyderabad-${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}.png`;
}

/** The name over the character is a page element, not part of the 3D picture: draw it where it stands. */
function drawTag(g, scale) {
  const tag = document.getElementById('nameTag'), span = tag?.firstChild;
  if (!span || !tag.offsetWidth || tag.style.opacity === '0') return;
  const r = span.getBoundingClientRect(), s = getComputedStyle(span);
  g.save(); g.scale(scale, scale);
  g.fillStyle = s.backgroundColor; g.fillRect(r.left, r.top, r.width, r.height);
  g.beginPath(); g.rect(r.left, r.top, r.width, r.height); g.clip();
  g.fillStyle = s.color; g.font = `${s.fontWeight} ${s.fontSize} ${s.fontFamily}`; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(span.textContent, r.left + r.width / 2, r.top + r.height / 2 + 1);
  g.restore();
}

let timer = 0;
function say(text) {
  const all = document.querySelectorAll('[data-snapshot]');
  for (const b of all) b.querySelector('.say').textContent = text;
  clearTimeout(timer);
  timer = setTimeout(() => { for (const b of document.querySelectorAll('[data-snapshot]')) b.querySelector('.say').textContent = 'Take snapshot'; }, 1800);
}
function flash() {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const el = document.createElement('div'); el.id = 'flash'; document.body.append(el);
  el.animate([{ opacity: 0.55 }, { opacity: 0 }], { duration: 320, easing: 'ease-out' }).onfinish = () => el.remove();
}

/** Call straight after a frame has been drawn, in the same task. */
export function saveSnapshot(canvas) {
  if (!wanted) return;
  wanted = false;
  const copy = document.createElement('canvas'); copy.width = canvas.width; copy.height = canvas.height;
  const g = copy.getContext('2d');
  if (!g) { say('Could not save'); return; }
  g.drawImage(canvas, 0, 0);
  drawTag(g, canvas.width / canvas.clientWidth);
  flash();
  copy.toBlob((blob) => {
    copy.width = copy.height = 0;                    // phones are slow to give canvas memory back
    if (!blob) { say('Could not save'); return; }
    const a = document.createElement('a'), url = URL.createObjectURL(blob);
    a.href = url; a.download = fileName(); document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    say('Saved');
  }, 'image/png');
}

// one listener for every snapshot button: the chess board makes its own when a game starts
document.addEventListener('click', (e) => { const b = e.target.closest?.('[data-snapshot]'); if (b) { askSnapshot(); b.blur(); } });
