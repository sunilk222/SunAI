export const MAX_IMAGE_SIZE = 12 * 1024 * 1024;
export const MAX_PDF_SIZE = 50 * 1024 * 1024;

export function isPdfFile(file) {
  return !!file && (
    file.type === "application/pdf" ||
    /\.pdf$/i.test(file.name || "")
  );
}

export function validateScanFile(file) {
  if (!file) return { valid: false, error: "Choose an image or PDF first." };
  if (isPdfFile(file)) {
    if (file.size > MAX_PDF_SIZE) return { valid: false, error: "PDF files must be 50 MB or smaller." };
    return { valid: true, isPdf: true };
  }
  const imageType = /^image\/(jpeg|png|webp|gif|bmp)$/i.test(file.type || "") ||
    /\.(jpe?g|png|webp|gif|bmp)$/i.test(file.name || "");
  if (!imageType) return { valid: false, error: "Choose a JPEG, PNG, WebP, GIF, BMP, or PDF file." };
  if (file.size > MAX_IMAGE_SIZE) return { valid: false, error: "Images must be 12 MB or smaller." };
  return { valid: true, isPdf: false };
}
