import { expect, test, type Browser, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const sample = (name: string) => fileURLToPath(new URL(`../public/sample/${name}`, import.meta.url));
const states = (page: Page, tiles: number[]) => Promise.all(tiles.map((t) => page.getByTestId(`tile-${t}`).getAttribute("data-state")));

/** A separate browser profile with its own demo keys, acting as `role`. */
async function party(browser: Browser, role: "Studio" | "Provider") {
  const context = await browser.newContext({ baseURL: "http://127.0.0.1:4173", viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/");
  await page.getByRole("button", { name: "Create Testnet demo keys" }).click();
  await page.getByRole("button", { name: role, exact: true }).click();
  const address = (await page.locator(".identity a.mono").getAttribute("title"))!;
  return { page, address, errors, context };
}

async function createJob(studio: Page, provider: string, rate: string): Promise<string> {
  await studio.goto("/#/new");
  await studio.getByLabel("Price per tile (XLM)").fill(rate);
  await studio.getByLabel("Provider's account").fill(provider);
  await studio.getByRole("button", { name: "Create job" }).click();
  await studio.waitForURL(/#\/job\/\d+$/);
  return studio.url();
}

/** The provider drops a render, records it and saves the delivery file. */
async function deliver(provider: Page, url: string, render: string, label: string): Promise<string> {
  await provider.goto(url);
  await provider.reload();
  await provider.getByLabel(/Your render/).setInputFiles(sample(render));
  await provider.getByRole("button", { name: `Record delivery of tiles ${label}` }).click();
  const download = provider.waitForEvent("download");
  await provider.getByRole("button", { name: "Download delivery file" }).click();
  return (await (await download).path())!;
}

test("studio and provider in separate browsers: 1-6 pays 6, retry 3-8 pays 2, repeat pays 0", async ({ browser }) => {
  const studio = await party(browser, "Studio");
  const provider = await party(browser, "Provider");
  const url = await createJob(studio.page, provider.address, "1");

  const first = await deliver(provider.page, url, "render-first.png", "1–6");
  // the provider cannot approve
  await expect(provider.page.getByRole("button", { name: /Approve and pay/ })).toBeDisabled();

  await studio.page.reload();
  await expect(studio.page.getByTestId("amount")).toHaveText("6 XLM");
  await studio.page.getByLabel("Provider's delivery file").setInputFiles(first);
  await expect(studio.page.getByTestId("verified")).toBeVisible();
  await studio.page.getByRole("button", { name: "Approve and pay 6 XLM" }).click();
  await expect(studio.page.getByTestId("totals")).toContainText("6 of 12 tiles paid, 6 XLM sent");

  const retry = await deliver(provider.page, url, "render-retry.png", "3–8");
  await studio.page.reload();
  await expect(studio.page.getByTestId("new-tiles")).toHaveText("7–8");
  await expect(studio.page.getByTestId("again-tiles")).toHaveText("3–6");
  expect(await states(studio.page, [1, 3, 6, 7, 8, 9])).toEqual(["paid", "again", "again", "new", "new", "open"]);
  // only one of the two files is here: the first render, needed to compare against
  await studio.page.getByLabel("Provider's delivery file").setInputFiles(retry);
  await expect(studio.page.getByTestId("compare")).toContainText("Same content as paid for: 3–4, 6.");
  await expect(studio.page.getByTestId("compare")).toContainText("Different content: 5.");

  await studio.page.getByRole("button", { name: "Approve and pay 2 XLM" }).click();
  await expect(studio.page.getByTestId("totals")).toContainText("8 of 12 tiles paid, 8 XLM sent");
  await studio.page.getByRole("button", { name: "Send approval again (pays 0)" }).click();
  await expect(studio.page.getByRole("row", { name: /Approved #2/ })).toHaveCount(2);
  await expect(studio.page.getByTestId("totals")).toContainText("8 of 12 tiles paid, 8 XLM sent");

  const download = studio.page.waitForEvent("download");
  await studio.page.getByRole("button", { name: "Download CSV" }).click();
  const csv = readFileSync((await (await download).path())!, "utf8").trim().split("\r\n");
  expect(csv).toHaveLength(7); // header, create, two deliveries, three approvals
  expect(csv.filter((line) => /,approved,2,"3–8",/.test(line)).map((line) => line.split(",approved,2,")[1]!.split(",").slice(0, 3))).toEqual([
    ['"3–8"', '"7–8"', "2"],
    ['"3–8"', "", "0"],
  ]);
  expect([...studio.errors, ...provider.errors]).toEqual([]);
  await studio.context.close();
  await provider.context.close();
});

test("an underfunded approval is refused and coverage stays empty", async ({ browser }) => {
  const studio = await party(browser, "Studio");
  const provider = await party(browser, "Provider");
  // Friendbot gives 10,000 XLM; six tiles at 5,000 is more than that
  const url = await createJob(studio.page, provider.address, "5000");
  await deliver(provider.page, url, "render-first.png", "1–6");

  await studio.page.reload();
  await studio.page.getByRole("button", { name: "Approve and pay 30000 XLM" }).click();
  await expect(studio.page.getByRole("alert")).toContainText("does not have enough XLM");
  await studio.page.reload();
  await expect(studio.page.getByTestId("totals")).toContainText("0 of 12 tiles paid, 0 XLM sent");
  await studio.context.close();
  await provider.context.close();
});

test("a custom frame on a 64-tile grid, with tiles ticked by hand", async ({ browser }) => {
  const studio = await party(browser, "Studio");
  const provider = await party(browser, "Provider");
  await studio.page.goto("/#/new");
  await studio.page.getByLabel(/Frame image/).setInputFiles(sample("render-retry.png"));
  await expect(studio.page.getByRole("heading", { name: /render-retry\.png/ })).toBeVisible();
  await studio.page.getByLabel("Tiles").selectOption("64");
  await studio.page.getByLabel("Provider's account").fill(provider.address);
  await studio.page.getByRole("button", { name: "Create job" }).click();
  await studio.page.waitForURL(/#\/job\/\d+$/);

  await provider.page.goto(studio.page.url());
  await provider.page.reload();
  const panel = provider.page.getByRole("region", { name: "Deliver tiles" });
  await panel.getByRole("button", { name: /^Tile 1,/ }).click();
  await panel.getByRole("button", { name: /^Tile 64,/ }).click();
  await panel.getByRole("button", { name: "Record delivery of tiles 1, 64" }).click();
  await expect(panel.getByText("Recorded.")).toBeVisible();

  await studio.page.reload();
  await studio.page.getByRole("button", { name: "Approve and pay 2 XLM" }).click();
  await expect(studio.page.getByTestId("totals")).toContainText("2 of 64 tiles paid, 2 XLM sent");
  // the other browser never had the image, and is offered the checked upload instead
  await expect(provider.page.getByLabel(/does not have the frame image/)).toBeAttached();
  await provider.page.getByLabel(/does not have the frame image/).setInputFiles(sample("frame.png"));
  await expect(provider.page.getByRole("alert")).toContainText("not the frame");
  expect([...studio.errors, ...provider.errors]).toEqual([]);
  await studio.context.close();
  await provider.context.close();
});

test("the one-click demo pays 8 XLM for 8 tiles", async ({ page }) => {
  await page.goto("/#/demo");
  await page.getByRole("button", { name: "Run demo" }).click();
  await expect(page.getByTestId("demo-done")).toBeVisible({ timeout: 180_000 });
  await expect(page.getByTestId("demo-paid")).toHaveText("8 XLM");
  await expect(page.locator(".log li")).toHaveCount(6);
  expect(await states(page, [1, 3, 7, 8, 9])).toEqual(["paid", "again", "new", "new", "open"]);
});

test("a visitor with no account can read the recorded job", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "See a recorded job (no wallet)" }).click();
  await expect(page.getByTestId("totals")).toContainText("8 of 12 tiles paid, 8 XLM sent");
  await expect(page.getByTestId("new-tiles")).toHaveText("7–8");
  await expect(page.getByTestId("compare")).toContainText("Different content: 5.");
  await expect(page.getByRole("button", { name: /Send approval again/ })).toBeDisabled();
  await expect(page.getByRole("row", { name: /Approved #2/ })).toHaveCount(2);
  await expect(page.getByRole("row", { name: /Job created/ }).getByRole("link")).toBeVisible();
});
