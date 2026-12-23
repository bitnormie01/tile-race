import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { batchDigest, compareWithPaid, isBlank, NO_CONTENT, tileHash, verifyDelivery } from "../src/lib/digest.ts";

const pixels = (rgba: number[]) => new Uint8Array(rgba);
const u32 = (n: number) => Buffer.from([n >>> 24, (n >>> 16) & 255, (n >>> 8) & 255, n & 255]);

describe("tile hashes", () => {
  it("is SHA-256 over the size and pixels", async () => {
    const expected = createHash("sha256").update(u32(1)).update(u32(1)).update(Buffer.from([9, 8, 7, 255])).digest("hex");
    expect(await tileHash(pixels([9, 8, 7, 255]), 1, 1)).toBe(expected);
  });

  it("ignores the colour of fully transparent pixels", async () => {
    expect(await tileHash(pixels([9, 9, 9, 0]), 1, 1)).toBe(await tileHash(pixels([0, 0, 0, 0]), 1, 1));
  });

  it("calls a tile blank only when every pixel is transparent", () => {
    expect(isBlank(pixels([1, 2, 3, 0, 4, 5, 6, 0]))).toBe(true);
    expect(isBlank(pixels([0, 0, 0, 0, 255, 255, 255, 255]))).toBe(false);
  });
});

const a = "11".repeat(32);
const b = "22".repeat(32);

describe("batch digest", () => {
  it("does not depend on the order tiles are listed in", async () => {
    const one = await batchDigest([{ tile: 1, hash: a }, { tile: 2, hash: b }]);
    expect(await batchDigest([{ tile: 2, hash: b }, { tile: 1, hash: a }])).toBe(one);
  });

  it("changes when a tile's content or number changes", async () => {
    const one = await batchDigest([{ tile: 1, hash: a }]);
    expect(await batchDigest([{ tile: 1, hash: b }])).not.toBe(one);
    expect(await batchDigest([{ tile: 2, hash: a }])).not.toBe(one);
  });

  it("accepts a delivery only if it matches what was recorded on chain", async () => {
    const tiles = [{ tile: 3, hash: a }, { tile: 4, hash: b }];
    const batch = { mask: 0b1100n, digest: await batchDigest(tiles) };
    expect(await verifyDelivery(tiles, batch)).toBe(true);
    expect(await verifyDelivery([{ tile: 3, hash: a }], batch)).toBe(false);
    expect(await verifyDelivery([{ tile: 3, hash: b }, { tile: 4, hash: b }], batch)).toBe(false);
  });
});

describe("re-delivered tiles", () => {
  const paid = new Map([[3, a], [4, a], [5, NO_CONTENT]]);
  it("says whether an already paid tile came back the same", () => {
    expect(compareWithPaid(3, a, paid)).toBe("identical");
    expect(compareWithPaid(4, b, paid)).toBe("different");
    expect(compareWithPaid(5, b, paid)).toBe("unknown");
    expect(compareWithPaid(6, a, paid)).toBe("unknown");
  });
});
