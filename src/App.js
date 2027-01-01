import React, { useState, useMemo, useEffect, useCallback, useRef } from "react";
import "./App.css";

import {
  DEFAULT_LANGUAGE,
  DEFAULT_VOICE_TYPE,
  VOICE_TYPES,
  VOICE_EFFECTS_DEFAULTS,
  SUPPORTED_LANGUAGES,
  getSampleText,
} from "./constants";
import { useSpeechSynthesis } from "./hooks/useSpeechSynthesis";
import { useVoices } from "./hooks/useVoices";
import { downloadSpeechAudio, speakWithPiper } from "./utils/downloadAudio";
import { hasPiperVoice, preloadLanguageVoices, getPiperVoiceId, isVoiceReady, getPiperVoiceInfo } from "./utils/piperTTS";
import {
  moderateContent,
  getViolationMessage,
} from "./utils/contentModeration";
import { logUsage, initErrorCapture } from "./utils/usageLogger";
import { checkRateLimit } from "./utils/rateLimiter";
import { initSecurity } from "./utils/security";
import { sanitizeText } from "./utils/sanitize";
import { translateText } from "./utils/translateText";
import { detectOcrLanguage, getAppLanguageForOcr } from "./utils/ocrLanguageMap";
import { getUserForLogging } from "./utils/userIdentity";

import TextInput from "./components/TextInput";
import LanguageSelector from "./components/LanguageSelector";
import VoiceSelector from "./components/VoiceSelector";
import VoiceEffects from "./components/VoiceEffects";
import CaptchaValidator from "./components/CaptchaValidator";
import ActionButtons from "./components/ActionButtons";
import FAQ from "./components/FAQ";
import AdminPanel from "./components/AdminPanel";
import ImageScanner from "./components/ImageScanner";
import {
  PolicyModal,
  PrivacyPolicyContent,
  TermsOfServiceContent,
} from "./components/LoginGate";

const VISIT_COUNT_KEY = "va_visit_count";
const VISIT_COUNT_START = 911;
const VISIT_COUNT_API = "/api/visits";
let visitIncrementedThisLoad = false;

