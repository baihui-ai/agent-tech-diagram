/** Serialized actual-paint gate. Physical geometry/contact/typed-arrow audit remains mandatory separately. */
export function inspectDefaultRoutePaint({ active, rows, theme, allowBridges }) {
  if (!active) return { ok: true, findings: [] };
  const root = document.querySelector('body>svg') ?? document.querySelector('svg'),
    findings = [],
    bad = (code, id, message) => findings.push({ code, items: id ? [id] : [], message });
  if (!root) return { ok: false, findings: [{ code: 'ACTUAL_DEFAULT_ROUTE_PAINT', message: 'Missing SVG' }] };
  const rgb = (v) => {
      if (!/^#[0-9a-f]{6}$/i.test(v)) throw Error('TRUSTED_THEME_HEX_REQUIRED');
      return 'rgb(' + [1, 3, 5].map((i) => parseInt(v.slice(i, i + 2), 16)).join(', ') + ')';
    },
    ink = rgb(theme.ink),
    bg = rgb(theme.background),
    near = (a, b) => Number.isFinite(a) && Math.abs(a - b) < 0.001,
    chain = (e) => {
      let a = 1;
      for (let p = e; p && p !== document; p = p.parentElement) {
        const s = getComputedStyle(p);
        if (s.display === 'none' || s.visibility !== 'visible' || s.clipPath !== 'none' || s.maskImage !== 'none' || s.filter !== 'none') return 0;
        a *= Number(s.opacity);
      }
      return a;
    },
    norm = (s) => String(s).replace(/[\s,]+/g, ''),
    visible = (e) => {
      const c = e.getCTM();
      return c && [c.a, c.b, c.c, c.d, c.e, c.f].every(Number.isFinite) && Math.abs(c.a * c.d - c.b * c.c) > 1e-8 && near(chain(e), 1);
    },
    paint = (e, color, width, fill, dashed = false) => {
      const s = getComputedStyle(e);
      return (
        s.stroke === color &&
        near(Number(s.strokeOpacity), 1) &&
        near(parseFloat(s.strokeWidth), width) &&
        s.fill === fill &&
        near(Number(s.fillOpacity), 1) &&
        visible(e) &&
        (dashed ? norm(s.strokeDasharray) === '6px5px' : s.strokeDasharray === 'none')
      );
    };
  const all = [...root.querySelectorAll('[data-edge]')],
    plans = new Map(rows.map((r) => [r.id, r])),
    owners = new Map();
  if (all.length !== rows.length || all.some((g) => !plans.has(g.dataset.edge)))
    bad('ACTUAL_DEFAULT_ROUTE_PAINT', null, 'Source edge set must be exact');
  for (const row of rows) {
    const gs = all.filter((g) => g.dataset.edge === row.id),
      paths = gs[0] ? [...gs[0].querySelectorAll(':scope > path')] : [],
      g = gs[0],
      p = paths[0],
      rowColor = rgb(row.color ?? theme.ink),
      rowWidth = row.width ?? 1.8;
    if (gs.length !== 1 || paths.length !== 1) {
      bad('ACTUAL_DEFAULT_ROUTE_PAINT', row.id, 'Unique source-owned primary path required');
      continue;
    }
    owners.set(row.id, p);
    if (!paint(p, rowColor, rowWidth, 'none', row.dashed))
      bad('ACTUAL_DEFAULT_ROUTE_PAINT', row.id, 'Path must retain trusted theme ink, opaque alpha, width and dash');
    for (const side of ['start', 'end']) {
      const expected = row[side],
        ref = getComputedStyle(p)[side === 'start' ? 'markerStart' : 'markerEnd'];
      if (!expected) {
        if (ref !== 'none') bad('ACTUAL_DEFAULT_MARKER_PAINT', row.id, 'Unexpected marker');
        continue;
      }
      const id = ref.match(/#([^"')\s]+)/)?.[1],
        ms = id ? [...root.querySelectorAll('marker')].filter((m) => m.id === id) : [],
        marker = ms[0],
        shapes = marker ? [...marker.children] : [],
        shape = shapes[0],
        v = marker?.viewBox?.baseVal;
      if (
        ms.length !== 1 ||
        shapes.length !== 1 ||
        shape?.tagName.toLowerCase() !== 'path' ||
        norm(shape?.getAttribute('d')) !== norm(expected.d) ||
        !v ||
        ![v.x, v.y, v.width, v.height].every((n, i) => near(n, [0, 0, 20, 20][i])) ||
        !near(marker.markerWidth.baseVal.value, 11.9) ||
        !near(marker.markerHeight.baseVal.value, 11.9) ||
        !near(marker.refX.baseVal.value, 18) ||
        !near(marker.refY.baseVal.value, 10) ||
        marker.getAttribute('orient') !== 'auto-start-reverse' ||
        marker.getAttribute('markerUnits') !== 'userSpaceOnUse' ||
        shape.hasAttribute('transform') ||
        getComputedStyle(shape).transform !== 'none'
      ) {
        bad('ACTUAL_DEFAULT_MARKER_PAINT', row.id, 'Original typed marker geometry required');
        continue;
      }
      const fill = expected.fill === 'ink' ? rowColor : expected.fill === 'background' ? bg : 'none';
      if (!paint(shape, rowColor, expected.width, fill) || !near(chain(p) * chain(shape), 1))
        bad('ACTUAL_DEFAULT_MARKER_PAINT', row.id, 'Typed marker must retain trusted ink/background and opaque alpha');
    }
    const rects = [...g.querySelectorAll(':scope > rect')],
      texts = [...g.querySelectorAll(':scope > text')];
    if (
      rects.length !== row.labels ||
      (row.labels ? texts.length < 1 : texts.length !== 0) ||
      g.querySelector('[data-label-line-key]') ||
      rects.some((e) => {
        const s = getComputedStyle(e);
        return s.fill !== bg || !near(chain(e) * Number(s.fillOpacity), 1);
      }) ||
      texts.some((t) => {
        const runs = [t, ...t.querySelectorAll('tspan,textPath')].filter((e) =>
          [...e.childNodes].some((n) => n.nodeType === Node.TEXT_NODE && n.textContent.trim()),
        );
        return !runs.length || runs.some((e) => getComputedStyle(e).fill !== ink || !near(chain(e) * Number(getComputedStyle(e).fillOpacity), 1) || !visible(e));
      })
    )
      bad('ACTUAL_DEFAULT_LABEL_PAINT', row.id, 'Complete original label must retain opaque theme ink/background with no added key');
  }
  const bridges = [...root.querySelectorAll('[data-bridge]')];
  if (!allowBridges && bridges.length) bad('ACTUAL_DEFAULT_BRIDGE_PAINT', null, 'Source bridge mode required');
  for (const g of bridges) {
    const row = plans.get(g.dataset.ownerEdge),
      paths = [...g.querySelectorAll('path')],
      rowColor = row ? rgb(row.color ?? theme.ink) : ink,
      rowWidth = row?.width ?? 1.8;
    if (
      !row ||
      !owners.has(row.id) ||
      paths.length !== 2 ||
      paths[0].getAttribute('d') !== paths[1].getAttribute('d') ||
      !paint(paths[0], bg, 6, 'none') ||
      !paint(paths[1], rowColor, rowWidth, 'none', row.dashed)
    )
      bad('ACTUAL_DEFAULT_BRIDGE_PAINT', row?.id, 'Bridge front must retain owner paint and opaque background isolation');
  }
  return { ok: !findings.length, findings };
}
