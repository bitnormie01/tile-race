import { afterEach, describe, expect, it, vi } from "vitest";
import { Chain } from "../src/lib/chain.ts";

describe("funding", () => {
  afterEach(() => vi.useRealTimers());

  const chain = (funded: () => boolean, fund: () => Promise<unknown>) => {
    const c = new Chain();
    Object.assign(c.server, {
      getAccount: async () => (funded() ? {} : Promise.reject(new Error("Account not found"))),
      fundAddress: fund,
    });
    return c;
  };

  it("accepts an account that appears after Friendbot reported failure", async () => {
    vi.useFakeTimers();
    let landed = false;
    const fund = vi.fn(async () => {
      landed = true;
      throw new Error("transaction status NOT_FOUND");
    });
    const done = chain(() => landed, fund).fund("GABC");
    await vi.runAllTimersAsync();
    await done;
    expect(fund).toHaveBeenCalledTimes(1);
  });

  it("gives up with a readable message after four tries", async () => {
    vi.useFakeTimers();
    const fund = vi.fn(async () => Promise.reject(new Error("503")));
    const failed = expect(chain(() => false, fund).fund("GABC")).rejects.toThrow(/Try again in a minute/);
    await vi.runAllTimersAsync();
    await failed;
    expect(fund).toHaveBeenCalledTimes(4);
  });
});
