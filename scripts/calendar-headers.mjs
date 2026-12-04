function hits(a, b, p = 0) {
  return (
    a.x < b.x + b.width + p &&
    a.x + a.width > b.x - p &&
    a.y < b.y + b.height + p &&
    a.y + a.height > b.y - p
  );
}
export function placeCalendarHeaders(m, l, tools) {
  const boxes = [
    ...l.nodes,
    ...l.nodes.map((n) => n.textBox),
    ...l.edges.flatMap((e) => e.labels),
    ...l.bridges.map((b) => ({
      x: b.x - 11,
      y: b.y - 13,
      width: 22,
      height: 18,
    })),
    ...l.edges.flatMap((e) =>
      e.points
        .slice(1)
        .map((p, i) => ({
          x: Math.min(p.x, e.points[i].x) - 2,
          y: Math.min(p.y, e.points[i].y) - 2,
          width: Math.abs(p.x - e.points[i].x) + 4,
          height: Math.abs(p.y - e.points[i].y) + 4,
        })),
    ),
  ];
  for (const g of l.groups) {
    const title = m.groups.find((s) => s.id === g.id).label;
    const pieces = Array.from(title);
    const lines =
      pieces.length <= 2
        ? [title]
        : [
            pieces.slice(0, Math.ceil(pieces.length / 2)).join(""),
            pieces.slice(Math.ceil(pieces.length / 2)).join(""),
          ];
    const width =
        Math.max(...lines.map((v) => tools.textWidth(v, 18, 650))) + 10,
      height = lines.length === 1 ? 26 : 42;
    let found;
    const leftLimit = Math.max(
        4,
        ...l.nodes.map((n) => n.textBox.x + n.textBox.width + 8),
      ),
      rightLimit = Math.min(...l.edges.map((e) => e.labels.at(-1).x - 6));
    const oldRight = g.x + g.width,
      groupX = g.x;
    let selected;
    for (const extra of [0, 32, 64, 104, 156, 220, 320, 480, 720, 1000]) {
      for (const span of [
        { left: Math.max(leftLimit, groupX - extra), right: oldRight },
        { left: groupX, right: Math.min(rightLimit, oldRight + extra) },
      ]) {
        if (span.left > groupX || span.right < oldRight) continue;
        const h = {
          x: span.left,
          y: g.y,
          width: span.right - span.left,
          height: 42,
        };
        if (
          l.bridges.some((b) =>
            hits(h, { x: b.x - 9, y: b.y - 11, width: 18, height: 14 }),
          )
        )
          continue;
        for (let dy = 4; dy + height <= g.height - 2 && !found; dy += 2)
          for (let dx = 4; dx + width <= h.width - 2 && !found; dx += 3) {
            const r = { x: span.left + dx, y: g.y + dy, width, height };
            if (!boxes.some((b) => hits(r, b, 1))) found = r;
          }
        if (found) {
          selected = span;
          break;
        }
      }
      if (found) break;
    }
    if (!found) return false;
    g.x = selected.left;
    g.width = selected.right - selected.left;
    g.sideGanttHeader = {
      x: found.x - g.x,
      y: found.y - g.y,
      width,
      height,
      lines,
    };
    boxes.push(found);
  }
  return true;
}
