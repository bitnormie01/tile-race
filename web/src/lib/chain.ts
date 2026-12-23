/** Testnet RPC: read a contract, send a signed transaction, wait for the result. */
import { Account, Keypair, TransactionBuilder, rpc, scValToNative, type Transaction, type xdr } from "@stellar/stellar-sdk";
import { NETWORK } from "./config.ts";
import { RaceError } from "./errors.ts";
import type { Signer } from "./signer.ts";

export interface Sent {
  hash: string;
  returned: unknown;
}

/** Testnet often rejects the 100-stroop minimum when busy. */
const FEE = "10000";
const TIMEOUT_SECONDS = 180;
const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

export class Chain {
  readonly server = new rpc.Server(NETWORK.rpcUrl);

  private build(source: Account, operations: xdr.Operation[]): Transaction {
    const builder = new TransactionBuilder(source, { fee: FEE, networkPassphrase: NETWORK.passphrase });
    for (const operation of operations) builder.addOperation(operation);
    return builder.setTimeout(TIMEOUT_SECONDS).build();
  }

  /**
   * Funds a Testnet account from Friendbot; an existing account is left as it is.
   * Friendbot sometimes fails, or reports failure for a payment that still lands,
   * so each attempt is followed by another look for the account.
   */
  async fund(address: string): Promise<void> {
    let failure: unknown;
    for (let attempt = 0; attempt < 4; attempt += 1) {
      try {
        await this.server.getAccount(address);
        return;
      } catch {
        // not there yet
      }
      try {
        await this.server.fundAddress(address);
        return;
      } catch (error) {
        failure = error;
        await sleep(3_000 * (attempt + 1));
      }
    }
    throw new RaceError(`Friendbot could not fund the account. Try again in a minute. (${String(failure)})`);
  }

  /** Simulates a read-only call. Needs no account or signature. */
  async read(operation: xdr.Operation): Promise<unknown> {
    const tx = this.build(new Account(Keypair.random().publicKey(), "0"), [operation]);
    const sim = await this.server.simulateTransaction(tx);
    if (rpc.Api.isSimulationError(sim)) throw new RaceError(sim.error);
    if (rpc.Api.isSimulationRestore(sim)) throw new RaceError("Error(Storage, MissingValue)");
    return sim.result && scValToNative(sim.result.retval);
  }

  /** Builds, simulates and signs; returns the envelope ready to submit. */
  async prepare(signer: Signer, operations: xdr.Operation[], cosigners: Signer[] = []): Promise<string> {
    let account: Account;
    try {
      account = await this.server.getAccount(signer.address);
    } catch (error) {
      throw new RaceError(String(error));
    }
    let tx = this.build(account, operations);
    if (operations.some((op) => op.body.type === "invokeHostFunction")) {
      const sim = await this.server.simulateTransaction(tx);
      if (rpc.Api.isSimulationError(sim)) throw new RaceError(sim.error);
      if (rpc.Api.isSimulationRestore(sim)) {
        throw new RaceError("This record has been archived on Testnet after a month unused. Create a new job.");
      }
      tx = rpc.assembleTransaction(tx, sim).build();
    }
    let envelope = tx.toXdr();
    for (const s of [signer, ...cosigners]) envelope = await s.sign(envelope, NETWORK.passphrase);
    return envelope;
  }

  /** Submits and waits until the network reports success or failure. */
  async submit(envelope: string, onHash?: (hash: string) => void): Promise<Sent> {
    const signed = TransactionBuilder.fromXdr(envelope, NETWORK.passphrase);
    let sent = await this.server.sendTransaction(signed);
    for (let retry = 0; sent.status === "TRY_AGAIN_LATER" && retry < 5; retry += 1) {
      await sleep(2_000);
      sent = await this.server.sendTransaction(signed);
    }
    if (sent.status !== "PENDING") {
      throw new RaceError(`The network rejected the transaction (${sent.errorResult?.result.type ?? sent.status}).`, sent.hash);
    }
    onHash?.(sent.hash);
    for (let poll = 0; poll < 60; poll += 1) {
      const got = await this.server.getTransaction(sent.hash);
      if (got.status === rpc.Api.GetTransactionStatus.SUCCESS) {
        return { hash: sent.hash, returned: got.returnValue && scValToNative(got.returnValue) };
      }
      if (got.status === rpc.Api.GetTransactionStatus.FAILED) {
        throw new RaceError("The transaction failed on chain. Nothing was paid and coverage is unchanged.", sent.hash);
      }
      await sleep(1_000);
    }
    throw new RaceError("The network has not reported the transaction yet. Check the hash before retrying.", sent.hash);
  }

  async send(signer: Signer, operations: xdr.Operation[], onHash?: (hash: string) => void): Promise<Sent> {
    return this.submit(await this.prepare(signer, operations), onHash);
  }
}
