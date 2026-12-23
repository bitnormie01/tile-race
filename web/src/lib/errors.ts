/** Turns RPC, contract and wallet failures into something a person can act on. */

const CONTRACT: Record<number, string> = {
  101: "No such job. Testnet is reset from time to time, which removes old jobs.",
  102: "No such batch in this job.",
  103: "A job needs between 1 and 64 tiles.",
  104: "The rate must be positive.",
  105: "That rate is too large for this many tiles.",
  106: "Choose at least one delivered tile.",
  107: "A delivered tile is outside this job's grid.",
  108: "The amount due is now more than the amount you were shown. Reload and check the new quote.",
};

export function explain(message: string): string {
  const code = Number(/Error\(Contract, #(\d+)\)/.exec(message)?.[1]);
  if (CONTRACT[code]) return CONTRACT[code];
  // 10 is the Stellar Asset Contract's balance error
  if (code === 10 || /balance is not sufficient|insufficient|underfunded/i.test(message)) {
    return "The studio account does not have enough XLM (it must also keep its minimum reserve). Nothing was paid and coverage is unchanged.";
  }
  if (/Error\(Storage, MissingValue\)|MissingValue|contract.*not found/i.test(message)) {
    return "The contract or record is not on this network. Testnet is reset from time to time, and unused entries expire.";
  }
  if (/Account not found/i.test(message)) {
    return "This account does not exist on Testnet yet. Fund it with Friendbot (Testnet may have been reset).";
  }
  return message;
}

/** An explained failure, with the transaction when there was one. */
export class RaceError extends Error {
  readonly hash?: string;
  constructor(message: string, hash?: string) {
    super(explain(message));
    this.name = "RaceError";
    this.hash = hash;
  }
}
