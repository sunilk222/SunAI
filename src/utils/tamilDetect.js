const TAMIL_ROMAN_MARKERS = [
  "enakku", "ungal", "vanakkam", "illai", "irukku", "romba",
  "tamil", "naan", "neenga", "ponga", "ungalukku", "vaanga",
];

export function hasTamilUnicode(text = "") {
  return /[\u0B80-\u0BFF]/.test(text);
}

export function hasTamilTransliteration(text = "") {
  const lower = text.toLowerCase();
  const hits = TAMIL_ROMAN_MARKERS.filter((word) =>
    new RegExp(`\\b${word}\\b`, "i").test(lower)
  ).length;
  return hits >= 2 || /\b(vanakkam|tamil|enakku)\b/i.test(lower);
}
