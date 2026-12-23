/** The contract's records, as the app holds them. Masks: bit `i` is tile `i + 1`. */
export interface Job {
  studio: string;
  provider: string;
  token: string;
  rate: bigint;
  tiles: number;
  /** SHA-256 of the frame image file, hex. */
  frame: string;
  revision: number;
  covered: bigint;
  batches: number;
  paid: bigint;
  created: number;
}

export interface Batch {
  n: number;
  mask: bigint;
  digest: string;
  approved: boolean;
  newMask: bigint;
  paid: bigint;
  submittedLedger: number;
  approvedLedger: number;
}

export interface Quote {
  newMask: bigint;
  amount: bigint;
}

/** One of the contract's events, with the transaction that emitted it. */
export interface ChainEvent {
  type: "created" | "submitted" | "approved";
  /** 0 for the creation of the job. */
  batch: number;
  ledger: number;
  tx: string;
  time: string;
  amount: bigint;
  newMask: bigint;
}
