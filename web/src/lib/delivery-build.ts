/** Turns ticked tiles of a sliced render into what goes on chain and into the delivery file. */
import { CONTRACT_ID } from "./config.ts";
import type { Delivery } from "./delivery.ts";
import { batchDigest, NO_CONTENT } from "./digest.ts";
import type { Sliced } from "./images.ts";
import { maskOf } from "./tiles.ts";

export async function buildDelivery(job: bigint, ticked: number[], render?: Sliced) {
  const tiles = ticked.map((tile) => ({
    tile,
    hash: render?.tiles.find((t) => t.tile === tile)?.hash ?? NO_CONTENT,
  }));
  const delivery: Delivery = {
    app: "tile-race",
    version: 1,
    contract: CONTRACT_ID,
    job: String(job),
    tiles,
    ...(render ? { image: render.preview } : {}),
  };
  return { mask: maskOf(ticked), digest: await batchDigest(tiles), delivery };
}
