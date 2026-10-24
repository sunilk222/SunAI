jest.mock("../piperTTS", () => ({
  generateSpeech: jest.fn(),
  getPiperVoiceId: jest.fn(() => null),
  triggerBlobDownload: jest.fn(),
  playBlob: jest.fn(),
}));
jest.mock("../audioEffects", () => ({
  renderBlobWithEffects: jest.fn((blob) => Promise.resolve(blob)),
}));
import { downloadSpeechAudio, splitTextIntoChunks } from "../downloadAudio";
import { generateSpeech, getPiperVoiceId, triggerBlobDownload } from "../piperTTS";
import { renderBlobWithEffects } from "../audioEffects";

const SAMPLE_TEXT = "प्रभावी निबंध लिखने के लिए उस विषय के बारे में बहुत अभ्यास और गहन ज्ञान की आवश्यकता होती है जिसे आपने निबंध लेखन प्रतियोगिता या बोर्ड परीक्षा के लिए चुना है। छात्रों को वर्तमान में हो रही स्थितियों और हिंदी में निबंध लिखने से पहले विषय के बारे में कुछ महत्वपूर्ण बिंदुओं के बारे में जानना चाहिए। हिंदी में पावरफुल निबन्ध लिखने के लिए सभी को कुछ प्रमुख नियमों और युक्तियों का पालन करना होगा।\n\nहिंदी निबन्ध लिखने के लिए आप सभी को जो प्राथमिक कदम उठाने चाहिए उनमें से एक सही विषय का चयन करना है। इस स्थिति में आपकी सहायता करने के लिए, हमने सभी प्रकार के हिंदी निबंध विषयों पर शोध किया है और नीचे सूचीबद्ध किया है। एक बार जब हम सही विषय चुन लेते हैं तो विषय के बारे में सभी सामान्य और तथ्यों को एकत्र करते हैं और अपने पाठकों को संलग्न करने के लिए उन्हें अपने निबंध में लिखते हैं।";
const originalFetch = global.fetch;

function getGeneratedTextFromRequests() {
  return global.fetch.mock.calls.map(([proxyUrl]) => {
    const nestedUrl = decodeURIComponent(proxyUrl.slice(proxyUrl.indexOf("?") + 1));
    return new URL(nestedUrl).searchParams.get("q");
  }).join("");
}

function audioResponse() {
  const blob = new Blob([new Uint8Array(600)], { type: "audio/mpeg" });
  blob.slice = () => ({ arrayBuffer: async () => new ArrayBuffer(4) });

  return {
    ok: true,
    blob: async () => blob,
  };
}

beforeEach(() => {
  jest.clearAllMocks();
  getPiperVoiceId.mockReturnValue(null);
  renderBlobWithEffects.mockImplementation(async (blob) => blob);
  global.fetch = jest.fn();
});

afterEach(() => {
  if (originalFetch) global.fetch = originalFetch;
  else delete global.fetch;
});

describe("splitTextIntoChunks", () => {
  test("preserves the exact Hindi sample text across chunk boundaries", () => {
    const chunks = splitTextIntoChunks(SAMPLE_TEXT);

    expect(chunks.length).toBeGreaterThan(1);
    expect(chunks.join("")).toBe(SAMPLE_TEXT);
    chunks.forEach((chunk) => expect(chunk.length).toBeLessThanOrEqual(200));
  });

  test("splits a 5000-word Hindi input without losing any words or whitespace", () => {
    const text = Array(5000).fill("निबंध").join(" ");
    const chunks = splitTextIntoChunks(text);

    expect(chunks.length).toBeGreaterThan(1);
    expect(chunks.join("")).toBe(text);
    expect(chunks.join("").match(/\S+/gu)).toHaveLength(5000);
    chunks.forEach((chunk) => expect(chunk.length).toBeLessThanOrEqual(200));
  });
});

