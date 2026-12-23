/**
 * Delivery files for a job's batches, from this browser or (for the recorded and
 * sample renders) rebuilt from the built-in images. Only files that reproduce the
 * on-chain digest are used.
 */
import { useCallback, useEffect, useState } from "react";
import { CONTRACT_ID } from "./lib/config.ts";
import { buildDelivery } from "./lib/delivery-build.ts";
import type { Delivery } from "./lib/delivery.ts";
import { verifyDelivery } from "./lib/digest.ts";
import { sampleFile, slice } from "./lib/images.ts";
import { loadDelivery, saveDelivery } from "./lib/store.ts";
import { tilesIn } from "./lib/tiles.ts";
import type { Batch, Job } from "./lib/types.ts";
import sample from "../public/sample/deliveries.json" with { type: "json" };

async function fromSample(id: bigint, job: Job, batch: Batch): Promise<Delivery | undefined> {
  if (job.frame !== sample.frame) return undefined;
  for (const name of ["render-first.png", "render-retry.png"] as const) {
    const render = await slice(await sampleFile(name), job.tiles);
    const built = await buildDelivery(id, tilesIn(batch.mask), render);
    if (built.digest === batch.digest) return built.delivery;
  }
  return undefined;
}

export function useDeliveries(id: bigint, job?: Job, batches?: Batch[]) {
  const [deliveries, setDeliveries] = useState(new Map<number, Delivery>());
  const key = batches?.map((b) => b.digest).join();

  useEffect(() => {
    if (!job || !batches) return;
    let current = true;
    void (async () => {
      const found = new Map<number, Delivery>();
      for (const batch of batches) {
        const stored = loadDelivery(CONTRACT_ID, id, batch.digest);
        const delivery =
          stored && (await verifyDelivery(stored.tiles, batch)) ? stored : await fromSample(id, job, batch).catch(() => undefined);
        if (delivery) found.set(batch.n, delivery);
      }
      if (current) setDeliveries(found);
    })();
    return () => {
      current = false;
    };
  }, [id, key]);

  /** Accepts a file only if it matches one of the recorded batches. */
  const add = useCallback(
    async (delivery: Delivery): Promise<number> => {
      for (const batch of batches ?? []) {
        if (delivery.job === String(id) && delivery.contract === CONTRACT_ID && (await verifyDelivery(delivery.tiles, batch))) {
          saveDelivery(delivery, batch.digest);
          setDeliveries((old) => new Map(old).set(batch.n, delivery));
          return batch.n;
        }
      }
      throw new Error("This file does not match any delivery recorded for this job, so it is not shown.");
    },
    [id, batches],
  );

  return { deliveries, add };
}
