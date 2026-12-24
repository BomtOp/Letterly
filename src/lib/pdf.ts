import "server-only";
import { existsSync } from "node:fs";
import puppeteer, { type Browser } from "puppeteer-core";

const LOCAL = [process.env.CHROMIUM_PATH, "/usr/bin/chromium", "/usr/bin/google-chrome", "/opt/pw-browsers/chromium", "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"];
const holder = globalThis as unknown as { latterlyBrowser?: Promise<Browser> };

async function launch(): Promise<Browser> {
  const local = LOCAL.find((p) => p && existsSync(p));
  if (local) return puppeteer.launch({ executablePath: local, args: ["--no-sandbox", "--disable-dev-shm-usage", "--font-render-hinting=none"] });
  // Serverless hosts have no browser of their own.
  const chromium = (await import("@sparticuz/chromium")).default;
  return puppeteer.launch({ executablePath: await chromium.executablePath(), args: chromium.args });
}

async function browser(): Promise<Browser> {
  const open = await holder.latterlyBrowser?.catch(() => undefined);
  if (open?.connected) return open;
  holder.latterlyBrowser = launch();
  return holder.latterlyBrowser;
}

export async function htmlToPdf(html: string, size: { w: number; h: number }): Promise<Buffer> {
  const page = await (await browser()).newPage();
  try {
    // The page carries its own fonts and pictures. It has no reason to reach the network.
    await page.setRequestInterception(true);
    page.on("request", (r) => void (/^(data:|about:)/.test(r.url()) ? r.continue() : r.abort()));
    await page.setContent(html, { waitUntil: "load" });
    await page.waitForFunction("window.ready || window.failed", { timeout: 20000 });
    const failed = await page.evaluate("window.failed");
    if (failed) throw new Error(`Page layout failed: ${failed}`);
    return Buffer.from(await page.pdf({ width: `${size.w}mm`, height: `${size.h}mm`, printBackground: true, preferCSSPageSize: true, tagged: true }));
  } finally {
    await page.close().catch(() => {});
  }
}
