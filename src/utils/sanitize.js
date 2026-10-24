export const MAX_WORD_COUNT = 5000;

export function sanitizeText(input) {
  if (typeof input !== "string") return "";
  const sanitized = input
    .replace(/<[^>]*>/g, "")
    .replace(/[<>]/g, "");
  const wordPattern = /\S+/gu;
  let wordCount = 0;
  let match;

  while ((match = wordPattern.exec(sanitized)) !== null) {
    wordCount += 1;
    if (wordCount > MAX_WORD_COUNT) {
      return sanitized.slice(0, match.index).trimEnd();
    }
  }

  return sanitized;
}
