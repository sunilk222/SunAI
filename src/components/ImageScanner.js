import React, { useEffect, useRef, useState } from "react";
import { isPdfFile, validateScanFile } from "../utils/pdfValidate";
import { hasPiperVoice } from "../utils/piperTTS";
import "./ImageScanner.css";

function ImageScanner({ onTextExtracted, onTextCleared, onLanguageDetected, onNotify }) {
  const [expanded, setExpanded] = useState(false);
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState("");
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [status, setStatus] = useState("");
  const imageInputRef = useRef(null);
  const pdfInputRef = useRef(null);

  useEffect(() => {
    if (!file || isPdfFile(file)) {
      setPreview("");
      return undefined;
    }
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  function chooseFile(nextFile) {
    if (!nextFile) return;
    const validation = validateScanFile(nextFile);
    if (!validation.valid) {
      onNotify?.(validation.error, "error");
      return;
    }
    setFile(nextFile);
    setProgress(0);
    setStatus("");
    setExpanded(true);
  }

  async function extract() {
    if (!file || busy) return;
    setBusy(true);
    setProgress(0);
    try {
      const onProgress = (message, value) => {
        setStatus(message);
        setProgress(Math.round((value || 0) * 100));
      };
      const result = isPdfFile(file)
        ? await import("../utils/pdfTextExtract").then(({ extractTextFromPdf }) => (
          extractTextFromPdf(file, onProgress)
        ))
        : await import("../utils/imageOCR").then(({ extractTextFromImage }) => (
          extractTextFromImage(file, onProgress, { documentScan: true })
        ));
      onTextExtracted?.(result.text);
      onLanguageDetected?.(result.detectedAppLanguage);
      if (!hasPiperVoice(result.detectedAppLanguage)) {
        onNotify?.(`Extracted ${result.detectedLabel} text. No Piper voice is available; browser Speak remains available.`, "info");
      } else {
        onNotify?.(`Extracted ${result.detectedLabel} text.`, "success");
      }
      setStatus("Text extracted");
    } catch (error) {
      onNotify?.(error.message || "Text extraction failed.", "error");
      setStatus(error.message || "Extraction failed");
    } finally {
      setBusy(false);
      setProgress(100);
    }
  }

  function handleDrop(event) {
    event.preventDefault();
    chooseFile(event.dataTransfer.files?.[0]);
  }

  function removeFile() {
    setFile(null);
    setProgress(0);
    setStatus("");
    onTextCleared?.();
  }

  const accept = "image/jpeg,image/png,image/webp,image/gif,image/bmp,application/pdf,.pdf";
  return (
    <section className="image-scanner" aria-label="Image and PDF text scanner">
      <button
        type="button"
        className="scanner-toggle"
        aria-expanded={expanded}
        onClick={() => setExpanded((current) => !current)}
      >
        <span>Scan Image / PDF</span>
        <span aria-hidden="true">{expanded ? "\u2212" : "+"}</span>
      </button>
      {expanded && (
        <div
          className="scanner-content"
          onDragOver={(event) => event.preventDefault()}
          onDrop={handleDrop}
        >
          <div className="scanner-dropzone">
            {file ? (
              <>
                {isPdfFile(file) ? (
                  <div className="scanner-pdf-badge" aria-label="PDF file">PDF</div>
                ) : preview ? (
                  <div className={`scanner-preview-frame${busy ? " is-scanning" : ""}`}>
                    <img className="scanner-preview" src={preview} alt="Selected document preview" />
                    {busy && <span className="scanner-beam" aria-hidden="true" />}
                  </div>
                ) : <span>Preparing image preview…</span>}
                <span className="scanner-filename">{file.name}</span>
              </>
            ) : (
              <p>Drop an image or PDF here, or choose a file.</p>
            )}
          </div>
          <input ref={imageInputRef} type="file" accept={accept} hidden onChange={(event) => chooseFile(event.target.files?.[0])} />
          <input ref={pdfInputRef} type="file" accept="application/pdf,.pdf" hidden onChange={(event) => chooseFile(event.target.files?.[0])} />
          <div className="scanner-actions">
            <button type="button" className="scanner-button" onClick={() => imageInputRef.current?.click()} disabled={busy}>
              {file ? "Replace File" : "Choose Image/PDF"}
            </button>
            {file && (
              <>
                <button type="button" className="scanner-button scanner-primary" onClick={extract} disabled={busy}>
                  {busy ? "Extracting..." : "Extract Text"}
                </button>
                <button type="button" className="scanner-button" onClick={removeFile} disabled={busy}>Remove</button>
              </>
            )}
          </div>
          {busy && <progress className="scanner-progress" max="100" value={progress} aria-label="OCR progress" />}
          {status && <p className="scanner-status" role="status">{status}{busy ? ` (${progress}%)` : ""}</p>}
        </div>
      )}
    </section>
  );
}

export default ImageScanner;
