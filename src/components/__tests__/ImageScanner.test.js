import { fireEvent, render, screen } from "@testing-library/react";
import ImageScanner from "../ImageScanner";

jest.mock("franc-min", () => ({ franc: jest.fn(() => "eng") }));
jest.mock("tesseract.js", () => ({ createWorker: jest.fn() }));
jest.mock("pdfjs-dist/legacy/build/pdf", () => ({
  GlobalWorkerOptions: { workerSrc: "" },
  getDocument: jest.fn(),
}));

test("shows the selected image and extraction action", () => {
  URL.createObjectURL = jest.fn(() => "blob:preview");
  URL.revokeObjectURL = jest.fn();
  render(<ImageScanner onTextExtracted={jest.fn()} onLanguageDetected={jest.fn()} onNotify={jest.fn()} />);

  fireEvent.click(screen.getByRole("button", { name: /scan image/i }));
  const input = document.querySelector('input[type="file"]');
  const image = new File(["img"], "scan.png", { type: "image/png" });
  fireEvent.change(input, { target: { files: [image] } });

  expect(screen.getByText("scan.png")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: /extract text/i })).toBeEnabled();
  expect(screen.queryByRole("button", { name: /take photo/i })).not.toBeInTheDocument();
  expect(document.querySelector('input[capture="environment"]')).not.toBeInTheDocument();
});

test("clears extracted text when the selected file is removed", () => {
  URL.createObjectURL = jest.fn(() => "blob:preview");
  URL.revokeObjectURL = jest.fn();
  const onTextCleared = jest.fn();
  render(
    <ImageScanner
      onTextExtracted={jest.fn()}
      onTextCleared={onTextCleared}
      onLanguageDetected={jest.fn()}
      onNotify={jest.fn()}
    />
  );

  fireEvent.click(screen.getByRole("button", { name: /scan image/i }));
  const input = document.querySelector('input[type="file"]');
  fireEvent.change(input, { target: { files: [new File(["img"], "scan.png", { type: "image/png" })] } });
  fireEvent.click(screen.getByRole("button", { name: /^remove$/i }));

  expect(onTextCleared).toHaveBeenCalledTimes(1);
  expect(screen.queryByText("scan.png")).not.toBeInTheDocument();
});
