/**
 * Records and narrates docs/demo/tile-race-demo.mp4 from the running app, making
 * real Testnet payments. Needs ffmpeg and a Kokoro narrator CLI.
 *
 *   npm run dev            # in another terminal
 *   NARRATOR=path/to/narrate node scripts/demo-video.ts <work-dir> [app-url]
 */
import { chromium, type Page } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const work = process.argv[2];
if (!work) throw new Error("Give a work directory for the frames and audio.");
const app = process.argv[3] ?? "http://127.0.0.1:5173";
const narrator = process.env["NARRATOR"] ?? "narrate";
const out = fileURLToPath(new URL("../../docs/demo/", import.meta.url));
const script = JSON.parse(await readFile(join(out, "narration.json"), "utf8")) as { voice: string; lang: string; speed: number; segments: string[] };

const run = (command: string, args: string[]) => execFileSync(command, args, { stdio: ["ignore", "pipe", "inherit"], shell: command.endsWith(".cmd") });
const quoted = (text: string) => (narrator.endsWith(".cmd") ? `"${text}"` : text);
const seconds = (file: string) => Number(run("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", file]).toString());

const frames = join(work, "frames");
rmSync(frames, { recursive: true, force: true });
mkdirSync(frames, { recursive: true });

// narration first, so each scene is held for as long as its line
const durations = script.segments.map((text, i) => {
  const wav = join(work, `s${i}.wav`);
  run(narrator, ["say", quoted(text), "--voice", script.voice, "--speed", String(script.speed), "-o", wav]);
  return seconds(wav);
});

const browser = await chromium.launch({ channel: process.env["PW_CHANNEL"] ?? "chrome" });
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
await page.addInitScript(() => {
  addEventListener("DOMContentLoaded", () => {
    if (location.hostname !== "127.0.0.1") return;
    document.body.style.zoom = "1.35";
    // headless frames have no pointer, so draw one
    const dot = document.createElement("div");
    dot.style.cssText = "position:fixed;z-index:99;width:18px;height:18px;margin:-9px;border-radius:50%;background:#fff9;border:2px solid #000;pointer-events:none;left:-40px;top:0;transition:left .35s,top .35s";
    document.documentElement.append(dot);
    addEventListener("mousemove", (e) => Object.assign(dot.style, { left: `${e.clientX}px`, top: `${e.clientY}px` }), true);
  });
});
page.setDefaultTimeout(90_000);
page.on("pageerror", (e) => console.error("page error:", e.message));

await page.goto(app);
await page.getByRole("button", { name: "Create Testnet demo keys" }).click();
await page.getByRole("button", { name: "Studio", exact: true }).waitFor();

const shots: { file: string; at: number }[] = [];
const cdp = await page.context().newCDPSession(page);
cdp.on("Page.screencastFrame", ({ data, sessionId, metadata }) => {
  const file = join(frames, `${String(shots.length).padStart(5, "0")}.jpg`);
  writeFileSync(file, Buffer.from(data, "base64"));
  shots.push({ file, at: metadata.timestamp! });
  void cdp.send("Page.screencastFrameAck", { sessionId }).catch(() => {});
});
await cdp.send("Page.startScreencast", { format: "jpeg", quality: 92, maxWidth: 1920, maxHeight: 1080 });

const starts: number[] = [];
async function scene(i: number, actions: (page: Page) => Promise<void>) {
  const began = Date.now() / 1000;
  starts[i] = began;
  await actions(page);
  const left = durations[i]! + 0.6 - (Date.now() / 1000 - began);
  if (left > 0) await page.waitForTimeout(left * 1000);
  console.log(`scene ${i}: ${(Date.now() / 1000 - began).toFixed(1)} s`);
}

const click = async (name: string | RegExp, exact = false) => {
  const target = page.getByRole("button", { name, exact });
  await target.hover();
  await page.waitForTimeout(400);
  await target.click();
};
const show = (selector: string) =>
  page.locator(selector).first().evaluate((el) => scrollTo({ top: el.getBoundingClientRect().top + scrollY - 12, behavior: "smooth" }));
const actAs = (role: "Studio" | "Provider") => click(role, true);

