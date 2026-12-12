import pdfWorkerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import {
  MAX_OUTPUT_PDF_BYTES,
  MAX_PAGE_PT,
  MAX_PAGES,
  MAX_RASTER_EDGE_PX,
  MAX_TOTAL_PIXELS,
  MAX_UPLOAD_BYTES,
  RASTER_FORMAT_DEFLATE_V1,
  RASTER_FORMAT_RAW_V1,
  type RasterManifest,
} from "./model";

export interface ClientRasterResult {
  manifest: RasterManifest;
  pageBlobs: Blob[];
  totalCompressedBytes: number;
}

export class ClientPdfValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ClientPdfValidationError";
  }
}

async function compressRgbBytes(
  rawRgb: Uint8Array<ArrayBuffer>,
): Promise<{ format: typeof RASTER_FORMAT_DEFLATE_V1 | typeof RASTER_FORMAT_RAW_V1; blob: Blob }> {
  if (typeof CompressionStream === "undefined") {
    return {
      format: RASTER_FORMAT_RAW_V1,
      blob: new Blob([rawRgb], { type: "application/octet-stream" }),
    };
  }
  const stream = new Blob([rawRgb]).stream().pipeThrough(new CompressionStream("deflate"));
  const buffer = await new Response(stream).arrayBuffer();
  return {
    format: RASTER_FORMAT_DEFLATE_V1,
    blob: new Blob([buffer], { type: "application/octet-stream" }),
  };
}

function targetMaxEdgeForPages(pageCount: number, scaleFactor: number): number {
  const baseEdge = pageCount <= 4 ? 1200 : pageCount <= 10 ? 1000 : pageCount <= 20 ? 850 : 700;
  const maxByBudget = Math.floor(Math.sqrt(MAX_TOTAL_PIXELS / pageCount));
  return Math.max(
    320,
    Math.min(MAX_RASTER_EDGE_PX, maxByBudget, Math.floor(baseEdge * scaleFactor)),
  );
}

/**
 * Renders every page of a user-selected PDF onto an offscreen canvas using
 * PDF.js, extracts strictly raw 24-bit RGB pixels, and compresses them for
 * server-side PDF reconstruction. Original PDF bytes are never uploaded.
 */
export async function rasterizePdfFile(file: File): Promise<ClientRasterResult> {
  if (
    !/\.pdf$/i.test(file.name) ||
    (file.type !== "" && file.type !== "application/pdf") ||
    !file.size ||
    file.size > MAX_UPLOAD_BYTES
  ) {
    throw new ClientPdfValidationError("Escolha um PDF válido de até 4 MB.");
  }

  const rawData = new Uint8Array(await file.arrayBuffer());
  if (rawData.byteLength < 5 || new TextDecoder().decode(rawData.subarray(0, 5)) !== "%PDF-") {
    throw new ClientPdfValidationError("O arquivo selecionado não parece ser um PDF válido.");
  }

  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

  const task = pdfjs.getDocument({
    data: rawData,
    stopAtErrors: true,
    useSystemFonts: false,
    maxImageSize: 8_000_000,
  });

  try {
    const doc = await task.promise;
    if (doc.numPages < 1 || doc.numPages > MAX_PAGES) {
      throw new ClientPdfValidationError(`O PDF precisa ter entre 1 e ${MAX_PAGES} páginas.`);
    }

    const scaleAttempts = [1, 0.72, 0.5];
    // Reserve ~10% headroom for PDF container overhead and re-compression variance.
    const targetBudget = Math.floor(MAX_OUTPUT_PDF_BYTES * 0.9);

    for (const factor of scaleAttempts) {
      const maxEdge = targetMaxEdgeForPages(doc.numPages, factor);
      const pagesMeta: RasterManifest["pages"] = [];
      const pageBlobs: Blob[] = [];
      let totalCompressedBytes = 0;
      let format: RasterManifest["format"] = RASTER_FORMAT_DEFLATE_V1;
      let overBudget = false;

      for (let pageNumber = 1; pageNumber <= doc.numPages; pageNumber += 1) {
        const page = await doc.getPage(pageNumber);
        try {
          const baseViewport = page.getViewport({ scale: 1 });
          if (
            ![baseViewport.width, baseViewport.height].every(
              (n) => Number.isFinite(n) && n >= 1 && n <= MAX_PAGE_PT,
            )
          ) {
            throw new ClientPdfValidationError("Dimensões de página inválidas no PDF.");
          }

          const longestEdge = Math.max(baseViewport.width, baseViewport.height);
          const scale = Math.min(2, maxEdge / longestEdge);
          const viewport = page.getViewport({ scale });
          const width = Math.max(1, Math.min(MAX_RASTER_EDGE_PX, Math.ceil(viewport.width)));
          const height = Math.max(1, Math.min(MAX_RASTER_EDGE_PX, Math.ceil(viewport.height)));

          const canvas = document.createElement("canvas");
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext("2d", { willReadFrequently: true });
          if (!ctx) {
            throw new ClientPdfValidationError(
              "Não foi possível inicializar a renderização do PDF no navegador.",
            );
          }

          ctx.fillStyle = "#ffffff";
          ctx.fillRect(0, 0, width, height);
          await page.render({
            canvas,
            canvasContext: ctx,
            viewport,
            background: "white",
          }).promise;

          const rgba = ctx.getImageData(0, 0, width, height).data;
          const rgb = new Uint8Array(width * height * 3);
          for (let src = 0, dst = 0; src < rgba.length; src += 4, dst += 3) {
            rgb[dst] = rgba[src];
            rgb[dst + 1] = rgba[src + 1];
            rgb[dst + 2] = rgba[src + 2];
          }

          // Clear canvas memory promptly
          canvas.width = 0;
          canvas.height = 0;

          const compressed = await compressRgbBytes(rgb);
          format = compressed.format;
          totalCompressedBytes += compressed.blob.size;

          if (totalCompressedBytes > targetBudget) {
            overBudget = true;
            break;
          }

          pagesMeta.push({
            width,
            height,
            pageWidthPt: Number(baseViewport.width.toFixed(2)),
            pageHeightPt: Number(baseViewport.height.toFixed(2)),
          });
          pageBlobs.push(compressed.blob);
        } finally {
          page.cleanup();
        }
      }

      if (!overBudget) {
        return {
          manifest: { format, pages: pagesMeta },
          pageBlobs,
          totalCompressedBytes,
        };
      }
    }

    throw new ClientPdfValidationError(
      "O PDF rasterizado excede o limite de 4 MB mesmo após otimização. Reduza o tamanho ou o número de páginas.",
    );
  } catch (err) {
    if (err instanceof ClientPdfValidationError) throw err;
    throw new ClientPdfValidationError(
      "O PDF não pôde ser validado. Confira o arquivo e o limite de 32 páginas.",
    );
  } finally {
    await task.destroy();
  }
}
