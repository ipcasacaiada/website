import {
  MAX_OUTPUT_PDF_BYTES,
  MAX_PAGE_PT,
  MAX_PAGES,
  MAX_RASTER_EDGE_PX,
  MAX_TOTAL_PIXELS,
  RASTER_FORMAT_DEFLATE_V1,
  RASTER_FORMAT_RAW_V1,
} from "./model";

export interface RasterPageInput {
  width: number;
  height: number;
  pageWidthPt: number;
  pageHeightPt: number;
  encoding: typeof RASTER_FORMAT_DEFLATE_V1 | typeof RASTER_FORMAT_RAW_V1;
  data: Uint8Array;
}

export interface ReconstructedPdfResult {
  bytes: Uint8Array<ArrayBuffer>;
  sha256: string;
  pageCount: number;
}

export class PdfSanitizationError extends Error {
  readonly code: string;
  constructor(code: string, message = "Falha ao validar páginas rasterizadas do PDF") {
    super(message);
    this.name = "PdfSanitizationError";
    this.code = code;
  }
}

export class ReconstructedPdfTooLargeError extends PdfSanitizationError {
  constructor(message = "PDF reconstruído excede o limite de 4 MB") {
    super("pdf_too_large", message);
    this.name = "ReconstructedPdfTooLargeError";
  }
}

const encoder = new TextEncoder();

function toArrayBufferView(data: Uint8Array): Uint8Array<ArrayBuffer> {
  const copy = new Uint8Array(data.byteLength);
  copy.set(data);
  return copy;
}

function formatPt(value: number): string {
  if (!Number.isFinite(value) || value < 1 || value > MAX_PAGE_PT) {
    throw new PdfSanitizationError("invalid_page_pt");
  }
  return Number(value.toFixed(2)).toString();
}

/**
 * Inflates a client-supplied zlib/deflate stream with a strict upper bound so
 * decompression bombs are aborted immediately without allocating unbounded RAM.
 */
async function inflateWithExactLength(
  compressed: Uint8Array,
  expectedLength: number,
): Promise<Uint8Array<ArrayBuffer>> {
  if (compressed.byteLength === 0) {
    throw new PdfSanitizationError("empty_page_stream");
  }

  const stream = new Blob([toArrayBufferView(compressed)])
    .stream()
    .pipeThrough(new DecompressionStream("deflate"));
  const reader = stream.getReader();
  const output = new Uint8Array(expectedLength);
  let offset = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value || value.byteLength === 0) continue;
      if (offset + value.byteLength > expectedLength) {
        await reader.cancel();
        throw new PdfSanitizationError("decompression_overflow");
      }
      output.set(value, offset);
      offset += value.byteLength;
    }
  } catch (err) {
    if (err instanceof PdfSanitizationError) throw err;
    throw new PdfSanitizationError("invalid_deflate_stream");
  } finally {
    try {
      reader.releaseLock();
    } catch {
      /* stream already released */
    }
  }

  if (offset !== expectedLength) {
    throw new PdfSanitizationError("unexpected_pixel_length");
  }

  return output;
}

/**
 * Freshly compresses verified raw RGB pixel bytes on the server so no client-
 * supplied compressed stream bytes ever enter the reconstructed PDF.
 */
async function deflateOnServer(rawRgb: Uint8Array<ArrayBuffer>): Promise<Uint8Array<ArrayBuffer>> {
  const stream = new Blob([rawRgb]).stream().pipeThrough(new CompressionStream("deflate"));
  const reader = stream.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value || value.byteLength === 0) continue;
      total += value.byteLength;
      if (total > MAX_OUTPUT_PDF_BYTES) {
        await reader.cancel();
        throw new ReconstructedPdfTooLargeError();
      }
      chunks.push(value);
    }
  } finally {
    try {
      reader.releaseLock();
    } catch {
      /* stream already released */
    }
  }

  const result = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    result.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return result;
}

export async function sha256HexBytes(bytes: Uint8Array): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", toArrayBufferView(bytes));
  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

/**
 * Reconstructs a brand-new, minimal, strictly inert PDF 1.4 document inside the
 * Cloudflare Worker using ONLY server-validated dimensions and freshly server-
 * compressed 8-bit DeviceRGB pixel streams.
 *
 * No original PDF bytes, scripts, annotations, links, embedded files, forms,
 * fonts, or client metadata can ever survive into the deliverable.
 */
