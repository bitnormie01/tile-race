/** Tiles are numbered from 1, left to right, top to bottom. */

export const MAX_TILES = 64;
export const TILE_CHOICES = [12, 16, 24, 36, 64] as const;
const STROOPS = 10_000_000n;

export function maskOf(tiles: Iterable<number>): bigint {
  let mask = 0n;
  for (const tile of tiles) {
    if (!Number.isInteger(tile) || tile < 1 || tile > MAX_TILES) throw new Error(`No tile ${tile}`);
    mask |= 1n << BigInt(tile - 1);
  }
  return mask;
}

export function tilesIn(mask: bigint): number[] {
  const tiles: number[] = [];
  for (let tile = 1; tile <= MAX_TILES; tile += 1) {
    if (mask & (1n << BigInt(tile - 1))) tiles.push(tile);
  }
  return tiles;
}

export const countTiles = (mask: bigint): number => tilesIn(mask).length;

/** `[1,2,3,7]` as `1–3, 7`. */
export function ranges(tiles: number[]): string {
  const runs: [number, number][] = [];
  for (const tile of tiles) {
    const last = runs.at(-1);
    if (last && tile === last[1] + 1) last[1] = tile;
    else runs.push([tile, tile]);
  }
  return runs.map(([a, b]) => (a === b ? `${a}` : `${a}–${b}`)).join(", ") || "none";
}

/**
 * The contract stores only the tile count, so the layout must follow from it:
 * both parties then agree on which pixels a tile number means.
 */
export function gridFor(tiles: number): { cols: number; rows: number } {
  const cols = tiles === 24 ? 6 : Math.ceil(Math.sqrt(tiles));
  return { cols, rows: Math.ceil(tiles / cols) };
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export function tileRect(tile: number, cols: number, rows: number, width: number, height: number): Rect {
  const col = (tile - 1) % cols;
  const row = Math.floor((tile - 1) / cols);
  const x = Math.floor((col * width) / cols);
  const y = Math.floor((row * height) / rows);
  return { x, y, w: Math.floor(((col + 1) * width) / cols) - x, h: Math.floor(((row + 1) * height) / rows) - y };
}

export function parseXlm(text: string): bigint {
  const match = /^(\d+)(?:\.(\d{1,7}))?$/.exec(text.trim());
  const stroops = match ? BigInt(match[1]!) * STROOPS + BigInt((match[2] ?? "").padEnd(7, "0")) : 0n;
  if (stroops <= 0n) throw new Error("Enter a positive XLM amount with at most 7 decimals.");
  return stroops;
}

export function formatXlm(stroops: bigint): string {
  const fraction = (stroops % STROOPS).toString().padStart(7, "0").replace(/0+$/, "");
  return `${stroops / STROOPS}${fraction ? `.${fraction}` : ""}`;
}
