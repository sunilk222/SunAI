import { createWorker, OEM } from "tesseract.js";
import { detectDevanagariLanguage } from "./devanagariDetect";
import { detectOcrLanguage, getAppLanguageForOcr, getOcrPack, OCR_LABELS } from "./ocrLanguageMap";
import { isLatinOcrGarbage, looksLikeGerman, looksLikeRealEnglish } from "./latinDetect";
import { detectTextScript } from "./textScriptDetect";
import {
  getFallbackProbeOrder,
  getOcrPackForScript,
  getProbeOrder,
  isCleanLatinText,
  getScriptForOcrPack,
} from "./scriptOcrProbe";

const MAX_WIDTH = 2800;
const LOCAL_WORKER_PATH = "/tesseract/worker.min.js";
const LOCAL_CORE_PATH = "/tesseract/";
const LANGUAGE_DATA_PATH = "https://tessdata.projectnaptha.com/4.0.0";

function enhanceDocumentImage(image, maxWidth = MAX_WIDTH) {
  const naturalWidth = image.naturalWidth || image.width;
  const naturalHeight = image.naturalHeight || image.height;
  if (!naturalWidth || !naturalHeight) throw new Error("The selected image could not be decoded.");

  const scale = Math.min(1, maxWidth / naturalWidth);
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(naturalWidth * scale));
  canvas.height = Math.max(1, Math.round(naturalHeight * scale));
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) throw new Error("Image processing is unavailable in this browser.");
  context.drawImage(image, 0, 0, canvas.width, canvas.height);

  const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
  const histogram = new Uint32Array(256);
  for (let i = 0; i < pixels.data.length; i += 4) {
    const gray = Math.round(
      pixels.data[i] * 0.299 + pixels.data[i + 1] * 0.587 + pixels.data[i + 2] * 0.114
    );
    histogram[gray] += 1;
    pixels.data[i] = gray;
    pixels.data[i + 1] = gray;
    pixels.data[i + 2] = gray;
  }

  const pixelCount = canvas.width * canvas.height;
  function percentile(target) {
    let total = 0;
    for (let value = 0; value < histogram.length; value += 1) {
      total += histogram[value];
      if (total >= target) return value;
    }
    return 255;
  }
  const low = percentile(pixelCount * 0.01);
  const high = percentile(pixelCount * 0.99);
  if (high > low + 24) {
    const multiplier = 255 / (high - low);
    for (let i = 0; i < pixels.data.length; i += 4) {
      const value = Math.max(0, Math.min(255, (pixels.data[i] - low) * multiplier));
      pixels.data[i] = value;
      pixels.data[i + 1] = value;
      pixels.data[i + 2] = value;
    }
  }
  context.putImageData(pixels, 0, 0);
  return canvas;
}

function loadImage(source) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("Could not open the selected image."));
    image.src = source;
  });
}

function getImageSource(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error("Could not read the selected image."));
    reader.readAsDataURL(file);
  });
}

function textQuality(text, targetScript, confidence = 0) {
  const characters = text.replace(/\s/g, "");
  if (!characters) return 0;
  const { counts } = detectTextScript(text);
  const native = targetScript ? counts[targetScript] || 0 : 0;
  const letters = (text.match(/[\p{L}\p{N}]/gu) || []).length;
  const devanagariScores = targetScript === "Devanagari"
    ? detectDevanagariLanguage(text).scores
    : null;
  const devanagariEvidence = devanagariScores
    ? (devanagariScores.mar >= 2 ? 4 + devanagariScores.mar : 0)
    : 0;
  return letters / characters.length + (native / characters.length) * 2 +
    devanagariEvidence + Math.min(text.length, 500) / 5000 + confidence / 100;
}

function hasStrongScriptResult(result, script) {
  if (result.confidence < 75) return false;
  const { script: recognizedScript, counts } = detectTextScript(result.text);
  return recognizedScript === script && counts[script] >= 8;
}

export function cleanDocumentOcrText(text = "") {
  const script = detectTextScript(text).script;
  if (script !== "Latin") return text.trim();
  return text
    .split(/\r?\n/)
    .filter((line) => {
      const trimmed = line.trim();
      if (!trimmed) return false;
      const letters = trimmed.match(/[A-Za-z\u00C0-\u024F]/g) || [];
      const tokens = trimmed.match(/[A-Za-z\u00C0-\u024F]{2,}/g) || [];
      if (letters.length < 2 || !tokens.length) return /[0-9$€£%]/.test(trimmed);
      const goodTokens = tokens.filter((word) =>
        word.length < 3 || /[aeiouyäöü]/i.test(word) || /\d/.test(word)
      ).length;
      return goodTokens / tokens.length >= 0.35 || looksLikeRealEnglish(trimmed) || looksLikeGerman(trimmed);
    })
    .join("\n")
    .trim();
}