describe("downloadSpeechAudio for Hindi", () => {
  test("requests every chunk of the supplied Hindi sample and downloads their combined audio", async () => {
    global.fetch.mockImplementation(async () => audioResponse());
    const onStatus = jest.fn();

    await downloadSpeechAudio(SAMPLE_TEXT, "hi-IN", null, {}, onStatus);

    expect(getGeneratedTextFromRequests()).toBe(SAMPLE_TEXT);
    expect(triggerBlobDownload).toHaveBeenCalledTimes(1);
    expect(triggerBlobDownload.mock.calls[0][0].size).toBe(
      splitTextIntoChunks(SAMPLE_TEXT).length * 600
    );
    expect(onStatus).toHaveBeenLastCalledWith("done");
  });

  test("downloads all 5000 words rather than stopping after the first audio chunk", async () => {
    const text = Array(5000).fill("निबंध").join(" ");
    global.fetch.mockImplementation(async () => audioResponse());

    await downloadSpeechAudio(text, "hi-IN", null, {}, jest.fn());

    expect(getGeneratedTextFromRequests()).toBe(text);
    expect(triggerBlobDownload).toHaveBeenCalledTimes(1);
    expect(triggerBlobDownload.mock.calls[0][0].size).toBe(
      splitTextIntoChunks(text).length * 600
    );
  });

  test("reports a failed chunk without claiming the download succeeded", async () => {
    global.fetch.mockResolvedValue({
      ok: true,
      blob: async () => new Blob(["x".repeat(600)], { type: "text/html" }),
    });
    const onStatus = jest.fn();

    await expect(downloadSpeechAudio("नमस्ते", "hi-IN", null, {}, onStatus))
      .rejects.toThrow("Unable to generate audio chunk 1 of 1");

    expect(triggerBlobDownload).not.toHaveBeenCalled();
    expect(onStatus).not.toHaveBeenCalledWith("done");
  });

  test("reports Piper errors directly instead of falling back to proxy audio", async () => {
    getPiperVoiceId.mockReturnValue("hi_IN-pratham-medium");
    generateSpeech.mockRejectedValue(new Error("Piper voice download failed (404)."));

    await expect(downloadSpeechAudio("नमस्ते", "hi-IN", null, {}, jest.fn()))
      .rejects.toThrow("Piper audio generation failed: Piper voice download failed (404).");
    expect(global.fetch).not.toHaveBeenCalled();
  });

  test("reports Piper generation progress and downloads the WAV", async () => {
    getPiperVoiceId.mockReturnValue("hi_IN-pratham-medium");
    generateSpeech.mockImplementation(async (text, voiceId, onProgress) => {
      onProgress({ type: "piper-chunk", chunk: 1, total: 1 });
      return new Blob(["x".repeat(200)], { type: "audio/wav" });
    });
    const onStatus = jest.fn();

    await downloadSpeechAudio("नमस्ते", "hi-IN", null, {}, onStatus);

    expect(onStatus).toHaveBeenCalledWith("generating Piper audio chunk 1 of 1");
    expect(onStatus).toHaveBeenLastCalledWith("done");
    expect(triggerBlobDownload).toHaveBeenCalledWith(expect.any(Blob), expect.stringMatching(/\.wav$/));
    expect(global.fetch).not.toHaveBeenCalled();
  });

  test("applies the optional clarity effect to downloaded Piper audio", async () => {
    const wav = new Blob(["x".repeat(200)], { type: "audio/wav" });
    getPiperVoiceId.mockReturnValue("hi_IN-pratham-medium");
    generateSpeech.mockResolvedValue(wav);
    renderBlobWithEffects.mockResolvedValue(wav);

    await downloadSpeechAudio("नमस्ते", "hi-IN", null, { clarity: true }, jest.fn());

    expect(renderBlobWithEffects).toHaveBeenCalledWith(wav, { clarity: true });
    expect(triggerBlobDownload).toHaveBeenCalledWith(wav, expect.stringMatching(/\.wav$/));
  });
});
