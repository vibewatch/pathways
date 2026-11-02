import { test, expect } from "@playwright/test";
import { readFile, stat } from "node:fs/promises";
import { join } from "node:path";
import sharp from "sharp";
import { artworkYear, connectionPuzzle, orderCorrect, orderPuzzle, shuffled } from "../lib/game";
import type { Artwork } from "../lib/types";

const artworks = JSON.parse(await readFile("public/data/manifest.json", "utf8")) as Artwork[];

test("licensed collection is complete and every image exists locally", async () => {
  expect(artworks).toHaveLength(821);
  for (const artwork of artworks) {
    expect(artwork.licence).toMatch(/^(public domain|cc0)/i);
    for (const path of [artwork.full, artwork.tile]) {
      expect((await stat(join("public", path))).size).toBeGreaterThan(0);
    }
  }
});

test("puzzles handle historical dates and keep valid, distinct groups", () => {
  expect(artworkYear("circa 1575")).toBe(1575);
  expect(artworkYear("500 BCE")).toBe(-500);
  expect(artworkYear("5th century BC")).toBe(-450);
  expect(artworkYear("19th century")).toBe(1850);
  expect(artworkYear("unknown")).toBeNull();
  for (let level = 1; level <= 3; level++) {
    const order = orderPuzzle(artworks, level);
    expect(order).toHaveLength(level + 3);
    expect(new Set(order.map((item) => artworkYear(item.date))).size).toBe(order.length);
    order.sort((a, b) => artworkYear(a.date)! - artworkYear(b.date)!);
    expect(orderCorrect(order)).toBe(true);
    expect(orderCorrect([...order].reverse())).toBe(false);
  }
  const connections = connectionPuzzle(artworks);
  expect(new Set(connections.map((item) => item.id)).size).toBe(16);
  const domains = [...new Set(connections.map((item) => item.domain))];
  expect(domains).toHaveLength(4);
  domains.forEach((domain) => expect(connections.filter((item) => item.domain === domain)).toHaveLength(4));
  const original = [1, 2, 3];
  expect(shuffled(original, () => 0)).not.toEqual(original);
  expect(original).toEqual([1, 2, 3]);
});

