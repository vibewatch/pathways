import { defineConfig, devices } from "@playwright/test";
import { createServer } from "node:net";

if (!process.env.PATHWAYS_TEST_PORT) {
  const server = createServer();
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  process.env.PATHWAYS_TEST_PORT = String((server.address() as { port: number }).port);
  await new Promise<void>((resolve) => server.close(() => resolve()));
}
const localUrl = `http://127.0.0.1:${process.env.PATHWAYS_TEST_PORT}`;

export default defineConfig({
  testDir: "./tests",
  fullyParallel: false,
  workers: 1,
  reporter: "list",
  timeout: 60_000,
  expect: { timeout: 15_000 },
  use: {
    baseURL: process.env.TEST_BASE_URL ? `${process.env.TEST_BASE_URL.replace(/\/$/, "")}/` : localUrl,
    browserName: "chromium",
    viewport: { width: 1280, height: 800 },
    reducedMotion: "reduce",
    launchOptions: {
      executablePath: "/usr/bin/google-chrome",
      args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--disable-dev-shm-usage"],
    },
    screenshot: "only-on-failure",
  },
  projects: [
    { name: "desktop" },
    { name: "mobile", use: { ...devices["iPhone 13"], defaultBrowserType: "chromium" } },
  ],
  webServer: process.env.TEST_BASE_URL ? undefined : {
    command: `python3 -m http.server ${process.env.PATHWAYS_TEST_PORT} --bind 127.0.0.1 --directory out`,
    url: localUrl,
    reuseExistingServer: false,
    timeout: 20_000,
  },
});
