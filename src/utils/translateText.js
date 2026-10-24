const TRANSLATION_ENDPOINT = "https://api.mymemory.translated.net/get";
const MAX_SOURCE_LENGTH = 5000;
const MAX_CHUNK_LENGTH = 450;

export function toTranslationLanguageCode(languageCode) {
  if (languageCode.startsWith("zh-TW") || languageCode.startsWith("zh-HK")) return "zh-TW";
  if (languageCode.startsWith("zh")) return "zh-CN";
  return languageCode.split("-")[0].toLowerCase();
}

function splitIntoChunks(text) {
  const chunks = [];
  let remaining = text.trim();
  let separatorBefore = "";

  while (remaining.length > MAX_CHUNK_LENGTH) {
    const sentenceBoundaries = Array.from(
      remaining.slice(0, MAX_CHUNK_LENGTH).matchAll(/[.!?…]["')\]]*\s+/g)
    );
    const sentenceBoundary = sentenceBoundaries[sentenceBoundaries.length - 1];
    let boundary = sentenceBoundary
      ? sentenceBoundary.index + sentenceBoundary[0].search(/\s/)
      : MAX_CHUNK_LENGTH;
    while (!sentenceBoundary && boundary > 0 && !/\s/.test(remaining[boundary])) boundary -= 1;
    if (boundary === 0) boundary = MAX_CHUNK_LENGTH;
    if (
      boundary < remaining.length &&
      /[\uD800-\uDBFF]/.test(remaining[boundary - 1]) &&
      /[\uDC00-\uDFFF]/.test(remaining[boundary])
    ) {
      boundary -= 1;
    }
    chunks.push({ text: remaining.slice(0, boundary).trim(), separatorBefore });
    separatorBefore = remaining.slice(boundary).match(/^\s+/)?.[0] || "";
    remaining = remaining.slice(boundary).trimStart();
  }

  if (remaining) chunks.push({ text: remaining, separatorBefore });
  return chunks;
}

async function translateChunk(text, targetCode, sourceCode) {
  const url = new URL(TRANSLATION_ENDPOINT);
  url.searchParams.set("q", text);
  url.searchParams.set("langpair", `${sourceCode || "autodetect"}|${targetCode}`);

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);
  let response;
  try {
    response = await fetch(url.toString(), {
      signal: controller.signal,
      headers: { Accept: "application/json" },
    });
  } catch (error) {
    if (error.name === "AbortError") {
      throw new Error("Translation request timed out. Please try again.");
    }
    throw error;
  } finally {
    clearTimeout(timer);
  }
  if (!response.ok) {
    throw new Error(`Translation service returned HTTP ${response.status}.`);
  }

  const result = await response.json();
  if (result.responseStatus !== 200 || !result.responseData?.translatedText) {
    throw new Error(result.responseDetails || "The translation service could not translate this text.");
  }

  return result.responseData.translatedText;
}

export async function translateText(text, targetLanguage, sourceLanguage = "auto") {
  if (!text.trim()) throw new Error("Enter some text before translating.");
  if (text.length > MAX_SOURCE_LENGTH) {
    throw new Error(`Translate up to ${MAX_SOURCE_LENGTH.toLocaleString()} characters at a time.`);
  }

  const targetCode = toTranslationLanguageCode(targetLanguage);
  const sourceCode = sourceLanguage && sourceLanguage !== "auto"
    ? toTranslationLanguageCode(sourceLanguage)
    : null;
  if (sourceCode && sourceCode === targetCode) {
    throw new Error("Choose two different languages to translate.");
  }

  const chunks = splitIntoChunks(text);
  const translations = [];
  for (const chunk of chunks) {
    translations.push({
      text: await translateChunk(chunk.text, targetCode, sourceCode),
      separatorBefore: chunk.separatorBefore,
    });
  }
  return translations.map((item) => `${item.separatorBefore}${item.text}`).join("");
}
