/** The provider's side: drop the render, check the tiles, record the delivery. */
import { useState } from "react";
import { buildDelivery } from "../lib/delivery-build.ts";
import type { Delivery } from "../lib/delivery.ts";
import { sampleFile, slice, type Sliced } from "../lib/images.ts";
import type { Signer } from "../lib/signer.ts";
import { saveDelivery } from "../lib/store.ts";
import { ranges } from "../lib/tiles.ts";
import type { Job } from "../lib/types.ts";
import { useAction } from "../useAction.ts";
import { race } from "../useJob.ts";
import sample from "../../public/sample/deliveries.json" with { type: "json" };
import { Status } from "./common.tsx";
import { FrameBoard, stateOf } from "./FrameBoard.tsx";

export function downloadDelivery(delivery: Delivery) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(delivery)], { type: "application/json" }));
  const link = Object.assign(document.createElement("a"), { href: url, download: `tile-race-job-${delivery.job}-delivery.json` });
  link.click();
  URL.revokeObjectURL(url);
}

interface Props {
  id: bigint;
  job: Job;
  provider: Signer;
  frame?: string;
  onDone(): Promise<void>;
}

export function SubmitPanel({ id, job, provider, frame, onDone }: Props) {
  const [render, setRender] = useState<Sliced>();
  const [picked, setPicked] = useState(new Set<number>());
  const [sent, setSent] = useState<Delivery>();
  const action = useAction();
  const tiles = [...picked].sort((a, b) => a - b);

  const load = (file: Promise<File>) =>
    action.run("Cutting the render into tiles", async () => {
      const sliced = await slice(await file, job.tiles);
      setRender(sliced);
      setPicked(new Set(sliced.tiles.filter((t) => !t.blank).map((t) => t.tile)));
      setSent(undefined);
    });

  const submit = () =>
    action.run("Recording the delivery", async (onHash) => {
      const built = await buildDelivery(id, tiles, render);
      await race.submitBatch(provider, id, built.mask, built.digest, onHash);
      onHash(""); // confirmed: what is left is reading the job again
      saveDelivery(built.delivery, built.digest);
      setSent(built.delivery);
      setPicked(new Set());
      setRender(undefined);
      await onDone();
    });

  const toggle = (tile: number) =>
    setPicked((old) => {
      const next = new Set(old);
      if (!next.delete(tile)) next.add(tile);
      return next;
    });

  return (
    <section className="panel" aria-label="Deliver tiles">
      <h2>Deliver tiles</h2>
      <label>
        Your render (blank, transparent tiles count as not delivered)
        <input type="file" accept="image/png,image/webp,image/jpeg" onChange={(e) => e.target.files?.[0] && load(Promise.resolve(e.target.files[0]))} />
      </label>
      {job.frame === sample.frame && job.tiles === 12 && (
        <p>
          <button type="button" className="quiet" onClick={() => load(sampleFile("render-first.png"))}>
            Use sample render (tiles 1–6)
          </button>{" "}
          <button type="button" className="quiet" onClick={() => load(sampleFile("render-retry.png"))}>
            Use sample retry (tiles 3–8)
          </button>
        </p>
      )}
      <p className="fine">Tick or untick tiles on the grid. Gold tiles you pick are not paid yet.</p>
      <FrameBoard
        tiles={job.tiles}
        state={(t) => stateOf(t, job.covered, picked.has(t) ? { mask: 1n << BigInt(t - 1), newMask: 0n, approved: false } : undefined)}
        frame={frame ?? render?.preview}
        render={render?.preview}
        picked={picked}
        onPick={toggle}
      />
      <button type="button" disabled={!!action.busy || tiles.length === 0} onClick={submit}>
        Record delivery of tiles {ranges(tiles)}
      </button>
      {sent && (
        <p className="ok">
          Recorded. Send the studio the job link and this file, so it can see your render:{" "}
          <button type="button" className="quiet" onClick={() => downloadDelivery(sent)}>
            Download delivery file
          </button>
        </p>
      )}
      <Status action={action} />
    </section>
  );
}
