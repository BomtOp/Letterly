import "server-only";
import { existsSync } from "node:fs";
import puppeteer, { type Browser, type Page } from "puppeteer-core";

const LOCAL = [process.env.CHROMIUM_PATH, "/usr/bin/chromium", "/usr/bin/google-chrome", "/opt/pw-browsers/chromium", "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"];
const holder = globalThis as unknown as { letterlyBrowser?: Promise<Browser> };

async function launch(): Promise<Browser> {
  // Serverless hosts have no browser of their own. PDF_BROWSER=bundled tries that one on Linux.
  const local = process.env.PDF_BROWSER === "bundled" ? undefined : LOCAL.find((p) => p && existsSync(p));
  if (local) return puppeteer.launch({ executablePath: local, args: ["--no-sandbox", "--disable-dev-shm-usage", "--font-render-hinting=none"] });
  const chromium = (await import("@sparticuz/chromium")).default;
  chromium.setGraphicsMode = false; // Pages have no 3D, and leaving it out starts faster.
  return puppeteer.launch({ headless: "shell", executablePath: await chromium.executablePath(), args: await puppeteer.defaultArgs({ args: [...chromium.args, "--font-render-hinting=none"], headless: "shell" }) });
}

async function browser(): Promise<Browser> {
  const open = await holder.letterlyBrowser?.catch(() => undefined);
  if (open?.connected) return open;
  holder.letterlyBrowser = launch();
  return holder.letterlyBrowser;
}

async function newPage(): Promise<Page> {
  try { return await (await browser()).newPage(); }
  catch {
    // A browser kept from an earlier request can die while the host sleeps. Start another, once.
    holder.letterlyBrowser = undefined;
    return (await browser()).newPage();
  }
}

/** Start the browser ahead of time. It is most of the wait for a first PDF. */
export async function warmUp(): Promise<void> { await (await newPage()).close(); }

export async function htmlToPdf(html: string, size: { w: number; h: number }): Promise<Buffer> {
  const page = await newPage();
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
