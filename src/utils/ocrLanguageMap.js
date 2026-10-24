import { franc } from "franc-min";
import { detectTextScript } from "./textScriptDetect";
import { detectDevanagariLanguage } from "./devanagariDetect";
import { detectLatinOcrLang, isLatinOcrGarbage, looksLikeRealEnglish } from "./latinDetect";
import { hasTamilUnicode } from "./tamilDetect";

export const OCR_TO_APP_LANGUAGE = {
  eng: "en-US", deu: "de-DE", fra: "fr-FR", spa: "es-ES", ita: "it-IT",
  por: "pt-BR", rus: "ru-RU", nld: "nl-NL", pol: "pl-PL", swe: "sv-SE",
  dan: "da-DK", nor: "nb-NO", fin: "fi-FI", ell: "el-GR", ces: "cs-CZ",
  ron: "ro-RO", ukr: "uk-UA", tur: "tr-TR", hun: "hu-HU", cat: "ca-ES",
  hin: "hi-IN", mar: "mr-IN", nep: "ne-NP", tam: "ta-IN", tel: "te-IN",
  ben: "bn-IN", guj: "gu-IN", kan: "kn-IN", mal: "ml-IN", ara: "ar-SA",
  urd: "ur-PK", fas: "fa-IR", jpn: "ja-JP", kor: "ko-KR", chi_sim: "zh-CN",
  chi_tra: "zh-TW", tha: "th-TH", vie: "vi-VN", ind: "id-ID", msa: "ms-MY",
  fil: "fil-PH", sin: "si-LK", pan: "pa-IN", asm: "as-IN", ori: "or-IN",
  khm: "km-KH", mya: "my-MM", lao: "lo-LA", heb: "he-IL", afr: "af-ZA",
  swa: "sw-KE", amh: "am-ET", bul: "bg-BG", hrv: "hr-HR",
  slk: "sk-SK", slv: "sl-SI", srp: "sr-RS", lit: "lt-LT", lav: "lv-LV",
  est: "et-EE", isl: "is-IS", gle: "ga-IE", mlt: "mt-MT", cym: "cy-GB",
  glg: "gl-ES", eus: "eu-ES", ltz: "lb-LU", kaz: "kk-KZ", kat: "ka-GE",
};

export const APP_TO_OCR_LANGUAGE = Object.fromEntries(
  Object.entries(OCR_TO_APP_LANGUAGE).map(([ocr, app]) => [app, ocr])
);
const CYRILLIC_OCR_LANGUAGES = new Set(["rus", "ukr", "bul", "srp", "kaz"]);
Object.assign(APP_TO_OCR_LANGUAGE, {
  "en-GB": "eng", "en-AU": "eng", "en-IN": "eng", "es-MX": "spa",
  "pt-PT": "por", "zh-HK": "chi_tra", "ar-EG": "ara", "nl-BE": "nld",
  "zu-ZA": "afr",
});

export const OCR_LABELS = {
  eng: "English", deu: "German", fra: "French", spa: "Spanish", ita: "Italian",
  por: "Portuguese", hin: "Hindi", mar: "Marathi", nep: "Nepali", tam: "Tamil",
  ara: "Arabic", urd: "Urdu", fas: "Persian", tel: "Telugu", ben: "Bengali",
  guj: "Gujarati", kan: "Kannada", mal: "Malayalam", rus: "Russian",
  nld: "Dutch", pol: "Polish", swe: "Swedish", dan: "Danish", nor: "Norwegian",
  fin: "Finnish", ell: "Greek", ces: "Czech", ron: "Romanian", ukr: "Ukrainian",
  tur: "Turkish", hun: "Hungarian", cat: "Catalan", jpn: "Japanese", kor: "Korean",
  chi_sim: "Chinese (Simplified)", chi_tra: "Chinese (Traditional)", tha: "Thai",
  vie: "Vietnamese", ind: "Indonesian", msa: "Malay", fil: "Filipino", sin: "Sinhala",
  pan: "Punjabi", asm: "Assamese", ori: "Odia", khm: "Khmer", mya: "Burmese",
  lao: "Lao", heb: "Hebrew", afr: "Afrikaans", swa: "Swahili", amh: "Amharic",
  zul: "Zulu", bul: "Bulgarian", hrv: "Croatian", slk: "Slovak", slv: "Slovenian",
  srp: "Serbian", lit: "Lithuanian", lav: "Latvian", est: "Estonian", isl: "Icelandic",
  gle: "Irish", mlt: "Maltese", cym: "Welsh", glg: "Galician", eus: "Basque",
  ltz: "Luxembourgish", kaz: "Kazakh", kat: "Georgian",
};

