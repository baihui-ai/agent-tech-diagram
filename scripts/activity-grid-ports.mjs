// Return a port on the actual glyph. Each diamond uses disjoint angular sectors
// so that perpendicular stubs cannot cross in the empty corners of its bounding box.
export function activityGridPort(node, kind, d, X, Y) {
  const { x, y, width: w, height: h } = node,
    dx = [1, 0, -1, 0][d],
    dy = [0, 1, 0, -1][d],
    cx = x + w / 2;
  if (['start', 'end', 'fork', 'join'].includes(kind)) {
    if (dy === 1) return null; // The caption sits below the symbol.
    const cy = y + 22;
    if (kind === 'fork' || kind === 'join') {
      if (dx) return Math.abs(Y - cy) <= 13 ? { x: cx + dx * 4, y: Y } : null;
      return Math.abs(X - cx) <= 2 ? { x: X, y: cy - 15 } : null;
    }
    const radius = kind === 'end' ? 15 : 10,
      offset = dx ? Y - cy : X - cx;
    if (Math.abs(offset) > radius - 1) return null;
    const depth = Math.sqrt(radius * radius - offset * offset);
    return dx ? { x: cx + dx * depth, y: Y } : { x: X, y: cy + dy * depth };
  }
  if (kind === 'decision') {
    const cy = y + h / 2,
      rx = w / 2,
      ry = h / 2;
    if (dx)
      return Math.abs(Y - cy) <= ry * 0.38
        ? { x: cx + dx * rx * (1 - Math.abs(Y - cy) / ry), y: Y }
        : null;
    return Math.abs(X - cx) <= rx * 0.48
      ? { x: X, y: cy + dy * ry * (1 - Math.abs(X - cx) / rx) }
      : null;
  }
  if (dx) return Y >= y + 7 && Y <= y + h - 7 ? { x: dx > 0 ? x + w : x, y: Y } : null;
  return X >= x + 7 && X <= x + w - 7 ? { x: X, y: dy > 0 ? y + h : y } : null;
}
