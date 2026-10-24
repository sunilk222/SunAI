import { detectTextScript } from "./textScriptDetect";
import { isLatinOcrGarbage, looksLikeGerman, looksLikeRealEnglish } from "./latinDetect";
import { hasTamilTransliteration } from "./tamilDetect";

const SCRIPT_LANGUAGE_PACKS = {
  Arabic: "ara+fas+urd",
  Bengali: "ben+asm",
  Cyrillic: "rus+ukr+bul+srp+kaz",
  Devanagari: "hin+mar+nep",
  Ethiopic: "amh",
  Greek: "ell",
  Georgian: "kat",
  Gujarati: "guj",
  Gurmukhi: "pan",
  Han: "chi_sim+chi_tra+jpn",
  Hebrew: "heb",
  Japanese: "jpn",
  Kannada: "kan",
  Khmer: "khm",
  Korean: "kor",
  Latin: "eng",
  Lao: "lao",
  Malayalam: "mal",
  Myanmar: "mya",
  Odia: "ori",
  Oriya: "ori",
  Sinhala: "sin",
  Tamil: "tam",
  Telugu: "tel",
  Thai: "tha",
};
const FALLBACK_SCRIPT_PACKS = [
  "guj", "hin+mar+nep", "ben+asm", "tam", "tel", "pan", "kan", "mal", "ori",
  "sin", "ara+fas+urd", "rus+ukr+bul+srp+kaz", "chi_sim+chi_tra+jpn", "kor",
  "ell", "heb", "tha", "lao", "mya", "khm", "kat", "amh",
];
const PACK_SCRIPTS = {
  "ara+fas+urd": "Arabic",
  "ben+asm": "Bengali",
  "chi_sim+chi_tra+jpn": "Han",
  "ell": "Greek",
  "guj": "Gujarati",
  "heb": "Hebrew",
  "hin+mar+nep": "Devanagari",
  "jpn": "Japanese",
  "kan": "Kannada",
  "kat": "Georgian",
  "khm": "Khmer",
  "kor": "Korean",
  "lao": "Lao",
  "mal": "Malayalam",
  "mya": "Myanmar",
  "ori": "Oriya",
  "pan": "Gurmukhi",
  "rus+ukr+bul+srp+kaz": "Cyrillic",
  "sin": "Sinhala",
  "tam": "Tamil",
  "tel": "Telugu",
  "tha": "Thai",
};

export function getOcrPackForScript(script) {
  return SCRIPT_LANGUAGE_PACKS[script] || null;
}

export function getFallbackProbeOrder() {
  return FALLBACK_SCRIPT_PACKS;
}

export function getScriptForOcrPack(pack) {
  return PACK_SCRIPTS[pack] || null;
}

export function isCleanLatinText(text = "") {
  const { script } = detectTextScript(text);
  return script === "Latin" && !isLatinOcrGarbage(text) &&
    (looksLikeRealEnglish(text) || looksLikeGerman(text));
}

export function shouldProbeIndic(text = "", osdScript = "Latin") {
  if (detectTextScript(text).script !== "Latin") return false;
  if (isCleanLatinText(text)) return false;
  if (osdScript === "Devanagari" || osdScript === "Tamil") return true;
  return isLatinOcrGarbage(text) || hasTamilTransliteration(text);
}

export function getProbeOrder(text = "", osdScript = "Latin", confidence = 100) {
  if (isCleanLatinText(text)) return [];
  if (osdScript === "Devanagari" || isLatinOcrGarbage(text)) return ["hin+mar+nep", "tam"];
  if (osdScript === "Tamil" || hasTamilTransliteration(text)) return ["tam", "hin+mar+nep"];
  if (confidence < 55) return ["hin+mar+nep", "tam"];
  return [];
}
