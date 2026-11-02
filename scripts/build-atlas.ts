import { readFile, writeFile } from "node:fs/promises";
import sharp from "sharp";
import type { Artwork } from "../lib/types.ts";

const artworks = JSON.parse(await readFile("public/data/manifest.json", "utf8")) as Artwork[];
const columns = 32;
const width = 128;
const height = 96;
const rows = Math.ceil(artworks.length / columns);
const images = await Promise.all(artworks.map(async (artwork, index) => ({
  input: await sharp(`public/${artwork.tile}`).resize(width - 2, height - 2, { fit: "cover" })
    .extend({ top: 1, bottom: 1, left: 1, right: 1, extendWith: "copy" }).toBuffer(),
  left: (index % columns) * width,
  top: Math.floor(index / columns) * height,
})));

await sharp({
  create: { width: columns * width, height: rows * height, channels: 3, background: "#15180e" },
}).composite(images).webp({ quality: 87 }).toFile("public/assets/gallery-atlas.webp");
await writeFile("public/data/atlas.json", JSON.stringify({ columns, rows, width, height }));
console.log(`Built ${columns * width} x ${rows * height} atlas for ${artworks.length} artworks.`);