test("gallery renders real WebGL, navigates, opens tiles, and restores focus", async ({ page }, testInfo) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => { if (message.type() === "error") errors.push(message.text()); });
  await page.goto("./");
  await expect(page.getByRole("heading", { name: "Pathways", exact: true })).toBeVisible();
  await expect(page.locator(".loading")).toHaveCount(0);
  await expect(page.locator(".fallback-collection")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Resume motion" })).toBeVisible();
  if (testInfo.project.name === "mobile") {
    const play = (await page.getByRole("button", { name: "Play", exact: true }).boundingBox())!;
    const random = (await page.getByRole("button", { name: /^Random/ }).boundingBox())!;
    expect(Math.abs(play.height - random.height)).toBeLessThan(2);
  }
  await expect.poll(async () => {
    const stats = await sharp(await page.locator("canvas.scene").screenshot()).stats();
    return stats.channels[0].stdev;
  }).toBeGreaterThan(20);
  const before = await page.locator("canvas.scene").screenshot();
  if (testInfo.project.name === "desktop") {
    await page.mouse.move(640, 400);
    await page.mouse.wheel(0, 600);
    await page.keyboard.press("ArrowUp");
  } else {
    await page.locator("canvas.scene").dispatchEvent("wheel", { deltaY: 600 });
  }
  await page.waitForTimeout(500);
  const after = await page.locator("canvas.scene").screenshot();
  expect(before.equals(after)).toBe(false);
  await page.getByRole("button", { name: /^Random/ }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await expect(page.locator(".detail-image")).toBeVisible();
  await expect.poll(() => page.locator(".detail-image").evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(0);
  await expect(page).toHaveURL(/#tile=/);
  await expect(page.getByRole("link", { name: /Visit collection source/ })).toHaveAttribute("href", /^https?:\/\//);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByRole("button", { name: /^Random/ })).toBeFocused();
  await page.screenshot({ path: testInfo.outputPath("gallery.png") });
  expect(errors).toEqual([]);
});

test("credits search, deep links, and keyboard modal controls work", async ({ page }) => {
  await page.goto("./");
  await expect(page.locator(".loading")).toHaveCount(0);
  await page.getByRole("button", { name: "Credits", exact: true }).click();
  await page.getByRole("searchbox").fill("Van Gogh");
  await expect(page.locator(".credits-list li").first()).toBeVisible();
  const count = await page.locator(".credits-list li").count();
  expect(count).toBeGreaterThan(0);
  expect(count).toBeLessThan(821);
  const first = page.locator(".credits-list li button").first();
  await first.click();
  await expect(page.locator(".detail-panel")).toBeVisible();
  const link = page.url();
  await page.reload();
  await expect(page.locator(".detail-panel")).toBeVisible();
  await expect(page).toHaveURL(link);
  await page.getByRole("button", { name: /^Close/ }).focus();
  await page.keyboard.press("Shift+Tab");
  await expect(page.getByRole("button", { name: /Another discovery/ })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  expect(new URL(page.url()).hash).toBe("");
});

test("all six game rounds work and scores survive reload", async ({ page }) => {
  test.slow();
  await page.goto("./");
  await expect(page.locator(".loading")).toHaveCount(0);
  await page.getByRole("button", { name: "Play", exact: true }).click();
  await page.getByRole("button", { name: "Begin", exact: true }).click();
  for (let level = 1; level <= 3; level++) {
    await expect(page.locator(".order-card")).toHaveCount(level + 3);
    const sources = await page.locator(".order-card img").evaluateAll((images) =>
      images.map((image) => image.getAttribute("src")!));
    const wanted = [...sources].sort((a, b) =>
      artworkYear(artworks.find((item) => a.endsWith(item.tile))!.date)! -
      artworkYear(artworks.find((item) => b.endsWith(item.tile))!.date)!);
    for (let position = 0; position < wanted.length; position++) {
      let current = (await page.locator(".order-card img").evaluateAll((images) =>
        images.map((image) => image.getAttribute("src")!))).indexOf(wanted[position]);
      while (current > position) {
        await page.locator(".order-card").nth(current).getByRole("button", { name: /earlier/ }).click();
        current--;
      }
    }
    await page.getByRole("button", { name: "Check sequence" }).click();
    await expect(page.getByRole("status")).toContainText("Beautifully placed");
    await page.getByRole("button", { name: "Find connections" }).click();
    await expect(page.locator(".connection-card")).toHaveCount(16);
    // Image filenames identify the works even when the final level hides titles.
    const connectionSources = await page.locator(".connection-card img").evaluateAll((images) =>
      images.map((image) => (image as HTMLImageElement).getAttribute("src")!));
    const groups = new Map<string, string[]>();
    for (const source of connectionSources) {
      const artwork = artworks.find((item) => source.endsWith(item.tile))!;
      groups.set(artwork.domain, [...(groups.get(artwork.domain) || []), source]);
    }
    for (const group of groups.values()) {
      for (const source of group) await page.locator(`.connection-card:has(img[src="${source}"])`).click();
      await page.getByRole("button", { name: "Connect four" }).click();
    }
    await expect(page.locator(".connection-card")).toHaveCount(0);
    await page.getByRole("button", { name: level < 3 ? "Next level" : "See results" }).click();
  }
  await expect(page.getByRole("heading", { name: "18,000 points." })).toBeVisible();
  await page.reload();
  await expect(page.locator(".loading")).toHaveCount(0);
  await page.getByRole("button", { name: "Play", exact: true }).click();
  await page.getByRole("button", { name: "Leaderboard", exact: true }).click();
  await expect(page.locator(".leaderboard")).toContainText("18,000");
});

test("dragging looks without selecting and double-clicking approaches a tile", async ({ page }) => {
  await page.goto("./");
  await expect(page.locator(".loading")).toHaveCount(0);
  const scene = page.locator("canvas.scene");
  const bounds = (await scene.boundingBox())!;
  await scene.click({ position: { x: bounds.width * 0.2, y: bounds.height * 0.5 } });
  await expect(page.locator(".detail-panel")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.mouse.move(bounds.width * 0.5, bounds.height * 0.45);
  await page.mouse.down();
  await page.mouse.move(bounds.width * 0.57, bounds.height * 0.48, { steps: 6 });
  await page.mouse.up();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await scene.dblclick({ position: { x: bounds.width * 0.2, y: bounds.height * 0.5 } });
  await expect(page.locator(".detail-panel")).toBeVisible();
  await expect(page).toHaveURL(/#tile=/);
});

test("WebGL failure preserves a fully usable collection", async ({ page }) => {
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, ...args: Parameters<typeof original>) {
      if (String(args[0]).includes("webgl")) return null;
      return original.apply(this, args);
    } as typeof original;
  });
  await page.goto("./");
  await expect(page.locator(".fallback-collection")).toBeVisible();
  await expect(page.locator(".fallback-grid button")).toHaveCount(821);
  await page.locator(".fallback-grid button").first().click();
  await expect(page.locator(".detail-panel")).toBeVisible();
});
