import { useEffect, useState } from "react";
import type { Identity } from "../identity.ts";
import { paidContent, parseDelivery } from "../lib/delivery.ts";
import { compareWithPaid } from "../lib/digest.ts";
import { fileHash, previewOf, sampleFile } from "../lib/images.ts";
import { loadFrame, saveFrame } from "../lib/store.ts";
import { countTiles, formatXlm, gridFor, ranges, tilesIn } from "../lib/tiles.ts";
import type { Batch } from "../lib/types.ts";
import { useAction } from "../useAction.ts";
import { useDeliveries } from "../useDeliveries.ts";
import { race, useJob } from "../useJob.ts";
import sample from "../../public/sample/deliveries.json" with { type: "json" };
import { Account, short, Status } from "./common.tsx";
import { FrameBoard, Legend, stateOf } from "./FrameBoard.tsx";
import { History } from "./History.tsx";
import { SubmitPanel } from "./SubmitPanel.tsx";

export function JobView({ id, identity }: { id: bigint; identity: Identity }) {
  const { data, error, refresh } = useJob(id);
  const { deliveries, add } = useDeliveries(id, data?.job, data?.batches);
  const [chosen, setChosen] = useState<number>();
  const [frame, setFrame] = useState<string>();
  const [copied, setCopied] = useState(false);
  const action = useAction();
  const job = data?.job;

  useEffect(() => {
    if (!job) return;
    if (job.frame === sample.frame) void sampleFile("frame.png").then(previewOf).then(setFrame);
    else setFrame(loadFrame(job.frame));
  }, [job?.frame]);

  if (error) return <p className="error" role="alert">{error}</p>;
  if (!data || !job) return <p className="pending"><span className="spinner" /> Reading job {String(id)} from Testnet…</p>;

  const { batches } = data;
  const shown: Batch | undefined =
    batches.find((b) => b.n === chosen) ?? batches.find((b) => !b.approved) ?? batches.at(-1);
  const signer = identity.signer;
  const isStudio = signer?.address === job.studio;
  const isProvider = signer?.address === job.provider;

  const fresh = shown ? (shown.approved ? shown.newMask : shown.mask & ~job.covered) : 0n;
  const again = shown ? shown.mask & ~fresh : 0n;
  const due = job.rate * BigInt(countTiles(shown && !shown.approved ? fresh : 0n));

  // content of re-delivered tiles against what was paid for, where the files are known
  const paid = paidContent(batches.filter((b) => b.n !== shown?.n), new Map([...deliveries].map(([n, d]) => [n, d.tiles])));
  const delivery = shown && deliveries.get(shown.n);
  const comparisons = tilesIn(again).map((tile) => {
    const hash = delivery?.tiles.find((t) => t.tile === tile)?.hash;
    return { tile, result: hash ? compareWithPaid(tile, hash, paid) : ("unknown" as const) };
  });
  const group = (result: string) => comparisons.filter((c) => c.result === result).map((c) => c.tile);
  const notes = new Map(comparisons.filter((c) => c.result === "different").map((c) => [c.tile, "changed"]));

  const approve = () =>
    action.run(due > 0n ? `Approving ${formatXlm(due)} XLM` : "Sending an approval that pays 0", async (onHash) => {
      await race.approveBatch(signer!, id, shown!.n, due, onHash);
      onHash(""); // confirmed: what is left is reading the job again
      setChosen(shown!.n);
      await refresh();
    });

  const attach = (file: File) =>
    action.run("Checking the delivery file", async () => setChosen(await add(parseDelivery(await file.text()))));

  const loadFrameFile = (file: File) =>
    action.run("Checking the frame", async () => {
      if ((await fileHash(file)) !== job.frame) throw new Error("That is not the frame this job was created with.");
      const preview = await previewOf(file);
      saveFrame(job.frame, preview);
      setFrame(preview);
    });

  return (
    <>
      <header className="jobhead">
        <h1>
          Job {String(id)}, revision {job.revision}
        </h1>
        <p>
          Studio <Account id={job.studio} /> pays provider <Account id={job.provider} /> {formatXlm(job.rate)} XLM per new tile of
          a {gridFor(job.tiles).cols} × {gridFor(job.tiles).rows} frame (<span title={job.frame} className="mono">{short(job.frame)}</span>).
        </p>
        <p className="totals" data-testid="totals">
          <strong>{countTiles(job.covered)}</strong> of {job.tiles} tiles paid, <strong>{formatXlm(job.paid)} XLM</strong> sent.
        </p>
        <button
          type="button"
          className="quiet"
          onClick={() => void navigator.clipboard.writeText(location.href).then(() => setCopied(true))}
        >
          {copied ? "Link copied" : "Copy job link"}
        </button>
      </header>

      <div className="columns">
        <section>
          {batches.length > 0 && (
            <nav className="batches" aria-label="Deliveries">
              {batches.map((b) => (
                <button key={b.n} type="button" className={b.n === shown?.n ? "on" : "quiet"} onClick={() => setChosen(b.n)}>
                  #{b.n} tiles {ranges(tilesIn(b.mask))} · {b.approved ? `paid ${formatXlm(b.paid)}` : "waiting"}
                </button>
              ))}
            </nav>
          )}
          <FrameBoard
            tiles={job.tiles}
            state={(t) => stateOf(t, job.covered, shown)}
            frame={frame}
            render={delivery?.image}
            notes={notes}
          />
          <Legend />
          {!frame && (
            <label>
              This browser does not have the frame image. Load it to see it here (it is checked against the hash on chain).
              <input type="file" accept="image/*" onChange={(e) => e.target.files?.[0] && loadFrameFile(e.target.files[0])} />
            </label>
          )}
        </section>

        <section className="panel" aria-label="Review">
          {!shown ? (
            <>
              <h2>No delivery yet</h2>
              <p>The provider records one from this page. Send them the job link.</p>
            </>
          ) : (
            <>
              <h2>
                Delivery #{shown.n}: tiles {ranges(tilesIn(shown.mask))}
              </h2>
              <dl>
                <dt>{shown.approved ? "Newly paid" : "New"}</dt>
                <dd data-testid="new-tiles">{ranges(tilesIn(fresh))}</dd>
                <dt>Already paid, adds 0</dt>
                <dd data-testid="again-tiles">{ranges(tilesIn(again))}</dd>
                <dt>{shown.approved ? "Paid" : "Amount due"}</dt>
                <dd className="amount" data-testid="amount">{formatXlm(shown.approved ? shown.paid : due)} XLM</dd>
              </dl>
              {again > 0n && (
                <p className="compare" data-testid="compare">
                  {delivery ? (
                    <>
                      {group("identical").length > 0 && <>Same content as paid for: {ranges(group("identical"))}. </>}
                      {group("different").length > 0 && <strong>Different content: {ranges(group("different"))}. </strong>}
                      {group("unknown").length > 0 && <>No file to compare: {ranges(group("unknown"))}.</>}
                    </>
                  ) : (
                    "Load the provider's delivery file to compare the re-delivered tiles."
                  )}
                </p>
              )}
              <button type="button" disabled={!!action.busy || !isStudio} onClick={approve}>
                {shown.approved ? "Send approval again (pays 0)" : `Approve and pay ${formatXlm(due)} XLM`}
              </button>
              {!isStudio && <p className="fine">Only the studio account {short(job.studio)} can approve.</p>}
              <label className="attach">
                Provider's delivery file
                <input type="file" accept="application/json,.json" onChange={(e) => e.target.files?.[0] && attach(e.target.files[0])} />
              </label>
              {delivery && <p className="ok" data-testid="verified">Delivery file matches the digest recorded on chain.</p>}
            </>
          )}
          <Status action={action} />
        </section>
      </div>

      {isProvider ? (
        <SubmitPanel id={id} job={job} provider={signer} frame={frame} onDone={async () => { setChosen(undefined); await refresh(); }} />
      ) : (
        <p className="note-role">
          {signer
            ? <>To deliver tiles, sign as the provider <Account id={job.provider} />. You are signing as <Account id={signer.address} />.</>
            : "You are reading this job. Signing needs the studio's or the provider's account."}
        </p>
      )}

      <History id={id} data={data} />
    </>
  );
}
