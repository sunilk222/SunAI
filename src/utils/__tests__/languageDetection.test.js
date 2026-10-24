jest.mock("franc-min", () => ({ franc: jest.fn(() => "ron") }));

import { detectDevanagariLanguage } from "../devanagariDetect";
import { detectLatinOcrLang, isLatinOcrGarbage, looksLikeGerman, looksLikeRealEnglish } from "../latinDetect";
import { SUPPORTED_LANGUAGES } from "../../constants";
import {
  APP_TO_OCR_LANGUAGE,
  detectOcrLanguage,
  getAppLanguageForOcr,
  getOcrPack,
  OCR_TO_APP_LANGUAGE,
} from "../ocrLanguageMap";
import {
  getFallbackProbeOrder,
  getOcrPackForScript,
  getProbeOrder,
  getScriptForOcrPack,
} from "../scriptOcrProbe";
import { detectTextScript } from "../textScriptDetect";

describe("OCR language detection", () => {
  test("Marathi Devanagari wins over transliteration-based language guesses", () => {
    const text = "महाराष्ट्रात मराठी भाषा बोलली जाते. शिवाजी महाराज महान होते.";
    expect(detectDevanagariLanguage(text).language).toBe("mar");
    expect(detectOcrLanguage(text)).toBe("mar");
    expect(getAppLanguageForOcr("mar", text)).toBe("mr-IN");
  });

  test("detects the user's Marathi school essay as Marathi, not Hindi", () => {
    const text = "माझी शाळा ही केवळ शिकण्याचे ठिकाण नाही, तर ते शिक्षणाचे मंदिर आहे, जिथे विद्यार्थी, शिक्षक आणि कर्मचारी एकत्र येतात. माझ्या शाळेचे नाव सरस्वती विद्यालय आहे. आमचे शिक्षक आम्हाला सुविचार सांगतात.";
    expect(detectOcrLanguage(text)).toBe("mar");
    expect(getAppLanguageForOcr(detectOcrLanguage(text), text)).toBe("mr-IN");
  });

  test("German Latin text is not treated as Nepali or Romanian", () => {
    const text = "Das ist ein deutscher Text und die Sprache ist sehr schoen.";
    expect(looksLikeGerman(text)).toBe(true);
    expect(getProbeOrder(text)).toEqual([]);
    expect(detectLatinOcrLang(text)).toBe("deu");
  });

  test("English insurance text is recognized without Indic probes", () => {
    const text = "The insurance policy amount and vehicle receipt total are listed here.";
    expect(looksLikeRealEnglish(text)).toBe(true);
    expect(getProbeOrder(text)).toEqual([]);
    expect(detectOcrLanguage(text)).toBe("eng");
  });

  test("Latin OCR noise is not accepted as Romanian", () => {
    const text = "qzxv brqxt plmnn rzzqv";
    expect(isLatinOcrGarbage(text)).toBe(true);
    expect(detectLatinOcrLang(text)).toBeNull();
    expect(getProbeOrder(text)).toEqual(["hin+mar+nep", "tam"]);
  });

  test("low-confidence Latin OCR probes Indic models when script detection is inconclusive", () => {
    const text = "TTT SATE 31 FIT Sreses IIs . del aft";
    expect(getProbeOrder(text, "Latin", 32)).toEqual(["hin+mar+nep", "tam"]);
  });

  test("low-confidence script fallback includes Gujarati and all supported scripts", () => {
    const packs = getFallbackProbeOrder();
    expect(packs).toContain("guj");
    expect(packs).toContain("hin+mar+nep");
    expect(new Set(packs).size).toBe(packs.length);
    expect(getScriptForOcrPack("guj")).toBe("Gujarati");
    expect(getScriptForOcrPack("hin+mar+nep")).toBe("Devanagari");
  });

  test("does not discard genuine Romanian when OCR is clean", () => {
    const text = "Bună ziua, aceasta este o propoziție română cu diacritice.";
    expect(detectLatinOcrLang(text)).toBe("ron");
  });

  test("Tamil script is identified as Tamil", () => {
    expect(detectOcrLanguage("வணக்கம் தமிழ்")).toBe("tam");
  });

  test("mixed Japanese Kanji and Kana is routed to Japanese OCR", () => {
    const text = "日本語の文章です";
    expect(detectTextScript(text).script).toBe("Japanese");
    expect(detectOcrLanguage(text)).toBe("jpn");
  });

  test("Assamese and Ukrainian are distinguished from shared-script languages", () => {
    expect(detectOcrLanguage("অসমৰ ভাষা")).toBe("asm");
    expect(detectOcrLanguage("Українська мова", "ukr")).toBe("ukr");
  });

  test("Zulu uses the available Afrikaans Latin-script trained data", () => {
    const text = "Sawubona, ulimi lwesiZulu";
    expect(getOcrPack("zu-ZA")).toBe("afr");
    expect(detectOcrLanguage(text, "zul")).toBe("zul");
    expect(getAppLanguageForOcr("zul", text)).toBe("zu-ZA");
  });

  test("every supported OCR language has a trained-data pack", () => {
    Object.entries(OCR_TO_APP_LANGUAGE).forEach(([ocrLanguage, appLanguage]) => {
      expect(getOcrPack(appLanguage)).toContain(ocrLanguage);
    });
  });

  test("every app language maps to a corresponding OCR trained-data pack", () => {
    SUPPORTED_LANGUAGES.forEach(({ code }) => {
      const ocrLanguage = APP_TO_OCR_LANGUAGE[code];
      expect(ocrLanguage).toBeTruthy();
      expect(getOcrPack(code).split("+")).toContain(ocrLanguage);
    });
  });

  test.each([
    ["Arabic", "مرحبا بالعالم", "ara+fas+urd", "ara"],
    ["Bengali", "বাংলা ভাষা", "ben+asm", "ben"],
    ["Cyrillic", "Привет мир", "rus+ukr+bul+srp+kaz", "rus"],
    ["Devanagari", "मराठी भाषा", "hin+mar+nep", "mar"],
    ["Ethiopic", "አማርኛ ቋንቋ", "amh", "amh"],
    ["Greek", "Καλημέρα κόσμε", "ell", "ell"],
    ["Georgian", "ქართული ენა", "kat", "kat"],
    ["Gujarati", "ગુજરાતી ભાષા", "guj", "guj"],
    ["Gurmukhi", "ਪੰਜਾਬੀ ਭਾਸ਼ਾ", "pan", "pan"],
    ["Han", "中文", "chi_sim+chi_tra+jpn", "chi_sim"],
    ["Hebrew", "עברית שפה", "heb", "heb"],
    ["Japanese", "こんにちは", "jpn", "jpn"],
    ["Kannada", "ಕನ್ನಡ ಭಾಷೆ", "kan", "kan"],
    ["Khmer", "ភាសាខ្មែរ", "khm", "khm"],
    ["Korean", "한국어", "kor", "kor"],
    ["Latin", "Hello world", "eng", "eng"],
    ["Lao", "ພາສາລາວ", "lao", "lao"],
    ["Malayalam", "മലയാളം", "mal", "mal"],
    ["Myanmar", "မြန်မာဘာသာ", "mya", "mya"],
    ["Oriya", "ଓଡ଼ିଆ ଭାଷା", "ori", "ori"],
    ["Sinhala", "සිංහල භාෂාව", "sin", "sin"],
    ["Tamil", "தமிழ் மொழி", "tam", "tam"],
    ["Telugu", "తెలుగు భాష", "tel", "tel"],
    ["Thai", "ภาษาไทย", "tha", "tha"],
  ])("routes %s script to its OCR pack and language", (script, sample, pack, code) => {
    expect(detectTextScript(sample).script).toBe(script);
    expect(getOcrPackForScript(script)).toBe(pack);
    expect(detectOcrLanguage(sample)).toBe(code);
  });
});
