import { isPdfFile, validateScanFile } from "../pdfValidate";

describe("scan file validation", () => {
  test("accepts supported images and PDFs", () => {
    expect(validateScanFile({ name: "scan.png", type: "image/png", size: 100 }).valid).toBe(true);
    expect(validateScanFile({ name: "scan.pdf", type: "", size: 100 }).valid).toBe(true);
    expect(isPdfFile({ name: "scan.pdf", type: "" })).toBe(true);
  });

  test("rejects unsupported and oversized files", () => {
    expect(validateScanFile({ name: "notes.txt", type: "text/plain", size: 20 }).valid).toBe(false);
    expect(validateScanFile({ name: "large.jpg", type: "image/jpeg", size: 12 * 1024 * 1024 + 1 }).valid).toBe(false);
    expect(validateScanFile({ name: "large.pdf", type: "application/pdf", size: 50 * 1024 * 1024 + 1 }).valid).toBe(false);
  });
});
