const fs = require("fs");
const path = require("path");

const root = path.join(__dirname, "..");
const destination = path.join(root, "public", "tesseract");
const sources = [
  [path.join(root, "node_modules", "tesseract.js", "dist", "worker.min.js"), "worker.min.js"],
  ...[
    "tesseract-core-lstm.wasm.js",
    "tesseract-core-lstm.wasm",
    "tesseract-core-simd-lstm.wasm.js",
    "tesseract-core-simd-lstm.wasm",
    "tesseract-core.wasm.js",
    "tesseract-core.wasm",
    "tesseract-core-simd.wasm.js",
    "tesseract-core-simd.wasm",
  ].map((name) => [path.join(root, "node_modules", "tesseract.js-core", name), name]),
];

fs.mkdirSync(destination, { recursive: true });
for (const [source, name] of sources) {
  if (!fs.existsSync(source)) {
    if (name === "worker.min.js") {
      throw new Error(`Missing ${source}; install project dependencies before copying OCR assets.`);
    }
    continue;
  }
  fs.copyFileSync(source, path.join(destination, name));
}
console.log("[copy-tesseract] assets copied");
