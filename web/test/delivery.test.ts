import { describe, expect, it } from "vitest";
import { mergeEvents, paidContent, parseDelivery } from "../src/lib/delivery.ts";
import type { Batch, ChainEvent } from "../src/lib/types.ts";

const a = "11".repeat(32);
const b = "22".repeat(32);
const file = { app: "tile-race", version: 1, contract: "CABC", job: "3", tiles: [{ tile: 1, hash: a }] };

describe("delivery files", () => {
  it("reads a file the app wrote", () => {
    expect(parseDelivery(JSON.stringify(file))).toEqual(file);
  });

  it("refuses anything else", () => {
    for (const bad of [
      "not json",
      JSON.stringify({ ...file, app: "other" }),
      JSON.stringify({ ...file, tiles: [{ tile: 65, hash: a }] }),
      JSON.stringify({ ...file, tiles: [{ tile: 1, hash: "zz" }] }),
      JSON.stringify({ ...file, tiles: [] }),
      JSON.stringify({ ...file, image: "https://example.com/x.png" }),
    ]) {
      expect(() => parseDelivery(bad)).toThrow(/delivery file/);
    }
  });
});

describe("paid content", () => {
  const batch = (n: number, newMask: bigint, approved: boolean): Batch => ({
    n, mask: 0b11n, digest: "", approved, newMask, paid: 0n, submittedLedger: 1, approvedLedger: approved ? 2 : 0,
  });

  it("takes each tile from the batch that was paid for it", () => {
    const deliveries = new Map([
      [1, [{ tile: 1, hash: a }]],
      [2, [{ tile: 1, hash: b }, { tile: 2, hash: b }]],
      [3, [{ tile: 3, hash: a }]],
    ]);
    const paid = paidContent([batch(1, 0b01n, true), batch(2, 0b10n, true), batch(3, 0n, false)], deliveries);
    expect([...paid]).toEqual([[1, a], [2, b]]);
  });
});

describe("events", () => {
  it("joins the recorded and live copies without doubles", () => {
    const event = (tx: string): ChainEvent => ({ type: "created", batch: 0, ledger: 1, tx, time: "", amount: 0n, newMask: 0n });
    expect(mergeEvents([event("x"), event("y")], [event("y"), event("z")]).map((e) => e.tx)).toEqual(["x", "y", "z"]);
  });
});
