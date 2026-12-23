import { describe, expect, it } from "vitest";
import { countTiles, formatXlm, gridFor, maskOf, parseXlm, ranges, tileRect, tilesIn } from "../src/lib/tiles.ts";

describe("masks", () => {
  it("maps tile 1 to bit 0 and tile 64 to bit 63", () => {
    expect(maskOf([1])).toBe(1n);
    expect(maskOf([64])).toBe(1n << 63n);
    expect(tilesIn(0b101n)).toEqual([1, 3]);
    expect(countTiles(maskOf([3, 4, 5, 6, 7, 8]))).toBe(6);
  });

  it("rejects tiles outside 1..64", () => {
    expect(() => maskOf([0])).toThrow(/tile/i);
    expect(() => maskOf([65])).toThrow(/tile/i);
  });

  it("finds what a retry adds", () => {
    const paid = maskOf([1, 2, 3, 4, 5, 6]);
    const retry = maskOf([3, 4, 5, 6, 7, 8]);
    expect(tilesIn(retry & ~paid)).toEqual([7, 8]);
  });

  it("writes runs as ranges", () => {
    expect(ranges([1, 2, 3, 4, 5, 6])).toBe("1–6");
    expect(ranges([1, 3, 4, 9])).toBe("1, 3–4, 9");
    expect(ranges([])).toBe("none");
  });
});

describe("grid", () => {
  it("derives the layout from the tile count alone", () => {
    expect(gridFor(12)).toEqual({ cols: 4, rows: 3 });
    expect(gridFor(24)).toEqual({ cols: 6, rows: 4 });
    expect(gridFor(64)).toEqual({ cols: 8, rows: 8 });
    expect(gridFor(1)).toEqual({ cols: 1, rows: 1 });
    expect(gridFor(10)).toEqual({ cols: 4, rows: 3 });
  });

  it("covers the whole image without gaps", () => {
    const { cols, rows } = gridFor(12);
    let area = 0;
    for (let tile = 1; tile <= 12; tile += 1) {
      const r = tileRect(tile, cols, rows, 961, 719);
      area += r.w * r.h;
    }
    expect(area).toBe(961 * 719);
  });
});

describe("amounts", () => {
  it("converts XLM to stroops and back", () => {
    expect(parseXlm("1")).toBe(10_000_000n);
    expect(parseXlm("0.0000001")).toBe(1n);
    expect(formatXlm(10_000_000n)).toBe("1");
    expect(formatXlm(25_000_000n)).toBe("2.5");
    expect(formatXlm(0n)).toBe("0");
  });

  it("refuses anything that is not a positive amount with at most 7 decimals", () => {
    for (const bad of ["", "0", "-1", "1.00000001", "abc", "1e3"]) expect(() => parseXlm(bad)).toThrow();
  });
});
