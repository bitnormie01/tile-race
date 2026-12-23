/** Typed calls to the Tile Race contract. */
import { Address, Contract, nativeToScVal, scValToNative, xdr } from "@stellar/stellar-sdk";
import { Chain } from "./chain.ts";
import { CONTRACT_ID } from "./config.ts";
import { fromHex, toHex } from "./digest.ts";
import { RaceError } from "./errors.ts";
import type { Signer } from "./signer.ts";
import type { Batch, ChainEvent, Job, Quote } from "./types.ts";

const address = (a: string) => new Address(a).toScVal();
const u32 = (n: number) => nativeToScVal(n, { type: "u32" });
const u64 = (n: bigint) => nativeToScVal(n, { type: "u64" });
const i128 = (n: bigint) => nativeToScVal(n, { type: "i128" });
const bytes32 = (hex: string) => nativeToScVal(fromHex(hex), { type: "bytes" });

export interface NewJob {
  provider: string;
  token: string;
  rate: bigint;
  tiles: number;
  frame: string;
  revision: number;
}

type Pending = (hash: string) => void;

export class TileRace {
  readonly chain: Chain;
  private readonly contract = new Contract(CONTRACT_ID);

  constructor(chain: Chain = new Chain()) {
    this.chain = chain;
  }

  call(method: string, ...args: xdr.ScVal[]): xdr.Operation {
    return this.contract.call(method, ...args);
  }

  async createJob(studio: Signer, job: NewJob, onHash?: Pending): Promise<{ id: bigint; hash: string }> {
    const sent = await this.chain.send(
      studio,
      [
        this.call(
          "create_job",
          address(studio.address),
          address(job.provider),
          address(job.token),
          i128(job.rate),
          u32(job.tiles),
          bytes32(job.frame),
          u32(job.revision),
        ),
      ],
      onHash,
    );
    return { id: sent.returned as bigint, hash: sent.hash };
  }

  async submitBatch(provider: Signer, job: bigint, mask: bigint, digest: string, onHash?: Pending) {
    const sent = await this.chain.send(provider, [this.call("submit_batch", u64(job), u64(mask), bytes32(digest))], onHash);
    return { n: sent.returned as number, hash: sent.hash };
  }

  approveOperation(job: bigint, batch: number, maxPay: bigint): xdr.Operation {
    return this.call("approve_batch", u64(job), u32(batch), i128(maxPay));
  }

  async approveBatch(studio: Signer, job: bigint, batch: number, maxPay: bigint, onHash?: Pending) {
    const sent = await this.chain.send(studio, [this.approveOperation(job, batch, maxPay)], onHash);
    return { amount: sent.returned as bigint, hash: sent.hash };
  }

  async job(id: bigint): Promise<Job> {
    const raw = (await this.chain.read(this.call("job", u64(id)))) as Omit<Job, "frame"> & { frame: Uint8Array };
    return { ...raw, frame: toHex(raw.frame) };
  }

  async batch(job: bigint, n: number): Promise<Batch> {
    const raw = (await this.chain.read(this.call("batch", u64(job), u32(n)))) as {
      mask: bigint;
      digest: Uint8Array;
      approved: boolean;
      new_mask: bigint;
      paid: bigint;
      submitted_ledger: number;
      approved_ledger: number;
    };
    return {
      n,
      mask: raw.mask,
      digest: toHex(raw.digest),
      approved: raw.approved,
      newMask: raw.new_mask,
      paid: raw.paid,
      submittedLedger: raw.submitted_ledger,
      approvedLedger: raw.approved_ledger,
    };
  }

  async batches(job: Job, id: bigint): Promise<Batch[]> {
    // the newest 50 are enough for any real frame and bound the page's requests
    const first = Math.max(1, job.batches - 49);
    return Promise.all(Array.from({ length: job.batches - first + 1 }, (_, i) => this.batch(id, first + i)));
  }

  async quote(job: bigint, n: number): Promise<Quote> {
    const raw = (await this.chain.read(this.call("quote", u64(job), u32(n)))) as { new_mask: bigint; amount: bigint };
    return { newMask: raw.new_mask, amount: raw.amount };
  }

  /**
   * The job's events from its creation ledger, or from the oldest ledger the RPC
   * still holds. Older steps then show without a transaction hash.
   */
  async events(job: Job, id: bigint): Promise<ChainEvent[]> {
    const server = this.chain.server;
    const health = await server.getHealth();
    const start = Math.max(job.created, health.oldestLedger + 2);
    const filters = [{ type: "contract" as const, contractIds: [CONTRACT_ID], topics: [["*", u64(id).toXdr("base64")]] }];
    const found: ChainEvent[] = [];
    let cursor: string | undefined;
    // the RPC scans at most 10,000 ledgers per request
    for (let page = 0; page < 20; page += 1) {
      const got = await server.getEvents(cursor ? { filters, cursor, limit: 100 } : { filters, startLedger: start, limit: 100 });
      for (const event of got.events) found.push(toEvent(event));
      cursor = got.cursor;
      const reached = Number(BigInt(cursor.split("-")[0]!) >> 32n);
      if (got.events.length < 100 && reached >= got.latestLedger - 1) break;
    }
    return found;
  }
}

function toEvent(event: { topic: xdr.ScVal[]; value: xdr.ScVal; ledger: number; txHash: string; ledgerClosedAt: string }): ChainEvent {
  const name = scValToNative(event.topic[0]!) as string;
  const data = scValToNative(event.value) as { batch?: number; amount?: bigint; new_mask?: bigint };
  const type = name === "job_created" ? "created" : name === "batch_submitted" ? "submitted" : "approved";
  if (type === "approved" && name !== "batch_approved") throw new RaceError(`Unknown event ${name}`);
  return {
    type,
    batch: data.batch ?? 0,
    ledger: event.ledger,
    tx: event.txHash,
    time: event.ledgerClosedAt,
    amount: data.amount ?? 0n,
    newMask: data.new_mask ?? 0n,
  };
}
