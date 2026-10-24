import { franc } from "franc-min";

const ENGLISH_WORDS = new Set(
  "a about after all also an and are as at be been before between by can do for from had has have he her his if in into is it its may more most not of on or our out over she so than that the their them then there these they this to up was we were what when which who will with you your policy insurance vehicle receipt amount date number customer total payment address".split(" ")
);
const GERMAN_WORDS = new Set(
  "aber als am an auch auf aus bei bin bis das dass dem den der des die durch ein eine einem einen einer eines für gegen hat habe haben ich im in ist mit nach nicht noch oder sein seine sich sie sind so über um und von vor war waren was wenn werden wie wir zu zum zur".split(" ")
);

export function looksLikeRealEnglish(text = "") {
  const words = text.toLowerCase().match(/[a-z]+/g) || [];
  if (words.length < 3) return false;
  const hits = words.filter((word) => ENGLISH_WORDS.has(word)).length;
  return hits >= 3 && hits / words.length >= 0.18;
}

export function looksLikeGerman(text = "") {
  const lower = text.toLowerCase();
  const words = lower.match(/[a-zäöüß]+/g) || [];
  const hits = words.filter((word) => GERMAN_WORDS.has(word)).length;
  return /[äöüß]/i.test(text) || (hits >= 2 && hits / Math.max(words.length, 1) >= 0.15);
}

export function isLatinOcrGarbage(text = "") {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length < 3) return false;
  const latinWords = text.match(/[A-Za-z]+/g) || [];
  if (latinWords.length < 3) return false;
  const odd = latinWords.filter((word) =>
    /[qxz]{2}|[bcdfghjklmnpqrstvwxyz]{5,}/i.test(word)
  ).length;
  return odd >= 2 && !looksLikeRealEnglish(text) && !looksLikeGerman(text);
}

export function detectLatinOcrLang(text = "") {
  if (looksLikeGerman(text)) return "deu";
  if (looksLikeRealEnglish(text)) return "eng";
  if (isLatinOcrGarbage(text) || text.trim().length < 20) return null;
  if (/[ăâîșț]/i.test(text)) return "ron";
  const code = franc(text, { minLength: 20 });
  return code === "und" ? null : code;
}
