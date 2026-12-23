/** The whole story in one click, with real transactions from two fresh roles. */
import { useState } from "react";
import type { Identity } from "../identity.ts";
import { XLM_TOKEN } from "../lib/config.ts";
import { buildDelivery } from "../lib/delivery-build.ts";
import { sampleFile, slice } from "../lib/images.ts";
import { saveDelivery } from "../lib/store.ts";
import { formatXlm, parseXlm, ranges, tilesIn } from "../lib/tiles.ts";
import { useAction } from "../useAction.ts";
import { race } from "../useJob.ts";
import sample from "../../public/sample/deliveries.json" with { type: "json" };
import { Status, Tx } from "./common.tsx";
import { FrameBoard, Legend, stateOf } from "./FrameBoard.tsx";

interface Step {
  label: string;
  hash: string;
}

interface Board {
  covered: bigint;
  shown?: { mask: bigint; newMask: bigint; approved: boolean };
  render?: string;
  paid: bigint;
  headline: string;
}

const START: Board = { covered: 0n, paid: 0n, headline: "Twelve tiles, 1 XLM each. Nothing paid yet." };

export function Demo({ identity }: { identity: Identity }) {
  const [board, setBoard] = useState<Board>(START);
  const [steps, setSteps] = useState<Step[]>([]);
  const [jobId, setJobId] = useState<bigint>();
  const [done, setDone] = useState(false);
  const action = useAction();
  const frame = `${import.meta.env.BASE_URL}sample/frame.png`;

  const start = () =>
    action.run("Running the demo", async (onHash) => {
      setBoard(START);
      setSteps([]);
      setJobId(undefined);
      setDone(false);
      const { studio, provider } = await identity.createDemo();
      const log = (label: string, hash: string) => setSteps((old) => [...old, { label, hash }]);

      const created = await race.createJob(
        studio,
        { provider: provider.address, token: XLM_TOKEN, rate: parseXlm("1"), tiles: 12, frame: sample.frame, revision: 1 },
        onHash,
      );
      setJobId(created.id);
      log(`Studio creates job ${created.id}`, created.hash);

      let covered = 0n;
      let paid = 0n;
      const round = async (file: "render-first.png" | "render-retry.png", name: string) => {
        const render = await slice(await sampleFile(file), 12);
        const built = await buildDelivery(created.id, render.tiles.filter((t) => !t.blank).map((t) => t.tile), render);
        const tiles = ranges(tilesIn(built.mask));
        const batch = await race.submitBatch(provider, created.id, built.mask, built.digest, onHash);
        saveDelivery(built.delivery, built.digest);
        log(`Provider records ${name}: tiles ${tiles}`, batch.hash);

        const quote = await race.quote(created.id, batch.n);
        const shown = { mask: built.mask, newMask: quote.newMask, approved: false };
        setBoard({ covered, shown, render: render.preview, paid, headline: `The ${name} covers ${tiles}. Due: ${formatXlm(quote.amount)} XLM.` });

        const approved = await race.approveBatch(studio, created.id, batch.n, quote.amount, onHash);
        covered |= built.mask;
        paid += approved.amount;
        const after = { ...shown, approved: true };
        setBoard({ covered, shown: after, render: render.preview, paid, headline: `Approved: ${formatXlm(approved.amount)} XLM for tiles ${ranges(tilesIn(quote.newMask))}.` });
        log(`Studio approves: pays ${formatXlm(approved.amount)} XLM`, approved.hash);
        return { n: batch.n, shown: after, render: render.preview };
      };

      await round("render-first.png", "first render");
      const retry = await round("render-retry.png", "retry");

      const repeat = await race.approveBatch(studio, created.id, retry.n, 0n, onHash);
      log(`Studio sends the same approval again: pays ${formatXlm(repeat.amount)} XLM`, repeat.hash);
      setBoard({ covered, shown: retry.shown, render: retry.render, paid, headline: `Same approval again: ${formatXlm(repeat.amount)} XLM. 8 tiles, 8 XLM, nothing paid twice.` });
      setDone(true);
    });

  return (
    <div className="columns">
      <section>
        <h1>One-click demo</h1>
        <p className="headline" data-testid="headline">{board.headline}</p>
        <FrameBoard tiles={12} state={(t) => stateOf(t, board.covered, board.shown)} frame={frame} render={board.render} />
        <Legend />
      </section>
      <section className="panel">
        <p>
          Creates throwaway studio and provider keys, funds them with Friendbot and sends six real Testnet transactions. It takes
          under a minute.
        </p>
        <button type="button" disabled={!!action.busy} onClick={start}>
          {done ? "Run again" : "Run demo"}
        </button>
        <p className="totals">
          Paid to provider: <strong data-testid="demo-paid">{formatXlm(board.paid)} XLM</strong>
        </p>
        <ol className="log">
          {steps.map((s) => (
            <li key={s.hash}>
              {s.label} <Tx hash={s.hash} />
            </li>
          ))}
        </ol>
        <Status action={action} />
        {done && (
          <p className="ok" data-testid="demo-done">
            <a href={`#/job/${jobId}`}>Open job {String(jobId)}</a> to see its history and download the CSV.
          </p>
        )}
      </section>
    </div>
  );
}
