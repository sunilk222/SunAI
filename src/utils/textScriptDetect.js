const SCRIPT_RANGES = [
  ["Devanagari", /[\u0900-\u097F]/g],
  ["Oriya", /[\u0B00-\u0B7F]/g],
  ["Tamil", /[\u0B80-\u0BFF]/g],
  ["Telugu", /[\u0C00-\u0C7F]/g],
  ["Bengali", /[\u0980-\u09FF]/g],
  ["Gurmukhi", /[\u0A00-\u0A7F]/g],
  ["Gujarati", /[\u0A80-\u0AFF]/g],
  ["Kannada", /[\u0C80-\u0CFF]/g],
  ["Malayalam", /[\u0D00-\u0D7F]/g],
  ["Sinhala", /[\u0D80-\u0DFF]/g],
  ["Arabic", /[\u0600-\u06FF]/g],
  ["Hebrew", /[\u0590-\u05FF]/g],
  ["Cyrillic", /[\u0400-\u04FF]/g],
  ["Greek", /[\u0370-\u03FF]/g],
  ["Georgian", /[\u10A0-\u10FF\u1C90-\u1CBF]/g],
  ["Han", /[\u4E00-\u9FFF]/g],
  ["Japanese", /[\u3040-\u30FF]/g],
  ["Korean", /[\uAC00-\uD7AF]/g],
  ["Thai", /[\u0E00-\u0E7F]/g],
  ["Lao", /[\u0E80-\u0EFF]/g],
  ["Myanmar", /[\u1000-\u109F]/g],
  ["Ethiopic", /[\u1200-\u137F]/g],
  ["Khmer", /[\u1780-\u17FF]/g],
  ["Latin", /[A-Za-z\u00C0-\u024F]/g],
];

export function detectTextScript(text = "") {
  const counts = SCRIPT_RANGES.map(([name, regex]) => {
    regex.lastIndex = 0;
    return { name, count: (text.match(regex) || []).length };
  }).sort((a, b) => b.count - a.count);
  const total = counts.reduce((sum, entry) => sum + entry.count, 0);
  const dominant = counts[0];
  const japaneseKanaCount = counts.find(({ name }) => name === "Japanese").count;
  const hanCount = counts.find(({ name }) => name === "Han").count;
  const script = japaneseKanaCount && hanCount
    ? "Japanese"
    : total && dominant.count / total >= 0.35 ? dominant.name : "Unknown";
  return {
    script,
    counts: Object.fromEntries(counts.map(({ name, count }) => [name, count])),
  };
}
