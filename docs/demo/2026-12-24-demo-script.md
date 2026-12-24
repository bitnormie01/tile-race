<!-- demo-script-schema: v2 -->
# Tile Race — demo script

## 0 — Production card

| field | value |
|---|---|
| Project | Tile Race |
| Event | Stellar Hacks: Full Orbit |
| Target length | 1:30 |
| Resolution / fps | 1920×1080 @ 30 |
| Voice | Kokoro ONNX · af_heart |
| Music | off |
| Wallet on camera | N/A · read-only |
| Upload target | Local review only |
| Layout | framed · 1360×765 |
| Assembly | compose |
| Schema | v2 |

## 1 — Story & time budget

Prove: Two overlapping deliveries earn eight tile payments in the recorded job.
Money shot: scene S2.

| criterion | weight | seconds |
|---|---|---|
| Working product | 30 | 27 |
| Innovation | 25 | 22.5 |
| Market fit | 25 | 22.5 |
| Code quality | 20 | 18 |

## 2 — Pre-flight — set up before recording

| # | item | how to verify | ✓ |
|---|---|---|---|
| 1 | App running | Hosted build, no local server. Open https://bitnormie01.github.io/tile-race/ and https://github.com/bitnormie01/tile-race and verify project headings. | ✓ |
| 2 | Demo data | Check the public Testnet example against the README. Confirm six and two XLM approval links are present. | ✓ |
| 3 | Wallet state | N/A. Public examples only, no signing or funding. | ✓ |
| 4 | Browser hygiene | New headless context at 1360×765, no login, storage state or extensions. | ✓ |
| 5 | Desktop hygiene | No desktop capture. Check the viewport for private data and notifications. | ✓ |
| 6 | Capture toolchain | See the session card below. Require row 20 before capture. | ✓ |
| 7 | Assets | Text title “Tile Race”, Full Orbit outro and QR for https://github.com/bitnormie01/tile-race. No logo or music. | ✓ |

Session card · 2026-12-24 · Step 2.5. Rows 9, 11, 16 and 19 passed with Node 22.21, npm 10.9, Python 3.13, over 35 GiB free and FFmpeg 8.1.1 with libx264, AAC and subtitles. Rows 5, 6, 8, 10, 12 and 13 are inapplicable for local headless capture with Kokoro. Row 20 subsequently passed with Chromium 161.0.8219.4 and Playwright FFmpeg.

## 3 — Shot list

| id | title | seconds | visual (route/action/window) | narration cue | driver | wallet verbs | gate assertion | retakes | take |
|---|---|---|---|---|---|---|---|---|---|
| S0 | Tile Race | 6.1 | showCard title | S0 A render stalled… | recorder | — | Project and claim visible | 3 | 1 |
| S1 | One frame, two deliveries | 17.4 | Open the app and point to the studio and provider workflow | S1 Imagine running a… | recorder | — | Tile Race landing screen visible | 3 | 1 |
| S2 | Six plus two | 25.4 | Open README Verified on Testnet and trace both approvals | S2 Here are the… | recorder | — | six and two XLM approval links are present | 3 | 1 |
| S3 | What counts as new? | 20.2 | Scroll to the contract table and highlight approve_batch and coverage | S3 The provider can… | recorder | — | Approval formula and transfer rule visible | 3 | 1 |
| S4 | Who checks the picture? | 13.2 | Show README limits and frame commitment | S4 A shared record… | recorder | — | Frame and review limitations visible | 3 | 1 |
| S5 | Try it yourself | 5.6 | showCard outro | S5 Scan the code… | recorder | — | Full Orbit and repository QR visible | 3 | 1 |

## 4 — Narration script

**S0** · words: 13 · planned: 5.4s @ ~2.4 w/s · tone: conversational · gloss: XLM → X L M
1. A render stalled halfway through, but the second invoice looks just as big.

**S1** · words: 37 · planned: 15.4s @ ~2.4 w/s · tone: conversational · gloss: XLM → X L M
1. Imagine running a small animation studio with a deadline tonight.
2. Your provider delivers six tiles before the render stops.
3. The retry delivers another six, including four you already bought.
4. Which parts should you pay for this time?

