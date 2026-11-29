/**
 * Snake layout for the line of play: tiles run left to right, wrap to the
 * next row and come back right to left, so the line never leaves the area.
 * Doubles sit crosswise. Pure geometry, no React.
 */
import type { Placed } from './engine';

export interface LaidTile {
  id: number;
  x: number;
  y: number;
  w: number;
  h: number;
  /** Value drawn in the left / top half. */
  first: number;
  /** Value drawn in the right / bottom half. */
  second: number;
  horizontal: boolean;
}

export interface LineLayout {
  unit: number;
  tiles: LaidTile[];
}

function tryLayout(line: Placed[], unit: number, width: number, height: number): LaidTile[] | null {
  const gap = Math.max(1, Math.round(unit * 0.1));
  const rowGap = Math.round(unit * 0.45);
  const rowH = unit * 2;
  const rows: { items: { p: Placed; w: number; h: number }[]; used: number }[] = [{ items: [], used: 0 }];
  for (const p of line) {
    const dbl = p.tile.a === p.tile.b;
    const w = dbl ? unit : unit * 2;
    const h = dbl ? unit * 2 : unit;
    let row = rows[rows.length - 1];
    const need = (row.items.length ? gap : 0) + w;
    if (row.used + need > width) {
      if (w > width) return null;
      row = { items: [], used: 0 };
      rows.push(row);
    }
    row.used += (row.items.length ? gap : 0) + w;
    row.items.push({ p, w, h });
  }
  const totalH = rows.length * rowH + (rows.length - 1) * rowGap;
  if (totalH > height) return null;
  const top = Math.floor((height - totalH) / 2);
  const out: LaidTile[] = [];
  rows.forEach((row, r) => {
    const reversed = r % 2 === 1;
    // A single row is centred; wrapped rows start at the edge they turn from
    const offset = rows.length === 1 ? Math.floor((width - row.used) / 2) : 0;
    let cursor = 0;
    const rowTop = top + r * (rowH + rowGap);
    row.items.forEach(({ p, w, h }, i) => {
      if (i > 0) cursor += gap;
      const x = reversed ? width - offset - cursor - w : offset + cursor;
      const y = rowTop + (rowH - h) / 2;
      cursor += w;
      const horizontal = w > h;
      out.push({
        id: p.tile.id,
        x,
        y,
        w,
        h,
        horizontal,
        first: horizontal && reversed ? p.right : p.left,
        second: horizontal && reversed ? p.left : p.right,
      });
    });
  });
  return out;
}

/**
 * Lays out the line. The unit is chosen so that `capacity` plain tiles would
 * fit, which keeps tile size steady through a round; it only shrinks further
 * if the actual line needs it.
 */
export function layoutLine(line: Placed[], width: number, height: number, capacity: number): LineLayout {
  const maxUnit = Math.max(6, Math.min(30, Math.floor(height / 2.4), Math.floor(width / 5)));
  const worst: Placed[] = Array.from({ length: capacity }, (_, i) => ({
    tile: { id: -1 - i, a: 0, b: 1 },
    left: 0,
    right: 1,
  }));
  let unit = maxUnit;
  while (unit > 6 && !tryLayout(worst, unit, width, height)) unit--;
  for (let u = unit; u >= 4; u--) {
    const tiles = tryLayout(line, u, width, height);
    if (tiles) return { unit: u, tiles };
  }
  return { unit: 4, tiles: tryLayout(line, 4, width, Number.MAX_SAFE_INTEGER) ?? [] };
}
