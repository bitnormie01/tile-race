/** Browser-only: decode image files and cut them into tiles. */
import { isBlank, sha256, tileHash, type TileHash } from "./digest.ts";
import { gridFor, tileRect } from "./tiles.ts";

export interface Sliced {
  /** Every tile of the grid, with its content hash. */
  tiles: (TileHash & { blank: boolean })[];
  /** The render, scaled down for preview and sharing. */
  preview: string;
}

async function decode(file: Blob): Promise<ImageBitmap> {
  try {
    return await createImageBitmap(file, { colorSpaceConversion: "none", premultiplyAlpha: "none" });
  } catch {
    throw new Error("That file is not an image this browser can read. Use a PNG, JPEG or WebP.");
  }
}

function canvas(width: number, height: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const element = document.createElement("canvas");
  element.width = width;
  element.height = height;
  return [element, element.getContext("2d", { willReadFrequently: true })!];
}

export async function toDataUrl(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error ?? new Error("Could not read the file."));
    reader.readAsDataURL(file);
  });
}

/** The file itself when it is small, else a PNG at most 960 pixels wide. */
export async function previewOf(file: Blob): Promise<string> {
  if (file.size <= 400_000 && /^image\/(png|jpeg|webp)$/.test(file.type)) return toDataUrl(file);
  const bitmap = await decode(file);
  const scale = Math.min(1, 960 / bitmap.width);
  const [element, context] = canvas(Math.round(bitmap.width * scale), Math.round(bitmap.height * scale));
  context.drawImage(bitmap, 0, 0, element.width, element.height);
  return element.toDataURL("image/png");
}

export const fileHash = async (file: Blob): Promise<string> => sha256(new Uint8Array(await file.arrayBuffer()));

export async function slice(file: Blob, tileCount: number): Promise<Sliced> {
  const bitmap = await decode(file);
  const [, context] = canvas(bitmap.width, bitmap.height);
  context.drawImage(bitmap, 0, 0);
  const { cols, rows } = gridFor(tileCount);
  const tiles: Sliced["tiles"] = [];
  for (let tile = 1; tile <= tileCount; tile += 1) {
    const r = tileRect(tile, cols, rows, bitmap.width, bitmap.height);
    const data = context.getImageData(r.x, r.y, r.w, r.h).data;
    tiles.push({ tile, hash: await tileHash(data, r.w, r.h), blank: isBlank(data) });
  }
  return { tiles, preview: await previewOf(file) };
}

/** The built-in sample files, served beside the app. */
export async function sampleFile(name: "frame.png" | "render-first.png" | "render-retry.png"): Promise<File> {
  const response = await fetch(`${import.meta.env.BASE_URL}sample/${name}`);
  if (!response.ok) throw new Error(`Could not load the sample image ${name}.`);
  return new File([await response.blob()], name, { type: "image/png" });
}