async function deliver(sample: RegExp, label: string) {
  await actAs("Provider");
  await show('[aria-label="Deliver tiles"]');
  await click(sample);
  await page.getByRole("button", { name: `Record delivery of tiles ${label}` }).waitFor();
  await page.waitForTimeout(900);
  await click(`Record delivery of tiles ${label}`);
}
const recorded = () => page.getByRole("button", { name: "Download delivery file" }).waitFor();
const review = async () => {
  await actAs("Studio");
  await show('[data-testid="totals"]');
};
const paid = (text: string) => page.getByTestId("totals").filter({ hasText: text }).waitFor();

await scene(0, async () => {
  await page.mouse.move(760, 600);
});
await scene(1, async () => {
  await page.getByRole("link", { name: "Start a job" }).click();
  await page.getByTestId("tile-12").waitFor();
  await page.waitForTimeout(3_500);
  await click("Create job");
  await page.waitForURL(/#\/job\/\d+$/);
  await page.getByTestId("totals").waitFor();
});
await scene(2, async () => {
  await deliver(/sample render/, "1–6");
  await recorded();
});
await scene(3, async () => {
  await review();
  await page.getByTestId("verified").waitFor();
  await page.waitForTimeout(2_500);
  await click("Approve and pay 6 XLM");
  await paid("6 of 12");
  await page.waitForTimeout(2_200);
});
await scene(4, async () => {
  await deliver(/sample retry/, "3–8");
  await recorded();
});
await scene(5, async () => {
  await review();
  await page.getByTestId("compare").filter({ hasText: "Different content: 5" }).waitFor();
});
await scene(6, async () => {
  await page.waitForTimeout(1_200);
  await click("Approve and pay 2 XLM");
  await paid("8 of 12");
  await page.waitForTimeout(1_500);
});
await scene(7, async () => {
  await click("Send approval again (pays 0)");
  await page.getByRole("row", { name: /Approved #2/ }).nth(1).waitFor();
});
await scene(8, async () => {
  await show("table");
  await page.waitForTimeout(1_200);
  const download = page.waitForEvent("download");
  await click("Download CSV");
  await download;
});
await scene(9, async () => {
  await page.evaluate(() => scrollTo({ top: 0, behavior: "smooth" }));
  await page.waitForTimeout(600);
  await page.getByRole("link", { name: "Tile Race" }).click();
});

const end = Date.now() / 1000 + 0.3;
await cdp.send("Page.stopScreencast");
console.log(shots.length, "frames captured");
await browser.close();

const first = shots[0]!.at;
const list = shots.map((s, i) => `file '${s.file.replaceAll("\\", "/")}'\nduration ${Math.max(0.001, (shots[i + 1]?.at ?? end) - s.at).toFixed(3)}`);
list.push(`file '${shots.at(-1)!.file.replaceAll("\\", "/")}'`);
writeFileSync(join(work, "list.txt"), list.join("\n"));
const silent = join(work, "silent.mp4");
run("ffmpeg", ["-v", "error", "-y", "-f", "concat", "-safe", "0", "-i", join(work, "list.txt"), "-vf", "fps=30,scale=1920:1080,format=yuv420p", "-t", (end - first).toFixed(2), "-c:v", "libx264", "-crf", "23", "-preset", "slow", silent]);

const timed = join(work, "narration.json");
writeFileSync(timed, JSON.stringify({ voice: script.voice, lang: script.lang, speed: script.speed, segments: script.segments.map((text, i) => ({ start: Number(Math.max(0.2, starts[i]! - first + 0.2).toFixed(2)), text })) }));
run(narrator, ["render", silent, "--narration", timed, "--mode", "replace"]);
// the narrator writes <name>_narrated.mp4 beside its input; level the voice for web playback
run("ffmpeg", ["-v", "error", "-y", "-i", join(work, "silent_narrated.mp4"), "-c:v", "copy", "-af", "loudnorm=I=-16:TP=-1.5", "-ar", "48000", "-b:a", "160k", "-movflags", "+faststart", join(out, "tile-race-demo.mp4")]);
console.log(`wrote ${join(out, "tile-race-demo.mp4")}, ${(end - first).toFixed(1)} s`);
