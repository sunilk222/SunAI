import { MAX_WORD_COUNT, sanitizeText } from "../sanitize";

describe("sanitizeText", () => {
  test("returns empty string for non-string input", () => {
    expect(sanitizeText(null)).toBe("");
    expect(sanitizeText(undefined)).toBe("");
    expect(sanitizeText(123)).toBe("");
    expect(sanitizeText({})).toBe("");
  });

  test("passes through normal text unchanged", () => {
    expect(sanitizeText("Hello world")).toBe("Hello world");
  });

  test("strips HTML tags", () => {
    expect(sanitizeText("<script>alert(1)</script>")).toBe("alert(1)");
    expect(sanitizeText("<b>bold</b>")).toBe("bold");
    expect(sanitizeText('<a href="x">link</a>')).toBe("link");
  });

  test("strips stray angle brackets after tag removal", () => {
    expect(sanitizeText("a < b > c")).toBe("a  c");
    expect(sanitizeText("use > not <")).toBe("use  not ");
  });

  test("handles nested tags", () => {
    expect(sanitizeText("<div><p>text</p></div>")).toBe("text");
  });

  test("supports up to 5000 words and truncates additional words", () => {
    const longText = Array(MAX_WORD_COUNT + 1).fill("निबंध").join(" ");
    const sanitized = sanitizeText(longText);
    expect(sanitized.match(/\S+/gu)).toHaveLength(MAX_WORD_COUNT);
    expect(sanitized.endsWith("निबंध")).toBe(true);
  });

  test("does not truncate text under 5000 words", () => {
    const text = Array(MAX_WORD_COUNT - 1).fill("निबंध").join(" ");
    expect(sanitizeText(text)).toBe(text);
  });

  test("returns empty string for empty input", () => {
    expect(sanitizeText("")).toBe("");
  });
});
