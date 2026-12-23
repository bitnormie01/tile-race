import { describe, expect, it } from "vitest";
import { buildHistory, toCsv } from "../src/lib/history.ts";
import { maskOf } from "../src/lib/tiles.ts";
import type { Batch, ChainEvent, Job } from "../src/lib/types.ts";

const job: Job = {
  studio: "GSTUDIO", provider: "GPROVIDER", token: "CTOKEN", rate: 10_000_000n, tiles: 12,
  frame: "aa".repeat(32), revision: 1, covered: maskOf([1, 2, 3, 4, 5, 6, 7, 8]), batches: 3,
  paid: 80_000_000n, created: 100,
};
const batch = (over: Partial<Batch>): Batch => ({
  n: 1, mask: 0n, digest: "bb".repeat(32), approved: false, newMask: 0n, paid: 0n,
  submittedLedger: 101, approvedLedger: 0, ...over,
});
const batches = [
  batch({ n: 1, mask: maskOf([1, 2, 3, 4, 5, 6]), newMask: maskOf([1, 2, 3, 4, 5, 6]), approved: true, paid: 60_000_000n, approvedLedger: 102 }),
  batch({ n: 2, mask: maskOf([3, 4, 5, 6, 7, 8]), newMask: maskOf([7, 8]), approved: true, paid: 20_000_000n, submittedLedger: 103, approvedLedger: 104 }),
  batch({ n: 3, mask: maskOf([9]), submittedLedger: 106 }),
];
const event = (over: Partial<ChainEvent>): ChainEvent => ({
  type: "approved", batch: 2, ledger: 104, tx: "t", time: "2026-12-23T10:00:00Z", amount: 0n, newMask: 0n, ...over,
});

describe("history", () => {
  it("is complete from contract storage alone", () => {
    const rows = buildHistory(job, batches, []);
    expect(rows.map((r) => [r.type, r.batch, r.ledger])).toEqual([
      ["created", 0, 100], ["submitted", 1, 101], ["approved", 1, 102],
      ["submitted", 2, 103], ["approved", 2, 104], ["submitted", 3, 106],
    ]);
    expect(rows[4]).toMatchObject({ newTiles: [7, 8], amount: 20_000_000n, tx: undefined });
  });

  it("attaches transaction hashes and keeps repeat approvals", () => {
    const rows = buildHistory(job, batches, [
      event({ tx: "pay", amount: 20_000_000n, newMask: maskOf([7, 8]) }),
      event({ tx: "repeat", ledger: 105 }),
    ]);
    expect(rows.find((r) => r.type === "approved" && r.batch === 2)?.tx).toBe("pay");
    const repeat = rows.find((r) => r.tx === "repeat");
    expect(repeat).toMatchObject({ type: "approved", batch: 2, ledger: 105, amount: 0n, newTiles: [] });
    expect(rows.indexOf(repeat!)).toBe(5);
  });

  it("exports one line per step", () => {
    const csv = toCsv(7n, buildHistory(job, batches, []));
    const lines = csv.trim().split("\r\n");
    expect(lines[0]).toBe("job,step,batch,delivered_tiles,newly_paid_tiles,amount_xlm,ledger,time,transaction");
    expect(lines).toHaveLength(7);
    expect(lines[5]).toBe('7,approved,2,"3–8","7–8",2,104,,');
  });
});
