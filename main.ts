// Entry program for news-image-20261128.
//
// The finished front page lives beside this file as entry.png (drawn by
// draw_frontpage.py, 1024x1024, 40 dated stories). This program only
// verifies the PNG and copies it to the grader's output directory:
//
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
//
// No network, no randomness: the same bytes go out every run.

import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";

const PNG_SIG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const BYTE_CAP = 1048576;
const SIDE_CAP = 1024;

function fail(message: string): never {
  throw new Error(`entry.png rejected: ${message}`);
}

function readDims(png: Buffer): [number, number] {
  // PNG layout: 8-byte signature, then the IHDR chunk. Width and height
  // are the first two big-endian uint32s of the IHDR data, at offsets
  // 16 and 20. Anything shorter than that cannot be a whole PNG.
  if (png.length < 24) fail(`only ${png.length} bytes, too short for an IHDR`);
  for (let i = 0; i < PNG_SIG.length; i++) {
    if (png[i] !== PNG_SIG[i]) fail("bad PNG signature");
  }
  if (png.toString("ascii", 12, 16) !== "IHDR") fail("first chunk is not IHDR");
  // IHDR data: bit depth at offset 24, colour type at 25. The front page
  // is drawn as 8-bit RGB; anything else (palette, grey, 16-bit) would
  // mean the wrong file got bundled.
  const bitDepth = png[24];
  const colourType = png[25];
  if (bitDepth !== 8) fail(`bit depth ${bitDepth}, expected 8`);
  if (colourType !== 2 && colourType !== 6) {
    fail(`colour type ${colourType}, expected RGB (2) or RGBA (6)`);
  }
  // A 1024x1024 broadsheet with 40 stories cannot be a few kilobytes:
  // a blank or placeholder image would be far smaller than the real one.
  if (png.length < 50000) fail(`${png.length} bytes, too small for the front page`);
  return [png.readUInt32BE(16), png.readUInt32BE(20)];
}

function hasIend(png: Buffer): boolean {
  // A whole PNG ends with the 12-byte IEND chunk: length 0, type IEND,
  // and the fixed CRC ae 42 60 82.
  if (png.length < 12) return false;
  const tail = png.subarray(png.length - 12);
  return (
    tail.readUInt32BE(0) === 0 &&
    tail.toString("ascii", 4, 8) === "IEND" &&
    tail.readUInt32BE(8) === 0xae426082
  );
}

async function main(): Promise<void> {
  const here = new URL("./entry.png", import.meta.url);
  const png = await readFile(here);
  const [width, height] = readDims(png);
  if (png.length > BYTE_CAP) {
    fail(`${png.length} bytes, over the 1 MiB cap`);
  }
  if (width > SIDE_CAP || height > SIDE_CAP) {
    fail(`${width}x${height}, over the 1024x1024 cap`);
  }
  if (!hasIend(png)) fail("no IEND chunk at the end (truncated?)");

  const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";
  await mkdir(outDir, { recursive: true });
  const target = join(outDir, "entry.png");
  await writeFile(target, png);
  const written = (await readFile(target)).length;
  if (written !== png.length) {
    fail(`wrote ${written} bytes, expected ${png.length}`);
  }
  console.log(`wrote ${target} (${width}x${height}, ${written} bytes)`);
}

await main();
