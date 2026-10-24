import { render, screen, fireEvent, waitFor, act } from "@testing-library/react";

jest.mock("franc-min", () => ({
  franc: jest.fn((text) => (text.includes("Bonjour") ? "fra" : "eng")),
}));
jest.mock("tesseract.js", () => ({ createWorker: jest.fn() }));
jest.mock("pdfjs-dist/legacy/build/pdf", () => ({
  GlobalWorkerOptions: { workerSrc: "" },
  getDocument: jest.fn(),
}));
jest.mock("./utils/translateText", () => ({ translateText: jest.fn() }));
jest.mock("./hooks/useVoices", () => ({
  useVoices: () => ({
    voicesByLanguage: {
      "en-US": {
        male: [{ name: "Test Voice Male", lang: "en-US", voiceURI: "test-male", localService: true }],
        female: [{ name: "Test Voice Female", lang: "en-US", voiceURI: "test-female", localService: true }],
      },
      "fr-FR": {
        male: [{ name: "Test Voice Male", lang: "fr-FR", voiceURI: "test-french-male", localService: true }],
        female: [],
      },
    },
    availableLanguageCodes: new Set(["en-US", "fr-FR"]),
  }),
}));
jest.mock("./hooks/useSpeechSynthesis", () => {
  const speak = jest.fn();
  const stop = jest.fn();
  return {
    useSpeechSynthesis: () => ({ speak, stop, isSpeaking: false }),
    mockSpeak: speak,
  };
});
jest.mock("./utils/downloadAudio", () => ({
  downloadSpeechAudio: jest.fn().mockResolvedValue(undefined),
  speakWithPiper: jest.fn(),
}));
jest.mock("./utils/piperTTS", () => ({
  hasPiperVoice: jest.fn((language) => language === "en-US"),
  preloadLanguageVoices: jest.fn(() => Promise.resolve(null)),
  getPiperVoiceId: jest.fn((language) => (language === "en-US" ? "mock-piper" : null)),
  isVoiceReady: jest.fn(() => true),
  getPiperVoiceInfo: jest.fn(() => null),
  getPiperLanguages: jest.fn(() => []),
}));

import App from "./App";
import { translateText } from "./utils/translateText";
import { franc } from "franc-min";
const mockSpeak = jest.requireMock("./hooks/useSpeechSynthesis").mockSpeak;
const mockDownloadSpeechAudio = jest.requireMock("./utils/downloadAudio").downloadSpeechAudio;

beforeEach(() => {
  jest.clearAllMocks();
});

beforeAll(() => {
  const mockVoices = [
    { name: "Test Voice Male", lang: "en-US", voiceURI: "test-male", localService: true },
    { name: "Test Voice Female", lang: "en-US", voiceURI: "test-female", localService: true },
    { name: "Test Voice Male", lang: "fr-FR", voiceURI: "test-french-male", localService: true },
  ];
  Object.defineProperty(window, "speechSynthesis", {
    value: {
      getVoices: () => mockVoices,
      speak: () => {},
      cancel: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
    },
    writable: true,
  });
});

test("renders the app title", () => {
  render(<App />);
  expect(screen.getByRole("heading", { name: /^SunAI$/ })).toBeInTheDocument();
});

test("renders voice type tabs", () => {
  render(<App />);
  const maleButtons = screen.getAllByRole("button", { name: /Male/ });
  const femaleButtons = screen.getAllByRole("button", { name: /Female/ });
  expect(maleButtons.length).toBeGreaterThan(0);
  expect(femaleButtons.length).toBeGreaterThan(0);
});