**S2** · words: 54 · planned: 22.5s @ ~2.4 w/s · tone: conversational · gloss: XLM → X L M
1. Here are the receipts from an earlier run on Stellar Testnet.
2. The studio set a price of one lumen per tile.
3. The first batch covered tiles one through six, earning six lumens.
4. The retry started at three and ended at eight.
5. Only seven and eight were new, so the second approval paid two lumens.

**S3** · words: 43 · planned: 17.9s @ ~2.4 w/s · tone: conversational · gloss: XLM → X L M
1. The provider can submit a batch, but the studio decides whether to accept it.
2. The contract compares the submitted positions with the ones already covered.
3. It counts the difference and transfers that amount.
4. If payment fails, those positions stay open for another attempt.

**S4** · words: 28 · planned: 11.7s @ ~2.4 w/s · tone: conversational · gloss: XLM → X L M
1. A shared record answers the billing question.
2. The studio still has to inspect the picture before approving the work.
3. A tile can be new and still look wrong.

**S5** · words: 12 · planned: 5.0s @ ~2.4 w/s · tone: conversational · gloss: XLM → X L M
1. Scan the code to inspect both payments in the Tile Race repository.

## 5 — Assembly plan

Cut directly from the title through S1, S2, S3 and S4 to the S5 repository card. Use compose with high-contrast sentence captions below the footage and a separate SRT. Music off. Normalize to −14 LUFS with finish.py and export 1080p H.264 to exports/demo-final.mp4 per references/demo-stack.md.

## 6 — QC record

| check | scene(s) | pass/fail | note |
|---|---|---|---|
| Scene boundaries, first render | S0–S5 | fail | Browser clock led to early transitions. |
| Scene boundaries, corrected render | S0–S5 | pass | Aligned to the first title in the original take and checked the new frames. |
| money shot visible | S2 | pass | Verified against the public sample or linked Testnet evidence |
| text legible at 1080p | S0–S5 | pass | Reviewed scene frames and browser screenshots |
| captions present + synced | S0–S5 | pass | Sentence clips and SRT checked against the script |
| no capture yellow border | S0–S5 | N/A | Browser capture only |
| no secret / no address that shouldn't be on screen | S0–S5 | pass | Public examples and public identifiers only |
| per-scene duration within budget | S0–S5 | pass | Actual seconds in order: 6.2, 17.5, 25.5, 20.3, 13.3, 5.7 |
| total duration within ±10% | S0–S5 | pass | 88.3 seconds |
| audio present, loudness sane | S0–S5 | pass | AAC 48 kHz, -14.7 LUFS |
| pointer visible at every click | S0–S5 | pass | Recorder pointer used for app interactions |
| title and captions clear of the product | S0–S5 | pass | Framed layout |
| narration matches the recorded result | S0–S5 | pass | Claims checked against the captured results |
| page errors reviewed (each listed with a verdict) | S0–S5 | pass | No page errors |

## 7 — Publish block

| field | value |
|---|---|
| Upload target + account | Local only, no upload authorized |
| Title | Tile Race — Six plus two |
| Description | Two overlapping deliveries earn eight tile payments in the recorded job. Try it at https://bitnormie01.github.io/tile-race/ Source https://github.com/bitnormie01/tile-race · Public Stellar Testnet examples and prior results; synthetic voice Kokoro af_heart; no sped-up footage. Music attribution is inapplicable. |
| Tags | Stellar, Full Orbit, Testnet, Tile Race |
| Disclosures | Public Stellar Testnet examples and prior results; synthetic voice Kokoro af_heart; no sped-up footage |
| Visibility | unlisted |
| URL | TBD |
| Verified logged-out | TBD |
| Resolves | submission-draft demo video URL |

## 8 — Status ledger

| date | event | by |
|---|---|---|
| 2026-12-24 | scripted | demo-studio |
| 2026-12-24 | approved | Project owner in chat, including Kokoro af_heart |
| 2026-12-24 | pre-flight verified | Demo Studio, six headless scene checks passed |

| 2026-12-24 | narrated (kokoro-onnx full, af_heart) | Demo Studio |
| 2026-12-24 | recorded (6/6 scenes) | Demo Studio |
| 2026-12-24 | assembled | Demo Studio |
| 2026-12-24 | finished (I=-14.7 LUFS) | Demo Studio |
| 2026-12-24 | rehearsed (silent preview) | Demo Studio |
| 2026-12-24 | QC passed [residuals:  human watch and listening pending] | Demo Studio |
