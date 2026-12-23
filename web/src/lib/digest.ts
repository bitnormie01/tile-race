/** Content commitments for delivered tiles. Only the combined batch digest goes on chain. */
import { maskOf } from "./tiles.ts";

export interface TileHash {
  tile: number;
  /** SHA-256, hex. */
  hash: string;
}

/** Stands for a tile that was ticked without a render file. */
export const NO_CONTENT = "0".repeat(64);

export async function sha256(bytes: Uint8Array<ArrayBuffer>): Promise<string> {
  return toHex(new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)));
}

export const toHex = (bytes: Uint8Array): string =>
  Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");

export function fromHex(hex: string): Uint8Array<ArrayBuffer> {
  return Uint8Array.from({ length: hex.length / 2 }, (_, i) => parseInt(hex.slice(2 * i, 2 * i + 2), 16));
}

/** True when every pixel of RGBA data is fully transparent: nothing was rendered there. */
export function isBlank(rgba: Uint8Array | Uint8ClampedArray): boolean {
  for (let i = 3; i < rgba.length; i += 4) if (rgba[i] !== 0) return false;
  return true;
}

/** SHA-256 of width, height and RGBA pixels; transparent pixels count as zero. */
export async function tileHash(rgba: Uint8Array | Uint8ClampedArray, width: number, height: number): Promise<string> {
  const bytes = new Uint8Array(8 + rgba.length);
  const view = new DataView(bytes.buffer);
  view.setUint32(0, width);
  view.setUint32(4, height);
  bytes.set(rgba, 8);
  for (let i = 0; i < rgba.length; i += 4) if (rgba[i + 3] === 0) bytes.fill(0, 8 + i, 12 + i);
  return sha256(bytes);
}

/** One digest for a delivery: a domain tag, then each tile number and hash in tile order. */
export async function batchDigest(tiles: TileHash[]): Promise<string> {
  const tag = new TextEncoder().encode("tile-race:batch:v1");
  const bytes = new Uint8Array(tag.length + tiles.length * 33);
  bytes.set(tag);
  [...tiles]
    .sort((a, b) => a.tile - b.tile)
    .forEach(({ tile, hash }, i) => {
      bytes[tag.length + i * 33] = tile;
      bytes.set(fromHex(hash), tag.length + i * 33 + 1);
    });
  return sha256(bytes);
}

/** Whether a list of tile hashes is exactly what the provider recorded. */
export async function verifyDelivery(tiles: TileHash[], batch: { mask: bigint; digest: string }): Promise<boolean> {
  return maskOf(tiles.map((t) => t.tile)) === batch.mask && (await batchDigest(tiles)) === batch.digest;
}

export type Comparison = "identical" | "different" | "unknown";

/** Compares a delivered tile with the content that was paid for. */
export function compareWithPaid(tile: number, hash: string, paid: Map<number, string>): Comparison {
  const before = paid.get(tile);
  if (!before || before === NO_CONTENT || hash === NO_CONTENT) return "unknown";
  return before === hash ? "identical" : "different";
}
