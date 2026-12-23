/**
 * The job's ledger of steps. Contract storage alone gives every step and amount;
 * events add transaction hashes, times and repeat approvals, while the RPC still
 * holds them.
 */
import { formatXlm, ranges, tilesIn } from "./tiles.ts";
import type { Batch, ChainEvent, Job } from "./types.ts";

export interface HistoryRow {
  type: ChainEvent["type"];
  batch: number;
  ledger: number;
  delivered: number[];
  newTiles: number[];
  amount: bigint;
  tx?: string;
  time?: string;
}

export function buildHistory(job: Job, batches: Batch[], events: ChainEvent[]): HistoryRow[] {
  const unused = new Set(events);
  const row = (type: ChainEvent["type"], batch: number, ledger: number, rest: Partial<HistoryRow>): HistoryRow => {
    const event = [...unused].find((e) => e.type === type && e.batch === batch && e.ledger === ledger);
    if (event) unused.delete(event);
    return { type, batch, ledger, delivered: [], newTiles: [], amount: 0n, tx: event?.tx, time: event?.time, ...rest };
  };

  const rows = [row("created", 0, job.created, {})];
  for (const b of batches) {
    const delivered = tilesIn(b.mask);
    rows.push(row("submitted", b.n, b.submittedLedger, { delivered }));
    if (b.approved) {
      rows.push(row("approved", b.n, b.approvedLedger, { delivered, newTiles: tilesIn(b.newMask), amount: b.paid }));
    }
  }
  // what is left over are repeat approvals, which change no storage
  for (const e of unused) {
    if (e.type !== "approved") continue;
    const delivered = tilesIn(batches.find((b) => b.n === e.batch)?.mask ?? 0n);
    rows.push({ type: e.type, batch: e.batch, ledger: e.ledger, delivered, newTiles: tilesIn(e.newMask), amount: e.amount, tx: e.tx, time: e.time });
  }
  return rows.sort((a, b) => a.ledger - b.ledger || a.batch - b.batch);
}

const quoted = (text: string): string => `"${text}"`;

export function toCsv(jobId: bigint, rows: HistoryRow[]): string {
  const header = "job,step,batch,delivered_tiles,newly_paid_tiles,amount_xlm,ledger,time,transaction";
  const lines = rows.map((r) =>
    [
      jobId,
      r.type,
      r.batch || "",
      r.delivered.length ? quoted(ranges(r.delivered)) : "",
      r.newTiles.length ? quoted(ranges(r.newTiles)) : "",
      r.type === "approved" ? formatXlm(r.amount) : "",
      r.ledger,
      r.time ?? "",
      r.tx ?? "",
    ].join(","),
  );
  return `${[header, ...lines].join("\r\n")}\r\n`;
}
