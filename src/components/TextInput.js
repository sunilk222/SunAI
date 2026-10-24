import React from "react";
import { MAX_WORD_COUNT } from "../utils/sanitize";
import { SUPPORTED_LANGUAGES } from "../constants";

function TextInput({
  value,
  onChange,
  translatedText = "",
  targetLanguage,
  targetLanguageLabel = "selected language",
  sourceLanguage = "auto",
  onSourceLanguageChange,
  onTranslate,
  isTranslating = false,
  audioMode = "original",
  onAudioModeChange,
  originalLanguageLabel = "Original",
}) {
  const wordCount = value.match(/\S+/gu)?.length || 0;

  return (
    <div className="text-input-wrapper">
      <div className={`translation-workspace${translatedText ? " has-translation" : ""}`}>
        <div className="translation-pane source-pane">
          <label className="field-label" htmlFor="text-input">
            {"\u{270D}"} Your Text
          </label>
          <textarea
            id="text-input"
            className="text-input"
            rows={translatedText ? "4" : "6"}
            placeholder="Type or paste your text here..."
            value={value}
            onChange={(e) => onChange(e.target.value)}
            disabled={isTranslating}
          />
          <span className="char-count">{wordCount.toLocaleString()} / {MAX_WORD_COUNT.toLocaleString()} words</span>
        </div>
        {translatedText && (
          <div className="translation-pane">
            <label className="field-label" htmlFor="translated-text">
              Translation{targetLanguageLabel ? ` · ${targetLanguageLabel}` : ""}
            </label>
            <textarea
              id="translated-text"
              className="text-input translation-output"
              rows="4"
              placeholder="Your translation will appear here..."
              value={translatedText}
              readOnly
              aria-live="polite"
            />
          </div>
        )}
      </div>
      <div className="translation-actions">
        <div className="translation-controls">
          <label className="source-language-label" htmlFor="translation-source-language">
            Translate from
          </label>
          <select
            id="translation-source-language"
            className="source-language-select"
            value={sourceLanguage}
            onChange={(event) => onSourceLanguageChange?.(event.target.value)}
            disabled={isTranslating}
          >
            <option value="auto">Auto-detect</option>
            {SUPPORTED_LANGUAGES.map((language) => (
              <option key={language.code} value={language.code}>{language.label}</option>
            ))}
          </select>
          <button
            className="translate-button"
            type="button"
            onClick={() => onTranslate?.(targetLanguage, sourceLanguage)}
            disabled={!value.trim() || isTranslating}
          >
            {isTranslating ? "Translating..." : `Translate to ${targetLanguageLabel}`}
          </button>
        </div>
        <span className="translation-privacy">Online translation sends your text to MyMemory.</span>
      </div>
      {translatedText && (
        <fieldset className="audio-text-choice">
          <legend>Use for speech and download</legend>
          <label>
            <input
              type="radio"
              name="audio-text-choice"
              value="original"
              checked={audioMode === "original"}
              onChange={() => onAudioModeChange?.("original")}
            />
            <span>Original ({originalLanguageLabel})</span>
          </label>
          <label>
            <input
              type="radio"
              name="audio-text-choice"
              value="translation"
              checked={audioMode === "translation"}
              onChange={() => onAudioModeChange?.("translation")}
            />
            <span>Translation ({targetLanguageLabel})</span>
          </label>
        </fieldset>
      )}
    </div>
  );
}

export default TextInput;
