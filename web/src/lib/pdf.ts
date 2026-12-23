import type { Browser } from "puppeteer-core";

/**
 * Turning a page of HTML into a PDF, on the server.
 *
 * Printing from the reader's browser cannot be made reliable: Chrome honours
 * `@page` margins, Safari applies its own and offers no way to change them, and
 * a CV that fits on one page in one browser spills onto two in the other. The
 * page belongs to the dialog, and the dialog is not ours.
 *
 * So the same Chromium builds every PDF, with the margins written here rather
 * than chosen by whoever clicked. What the reader's browser is becomes
 * irrelevant, which is the whole point.
 */

/** What the margins below leave for the text, in CSS pixels (96 to the inch). */
const MM = 96 / 25.4;
const TEXT_WIDTH = 178 * MM;
const TEXT_HEIGHT = 271 * MM;

/** 10pt text becomes 9.2pt at the least and 11.5pt at the most. */
const SMALLEST = 0.92;
const LARGEST = 1.15;

/**
 * How much to enlarge a CV so that it fills its page, or shrink one that runs
 * a few lines over. One that cannot fit on a single page keeps its size.
 *
 * `heightAt` lays the text out at a width and says how tall it came out: larger
 * text wraps sooner, so the height has to be measured, not multiplied.
 */
export async function fitToPage(
  heightAt: (width: number) => Promise<number>,
): Promise<number> {
  for (let percent = LARGEST * 100; percent >= SMALLEST * 100; percent -= 1) {
    const scale = Math.round(percent) / 100;
    // One pixel to spare, or rounding can push the last line to a second page.
    if ((await heightAt(TEXT_WIDTH / scale)) * scale <= TEXT_HEIGHT - 1) return scale;
  }
  return 1;
}

const A4 = { format: "a4" as const, margin: { top: "13mm", right: "16mm", bottom: "13mm", left: "16mm" } };

async function launch(): Promise<Browser> {
  const puppeteer = await import("puppeteer-core");

  // Locally there is a real Chrome; on Vercel there is only the packaged build,
  // which is why the dependency exists at all.
  const local = process.env.LOCAL_CHROME_PATH;
  if (local) {
    return puppeteer.launch({ executablePath: local, headless: true });
  }

  const chromium = (await import("@sparticuz/chromium")).default;
  return puppeteer.launch({
    args: chromium.args,
    executablePath: await chromium.executablePath(),
    headless: true,
  });
}

export async function renderPdf(html: string): Promise<Uint8Array> {
  const browser = await launch();
  try {
    const page = await browser.newPage();
    await page.setContent(html, { waitUntil: "load" });
    // The font decides where every justified line breaks. Measuring before it
    // is ready paginates the document against the fallback face.
    await page.evaluateHandle("document.fonts.ready");
    await page.emulateMediaType("print");
    const scale = await fitToPage((width) =>
      page.evaluate((px) => {
        document.body.style.margin = "0";
        document.body.style.width = `${px}px`;
        return document.body.getBoundingClientRect().height;
      }, width),
    );
    await page.evaluate(() => {
      document.body.style.width = "";
    });
    return await page.pdf({ ...A4, scale, printBackground: false, preferCSSPageSize: false });
  } finally {
    await browser.close();
  }
}
