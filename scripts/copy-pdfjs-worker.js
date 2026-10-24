const fs = require("fs");
const path = require("path");

const root = path.join(__dirname, "..");
const source = path.join(root, "node_modules", "pdfjs-dist", "build", "pdf.worker.min.js");
const destination = path.join(root, "public", "pdfjs");

if (!fs.existsSync(source)) {
  throw new Error(`Missing ${source}; install pdfjs-dist before copying the PDF worker.`);
}
fs.mkdirSync(destination, { recursive: true });
fs.copyFileSync(source, path.join(destination, "pdf.worker.min.js"));
console.log("[copy-pdfjs] worker copied");
