/** A job as the chain has it now. */
import { useCallback, useEffect, useRef, useState } from "react";
import deployment from "../../deployments/testnet.json" with { type: "json" };
import { mergeEvents } from "./lib/delivery.ts";
import { explain } from "./lib/errors.ts";
import { TileRace } from "./lib/race.ts";
import type { Batch, ChainEvent, Job } from "./lib/types.ts";

export const race = new TileRace();

function recorded(id: bigint): ChainEvent[] {
  if (!("recorded" in deployment) || BigInt(deployment.recorded.job) !== id) return [];
  return deployment.recorded.events.map((e) => ({ ...(e as unknown as ChainEvent), amount: BigInt(e.amount), newMask: BigInt(e.newMask) }));
}

export interface Loaded {
  job: Job;
  batches: Batch[];
  events: ChainEvent[];
}

export function useJob(id: bigint) {
  const [data, setData] = useState<Loaded>();
  const [error, setError] = useState<string>();
  const latest = useRef(0);

  const refresh = useCallback(async () => {
    const run = ++latest.current;
    try {
      const job = await race.job(id);
      const batches = await race.batches(job, id);
      if (run !== latest.current) return;
      setData((old) => ({ job, batches, events: old?.events ?? recorded(id) }));
      setError(undefined);
      // hashes arrive after the state: the page does not wait for them
      const live = await race.events(job, id).catch(() => []);
      if (run === latest.current) setData({ job, batches, events: mergeEvents(recorded(id), live) });
    } catch (e) {
      if (run === latest.current) setError(explain(e instanceof Error ? e.message : String(e)));
    }
  }, [id]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  return { data, error, refresh };
}