export async function extractTextFromImage(file, onProgress, options = {}) {
  if (!file) throw new Error("Choose an image first.");
  if (file.size > 12 * 1024 * 1024) throw new Error("Images must be 12 MB or smaller.");

  const imageSource = await getImageSource(file);
  const image = await loadImage(imageSource);
  const scanImage = enhanceDocumentImage(image, options.documentScan ? MAX_WIDTH : 2000);
  let worker;
  try {
    worker = await createWorker("osd", OEM.TESSERACT_ONLY, {
      workerPath: new URL(LOCAL_WORKER_PATH, window.location.href).href,
      corePath: new URL(LOCAL_CORE_PATH, window.location.href).href,
      langPath: LANGUAGE_DATA_PATH,
      gzip: true,
      logger: (message) => {
        if (message.status) onProgress?.(message.status, message.progress);
      },
    });

    const scriptResult = await worker.detect(scanImage);
    const detectedScript = scriptResult.data.script;
    const scriptPack = getOcrPackForScript(detectedScript);
    const candidates = [];
    let runFallbackProbes = !scriptPack ||
      (scriptResult.data.script_confidence || 0) < 5;

    if (scriptPack && detectedScript !== "Latin" && !runFallbackProbes) {
      await worker.reinitialize(scriptPack, OEM.LSTM_ONLY);
      const result = await worker.recognize(scanImage);
      const text = result.data.text || "";
      const recognizedScript = detectTextScript(text).script;
      candidates.push({
        text,
        confidence: result.data.confidence,
        script: recognizedScript === "Unknown" ? detectedScript : recognizedScript,
        ocrLang: scriptPack,
      });
      runFallbackProbes = !hasStrongScriptResult({ ...result.data, text }, detectedScript);
    } else {
      await worker.reinitialize("eng", OEM.LSTM_ONLY);
      const baseResult = await worker.recognize(scanImage);
      const baseText = baseResult.data.text || "";
      candidates.push({ text: baseText, confidence: baseResult.data.confidence, script: "Latin", ocrLang: "eng" });

      const latinJunk = isLatinOcrGarbage(baseText);
      const detectedLanguage = detectOcrLanguage(baseText);
      if (detectedLanguage !== "eng" && detectedLanguage !== "und") {
        const languagePack = getOcrPack(getAppLanguageForOcr(detectedLanguage, baseText));
        if (languagePack !== "eng") {
          await worker.reinitialize(languagePack, OEM.LSTM_ONLY);
          const result = await worker.recognize(scanImage);
          candidates.push({
            text: result.data.text || "",
            confidence: result.data.confidence,
            script: "Latin",
            ocrLang: languagePack,
          });
        }
      }

      runFallbackProbes = baseResult.data.confidence < 55 ||
        ((scriptResult.data.script_confidence || 0) < 5 &&
          !(baseResult.data.confidence >= 70 && isCleanLatinText(baseText)));
      const probePacks = getProbeOrder(baseText, detectedScript || "Latin", baseResult.data.confidence);
      if (latinJunk && !probePacks.includes("hin+mar+nep")) {
        probePacks.push("hin+mar+nep");
      }
      runFallbackProbes = runFallbackProbes || probePacks.length > 0;
      for (const probePack of probePacks) {
        onProgress?.(`Checking ${probePack} OCR model`, 0);
        await worker.reinitialize(probePack, OEM.LSTM_ONLY);
        const result = await worker.recognize(scanImage);
        const text = result.data.text || "";
        const targetScript = getScriptForOcrPack(probePack);
        candidates.push({
          text,
          confidence: result.data.confidence,
          script: targetScript,
          ocrLang: probePack,
        });
        if (targetScript && hasStrongScriptResult({ ...result.data, text }, targetScript)) {
          runFallbackProbes = false;
          break;
        }
      }
    }

    if (runFallbackProbes) {
      for (const probePack of getFallbackProbeOrder()) {
        if (candidates.some((candidate) => candidate.ocrLang === probePack)) continue;
        onProgress?.(`Checking ${probePack} OCR model`, 0);
        await worker.reinitialize(probePack, OEM.LSTM_ONLY);
        const result = await worker.recognize(scanImage);
        const text = result.data.text || "";
        const targetScript = getScriptForOcrPack(probePack);
        candidates.push({
          text,
          confidence: result.data.confidence,
          script: targetScript,
          ocrLang: probePack,
        });
        if (targetScript && hasStrongScriptResult({ ...result.data, text }, targetScript)) break;
      }
    }

    const chosen = candidates.reduce((best, candidate) =>
      textQuality(candidate.text, candidate.script, candidate.confidence) >
      textQuality(best.text, best.script, best.confidence)
        ? candidate
        : best
    );
    const text = options.documentScan ? cleanDocumentOcrText(chosen.text) : chosen.text.trim();
    if (!text) throw new Error("No readable text was found. Try a clearer image.");

    let ocrLang = detectOcrLanguage(text);
    if (ocrLang === "und" && chosen.ocrLang.includes("hin")) {
      ocrLang = detectDevanagariLanguage(text).language;
    }
    if (["hin", "mar", "nep"].includes(ocrLang) && detectTextScript(text).script === "Devanagari") {
      ocrLang = detectDevanagariLanguage(text).language;
    }
    const detectedAppLanguage = getAppLanguageForOcr(ocrLang, text);
    return {
      text,
      ocrLang,
      detectedAppLanguage,
      detectedLabel: OCR_LABELS[ocrLang] || detectedAppLanguage,
      script: detectTextScript(text).script,
    };
  } finally {
    if (worker) await worker.terminate();
  }
}
