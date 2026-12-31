const CELL = 32;
const key = (cx: number, cy: number) => (cx + 32768) * 65536 + (cy + 32768);

/** Grid of entity slots, rebuilt every step; buckets are reused to avoid garbage. */
export class SpatialHash {
  private cells = new Map<number, number[]>();
  private used: number[][] = [];

  clear(): void {
    for (const b of this.used) b.length = 0;
    this.used.length = 0;
    // Players roam an infinite map; drop stale cells now and then.
    if (this.cells.size > 4096) this.cells.clear();
  }

  insert(slot: number, x: number, y: number): void {
    const k = key(Math.floor(x / CELL), Math.floor(y / CELL));
    let b = this.cells.get(k);
    if (!b) this.cells.set(k, (b = []));
    if (b.length === 0) this.used.push(b);
    b.push(slot);
  }

  /** Visits slots in cells overlapping the square; return true from `visit` to stop. */
  query(x: number, y: number, r: number, visit: (slot: number) => boolean | void): void {
    const x1 = Math.floor((x + r) / CELL);
    const y1 = Math.floor((y + r) / CELL);
    for (let cx = Math.floor((x - r) / CELL); cx <= x1; cx++)
      for (let cy = Math.floor((y - r) / CELL); cy <= y1; cy++) {
        const b = this.cells.get(key(cx, cy));
        if (!b) continue;
        for (let i = 0; i < b.length; i++) if (visit(b[i])) return;
      }
  }
}