const PACKS = {
  "hi-IN": "hin+mar+nep", "mr-IN": "hin+mar+nep", "ne-NP": "hin+mar+nep",
  "ta-IN": "tam", "ar-SA": "ara+fas+urd", "ar-EG": "ara+fas+urd",
  "ur-PK": "ara+fas+urd", "fa-IR": "ara+fas+urd",
  "zh-CN": "chi_sim", "zh-TW": "chi_tra",
};

export function getOcrPack(appLanguage) {
  return PACKS[appLanguage] || APP_TO_OCR_LANGUAGE[appLanguage] || "eng";
}

export function detectOcrLanguage(text = "", francCode) {
  const { script } = detectTextScript(text);
  if (script === "Devanagari") return detectDevanagariLanguage(text).language;
  if (script === "Cyrillic") {
    const code = francCode || franc(text, { minLength: 20 });
    return CYRILLIC_OCR_LANGUAGES.has(code) ? code : "rus";
  }
  if (script === "Bengali" && /[\u09F0\u09F1]/.test(text)) return "asm";
  if (script === "Japanese") return "jpn";
  const scriptLanguages = {
    Bengali: "ben", Greek: "ell", Gujarati: "guj", Gurmukhi: "pan",
    Han: "chi_sim", Hebrew: "heb", Kannada: "kan", Korean: "kor",
    Malayalam: "mal", Oriya: "ori", Sinhala: "sin", Telugu: "tel", Thai: "tha",
    Ethiopic: "amh", Georgian: "kat", Khmer: "khm", Lao: "lao", Myanmar: "mya",
  };
  if (scriptLanguages[script]) return scriptLanguages[script];
  if (script === "Tamil" || hasTamilUnicode(text)) return "tam";
  const latin = text.match(/[A-Za-z\u00C0-\u024F]/g) || [];
  if (latin.length && isLatinOcrGarbage(text)) return "und";
  if (latin.length && looksLikeRealEnglish(text)) return "eng";
  const code = francCode || franc(text, { minLength: 20 });
  if (script === "Arabic") {
    if (/[\u067E\u0686\u0698\u06AF]/.test(text)) return "fas";
    if (/[\u0679\u0688\u0691\u06BA\u06BE\u06C1\u06D2]/.test(text)) return "urd";
    return code === "fas" || code === "urd" ? code : "ara";
  }
  if (code === "zul") return "zul";
  if (code === "deu" || code === "eng") return code;
  if (code !== "ron" && OCR_TO_APP_LANGUAGE[code]) return code;
  return detectLatinOcrLang(text) || "eng";
}

export function getAppLanguageForOcr(code, text = "") {
  const refined = code === "und" ? detectOcrLanguage(text) : code;
  if (refined === "zul") return "zu-ZA";
  if (["hin", "mar", "nep"].includes(refined) && detectTextScript(text).script === "Devanagari") {
    const detected = detectDevanagariLanguage(text).language;
    return { hin: "hi-IN", mar: "mr-IN", nep: "ne-NP" }[detected];
  }
  return OCR_TO_APP_LANGUAGE[refined] || "en-US";
}

export function looksLikeEnglishForm(text = "") {
  return looksLikeRealEnglish(text) && /policy|insurance|vehicle|receipt|amount|date|total/i.test(text);
}
