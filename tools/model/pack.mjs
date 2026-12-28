// Places rectangles on a square sheet in rows, tallest first. Returns false if they do not fit.
export function packRows(rects, size, pad) {
  let x = pad, y = pad, row = 0;
  for (const rect of [...rects].sort((a, b) => b.h - a.h)) {
    if (x + rect.w + pad > size) { x = pad; y += row + pad; row = 0; }
    if (y + rect.h + pad > size || rect.w + 2 * pad > size) return false;
    rect.x = x; rect.y = y;
    x += rect.w + pad;
    row = Math.max(row, rect.h);
  }
  return true;
}

// Fills triangles given in pixels. mark(x, y) is called for every pixel whose centre is inside.
export function fillTriangle(ax, ay, bx, by, cx, cy, width, height, mark) {
  const top = Math.max(0, Math.ceil(Math.min(ay, by, cy) - 0.5)), bottom = Math.min(height - 1, Math.floor(Math.max(ay, by, cy) - 0.5));
  for (let y = top; y <= bottom; y++) {
    const at = y + 0.5;
    let from = Infinity, to = -Infinity;
    for (const [px, py, qx, qy] of [[ax, ay, bx, by], [bx, by, cx, cy], [cx, cy, ax, ay]]) {
      if ((py <= at) === (qy <= at)) continue;
      const x = px + ((at - py) / (qy - py)) * (qx - px);
      from = Math.min(from, x); to = Math.max(to, x);
    }
    const last = Math.min(width - 1, Math.floor(to - 0.5));
    for (let x = Math.max(0, Math.ceil(from - 0.5)); x <= last; x++) mark(x, y);
  }
}

// Fills outlines given in pixels; an outline that runs the other way round cuts a hole.
export function fillOutline(contours, width, height, mark) {
  for (let y = 0; y < height; y++) {
    const at = y + 0.5, cuts = [];
    for (const line of contours) line.forEach(([px, py], i) => {
      const [qx, qy] = line[(i + 1) % line.length];
      if ((py <= at) !== (qy <= at)) cuts.push([px + ((at - py) / (qy - py)) * (qx - px), qy > py ? 1 : -1]);
    });
    cuts.sort((a, b) => a[0] - b[0]);
    for (let i = 0, winding = 0; i + 1 < cuts.length; i++) {
      winding += cuts[i][1];
      if (winding) for (let x = Math.max(0, Math.ceil(cuts[i][0] - 0.5)); x < Math.min(width, cuts[i + 1][0] - 0.5); x++) mark(x, y);
    }
  }
}
