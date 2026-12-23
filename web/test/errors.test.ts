import { describe, expect, it } from "vitest";
import { explain } from "../src/lib/errors.ts";

describe("errors", () => {
  it("explains this contract's codes", () => {
    expect(explain("HostError: Error(Contract, #108)")).toMatch(/more than the amount you were shown/);
    expect(explain("HostError: Error(Contract, #101)")).toMatch(/No such job/);
  });

  it("explains an underfunded studio", () => {
    expect(explain("HostError: Error(Contract, #10) ... balance is not sufficient to spend")).toMatch(/not have enough/);
  });

  it("explains a reset or expired Testnet entry", () => {
    expect(explain("Error(Storage, MissingValue)")).toMatch(/Testnet is reset/);
  });

  it("keeps an unknown message", () => {
    expect(explain("something odd")).toBe("something odd");
  });
});
