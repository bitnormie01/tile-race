# Tile Race

**Retry a stalled render and pay only for the image tiles you have not already accepted.**

**Try it in the browser: <https://bitnormie01.github.io/tile-race/>** (Testnet, no wallet needed)

[![Watch the demo (about 90 seconds, narrated)](docs/demo/thumbnail.png)](docs/demo/tile-race-demo.mp4)

## The problem

A studio's render stalls. The studio restarts it, and the second delivery overlaps the first: tiles 1–6 arrived, the
retry covers 3–8. Approve both invoices and tiles 3–6 are paid for twice. Catching that means someone comparing two
deliveries by hand, and both sides trusting whoever did the comparison.

Tile Race keeps one shared record of which tiles of a frame have been accepted. Approving a delivery pays the provider
for the tiles that record does not have yet, in one transaction, and nothing for the rest.

## Who it is for

A design or animation studio that pays one contracted render provider per tile, and wants retries priced by a rule both
agreed to in advance.

## What it does

1. **Studio** fixes the frame image, grid (up to 64 tiles), price per tile, revision and provider, and shares a link.
2. **Provider** opens the link and drops the render. Tiles with content are ticked; fully transparent ones are not.
   The delivery is recorded on chain, and the app offers a *delivery file* to send back.
3. **Studio** opens the link and sees, on the picture, what is new (lit) and what was already paid (grey), with the
   exact amount. With the delivery file it also sees whether a re-delivered tile is the same as the one paid for or
   different. Then it approves.

The job page lists every step with its transaction and exports it as CSV. A job can be read without any account.

## Run it

You need **Node 22.18 or later**. No environment variables, no accounts.

```sh
git clone https://github.com/bitnormie01/tile-race
cd tile-race/web
npm ci
npm run dev
```

Open the printed address and press **Run the one-click demo**: it creates two throwaway Testnet accounts in your
browser, funds them with Friendbot and runs the 6, 2, 0 story with real transactions. For the two roles by hand, press
**Create Testnet demo keys**, switch between *Studio* and *Provider* at the top, or connect Freighter (now Varial) set
to Testnet. To use two machines, the provider sends the studio their account address before the job is created.

## Contract

[`contracts/tile-race`](contracts/tile-race/src/lib.rs), Soroban, deployed once and shared by every job:

