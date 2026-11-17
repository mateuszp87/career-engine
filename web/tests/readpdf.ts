// Reads a PDF the same way the site does, for tests and for checking a real resume by hand:
//   npx tsx tests/readpdf.ts path/to/resume.pdf
import fs from "node:fs";
import { pageText } from "../src/lib/pdflines";

export async function readPdf(path: string) {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const doc = await pdfjs.getDocument({ data: new Uint8Array(fs.readFileSync(path)) }).promise;
  const pages: string[] = [];
  for (let i = 1; i <= doc.numPages; i++) {
    const page = await doc.getPage(i);
    const c = await page.getTextContent();
    const items = (c.items as { str: string; transform: number[]; width: number; height: number }[])
      .filter((it) => typeof it.str === "string" && it.str.length)
      .map((it) => ({ str: it.str, x: it.transform[4], y: it.transform[5], w: it.width, h: it.height || Math.abs(it.transform[3]) || 10 }));
    pages.push(pageText(items, page.view[2] - page.view[0]));
  }
  return { text: pages.join("\n"), pages: doc.numPages };
}

if (process.argv[1]?.endsWith("readpdf.ts") && process.argv[2]) readPdf(process.argv[2]).then((r) => console.log(r.text));
