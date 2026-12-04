import { auditLayout } from './quality.mjs';
import { bridgeMaskTouchesSegment } from './bridge-planning-clearance.mjs';
import { segmentTouchesRect } from './route-geometry.mjs';
/** Adjust complete tracks, including a port's tangent coordinate, only when the original geometry audit improves. */
export function clearNetworkBridgeTracks(m, l, finalize, deadline) {
  function findings() {
    finalize(l);
    return auditLayout(m, l);
  }
  const count = (q) => q.findings.length;
  let q = findings(),
    tries = 0;
  for (let round = 0; round < 22 && !q.ok && Date.now() < deadline; round++) {
    let win;
    for (const issue of q.findings.filter((x) => x.code === 'BRIDGE_CLEARANCE')) {
      const b = l.bridges.find((k) => k.id === issue.items[0]);
      if (!b) continue;
      const rect = { x: b.x - 9, y: b.y - 11, width: 18, height: 14 },
        segs = [];
      for (const e of l.edges)
        for (let k = 1; k < e.points.length; k++)
          if (
            !(e.id === b.horizontal && k === b.hSegment) &&
            !(e.id === b.vertical && k === b.vSegment) &&
            (segmentTouchesRect(e.points[k - 1], e.points[k], rect) ||
              bridgeMaskTouchesSegment(e.points[k - 1], e.points[k], b))
          )
            segs.push([e, k]);
      segs.push(
        [l.edges.find((e) => e.id === b.horizontal), b.hSegment],
        [l.edges.find((e) => e.id === b.vertical), b.vSegment],
      );
      for (const [e, k] of segs) {
        const a = e.points[k - 1],
          c = e.points[k],
          axis = a.x === c.x ? 'x' : 'y',
          base = a[axis],
          label = e.labels[0];
        for (const amount of [-2, 2, -3, 3, -4, 4, -5, 5, -7, 7]) {
          a[axis] = c[axis] = base + amount;
          for (const moveLabel of [false, true]) {
            if (tries >= 160 || Date.now() >= deadline) {
              a[axis] = c[axis] = base;
              finalize(l);
              return false;
            }
            tries++;
            if (moveLabel) label[axis] += amount;
            const cand = findings();
            if (count(cand) < count(q)) win = { id: e.id, k, axis, amount, moveLabel, q: cand };
            if (moveLabel) label[axis] -= amount;
            if (win) break;
          }
          if (win) break;
        }
        a[axis] = c[axis] = base;
        if (win) break;
      }
      if (win) break;
      findings();
    }
    if (!win) break;
    const e = l.edges.find((v) => v.id === win.id);
    for (const v of [e.points[win.k - 1], e.points[win.k]]) v[win.axis] += win.amount;
    if (win.moveLabel) e.labels[0][win.axis] += win.amount;
    q = findings();
  }
  return q.ok && Date.now() <= deadline;
}
