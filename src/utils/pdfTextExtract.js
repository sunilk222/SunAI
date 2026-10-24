import * as pdfjsLib from "pdfjs-dist/legacy/build/pdf";
import { cleanDocumentOcrText, extractTextFromImage } from "./imageOCR";
import { detectOcrLanguage, getAppLanguageForOcr, OCR_LABELS } from "./ocrLanguageMap";
import { detectTextScript } from "./textScriptDetect";

pdfjsLib.GlobalWorkerOptions.workerSrc = "/pdfjs/pdf.worker.min.js";

export function extractLargestJpegFromPdfBytes(bytes) {
  const data = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let largest = null;
  let start = -1;
  for (let i = 0; i < data.length - 1; i += 1) {
    if (start < 0 && data[i] === 0xff && data[i + 1] === 0xd8) {
      start = i;
      i += 1;
      continue;
    }
    if (start >= 0 && data[i] === 0xff && data[i + 1] === 0xd9) {
      const end = i + 2;
      if (!largest || end - start > largest.length) {
        largest = data.slice(start, end);
      }
      start = -1;
      i += 1;
    }
  }
  return largest ? new Blob([largest], { type: "image/jpeg" }) : null;
}

function buildResult(text) {
  const cleanText = text.trim();
  const ocrLang = detectOcrLanguage(cleanText);
  return {
    text: cleanText,
    ocrLang,
    detectedAppLanguage: getAppLanguageForOcr(ocrLang, cleanText),
    detectedLabel: OCR_LABELS[ocrLang] || getAppLanguageForOcr(ocrLang, cleanText),
    script: detectTextScript(cleanText).script,
  };
}

export async function extractTextFromPdf(file, onProgress) {
  if (!file) throw new Error("Choose a PDF first.");
  const data = new Uint8Array(await file.arrayBuffer());
  const pdf = await pdfjsLib.getDocument({ data }).promise;
  const pageCount = Math.min(pdf.numPages, 100);
  const embedded = [];
  for (let pageNumber = 1; pageNumber <= pageCount; pageNumber += 1) {
    const page = await pdf.getPage(pageNumber);
    const content = await page.getTextContent();
    const pageText = content.items.map((item) => item.str || "").join(" ").trim();
    if (pageText) embedded.push(pageText);
    onProgress?.("Reading PDF text", pageNumber / pageCount);
  }
  const embeddedText = embedded.join("\n\n");
  if (embeddedText.replace(/\s/g, "").length >= 30) return buildResult(embeddedText);

  const images = [];
  if (pdf.numPages === 1) {
    const jpeg = extractLargestJpegFromPdfBytes(data);
    if (jpeg) images.push(jpeg);
  }

  let combined = "";
  const ocrPages = Math.min(pdf.numPages, 5);
  for (let index = 0; index < ocrPages; index += 1) {
    onProgress?.(`Scanning PDF page ${index + 1} of ${ocrPages}`, index / ocrPages);
    let image = images[index];
    if (!image) {
      const page = await pdf.getPage(index + 1);
      const initialViewport = page.getViewport({ scale: 1 });
      const scale = Math.min(4, 2800 / Math.max(initialViewport.width, initialViewport.height));
      const viewport = page.getViewport({ scale });
      const canvas = document.createElement("canvas");
      canvas.width = Math.ceil(viewport.width);
      canvas.height = Math.ceil(viewport.height);
      const context = canvas.getContext("2d");
      if (!context) throw new Error("PDF rendering is unavailable in this browser.");
      await page.render({ canvasContext: context, viewport }).promise;
      image = await new Promise((resolve, reject) => {
        canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error("Could not render a PDF page.")), "image/png");
      });
    }
    const pageResult = await extractTextFromImage(image, onProgress, { documentScan: true });
    combined += `${combined ? "\n\n" : ""}${pageResult.text}`;
  }

  const text = cleanDocumentOcrText(combined);
  if (!text) throw new Error("No readable text was found in this PDF.");
  return buildResult(text);
}