function App() {
  // Use persistent user identity (device fingerprint) instead of guest
  const [user] = useState(() => getUserForLogging());

  // Initialize security and error capture
  useEffect(() => {
    initSecurity();
    initErrorCapture();
  }, []);

  const [text, setText] = useState("");
  const textRef = useRef(text);
  const [translatedText, setTranslatedText] = useState("");
  const [isTranslating, setIsTranslating] = useState(false);
  const [audioMode, setAudioMode] = useState("original");
  const [sourceLanguage, setSourceLanguage] = useState(null);
  const [translationSourceLanguage, setTranslationSourceLanguage] = useState("auto");
  const [language, setLanguage] = useState(DEFAULT_LANGUAGE);
  const languageRef = useRef(language);
  const [voiceType, setVoiceType] = useState(DEFAULT_VOICE_TYPE);
  const [selectedVoiceURI, setSelectedVoiceURI] = useState(null);
  const [rate, setRate] = useState(VOICE_EFFECTS_DEFAULTS.rate);
  const [pitch, setPitch] = useState(VOICE_EFFECTS_DEFAULTS.pitch);
  const [volume, setVolume] = useState(VOICE_EFFECTS_DEFAULTS.volume);
  const [clarity, setClarity] = useState(VOICE_EFFECTS_DEFAULTS.clarity);
  const [captchaVerified, setCaptchaVerified] = useState(false);
  const [captchaKey, setCaptchaKey] = useState(0);
  const [isDownloading, setIsDownloading] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [toast, setToast] = useState(null);
  const [contentWarning, setContentWarning] = useState(null);
  const [showPrivacy, setShowPrivacy] = useState(false);
  const [showTerms, setShowTerms] = useState(false);
  const [showFAQ, setShowFAQ] = useState(false);
  const [showAdmin, setShowAdmin] = useState(false);
  const [adminGearVisible, setAdminGearVisible] = useState(false);
  const [adminPasswordPrompt, setAdminPasswordPrompt] = useState(false);
  const gearTapCountRef = useRef(0);
  const gearTapTimerRef = useRef(null);
  const secretBufferRef = useRef("");
  const SECRET_HASH = process.env.REACT_APP_SECRET_HASH;

  const [theme, setTheme] = useState(() => localStorage.getItem("va_theme") || "dark");
  const [piperPlaying, setPiperPlaying] = useState(false);
  const piperAudioRef = useRef(null);
  const [visitCount, setVisitCount] = useState(null);

  useEffect(() => {
    let active = true;

    const readLocalFallback = () => {
      const raw = localStorage.getItem(VISIT_COUNT_KEY);
      const parsed = Number.parseInt(raw, 10);
      return Number.isFinite(parsed) ? Math.max(parsed, VISIT_COUNT_START) : VISIT_COUNT_START;
    };

    const loadVisitCount = async () => {
      try {
        if (!visitIncrementedThisLoad) {
          visitIncrementedThisLoad = true;
          const response = await fetch(VISIT_COUNT_API, {
            method: "POST",
            headers: { "Accept": "application/json" },
            cache: "no-store",
          });
          if (!response.ok) throw new Error(`Visit API returned ${response.status}`);
          const data = await response.json();
          if (active && Number.isFinite(data.count)) {
            setVisitCount(data.count);
            localStorage.setItem(VISIT_COUNT_KEY, String(data.count));
          }
        } else {
          const response = await fetch(VISIT_COUNT_API, {
            headers: { "Accept": "application/json" },
            cache: "no-store",
          });
          if (!response.ok) throw new Error(`Visit API returned ${response.status}`);
          const data = await response.json();
          if (active && Number.isFinite(data.count)) setVisitCount(data.count);
        }
      } catch (error) {
        console.warn("Central visit count could not be loaded:", error);
        if (active) setVisitCount(readLocalFallback());
      }
    };

    loadVisitCount();

    const pollCount = async () => {
      try {
        const response = await fetch(VISIT_COUNT_API, {
          headers: { "Accept": "application/json" },
          cache: "no-store",
        });
        if (!response.ok) return;
        const data = await response.json();
        if (active && Number.isFinite(data.count)) {
          setVisitCount(data.count);
          localStorage.setItem(VISIT_COUNT_KEY, String(data.count));
        }
      } catch {
        // Keep the current count when the central API is temporarily unavailable.
      }
    };

    const timer = window.setInterval(pollCount, 15000);
    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") pollCount();
    };
    document.addEventListener("visibilitychange", onVisibilityChange);

    return () => {
      active = false;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, []);

  const { voicesByLanguage, availableLanguageCodes } = useVoices();
  const { speak, stop, isSpeaking } = useSpeechSynthesis();

  useEffect(() => {
    async function sha256(value) {
      const encoded = new TextEncoder().encode(value);
      const buffer = await crypto.subtle.digest("SHA-256", encoded);
      return Array.from(new Uint8Array(buffer)).map((byte) => byte.toString(16).padStart(2, "0")).join("");
    }

    async function matchesSecret(buffer) {
      for (let length = 3; length <= buffer.length; length += 1) {
        const candidate = buffer.slice(buffer.length - length);
        if (await sha256(candidate) === SECRET_HASH) return true;
      }
      return false;
    }

    const handleKeyDown = async (event) => {
      if (event.target.tagName === "INPUT" || event.target.tagName === "TEXTAREA" || event.target.isContentEditable) return;
      secretBufferRef.current = (secretBufferRef.current + event.key.toLowerCase()).slice(-20);
      if (await matchesSecret(secretBufferRef.current)) {
        setAdminGearVisible(true);
        secretBufferRef.current = "";
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [SECRET_HASH]);

  const handleGearTap = useCallback(() => {
    gearTapCountRef.current += 1;
    if (gearTapTimerRef.current) clearTimeout(gearTapTimerRef.current);
    if (gearTapCountRef.current >= 5) {
      gearTapCountRef.current = 0;
      setAdminPasswordPrompt(true);
    } else {
      gearTapTimerRef.current = setTimeout(() => { gearTapCountRef.current = 0; }, 2000);
    }
  }, []);

  const handleAdminAuthenticated = useCallback(() => {
    setAdminPasswordPrompt(false);
    setShowAdmin(true);
    setAdminGearVisible(false);
  }, []);

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    localStorage.setItem("va_theme", theme);
  }, [theme]);

  const playbackLanguage = translatedText && audioMode === "original"
    ? sourceLanguage || language
    : language;
  const activeAudioText = audioMode === "translation" && translatedText ? translatedText : text;

  const availableVoices = useMemo(() => {
    const langVoices = voicesByLanguage[playbackLanguage] || { male: [], female: [] };
    return voiceType === VOICE_TYPES.MALE ? langVoices.male : langVoices.female;
  }, [voicesByLanguage, playbackLanguage, voiceType]);

  useEffect(() => {
    const still = availableVoices.find((v) => v.voiceURI === selectedVoiceURI);
    if (!still && availableVoices.length > 0) {
      setSelectedVoiceURI(availableVoices[0].voiceURI);
    }
  }, [availableVoices, selectedVoiceURI]);

  useEffect(() => {
    if (!text.trim()) { setContentWarning(null); return; }
    const result = moderateContent(text);
    setContentWarning(result.safe ? null : getViolationMessage(result.violations));
  }, [text]);

  const showToast = useCallback((message, type = "info") => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 5000);
  }, []);

  const handleTranslate = useCallback(async (targetLanguage, selectedSourceLanguage = "auto") => {
    if (!text.trim() || isTranslating) return;
    const originalText = text;
    const targetLabel = SUPPORTED_LANGUAGES.find((item) => item.code === targetLanguage)?.label || targetLanguage;
    const detectedSourceLanguage = getAppLanguageForOcr(
      detectOcrLanguage(originalText),
      originalText
    );
    const sourceLanguageForTranslation = selectedSourceLanguage === "auto"
      ? detectedSourceLanguage
      : selectedSourceLanguage;
    setIsTranslating(true);
    try {
      const translated = await translateText(
        originalText,
        targetLanguage,
        sourceLanguageForTranslation
      );
      if (textRef.current !== originalText || languageRef.current !== targetLanguage) {
        showToast("Your text or target language changed while translation was in progress. Please try again.", "info");
        return;
      }
      setTranslatedText(translated);
      setSourceLanguage(getAppLanguageForOcr(detectOcrLanguage(originalText), originalText));
      setAudioMode("original");
      showToast(`Translation ready in ${targetLabel}.`, "success");
    } catch (error) {
      showToast(error.message || "Translation failed. Please try again.", "error");
    } finally {
      setIsTranslating(false);
    }
  }, [text, isTranslating, showToast]);

  const checkModeration = useCallback(
    (actionName, textToCheck = text) => {
      const result = moderateContent(textToCheck);
      if (!result.safe) {
        showToast(getViolationMessage(result.violations), "error");
        logUsage(user, "CONTENT_VIOLATION", {
          action: actionName,
          categories: result.violations.map((v) => v.label).join(", "),
          textLength: textToCheck.length,
        });
        return false;
      }
      return true;
    },
    [text, user, showToast]
  );

  const langHasPiper = hasPiperVoice(playbackLanguage);
  const [modelLoading, setModelLoading] = useState(false);

  useEffect(() => {
    if (langHasPiper) {
      const currentVoiceId = getPiperVoiceId(playbackLanguage, voiceType);
      if (currentVoiceId && !isVoiceReady(currentVoiceId)) {
        setModelLoading(true);
      }
      let active = true;
      const preload = () => {
        preloadLanguageVoices(playbackLanguage, voiceType)
          .then(() => {
            if (active) setModelLoading(false);
          })
          .catch((error) => {
            console.warn("Background Piper voice preload failed:", error);
            if (active) setModelLoading(false);
          });
      };
      const timer = window.setTimeout(preload, 2000);
      return () => {
        active = false;
        window.clearTimeout(timer);
      };
    }
    setModelLoading(false);
    return undefined;
  }, [playbackLanguage, langHasPiper, voiceType]);

  const stopAll = useCallback(() => {
    stop();
    if (piperAudioRef.current) {
      piperAudioRef.current.pause();
      piperAudioRef.current.currentTime = 0;
      piperAudioRef.current = null;
    }
    setPiperPlaying(false);
  }, [stop]);

  const fallbackVoiceURI = availableVoices.find((voice) => voice.voiceURI === selectedVoiceURI)?.voiceURI
    || availableVoices[0]?.voiceURI
    || null;

  const playWithPiper = useCallback(async (textToSpeak) => {
    stopAll();
    setIsGenerating(true);
    const vid = getPiperVoiceId(playbackLanguage, voiceType);
    showToast(
      vid && isVoiceReady(vid)
        ? "Generating audio..."
        : "Loading voice model... (first time only)",
      "info"
    );
    try {
      const audio = await speakWithPiper(textToSpeak, playbackLanguage, voiceType, { rate, pitch, volume, clarity }, (progress) => {
        showToast(progress, "info");
      });
      if (audio) {
        piperAudioRef.current = audio;
        setPiperPlaying(true);
        audio.onended = () => { piperAudioRef.current = null; setPiperPlaying(false); };
        audio.onpause = () => { setPiperPlaying(false); };
      } else {
        showToast("AI voice unavailable, using browser voice", "info");
        if (fallbackVoiceURI) speak(textToSpeak, fallbackVoiceURI, { rate, pitch, volume, lang: playbackLanguage });
      }
    } catch (err) {
      console.warn("Piper speak failed:", err);
      showToast("AI voice failed, using browser voice", "info");
      if (fallbackVoiceURI) speak(textToSpeak, fallbackVoiceURI, { rate, pitch, volume, lang: playbackLanguage });
    } finally {
      setIsGenerating(false);
    }
  }, [stopAll, playbackLanguage, voiceType, showToast, fallbackVoiceURI, speak, rate, pitch, volume, clarity]);

  const handleSpeak = useCallback(() => {
    if (!activeAudioText.trim() || !captchaVerified) return;
    if (!checkModeration("speak", activeAudioText)) return;
    const rl = checkRateLimit("speak");
    if (!rl.allowed) { showToast(`Too many requests. Wait ${rl.waitSec}s.`, "error"); return; }
    logUsage(user, "SPEAK", { language: playbackLanguage, voiceType, textLength: activeAudioText.length });

    if (langHasPiper) {
      playWithPiper(activeAudioText);
    } else if (fallbackVoiceURI) {
      showToast("No Piper AI voice for this language; using your browser voice.", "info");
      speak(activeAudioText, fallbackVoiceURI, { rate, pitch, volume, lang: playbackLanguage });
    } else {
      showToast("No browser voice is available for this language on your device.", "info");
    }
  }, [activeAudioText, captchaVerified, checkModeration, showToast, user, playbackLanguage, voiceType, langHasPiper, playWithPiper, speak, fallbackVoiceURI, rate, pitch, volume]);

  const handleSampleToggle = useCallback(() => {
    if (isSpeaking || piperPlaying) {
      stopAll();
    } else if (langHasPiper) {
      playWithPiper(getSampleText(playbackLanguage));
    } else if (fallbackVoiceURI) {
      speak(getSampleText(playbackLanguage), fallbackVoiceURI, { rate, pitch, volume, lang: playbackLanguage });
    } else {
      showToast("No browser voice is available for this language on your device.", "info");
    }
  }, [isSpeaking, piperPlaying, stopAll, langHasPiper, playWithPiper, playbackLanguage, fallbackVoiceURI, speak, rate, pitch, volume, showToast]);

  const handlePreviewVoice = useCallback(
    (voiceURI) => speak(getSampleText(playbackLanguage), voiceURI, { rate, pitch, volume, lang: playbackLanguage }),
    [playbackLanguage, speak, rate, pitch, volume]
  );

  const resetForm = useCallback(() => {
    textRef.current = "";
    setText("");
    setTranslatedText("");
    setSourceLanguage(null);
    setAudioMode("original");
    setContentWarning(null);
    setCaptchaVerified(false);
    setCaptchaKey((prev) => prev + 1);
  }, []);

  const handleDownloadAudio = useCallback(async () => {
    if (!activeAudioText.trim() || !captchaVerified) return;
    if (!checkModeration("download_audio", activeAudioText)) return;
    const rl = checkRateLimit("download");
    if (!rl.allowed) { showToast(`Too many requests. Wait ${rl.waitSec}s.`, "error"); return; }
    logUsage(user, "DOWNLOAD_AUDIO", { language: playbackLanguage, voiceType, textLength: activeAudioText.length });
    setIsDownloading(true);
    try {
      await downloadSpeechAudio(activeAudioText, playbackLanguage, selectedVoiceURI, { rate, pitch, volume, clarity, voiceType }, (status) => {
        const msgs = {
          "piper-generating": "Generating audio with AI voice...",
          "google-generating": "Generating MP3 via Google...",
          "done": "Audio downloaded!",
        };
        if (msgs[status]) showToast(msgs[status], status === "done" ? "success" : "info");
        else if (status.startsWith("downloading")) showToast(status.charAt(0).toUpperCase() + status.slice(1), "info");
        else if (status.startsWith("generating")) showToast(status.charAt(0).toUpperCase() + status.slice(1), "info");
      });
      resetForm();
    } catch (err) {
      showToast(err.message || "Download failed", "error");
    } finally {
      setIsDownloading(false);
    }
  }, [activeAudioText, captchaVerified, checkModeration, user, playbackLanguage, voiceType, selectedVoiceURI, rate, pitch, volume, clarity, showToast, resetForm]);

  const handleClear = useCallback(() => {
    stopAll();
    resetForm();
    setRate(VOICE_EFFECTS_DEFAULTS.rate);
    setPitch(VOICE_EFFECTS_DEFAULTS.pitch);
    setVolume(VOICE_EFFECTS_DEFAULTS.volume);
    setClarity(VOICE_EFFECTS_DEFAULTS.clarity);
    showToast("Cleared!", "info");
  }, [stopAll, resetForm, showToast]);

  const handleResetEffects = useCallback(() => {
    setRate(VOICE_EFFECTS_DEFAULTS.rate);
    setPitch(VOICE_EFFECTS_DEFAULTS.pitch);
    setVolume(VOICE_EFFECTS_DEFAULTS.volume);
    setClarity(VOICE_EFFECTS_DEFAULTS.clarity);
  }, []);

  const anySpeaking = isSpeaking || piperPlaying;
  const speakingLabel = useMemo(() => {
    if (piperPlaying) {
      const info = getPiperVoiceInfo(playbackLanguage);
      const name = info?.single
        || (voiceType === VOICE_TYPES.MALE ? info?.male : info?.female)
        || info?.male
        || info?.female;
      return name ? `${name} speaking…` : "Speaking…";
    }
    const voice = availableVoices.find((item) => item.voiceURI === selectedVoiceURI);
    return voice?.name ? `${voice.name.split(" — ")[0]} speaking…` : "Speaking…";
  }, [availableVoices, playbackLanguage, piperPlaying, selectedVoiceURI, voiceType]);
  const isActionDisabled = !activeAudioText.trim() || !captchaVerified || !!contentWarning;

  return (
    <div className="app">
      {toast && <div className={`toast toast-${toast.type}`}>{toast.message}</div>}

      {showPrivacy && (
        <PolicyModal title="Privacy Policy" onClose={() => setShowPrivacy(false)}>
          <PrivacyPolicyContent />
        </PolicyModal>
      )}
      {showTerms && (
        <PolicyModal title="Terms of Service" onClose={() => setShowTerms(false)}>
          <TermsOfServiceContent />
        </PolicyModal>
      )}

      <header className="app-header">
        <div className="header-row">
          <div className="header-left">
            <svg className="app-logo" viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
              <circle cx="32" cy="32" r="8" stroke="currentColor" strokeWidth="2.5" />
              <circle cx="32" cy="32" r="3" fill="currentColor" />
              {[0, 22.5, 45, 67.5, 90, 112.5, 135, 157.5, 180, 202.5, 225, 247.5, 270, 292.5, 315, 337.5].map((angle, i) => {
                const rad = (angle * Math.PI) / 180;
                const x1 = 32 + 11 * Math.cos(rad);
                const y1 = 32 + 11 * Math.sin(rad);
                const x2 = 32 + 26 * Math.cos(rad);
                const y2 = 32 + 26 * Math.sin(rad);
                const dx = 32 + 28 * Math.cos(rad);
                const dy = 32 + 28 * Math.sin(rad);
                return (
                  <g key={i}>
                    <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="currentColor" strokeWidth={i % 2 === 0 ? "2" : "1.2"} strokeLinecap="round" />
                    <circle cx={dx} cy={dy} r={i % 2 === 0 ? "2" : "1.3"} fill="currentColor" />
                  </g>
                );
              })}
            </svg>
            <h1 className="app-title">SunAI</h1>
          </div>
          <div className="header-right">
            {visitCount !== null && (
              <div className="visit-count" title="Total visits">
                <span className="visit-count-label">Visits</span>
                <span className="visit-count-value">{visitCount.toLocaleString()}</span>
              </div>
            )}
            <button
              className="theme-toggle"
              onClick={() => setTheme((t) => (t === "dark" ? "light" : "dark"))}
              type="button"
              title={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
            >
              {theme === "dark" ? "☀️" : "🌙"}
            </button>
          </div>
        </div>
        <p className="app-subtitle">100% Free AI Text to Speech</p>
      </header>

      <section className="hero-panel" aria-labelledby="hero-title">
        <div className="hero-copy">
          <span className="hero-eyebrow"><span className="hero-eyebrow-dot" /> YOUR WORDS, WITH A VOICE</span>
          <h2 id="hero-title">Give every word <span>a voice worth hearing.</span></h2>
          <p>Turn text into natural-sounding speech, scan images and PDFs, or translate your words — all in one place.</p>
          <div className="hero-features" aria-label="SunAI features">
            <span>Text to speech</span>
            <span>Image &amp; PDF to voice</span>
            <span>Translate</span>
          </div>
        </div>
        <div className="hero-orbit" aria-hidden="true">
          <span className="hero-orbit-ring hero-orbit-ring-outer" />
          <span className="hero-orbit-ring hero-orbit-ring-inner" />
          <span className="hero-orbit-core">S</span>
        </div>
      </section>

      <main className="app-main">
        <div className="row-2col">
          <section className="card compact">
            <ImageScanner
              onNotify={showToast}
              onLanguageDetected={(detectedLanguage) => {
                languageRef.current = detectedLanguage;
                setLanguage(detectedLanguage);
                setTranslatedText("");
                setSourceLanguage(detectedLanguage);
                setAudioMode("original");
              }}
              onTextCleared={() => {
                textRef.current = "";
                setText("");
                setTranslatedText("");
                setSourceLanguage(null);
                setAudioMode("original");
              }}
              onTextExtracted={(extractedText) => {
                setTranslatedText("");
                setSourceLanguage(null);
                setAudioMode("original");
                setText((current) => {
                  const addition = sanitizeText(extractedText);
                  const updatedText = sanitizeText(`${current.trim()}${current.trim() ? "\n\n" : ""}${addition}`);
                  textRef.current = updatedText;
                  return updatedText;
              });
            }}
            />
            {contentWarning && (
              <div className="content-warning">
                <span className="warning-icon">{"\u26D4"}</span>
                <p>{contentWarning}</p>
              </div>
            )}
          </section>

          <section className="card compact">
            <LanguageSelector
              value={language}
              onChange={(nextLanguage) => {
                languageRef.current = nextLanguage;
                setLanguage(nextLanguage);
                setTranslatedText("");
                setSourceLanguage(null);
                setAudioMode("original");
              }}
              availableLanguageCodes={availableLanguageCodes}
            />
            <VoiceSelector
              voiceType={voiceType}
              onVoiceTypeChange={setVoiceType}
              voices={availableVoices}
              selectedVoiceURI={selectedVoiceURI}
              onVoiceSelect={setSelectedVoiceURI}
              onPreview={handlePreviewVoice}
              langHasPiper={langHasPiper}
              language={playbackLanguage}
            />
            <div className="sample-row">
              <button
                className="sample-play-btn"
                onClick={handleSampleToggle}
                disabled={isGenerating}
                type="button"
              >
                {isGenerating ? "\u23F3 Loading..." : anySpeaking ? "\u23F9 Stop" : "\u25B6 Play Sample"}
              </button>
            </div>
          </section>
        </div>

        <section className="card compact text-workspace-card" aria-label="Text and translation">
          <TextInput
            value={text}
            translatedText={translatedText}
            onChange={(value) => {
              const sanitized = sanitizeText(value);
              textRef.current = sanitized;
              setText(sanitized);
              setTranslatedText("");
              setSourceLanguage(null);
              setAudioMode("original");
            }}
            targetLanguage={language}
            targetLanguageLabel={SUPPORTED_LANGUAGES.find((item) => item.code === language)?.label || language}
            sourceLanguage={translationSourceLanguage}
            onSourceLanguageChange={(nextLanguage) => {
              setTranslationSourceLanguage(nextLanguage);
              setTranslatedText("");
              setSourceLanguage(null);
              setAudioMode("original");
            }}
            onTranslate={handleTranslate}
            isTranslating={isTranslating}
            audioMode={audioMode}
            onAudioModeChange={setAudioMode}
            originalLanguageLabel={
              SUPPORTED_LANGUAGES.find((item) => item.code === sourceLanguage)?.label || "Original"
            }
          />
        </section>

        <div className="row-2col">
          <section className="card compact">
            <VoiceEffects
              rate={rate}
              pitch={pitch}
              volume={volume}
              clarity={clarity}
              claritySupported={langHasPiper}
              onRateChange={setRate}
              onPitchChange={setPitch}
              onVolumeChange={setVolume}
              onClarityChange={setClarity}
              onReset={handleResetEffects}
            />
          </section>

          <section className="card compact">
            <CaptchaValidator key={captchaKey} onVerified={setCaptchaVerified} />
          </section>
        </div>

        <ActionButtons
          onSpeak={handleSpeak}
          onStop={stopAll}
          onDownloadAudio={handleDownloadAudio}
          onClear={handleClear}
          disabled={isActionDisabled}
          isSpeaking={anySpeaking}
          isRecording={isDownloading}
          isGenerating={isGenerating}
          speakingLabel={speakingLabel}
        />
        {modelLoading && langHasPiper && (
          <div className="model-loading-bar">
            <div className="model-loading-pulse" />
            <span>Loading voice model in background...</span>
          </div>
        )}
        <p className="download-note">
          {langHasPiper
            ? "Speak & Download use the same AI voice (Piper TTS) — free."
            : "Speak uses your browser voice for this language. No Piper AI voice is available."}
        </p>

      </main>

      <section className="experience-section" aria-labelledby="experience-title">
        <div className="experience-heading">
          <span className="section-eyebrow">THE SUNAI EXPERIENCE</span>
          <h2 id="experience-title">A little more human. A lot more you.</h2>
          <p>Thoughtful tools to help your words sound the way you imagined.</p>
        </div>
        <div className="experience-grid">
          <article className="experience-card">
            <span className="experience-stars" aria-hidden="true">{"\u2605 \u2605 \u2605 \u2605 \u2605"}</span>
            <h3>Easy from the first click</h3>
            <p>Bring a script, a school project, or a fresh idea. Choose a voice and get going.</p>
          </article>
          <article className="experience-card">
            <span className="experience-stars" aria-hidden="true">{"\u2605 \u2605 \u2605 \u2605 \u2605"}</span>
            <h3>More natural, less robotic</h3>
            <p>Find a voice that feels right, then fine-tune the pace, pitch, and volume.</p>
          </article>
          <article className="experience-card">
            <span className="experience-stars" aria-hidden="true">{"\u2605 \u2605 \u2605 \u2605 \u2605"}</span>
            <h3>Your creative flow, uninterrupted</h3>
            <p>Preview, adjust, and create audio without making the process complicated.</p>
          </article>
          <article className="experience-card">
            <span className="experience-stars" aria-hidden="true">{"\u2605 \u2605 \u2605 \u2605 \u2605"}</span>
            <h3>From page to speech</h3>
            <p>Scan an image or PDF and bring printed words straight into your voiceover.</p>
          </article>
          <article className="experience-card">
            <span className="experience-stars" aria-hidden="true">{"\u2605 \u2605 \u2605 \u2605 \u2605"}</span>
            <h3>Find the voice that fits</h3>
            <p>Explore available languages and voice styles to match the moment.</p>
          </article>
          <article className="experience-card">
            <span className="experience-stars" aria-hidden="true">{"\u2605 \u2605 \u2605 \u2605 \u2605"}</span>
            <h3>Free to explore</h3>
            <p>Try ideas, shape the sound, and make something yours — all for free.</p>
          </article>
        </div>
      </section>

      {showFAQ && <FAQ />}

      <footer className="app-footer">
        <div className="footer-links">
          <button className="footer-link" onClick={() => setShowFAQ((f) => !f)} type="button">
            {showFAQ ? "Hide FAQ" : "FAQ"}
          </button>
          <span className="footer-sep">{"\u00B7"}</span>
          <button className="footer-link" onClick={() => setShowPrivacy(true)} type="button">Privacy</button>
          <span className="footer-sep">{"\u00B7"}</span>
          <button className="footer-link" onClick={() => setShowTerms(true)} type="button">Terms</button>
          <span className="footer-sep">{"\u00B7"}</span>
          {adminGearVisible && !showAdmin && (
            <>
              <span className="footer-sep">{"\u00B7"}</span>
              <button
                className="footer-link admin-gear-btn"
                onClick={handleGearTap}
                type="button"
                title="Settings"
              >
                {"\u2699"}
              </button>
            </>
          )}
          {showAdmin && (
            <>
              <span className="footer-sep">{"\u00B7"}</span>
              <button className="footer-link" onClick={() => { setShowAdmin(false); setAdminGearVisible(false); }} type="button">
                Hide Admin
              </button>
            </>
          )}
        </div>
      </footer>

      {adminPasswordPrompt && !showAdmin && (
        <AdminPanel mode="login" onAuthenticated={handleAdminAuthenticated} onCancel={() => setAdminPasswordPrompt(false)} />
      )}
      {showAdmin && <AdminPanel mode="dashboard" />}
    </div>
  );
}

export default App;