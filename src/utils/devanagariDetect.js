const MARATHI_MARKERS = [
  "आहे", "आणि", "नाही", "मला", "तुम्ही", "महाराष्ट्र", "मराठी",
  "शिवाजी", "करतो", "करते", "होते", "आम्ही", "त्यांना",
];
const NEPALI_MARKERS = ["छ", "छन्", "नेपाल", "नेपाली", "गर्न", "भएको", "तपाईं", "हुन्छ"];
const HINDI_MARKERS = ["है", "और", "नहीं", "में", "को", "एक", "भारत", "हिंदी", "करने", "किया"];

function markerScore(text, markers) {
  return markers.reduce((score, marker) => score + (text.includes(marker) ? 1 : 0), 0);
}

export function detectDevanagariLanguage(text = "") {
  const normalized = text.replace(/\s+/g, " ").trim();
  const scores = {
    mar: markerScore(normalized, MARATHI_MARKERS),
    nep: markerScore(normalized, NEPALI_MARKERS),
    hin: markerScore(normalized, HINDI_MARKERS),
  };
  const ranked = Object.entries(scores).sort((a, b) => b[1] - a[1]);
  const [language, score] = ranked[0];
  if (!score) return { language: "hin", scores };
  if (language !== "mar" && scores.mar >= 2 && scores.mar >= score) {
    return { language: "mar", scores };
  }
  return { language, scores };
}
