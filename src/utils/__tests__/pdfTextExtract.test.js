jest.mock("franc-min", () => ({ franc: jest.fn(() => "eng") }));
jest.mock("tesseract.js", () => ({ createWorker: jest.fn() }));
jest.mock("pdfjs-dist/legacy/build/pdf", () => ({
  GlobalWorkerOptions: { workerSrc: "" },
  getDocument: jest.fn(),
}));

import { extractLargestJpegFromPdfBytes } from "../pdfTextExtract";

test("extracts the largest embedded JPEG byte range", async () => {
  const bytes = new Uint8Array([
    0, 1, 0xff, 0xd8, 1, 2, 0xff, 0xd9, 3,
    0xff, 0xd8, 4, 5, 6, 7, 0xff, 0xd9, 8,
  ]);
  const blob = extractLargestJpegFromPdfBytes(bytes);
  expect(blob.type).toBe("image/jpeg");
  const reader = new FileReader();
  const arrayBuffer = await new Promise((resolve, reject) => {
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsArrayBuffer(blob);
  });
  expect(Array.from(new Uint8Array(arrayBuffer))).toEqual([
    0xff, 0xd8, 4, 5, 6, 7, 0xff, 0xd9,
  ]);
});

test("returns null when a PDF contains no JPEG stream", () => {
  expect(extractLargestJpegFromPdfBytes(new Uint8Array([1, 2, 3]))).toBeNull();
});