export async function reconstructInertPdf(
  pages: readonly RasterPageInput[],
): Promise<ReconstructedPdfResult> {
  if (!Array.isArray(pages) || pages.length < 1 || pages.length > MAX_PAGES) {
    throw new PdfSanitizationError("invalid_page_count");
  }

  const encodedPages: Array<{
    width: number;
    height: number;
    pageWidthPt: string;
    pageHeightPt: string;
    flateRgb: Uint8Array<ArrayBuffer>;
  }> = [];

  let totalPixels = 0;
  let totalImageBytes = 0;

  for (const page of pages) {
    const { width, height, pageWidthPt, pageHeightPt, encoding, data } = page;
    if (
      !Number.isSafeInteger(width) ||
      width < 1 ||
      width > MAX_RASTER_EDGE_PX ||
      !Number.isSafeInteger(height) ||
      height < 1 ||
      height > MAX_RASTER_EDGE_PX
    ) {
      throw new PdfSanitizationError("invalid_raster_dimensions");
    }

    const wPt = formatPt(pageWidthPt);
    const hPt = formatPt(pageHeightPt);

    totalPixels += width * height;
    if (totalPixels > MAX_TOTAL_PIXELS) {
      throw new PdfSanitizationError("pixel_budget_exceeded");
    }

    const expectedRgbBytes = width * height * 3;
    let rawRgb: Uint8Array<ArrayBuffer>;
    if (encoding === RASTER_FORMAT_DEFLATE_V1) {
      rawRgb = await inflateWithExactLength(data, expectedRgbBytes);
    } else if (encoding === RASTER_FORMAT_RAW_V1) {
      if (data.byteLength !== expectedRgbBytes) {
        throw new PdfSanitizationError("unexpected_pixel_length");
      }
      rawRgb = toArrayBufferView(data);
    } else {
      throw new PdfSanitizationError("unsupported_encoding");
    }

    // Re-compress the verified raw RGB buffer on the server.
    const flateRgb = await deflateOnServer(rawRgb);
    totalImageBytes += flateRgb.byteLength;
    if (totalImageBytes > MAX_OUTPUT_PDF_BYTES) {
      throw new ReconstructedPdfTooLargeError();
    }

    encodedPages.push({
      width,
      height,
      pageWidthPt: wPt,
      pageHeightPt: hPt,
      flateRgb,
    });
  }

  const pageCount = encodedPages.length;
  // Object numbering:
  // 1: Catalog
  // 2: Pages
  // For page i (0-based):
  //   3 + i*3: Page
  //   4 + i*3: Content stream
  //   5 + i*3: Image XObject
  const totalObjects = 2 + pageCount * 3;
  const parts: Uint8Array[] = [];
  const offsets: number[] = new Array(totalObjects + 1).fill(0);
  let cursor = 0;

  const pushBytes = (chunk: Uint8Array) => {
    parts.push(chunk);
    cursor += chunk.byteLength;
  };
  const pushText = (text: string) => {
    pushBytes(encoder.encode(text));
  };

  // PDF 1.4 header + binary marker
  pushText("%PDF-1.4\n");
  pushBytes(new Uint8Array([0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a]));

  // 1 0 obj: Catalog (inert: only /Type /Catalog and /Pages)
  offsets[1] = cursor;
  pushText("1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n");

  // 2 0 obj: Pages
  const kids = encodedPages.map((_, i) => `${3 + i * 3} 0 R`).join(" ");
  offsets[2] = cursor;
  pushText(`2 0 obj\n<< /Type /Pages /Count ${pageCount} /Kids [${kids}] >>\nendobj\n`);

  for (let i = 0; i < pageCount; i += 1) {
    const p = encodedPages[i];
    const pageObj = 3 + i * 3;
    const contentObj = 4 + i * 3;
    const imageObj = 5 + i * 3;

    offsets[pageObj] = cursor;
    pushText(
      `${pageObj} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${p.pageWidthPt} ${p.pageHeightPt}] /Resources << /XObject << /Im1 ${imageObj} 0 R >> >> /Contents ${contentObj} 0 R >>\nendobj\n`,
    );

    const contentStream = encoder.encode(
      `q ${p.pageWidthPt} 0 0 ${p.pageHeightPt} 0 0 cm /Im1 Do Q\n`,
    );
    offsets[contentObj] = cursor;
    pushText(`${contentObj} 0 obj\n<< /Length ${contentStream.byteLength} >>\nstream\n`);
    pushBytes(contentStream);
    pushText("endstream\nendobj\n");

    offsets[imageObj] = cursor;
    pushText(
      `${imageObj} 0 obj\n<< /Type /XObject /Subtype /Image /Width ${p.width} /Height ${p.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /FlateDecode /Length ${p.flateRgb.byteLength} >>\nstream\n`,
    );
    pushBytes(p.flateRgb);
    pushText("\nendstream\nendobj\n");
  }

  const xrefOffset = cursor;
  pushText(`xref\n0 ${totalObjects + 1}\n0000000000 65535 f \n`);
  for (let obj = 1; obj <= totalObjects; obj += 1) {
    pushText(`${String(offsets[obj]).padStart(10, "0")} 00000 n \n`);
  }
  pushText(
    `trailer\n<< /Size ${totalObjects + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`,
  );

  if (cursor > MAX_OUTPUT_PDF_BYTES) {
    throw new ReconstructedPdfTooLargeError();
  }

  const pdfBytes = new Uint8Array(cursor);
  let pos = 0;
  for (const part of parts) {
    pdfBytes.set(part, pos);
    pos += part.byteLength;
  }

  const sha256 = await sha256HexBytes(pdfBytes);
  return { bytes: pdfBytes, sha256, pageCount };
}
