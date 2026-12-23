/**
 * Turning an uploaded CV file into plain text.
 *
 * Runs on the server: the parsers are Node libraries, and the file should not
 * be handed to a third party from the browser anyway.
 */

export const ACCEPTED = ".pdf,.docx,.txt,.md";
export const MAX_BYTES = 5 * 1024 * 1024;

export class UnreadableCv extends Error {}

export type CvLink = { label: string; url: string };

/**
 * The links of a CV, listed after its text. In a PDF or a Word file the word
 * "LinkedIn" is only a label: its address is kept apart from the text, and
 * would be lost.
 */
export function withLinks(text: string, links: CvLink[]): string {
  const seen = new Set<string>();
  const lines = links
    .map(({ label, url }) => ({ label: label.replace(/\s+/g, " ").trim(), url: url.trim() }))
    .filter(({ url }) => /^https?:\/\//i.test(url) && !seen.has(url) && seen.add(url))
    .map(({ label, url }) => `- ${label || new URL(url).hostname}: ${url}`);
  return lines.length ? `${text}\n\nLINKS IN THE FILE\n${lines.join("\n")}` : text;
}

/** The links of a Word file, from the HTML it converts to. */
export function linksInHtml(html: string): CvLink[] {
  const plain = (s: string) => s.replace(/<[^>]+>/g, "").replace(/&amp;/g, "&");
  return [...html.matchAll(/<a\s[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi)].map((m) => ({
    label: plain(m[2]),
    url: plain(m[1]),
  }));
}

type PdfDocument = Awaited<ReturnType<typeof import("unpdf").getDocumentProxy>>;

/** A PDF link is an area of the page: its label is the text inside that area. */
async function linksInPdf(pdf: PdfDocument): Promise<CvLink[]> {
  const links: CvLink[] = [];
  for (let n = 1; n <= pdf.numPages; n++) {
    const page = await pdf.getPage(n);
    const areas = (await page.getAnnotations()).filter((a) => a.subtype === "Link" && a.url);
    if (!areas.length) continue;
    const { items } = await page.getTextContent();
    for (const { url, rect } of areas) {
      const [left, bottom, right, top] = rect as number[];
      const label = items
        .map((item) => {
          if (!("str" in item)) return "";
          const middle = item.transform[4] + item.width / 2;
          const y = item.transform[5];
          return middle >= left && middle <= right && y >= bottom && y <= top ? item.str : "";
        })
        .join("");
      links.push({ label, url });
    }
  }
  return links;
}

export async function extractCvText(file: File): Promise<string> {
  if (file.size > MAX_BYTES) {
    throw new UnreadableCv("That file is over 5 MB. A CV should be far smaller.");
  }

  const name = file.name.toLowerCase();
  const buffer = Buffer.from(await file.arrayBuffer());
  let text: string;
  let links: CvLink[] = [];

  if (name.endsWith(".docx")) {
    const mammoth = await import("mammoth");
    text = (await mammoth.extractRawText({ buffer })).value;
    links = linksInHtml((await mammoth.convertToHtml({ buffer })).value);
  } else if (name.endsWith(".pdf")) {
    const { extractText, getDocumentProxy } = await import("unpdf");
    const pdf = await getDocumentProxy(new Uint8Array(buffer));
    text = (await extractText(pdf, { mergePages: true })).text;
    links = await linksInPdf(pdf);
  } else if (name.endsWith(".txt") || name.endsWith(".md")) {
    text = buffer.toString("utf-8");
  } else {
    throw new UnreadableCv(
      "Upload a .pdf, .docx, .txt or .md file. Old .doc files are not readable - " +
        "open it and save as .docx.",
    );
  }

  if (text.trim().length < 100) {
    // A scanned CV is a picture of text: the file has pages but no characters.
    throw new UnreadableCv(
      "Almost no text came out of that file. If it is a scan, the words are an " +
        "image - save the CV from your word processor as .docx or .pdf instead.",
    );
  }
  return withLinks(text, links);
}
