import { describe, expect, it } from "vitest";
import { MAX_PAGES, RASTER_FORMAT_DEFLATE_V1, RASTER_FORMAT_RAW_V1 } from "./model";
import {
  PdfSanitizationError,
  reconstructInertPdf,
  type RasterPageInput,
} from "./pdf-reconstruct.server";

async function deflateBytes(raw: Uint8Array<ArrayBuffer>): Promise<Uint8Array<ArrayBuffer>> {
  const stream = new Blob([raw]).stream().pipeThrough(new CompressionStream("deflate"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

function makeSolidRgb(
  width: number,
  height: number,
  r: number,
  g: number,
  b: number,
): Uint8Array<ArrayBuffer> {
  const rgb = new Uint8Array(width * height * 3);
  for (let i = 0; i < rgb.length; i += 3) {
    rgb[i] = r;
    rgb[i + 1] = g;
    rgb[i + 2] = b;
  }
  return rgb;
}

describe("reconstructInertPdf", () => {
  it("reconstructs a valid, strictly inert multi-page PDF readable by PDF.js", async () => {
    const page1Rgb = makeSolidRgb(64, 96, 250, 248, 240);
    const page2Rgb = makeSolidRgb(64, 96, 22, 48, 86);

    const pages: RasterPageInput[] = [
      {
        width: 64,
        height: 96,
        pageWidthPt: 595.28,
        pageHeightPt: 841.89,
        encoding: RASTER_FORMAT_DEFLATE_V1,
        data: await deflateBytes(page1Rgb),
      },
      {
        width: 64,
        height: 96,
        pageWidthPt: 595.28,
        pageHeightPt: 841.89,
        encoding: RASTER_FORMAT_RAW_V1,
        data: page2Rgb,
      },
    ];

    const result = await reconstructInertPdf(pages);
    expect(result.pageCount).toBe(2);
    expect(result.sha256).toMatch(/^[0-9a-f]{64}$/);
    expect(result.bytes.byteLength).toBeGreaterThan(200);

    const latin1 = new TextDecoder("latin1").decode(result.bytes);
    expect(latin1.startsWith("%PDF-1.4\n")).toBe(true);
    expect(latin1).toContain("/Type /Catalog /Pages 2 0 R");
    expect(latin1).toContain("/Subtype /Image");
    expect(latin1).toContain("/ColorSpace /DeviceRGB");
    expect(latin1).toContain("/Filter /FlateDecode");
    expect(latin1.trimEnd().endsWith("%%EOF")).toBe(true);

    // Must contain zero active PDF constructs.
    for (const forbidden of [
      "/JavaScript",
      "/JS",
      "/OpenAction",
      "/AA",
      "/Launch",
      "/URI",
      "/EmbeddedFile",
      "/EmbeddedFiles",
      "/AcroForm",
      "/Annot",
      "/RichMedia",
    ]) {
      expect(latin1).not.toContain(forbidden);
    }

    // Parse with PDF.js to prove real PDF readers accept and inspect every page cleanly.
    const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
    const task = pdfjs.getDocument({
      data: result.bytes.slice(),
      useSystemFonts: false,
      stopAtErrors: true,
    });
    try {
      const doc = await task.promise;
      expect(doc.numPages).toBe(2);
      const p1 = await doc.getPage(1);
      const vp1 = p1.getViewport({ scale: 1 });
      expect(Math.round(vp1.width)).toBe(595);
      expect(Math.round(vp1.height)).toBe(842);
      p1.cleanup();
      const p2 = await doc.getPage(2);
      const vp2 = p2.getViewport({ scale: 1 });
      expect(Math.round(vp2.width)).toBe(595);
      expect(Math.round(vp2.height)).toBe(842);
      p2.cleanup();
    } finally {
      await task.destroy();
    }
  });

  it("blocks decompression bombs that expand beyond width * height * 3", async () => {
    // Declared as 10x10 (300 bytes), but actual deflated stream expands to 500,000 bytes.
    const bombRaw = new Uint8Array(500_000);
    const bombDeflated = await deflateBytes(bombRaw);

    await expect(
      reconstructInertPdf([
        {
          width: 10,
          height: 10,
          pageWidthPt: 595,
          pageHeightPt: 842,
          encoding: RASTER_FORMAT_DEFLATE_V1,
          data: bombDeflated,
        },
      ]),
    ).rejects.toThrow(PdfSanitizationError);
  });

  it("rejects truncated pixel streams, raw PDF payloads, invalid page counts, and oversized dimensions", async () => {
    const truncated = await deflateBytes(new Uint8Array(100));
    await expect(
      reconstructInertPdf([
        {
          width: 10,
          height: 10,
          pageWidthPt: 595,
          pageHeightPt: 842,
          encoding: RASTER_FORMAT_DEFLATE_V1,
          data: truncated,
        },
      ]),
    ).rejects.toThrow(PdfSanitizationError);

    // Malicious raw PDF bytes disguised as a deflate stream must fail.
    const rawPdf = new TextEncoder().encode(
      "%PDF-1.7\n1 0 obj << /OpenAction << /JS (alert(1)) >> >> endobj\n%%EOF",
    );
    await expect(
      reconstructInertPdf([
        {
          width: 10,
          height: 10,
          pageWidthPt: 595,
          pageHeightPt: 842,
          encoding: RASTER_FORMAT_DEFLATE_V1,
          data: rawPdf,
        },
      ]),
    ).rejects.toThrow(PdfSanitizationError);

    // 0 pages
    await expect(reconstructInertPdf([])).rejects.toThrow(PdfSanitizationError);

    // > MAX_PAGES
    const validSmall = await deflateBytes(makeSolidRgb(4, 4, 255, 255, 255));
    const tooManyPages: RasterPageInput[] = Array.from({ length: MAX_PAGES + 1 }, () => ({
      width: 4,
      height: 4,
      pageWidthPt: 595,
      pageHeightPt: 842,
      encoding: RASTER_FORMAT_DEFLATE_V1,
      data: validSmall,
    }));
    await expect(reconstructInertPdf(tooManyPages)).rejects.toThrow(PdfSanitizationError);

    // Oversized edge (> 1600)
    await expect(
      reconstructInertPdf([
        {
          width: 1601,
          height: 10,
          pageWidthPt: 595,
          pageHeightPt: 842,
          encoding: RASTER_FORMAT_RAW_V1,
          data: new Uint8Array(1601 * 10 * 3),
        },
      ]),
    ).rejects.toThrow(PdfSanitizationError);
  });
});
