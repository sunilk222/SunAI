jest.mock("franc-min", () => ({ franc: jest.fn(() => "eng") }));
jest.mock("tesseract.js", () => ({ createWorker: jest.fn() }));

import { cleanDocumentOcrText } from "../imageOCR";

describe("document OCR cleanup", () => {
  test("keeps readable receipt lines and drops symbol-only noise", () => {
    expect(cleanDocumentOcrText("Policy number 12345\n@@@ ###\nTotal amount $40")).toBe(
      "Policy number 12345\nTotal amount $40"
    );
  });

  test("preserves Devanagari OCR output", () => {
    const text = "महाराष्ट्रात मराठी भाषा बोलली जाते";
    expect(cleanDocumentOcrText(text)).toBe(text);
  });
});
