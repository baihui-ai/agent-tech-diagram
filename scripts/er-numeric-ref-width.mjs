// Keep numbered physical identifiers stable in a proportional font. The
// original measured box is always a lower bound, including for kerned text.
export function reserveNumericReferenceWidth(node, box, tools) {
  const header = box.inlineTypeHeader;
  if (!header || header.fieldColumns !== 1 || !Array.isArray(node.fields) || box.lines.length !== node.fields.length + 2)
    return box;
  const references = node.fields.map(({ references: ref }) =>
    ref ? ref.table + "." + ref.field : "",
  );
  if (!references.some((ref) => /[0-9]/.test(ref))) return box;

  const size = box.lines[2].size;
  const widthOf = (text) => tools.textWidth(text, size);
  // textWidth adds a half pixel to each measured string. Keep that allowance
  // once on the prefix when adding individual character advances.
  const advance = (char) => widthOf(char) - 0.5;
  const digit = Math.max(...Array.from("0123456789", advance));
  const snap = Math.max(1, Math.ceil(size / 6));
  const padding = header.positions[2].x;
  let width = box.width;
  for (const [i, ref] of references.entries()) {
    if (!/[0-9]/.test(ref)) continue;
    const text = box.lines[i + 2].text;
    if (!text.endsWith(ref)) continue;
    const prefix = text.slice(0, -ref.length);
    const referenceWidth = [...ref].reduce(
      (sum, char) => sum + (/[0-9]/.test(char) ? digit : advance(char)), 0,
    );
    const measured = widthOf(prefix) + referenceWidth;
    width = Math.max(width, 2 * padding + Math.ceil(measured / snap) * snap);
  }
  if (width === box.width) return box;

  const delta = width - box.width;
  const positions = [...header.positions];
  positions[0] = {...positions[0], x: positions[0].x + delta / 2};
  positions[1] = {...positions[1], x: positions[1].x + delta};
  return {...box, width, contentWidth: width, inlineTypeHeader: {...header, positions}};
}