test("renders captcha verification", () => {
  render(<App />);
  expect(screen.getByText(/verify you're human/i)).toBeInTheDocument();
});

test("renders action buttons - Speak, Download Audio, Clear", () => {
  render(<App />);
  expect(screen.getByRole("button", { name: /Speak/ })).toBeInTheDocument();
  expect(screen.getByRole("button", { name: /Download Audio/ })).toBeInTheDocument();
  expect(screen.getByRole("button", { name: /Clear/ })).toBeInTheDocument();
});

test("no login form visible", () => {
  render(<App />);
  expect(screen.queryByPlaceholderText(/enter your full name/i)).not.toBeInTheDocument();
});

test("secret keyboard sequence reveals gear and five taps open the admin prompt", async () => {
  const originalCrypto = global.crypto;
  const originalTextEncoder = global.TextEncoder;
  const originalSecretHash = process.env.REACT_APP_SECRET_HASH;
  const secretHash = "8d969eef6ecad3c29a3a629280e686cf0c3f5d5a86aff3ca12020c923adc6c92";
  global.TextEncoder = require("util").TextEncoder;
  Object.defineProperty(global, "crypto", {
    configurable: true,
    value: {
      subtle: {
        digest: jest.fn(async (_algorithm, data) => {
          const value = Buffer.from(data).toString("utf8");
          const hash = value === "123456" ? secretHash : "0".repeat(64);
          const bytes = Buffer.from(hash, "hex");
          return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
        }),
      },
    },
  });
  process.env.REACT_APP_SECRET_HASH = secretHash;
  const { unmount } = render(<App />);

  try {
    for (const key of "123456") {
      await act(async () => {
        fireEvent.keyDown(document.body, { key });
        await new Promise((resolve) => setTimeout(resolve, 0));
      });
    }

    const gear = await screen.findByTitle("Settings");
    for (let tap = 0; tap < 5; tap += 1) fireEvent.click(gear);
    expect(screen.getByPlaceholderText("Enter admin password")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.queryByPlaceholderText("Enter admin password")).not.toBeInTheDocument();
  } finally {
    unmount();
    Object.defineProperty(global, "crypto", { configurable: true, value: originalCrypto });
    global.TextEncoder = originalTextEncoder;
    if (originalSecretHash === undefined) delete process.env.REACT_APP_SECRET_HASH;
    else process.env.REACT_APP_SECRET_HASH = originalSecretHash;
  }
});

test("header shows SunAI and subtitle", () => {
  render(<App />);
  expect(screen.getByRole("heading", { name: /SunAI/i })).toBeInTheDocument();
  expect(document.querySelector(".app-logo")).toHaveAttribute("viewBox", "0 0 64 64");
  expect(screen.getByText("100% Free AI Text to Speech")).toBeInTheDocument();
});

test("shows the new hero and six experience cards", () => {
  render(<App />);
  expect(screen.getByRole("heading", { name: /Give every word a voice worth hearing/i })).toBeInTheDocument();
  expect(screen.getByLabelText("SunAI features")).toHaveTextContent("Text to speech");
  expect(screen.getByLabelText("SunAI features")).toHaveTextContent("Image & PDF to voice");
  expect(screen.getByLabelText("SunAI features")).toHaveTextContent("Translate");
  expect(screen.getByRole("heading", { name: /A little more human\. A lot more you\./i })).toBeInTheDocument();
  expect(screen.getAllByRole("article")).toHaveLength(6);
});

test("shows translation beside the source text without replacing it", async () => {
  translateText.mockResolvedValue("Hola mundo");
  render(<App />);
  const sourceInput = screen.getByPlaceholderText(/type or paste your text here/i);
  fireEvent.change(sourceInput, { target: { value: "Hello world" } });
  fireEvent.click(screen.getByRole("button", { name: /translate to english \(us\)/i }));

  await waitFor(() => expect(screen.getByLabelText(/translation · english \(us\)/i)).toHaveValue("Hola mundo"));
  expect(sourceInput).toHaveValue("Hello world");
  expect(translateText).toHaveBeenCalledWith("Hello world", "en-US", "en-US");
});

test("auto-detects Marathi source text before requesting translation", async () => {
  translateText.mockResolvedValue("My school is a temple of learning.");
  render(<App />);
  const sourceText = "माझी शाळा ही केवळ शिकण्याचे ठिकाण नाही, तर ते शिक्षणाचे मंदिर आहे. आमचे शिक्षक आम्हाला सुविचार सांगतात.";
  fireEvent.change(screen.getByPlaceholderText(/type or paste your text here/i), {
    target: { value: sourceText },
  });
  fireEvent.click(screen.getByRole("button", { name: /translate to english \(us\)/i }));

  await waitFor(() => {
    expect(translateText).toHaveBeenCalledWith(sourceText, "en-US", "mr-IN");
  });
});

test("speaks and downloads the selected original or translated text in its language", async () => {
  translateText.mockResolvedValue("नमस्कार जग");
  franc.mockImplementation((value) => (value.includes("Bonjour") ? "fra" : "eng"));
  render(<App />);

  const sourceText = "Bonjour, le monde est magnifique aujourd'hui.";
  const sourceInput = screen.getByPlaceholderText(/type or paste your text here/i);
  fireEvent.change(sourceInput, { target: { value: sourceText } });
  fireEvent.click(screen.getByRole("button", { name: /translate to english \(us\)/i }));
  await waitFor(() => expect(screen.getByLabelText(/translation · english \(us\)/i)).toHaveValue("नमस्कार जग"));

  const captchaCode = document.querySelector(".captcha-code-box").textContent;
  fireEvent.change(screen.getByPlaceholderText("Enter code"), { target: { value: captchaCode } });
  fireEvent.click(screen.getByRole("button", { name: /verify/i }));
  expect(screen.getByText(/verified/i)).toBeInTheDocument();

  fireEvent.click(screen.getByRole("button", { name: /speak/i }));
  expect(mockSpeak).toHaveBeenLastCalledWith(sourceText, "test-french-male", expect.objectContaining({ lang: "fr-FR" }));

  fireEvent.click(screen.getByLabelText(/translation \(english \(us\)\)/i));
  fireEvent.click(screen.getByRole("button", { name: /speak/i }));
  expect(mockSpeak).toHaveBeenLastCalledWith("नमस्कार जग", "test-male", expect.objectContaining({ lang: "en-US" }));

  fireEvent.click(screen.getByRole("button", { name: /download audio/i }));
  await waitFor(() => expect(mockDownloadSpeechAudio).toHaveBeenCalledWith(
    "नमस्कार जग",
    "en-US",
    "test-male",
    expect.objectContaining({ voiceType: "male" }),
    expect.any(Function)
  ));
});

test("theme toggle button exists", () => {
  render(<App />);
  const toggle = screen.getByTitle(/switch to light mode/i);
  expect(toggle).toBeInTheDocument();
});

test("FAQ link toggles FAQ section", () => {
  render(<App />);
  const faqBtn = screen.getByRole("button", { name: /FAQ/i });
  expect(faqBtn).toBeInTheDocument();
  fireEvent.click(faqBtn);
  expect(screen.getByText(/Can I use audio for commercial purposes?/i)).toBeInTheDocument();
});

test("text input accepts text", () => {
  render(<App />);
  const textarea = screen.getByPlaceholderText(/type or paste your text here/i);
  fireEvent.change(textarea, { target: { value: "Hello world test" } });
  expect(textarea).toHaveValue("Hello world test");
});

test("download note is visible", () => {
  render(<App />);
  expect(screen.getByText(/Speak uses your browser voice|same AI voice/i)).toBeInTheDocument();
});
