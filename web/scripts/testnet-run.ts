/**
 * The overlap, repeat and underfunded runs against the deployed contract on
 * Testnet, with throwaway keys funded by Friendbot. Nothing secret is printed or
 * saved. `npm run testnet` asserts the outcomes; `-- --record` also writes the
 * job ids and transaction hashes to deployments/testnet.json.
 */
import { Keypair, Operation, Asset } from "@stellar/stellar-sdk";
import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { XLM_TOKEN, txUrl } from "../src/lib/config.ts";
import { batchDigest, type TileHash } from "../src/lib/digest.ts";
import { RaceError } from "../src/lib/errors.ts";
import { TileRace } from "../src/lib/race.ts";
import { keypairSigner } from "../src/lib/signer.ts";
import { formatXlm, maskOf, parseXlm } from "../src/lib/tiles.ts";

const file = (path: string) => new URL(path, import.meta.url);
const sample = JSON.parse(readFileSync(file("../public/sample/deliveries.json"), "utf8")) as {
  frame: string;
  first: TileHash[];
  retry: TileHash[];
};

const race = new TileRace();
const signer = async () => {
  const s = keypairSigner(Keypair.random().secret());
  await race.chain.fund(s.address);
  return s;
};
const log = (step: string, hash: string) => console.log(`${step.padEnd(34)} ${txUrl(hash)}`);

const deliver = async (provider: Awaited<ReturnType<typeof signer>>, job: bigint, tiles: TileHash[]) =>
  race.submitBatch(provider, job, maskOf(tiles.map((t) => t.tile)), await batchDigest(tiles));

const [studio, provider, poorStudio, helper] = await Promise.all([signer(), signer(), signer(), signer()]);
const terms = { provider: provider.address, token: XLM_TOKEN, tiles: 12, frame: sample.frame, revision: 1 };

// 1-6 then 3-8 pays 6 then 2; approving the retry again pays 0
const created = await race.createJob(studio, { ...terms, rate: parseXlm("1") });
log(`create job ${created.id}`, created.hash);
const first = await deliver(provider, created.id, sample.first);
log("submit tiles 1-6", first.hash);
const paidFirst = await race.approveBatch(studio, created.id, first.n, parseXlm("6"));
log(`approve: paid ${formatXlm(paidFirst.amount)} XLM`, paidFirst.hash);
const retry = await deliver(provider, created.id, sample.retry);
log("submit retry tiles 3-8", retry.hash);
const paidRetry = await race.approveBatch(studio, created.id, retry.n, parseXlm("2"));
log(`approve retry: paid ${formatXlm(paidRetry.amount)} XLM`, paidRetry.hash);
const repeat = await race.approveBatch(studio, created.id, retry.n, 0n);
log(`repeat approval: paid ${formatXlm(repeat.amount)} XLM`, repeat.hash);

assert.deepEqual([paidFirst.amount, paidRetry.amount, repeat.amount], [parseXlm("6"), parseXlm("2"), 0n]);
const state = await race.job(created.id);
assert.equal(state.covered, maskOf([1, 2, 3, 4, 5, 6, 7, 8]));
assert.equal(state.paid, parseXlm("8"));

// An approval that was valid when signed, submitted after the studio's money has
// left: it fails on chain and coverage stays empty.
const poor = await race.createJob(poorStudio, { ...terms, rate: parseXlm("100") });
log(`create job ${poor.id} (100 XLM a tile)`, poor.hash);
const poorBatch = await deliver(provider, poor.id, sample.first);
log("submit tiles 1-6", poorBatch.hash);
const prepared = await race.chain.prepare(poorStudio, [race.approveOperation(poor.id, poorBatch.n, parseXlm("600"))]);
const drain = await race.chain.submit(
  await race.chain.prepare(
    helper,
    [Operation.payment({ source: poorStudio.address, destination: helper.address, asset: Asset.native(), amount: "9500" })],
    [poorStudio],
  ),
);
log("studio moves 9500 XLM away", drain.hash);
let failedHash = "";
try {
  await race.chain.submit(prepared);
  assert.fail("the underfunded approval must fail");
} catch (error) {
  assert.ok(error instanceof RaceError && error.hash, String(error));
  failedHash = error.hash;
}
log("approve 600 XLM: FAILED on chain", failedHash);
const unchanged = await race.job(poor.id);
assert.deepEqual([unchanged.covered, unchanged.paid], [0n, 0n]);
await assert.rejects(race.approveBatch(poorStudio, poor.id, poorBatch.n, parseXlm("600")), /not have enough XLM/);

console.log("All outcomes as expected.");

if (process.argv.includes("--record")) {
  const path = file("../../deployments/testnet.json");
  const deployment = JSON.parse(readFileSync(path, "utf8")) as Record<string, unknown>;
  // the RPC forgets events after about a week, so the recorded job keeps a copy
  const events = await race.events(state, created.id);
  deployment["recorded"] = {
    events: events.map((e) => ({ ...e, amount: String(e.amount), newMask: String(e.newMask) })),
    job: Number(created.id),
    studio: studio.address,
    provider: provider.address,
    create: created.hash,
    submitFirst: first.hash,
    approveFirst: paidFirst.hash,
    submitRetry: retry.hash,
    approveRetry: paidRetry.hash,
    repeat: repeat.hash,
  };
  deployment["underfunded"] = { job: Number(poor.id), drain: drain.hash, failedApproval: failedHash };
  writeFileSync(path, `${JSON.stringify(deployment, null, 2)}\n`);
}
