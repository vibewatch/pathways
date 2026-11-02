import { mkdir, writeFile, stat } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import sharp from "sharp";
import type { Artwork } from "../lib/types.ts";

const origin = "https://pathways.pplx.app/";
const root = resolve("public");
const response = await fetch(new URL("data/manifest.json", origin));
if (!response.ok) throw new Error(`Manifest: ${response.status}`);
const entries = (await response.json()) as Artwork[];
const permitted = entries.filter((entry) => /^(public domain|cc0)/i.test(entry.licence));
if (permitted.length !== entries.length) {
  throw new Error("License audit failed: manual review needed before downloading.");
}

const files = permitted.map(({ full }) => full);
let completed = 0;
const queue = [...new Set(files)];

async function download(path: string) {
  const destination = resolve(root, path);
  if (!destination.startsWith(root + "/") || !/^assets\/(tiles|full)\/[\w-]+\.webp$/.test(path)) {
    throw new Error(`Unsafe asset path: ${path}`);
  }
  try {
    if ((await stat(destination)).size > 0) return;
  } catch { /* Missing assets are downloaded below. */ }
  await mkdir(dirname(destination), { recursive: true });
  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      const result = await fetch(new URL(path, origin), { signal: AbortSignal.timeout(45_000) });
      if (!result.ok) throw new Error(`${path}: HTTP ${result.status}`);
      const bytes = Buffer.from(await result.arrayBuffer());
      if (bytes.toString("ascii", 0, 4) !== "RIFF" || bytes.toString("ascii", 8, 12) !== "WEBP") {
        throw new Error(`${path}: invalid WebP`);
      }
      await writeFile(destination, bytes);
      return;
    } catch (error) {
      if (attempt === 3) throw error;
      await new Promise((done) => setTimeout(done, 1000 * (attempt + 1)));
    }
  }
}

await Promise.all(Array.from({ length: 10 }, async () => {
  while (queue.length) {
    const path = queue.shift();
    if (!path) break;
    await download(path);
    const artwork = permitted.find((entry) => entry.full === path)!;
    const thumbnail = resolve(root, artwork.tile);
    if (!thumbnail.startsWith(root + "/") || !/^assets\/tiles\/[\w-]+\.webp$/.test(artwork.tile)) {
      throw new Error(`Unsafe thumbnail path: ${artwork.tile}`);
    }
    await mkdir(dirname(thumbnail), { recursive: true });
    await sharp(resolve(root, path)).resize(320, 240, { fit: "cover" }).webp({ quality: 85 }).toFile(thumbnail);
    completed++;
    if (completed % 100 === 0) console.log(`${completed}/${files.length} assets downloaded`);
  }
}));

await mkdir(resolve(root, "data"), { recursive: true });
await writeFile(resolve(root, "data/manifest.json"), JSON.stringify(permitted, null, 2) + "\n");
console.log(`Verified ${completed} full images and generated ${completed} thumbnails with attribution.`);
