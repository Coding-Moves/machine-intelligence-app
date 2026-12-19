import { PDFDocument } from "pdf-lib";

export const MAX_FINAL_PDF_BYTES = 25 * 1024 * 1024;
export const MAX_FINAL_PDF_PAGES = 25;

export function isApprovedPdfPath(editionId: string, path: string) {
  return (
    path.startsWith(editionId + "/approved-") &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.pdf$/.test(
      path.slice((editionId + "/approved-").length),
    )
  );
}

export async function validateFinalPdf(file: Blob) {
  if (file.type.toLowerCase() !== "application/pdf")
    throw new Error("Choose a PDF file.");
  if (file.size > MAX_FINAL_PDF_BYTES || file.size === 0)
    throw new Error("The final PDF must be at most 25 MB.");
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (new TextDecoder().decode(bytes.slice(0, 5)) !== "%PDF-")
    throw new Error("The file is not a readable PDF.");
  let pages: number;
  try {
    pages = (await PDFDocument.load(bytes)).getPageCount();
  } catch {
    throw new Error("The file is not a readable PDF.");
  }
  if (pages < 1 || pages > MAX_FINAL_PDF_PAGES)
    throw new Error("The final PDF must contain 1 to 25 pages.");
  return pages;
}
