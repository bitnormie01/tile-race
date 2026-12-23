import { useState } from "react";
import deployment from "../../../deployments/testnet.json" with { type: "json" };
import { CONTRACT_ID, contractUrl } from "../lib/config.ts";
import { maskOf } from "../lib/tiles.ts";
import { short } from "./common.tsx";
import { FrameBoard, stateOf } from "./FrameBoard.tsx";

// the picture of the problem: 1-6 already paid, a retry delivering 3-8
const PAID = maskOf([1, 2, 3, 4, 5, 6]);
const RETRY = { mask: maskOf([3, 4, 5, 6, 7, 8]), newMask: 0n, approved: false };

export function Home() {
  const [id, setId] = useState("");
  return (
    <>
      <section className="hero">
        <div>
        <h1>Pay for the new tiles. Not the same tiles twice.</h1>
        <p>
          A render stalls, the studio restarts it, and the second delivery overlaps the first. Tile Race records which tiles of a
          frame have already been accepted, so the retry pays only for what is new. Payments are real Stellar Testnet XLM, sent
          from studio to provider by a contract that holds nothing.
        </p>
        <p className="actions">
          <a className="button" href="#/demo">
            Run the one-click demo
          </a>
          <a className="button secondary" href="#/new">
            Start a job
          </a>
          {"recorded" in deployment && (
            <a className="button secondary" href={`#/job/${deployment.recorded.job}`}>
              See a recorded job (no wallet)
            </a>
          )}
        </p>
        </div>
        <figure>
          <FrameBoard tiles={12} state={(t) => stateOf(t, PAID, RETRY)} frame={`${import.meta.env.BASE_URL}sample/frame.png`} />
          <figcaption>
            Tiles 1–6 are paid. A retry delivers 3–8. Only <strong>7 and 8</strong> are new, so it costs 2, not 6.
          </figcaption>
        </figure>
      </section>
      <ol className="steps">
        <li>
          <strong>Studio</strong> fixes the frame, grid, price per tile and provider, then shares the job link.
        </li>
        <li>
          <strong>Provider</strong> drops the render. The tiles that have content are recorded on chain.
        </li>
        <li>
          <strong>Studio</strong> sees what is new on the picture, with the exact amount, and approves.
        </li>
      </ol>
      <form
        className="open"
        onSubmit={(e) => {
          e.preventDefault();
          if (/^\d+$/.test(id)) location.hash = `#/job/${id}`;
        }}
      >
        <label>
          Open a job by number <input value={id} onChange={(e) => setId(e.target.value)} inputMode="numeric" />
        </label>
        <button type="submit">Open</button>
      </form>
      <p className="fine">
        Contract{" "}
        <a className="mono" href={contractUrl(CONTRACT_ID)} target="_blank" rel="noreferrer">
          {short(CONTRACT_ID)}
        </a>
        . Testnet only. Not audited. The contract cannot see pixels: accepting a delivery is the studio's decision.
      </p>
    </>
  );
}
