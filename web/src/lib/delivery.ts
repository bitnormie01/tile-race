/**
 * The file a provider hands the studio with a delivery: per-tile hashes and the
 * render itself. It needs no trust: it counts only if it reproduces the digest
 * recorded on chain.
 */
import type { TileHash } from "./digest.ts";
import { tilesIn } from "./tiles.ts";
import type { Batch, ChainEvent } from "./types.ts";

export interface Delivery {
  app: "tile-race";
  version: 1;
  contract: string;
  job: string;
  tiles: TileHash[];
  /** The render as a data URL, for the preview. */
  image?: string;
}

export function parseDelivery(text: string): Delivery {
  const fail = () => new Error("This is not a Tile Race delivery file.");
  let value: Partial<Delivery>;
  try {
    value = JSON.parse(text) as Partial<Delivery>;
  } catch {
    throw fail();
  }
  const tiles = value?.tiles;
  const valid =
    value?.app === "tile-race" &&
    value.version === 1 &&
    typeof value.contract === "string" &&
    typeof value.job === "string" &&
    Array.isArray(tiles) &&
    tiles.length > 0 &&
    tiles.every((t) => Number.isInteger(t.tile) && t.tile >= 1 && t.tile <= 64 && /^[0-9a-f]{64}$/.test(t.hash)) &&
    (value.image === undefined || /^data:image\/(png|jpeg|webp);base64,/.test(value.image));
  if (!valid) throw fail();
  return value as Delivery;
}

/** Tile to content hash, as first paid for. `deliveries` is keyed by batch number. */
export function paidContent(batches: Batch[], deliveries: Map<number, TileHash[]>): Map<number, string> {
  const paid = new Map<number, string>();
  for (const batch of batches) {
    if (!batch.approved) continue;
    for (const tile of tilesIn(batch.newMask)) {
      const hash = deliveries.get(batch.n)?.find((t) => t.tile === tile)?.hash;
      if (hash) paid.set(tile, hash);
    }
  }
  return paid;
}

export function mergeEvents(recorded: ChainEvent[], live: ChainEvent[]): ChainEvent[] {
  const byTx = new Map([...recorded, ...live].map((e) => [e.tx, e]));
  return [...byTx.values()];
}
