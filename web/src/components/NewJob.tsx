import { StrKey } from "@stellar/stellar-sdk";
import { useEffect, useState } from "react";
import type { Identity } from "../identity.ts";
import { XLM_TOKEN } from "../lib/config.ts";
import { fileHash, previewOf, sampleFile } from "../lib/images.ts";
import { TileRace } from "../lib/race.ts";
import { saveFrame } from "../lib/store.ts";
import { formatXlm, gridFor, parseXlm, TILE_CHOICES } from "../lib/tiles.ts";
import { useAction } from "../useAction.ts";
import { Status } from "./common.tsx";
import { FrameBoard } from "./FrameBoard.tsx";

export function NewJob({ identity }: { identity: Identity }) {
  const [frame, setFrame] = useState<{ hash: string; preview: string; name: string }>();
  const [tiles, setTiles] = useState<number>(12);
  const [rate, setRate] = useState("1");
  const [revision, setRevision] = useState("1");
  const [provider, setProvider] = useState("");
  const action = useAction();
  const demoProvider = identity.demo?.provider.address;

  const readFrame = (file: File) =>
    action.run("Reading the frame", async () =>
      setFrame({ hash: await fileHash(file), preview: await previewOf(file), name: file.name }),
    );
  // the sample frame is the default
  useEffect(() => {
    void sampleFile("frame.png").then(readFrame);
  }, []);
  useEffect(() => {
    if (identity.mode === "demo" && demoProvider) setProvider((p) => p || demoProvider);
  }, [identity.mode, demoProvider]);

  let amount: bigint | undefined;
  try {
    amount = parseXlm(rate);
  } catch {
    amount = undefined;
  }

  const create = () =>
    action.run("Creating the job", async (onHash) => {
      const studio = identity.signer;
      if (!studio) throw new Error("Create demo keys or connect a wallet first.");
      if (identity.mode === "demo" && identity.role !== "studio") throw new Error("Switch to Studio: the studio creates the job.");
      if (!frame) throw new Error("Choose a frame image.");
      if (!StrKey.isValidEd25519PublicKey(provider.trim())) throw new Error("Enter the provider's account address (it starts with G).");
      if (!/^\d{1,9}$/.test(revision)) throw new Error("The revision is a whole number.");
      saveFrame(frame.hash, frame.preview);
      const { id } = await new TileRace().createJob(
        studio,
        { provider: provider.trim(), token: XLM_TOKEN, rate: parseXlm(rate), tiles, frame: frame.hash, revision: Number(revision) },
        onHash,
      );
      location.hash = `#/job/${id}`;
    });

  const { cols, rows } = gridFor(tiles);
  return (
    <div className="columns">
      <section>
        <h1>New job</h1>
        <p>The studio signs. The terms cannot be changed later; a new frame or revision is a new job.</p>
        <label>
          Frame image (the built-in sample is preselected)
          <input type="file" accept="image/png,image/jpeg,image/webp" onChange={(e) => e.target.files?.[0] && readFrame(e.target.files[0])} />
        </label>
        <label>
          Tiles
          <select value={tiles} onChange={(e) => setTiles(Number(e.target.value))}>
            {TILE_CHOICES.map((n) => (
              <option key={n} value={n}>
                {n} ({gridFor(n).cols} × {gridFor(n).rows})
              </option>
            ))}
          </select>
        </label>
        <label>
          Price per tile (XLM)
          <input value={rate} onChange={(e) => setRate(e.target.value)} inputMode="decimal" />
        </label>
        <label>
          Frame revision
          <input value={revision} onChange={(e) => setRevision(e.target.value)} inputMode="numeric" />
        </label>
        <label>
          Provider's account
          <input value={provider} onChange={(e) => setProvider(e.target.value)} placeholder="G…" spellCheck={false} />
        </label>
        <p className="total">
          {amount ? `At most ${formatXlm(amount * BigInt(tiles))} XLM for the whole frame` : "Enter a price"}
        </p>
        <button type="button" disabled={!!action.busy || !identity.signer} onClick={create}>
          Create job
        </button>
        {!identity.signer && <p className="fine">Create demo keys or connect a wallet above to sign.</p>}
        <Status action={action} />
      </section>
      <section>
        <h2>
          {frame?.name ?? "Frame"}, {cols} × {rows}
        </h2>
        <FrameBoard tiles={tiles} state={() => "open"} frame={frame?.preview} />
      </section>
    </div>
  );
}