[`CA73YBQJCSNQDXNRRO33TKT6QDF6IV7Y4S6THCELF7LU4LAHH5Q6UDMM`](https://stellar.expert/explorer/testnet/contract/CA73YBQJCSNQDXNRRO33TKT6QDF6IV7Y4S6THCELF7LU4LAHH5Q6UDMM)
(WASM `e5b6c94121f49cf89684b2cc4371884d3e91a7e15ef4ee3c83a83008105e9a10`, [deploy transaction](https://stellar.expert/explorer/testnet/tx/ece4ee7532e979b2a782da7dbe4cfb703036c6e6ad0bfd05e98d49e8b9476104); CI rebuilds
the source and checks this hash).

| Call | Who signs | What it does |
| --- | --- | --- |
| `create_job(studio, provider, token, rate, tiles, frame, revision)` | studio | Fixes the terms; `frame` is the SHA-256 of the image |
| `submit_batch(job, mask, digest)` | provider | Records a delivery as a 64-bit mask plus a commitment to its tile contents |
| `approve_batch(job, batch, max_pay)` | studio | Pays `rate × popcount(mask & !covered)` to the provider, then marks those tiles covered |
| `job`, `batch`, `quote` | none | Reads |

- Money goes straight from studio to provider. The contract holds nothing, has no admin and no upgrade path.
- A failed transfer reverts the call, so coverage never records an unpaid tile.
- `max_pay` is the amount the studio was shown; a larger amount is refused.
- Errors are typed (101–108), amounts are checked, and writes extend the entry's lifetime to 30 days.

## Verified on Testnet

Produced by [`web/scripts/testnet-run.ts`](web/scripts/testnet-run.ts) with throwaway keys (`npm run testnet` repeats
it with new ones and asserts the outcomes).

| Step | Transaction |
| --- | --- |
| Studio creates job 1 (12 tiles, 1 XLM each) | [`72ca56d03e7a55bde5e586cae0c82278775d56ca92a637513f42937b8a065774`](https://stellar.expert/explorer/testnet/tx/72ca56d03e7a55bde5e586cae0c82278775d56ca92a637513f42937b8a065774) |
| Provider records tiles 1–6 | [`ae32719312f3628129b0a7705f89212135ebf51a52c959a386533f6c0929d696`](https://stellar.expert/explorer/testnet/tx/ae32719312f3628129b0a7705f89212135ebf51a52c959a386533f6c0929d696) |
| Studio approves: **6 XLM** | [`68b9b71ee7583592ec4c31047a097be672d10a64717cefd56771770ee98b8778`](https://stellar.expert/explorer/testnet/tx/68b9b71ee7583592ec4c31047a097be672d10a64717cefd56771770ee98b8778) |
| Provider records the retry, tiles 3–8 | [`723d21dc60028c0604b35030f17a004f79f3c3a2a4045408578d669b0c42d248`](https://stellar.expert/explorer/testnet/tx/723d21dc60028c0604b35030f17a004f79f3c3a2a4045408578d669b0c42d248) |
| Studio approves: **2 XLM** (only 7 and 8 are new) | [`1ef6e2e8c8cea4f776cf04f00bbdacd92b1286ac6cfede65725aa9311ad45a79`](https://stellar.expert/explorer/testnet/tx/1ef6e2e8c8cea4f776cf04f00bbdacd92b1286ac6cfede65725aa9311ad45a79) |
| The same approval again: **0 XLM** | [`a82a456dfd2b01404623fd38e29ebc394808da08fc4f7c4d20d8210b601496a4`](https://stellar.expert/explorer/testnet/tx/a82a456dfd2b01404623fd38e29ebc394808da08fc4f7c4d20d8210b601496a4) |
| Underfunded studio moves its XLM away after signing | [`3f6092037bc6a7f5d32de2b5ed6ef27f48feeac9c34b2fac617acee2ec922da9`](https://stellar.expert/explorer/testnet/tx/3f6092037bc6a7f5d32de2b5ed6ef27f48feeac9c34b2fac617acee2ec922da9) |
| Its 600 XLM approval **fails on chain**; coverage stays empty | [`4b301cfba802d3c073a1bfdc38758f864b939ea073c2dada3b5a1479b3b13c47`](https://stellar.expert/explorer/testnet/tx/4b301cfba802d3c073a1bfdc38758f864b939ea073c2dada3b5a1479b3b13c47) |

Testnet is reset from time to time; after a reset these links and the recorded job stop resolving.

## Evidence of need

**Nobody has asked us for this, and we have done no user research.** What we could check:

- Render Network has creators approve or reject rendered frames, and debits tokens when a frame is approved
  ([its documentation](https://know.rendernetwork.com/getting-started/how-to-get-started/review-and-approve-frames)).
  Paying per accepted unit of an image is an existing practice; that page says nothing about overlapping retries.
- One commercial farm states that after a mistake on the customer's side, re-renders are billed again from the start of
  the affected frames
  ([Super Renders Farm, refunds and re-renders](https://superrendersfarm.com/docs/common-issues/refunds-and-re-renders)).
  That is its policy for its own service, not a complaint about double billing.

Whether studios lose enough to overlapping retries to want a shared record is untested.

## Limits

- The contract cannot see pixels or judge quality. Acceptance is the studio's decision.
- A provider has to agree that repeat computation is theirs to absorb, including when a re-delivered tile differs.
- A tile digest proves which bytes a delivery file contains, not that the render is correct. "Different content" means
  any pixel differs, which sampling noise alone can cause.
- One studio and one provider per job. The studio can decline to approve; there is no escrow or dispute process.
- The frame image and delivery files are not stored on chain or on any server; the parties send them to each other.
- The page shows the newest 50 deliveries of a job. Transaction links come from RPC events, kept about a week;
  steps and amounts come from contract storage.
- Demo keys sit unencrypted in the browser's local storage. They are for Testnet only.
- Not audited. Testnet only.

## Tests

```sh
cargo test                                   # contract: overlap, repeat, underfunded, wrong signer, bounds
cd web && npm test && npm run build          # tile, digest, delivery and history logic; type check
npx playwright install chromium && npm run e2e   # both roles in two browser profiles, against live Testnet
```

[MIT](LICENSE)
