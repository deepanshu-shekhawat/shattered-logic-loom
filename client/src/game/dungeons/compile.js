// Pure (DOM-free) layout compiler: floor grid, solid grid, prop colliders, door/secret rects. Shared by the builder and tests.
export function compile(L) {
  const { W, H } = L; const floor = new Uint8Array(W * H);
  for (const f of L.floors) { const [x1, y1, x2, y2] = f.r; for (let y = y1; y <= y2; y++) for (let x = x1; x <= x2; x++) floor[y * W + x] = 1; }
  for (const [x, y] of L.cuts || []) floor[y * W + x] = 0;
  const solid = new Uint8Array(W * H); for (let i = 0; i < W * H; i++) solid[i] = floor[i] ? 0 : 1;
  for (const [x, y] of L.pillars || []) solid[y * W + x] = 1;
  const roomAt = (tx, ty) => { for (const f of L.floors) { if (!f.room) continue; const [x1, y1, x2, y2] = f.r; if (tx >= x1 && tx <= x2 && ty >= y1 && ty <= y2) return f.room; } return null; };
  const rectPx = (r) => ({ x: r[0] * 16, y: r[1] * 16, w: (r[2] - r[0] + 1) * 16, h: (r[3] - r[1] + 1) * 16 });
  return { floor, solid, roomAt, rectPx, W, H };
}
// Tile-level flood fill from (sx,sy). `blocked(tileIndex)` adds extra blockers (closed doors, prop colliders).
export function reach(c, sx, sy, blocked = () => false) {
  const seen = new Uint8Array(c.W * c.H); const q = [[Math.floor(sx), Math.floor(sy)]]; if (c.solid[q[0][1] * c.W + q[0][0]]) return seen;
  while (q.length) { const [x, y] = q.pop(); if (x < 0 || y < 0 || x >= c.W || y >= c.H) continue; const i = y * c.W + x; if (seen[i] || c.solid[i] || blocked(i)) continue; seen[i] = 1; q.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]); }
  return seen;
}
export const rectTiles = (r, W) => { const out = []; for (let y = r[1]; y <= r[3]; y++) for (let x = r[0]; x <= r[2]; x++) out.push(y * W + x); return out; };
