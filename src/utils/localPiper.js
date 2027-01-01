import { InferenceSession, Tensor, env } from "onnxruntime-web";

const MODEL_BASE_URL =
  "https://huggingface.co/rhasspy/piper-voices/resolve/5041a7a49ae5b3a0f30e6837769eb03fdbb231bd";
const OPFS_DIRECTORY = "sunai-piper-voices";
const LEGACY_HINDI_CACHE_DIRECTORY = "sunai-hindi-piper";
const sessions = {};
const loadingSessions = {};
const WASM_PATHS = {
  onnxWasm: "/ort/",
  piperData: "/piper/piper_phonemize.data",
  piperWasm: "/piper/piper_phonemize.wasm",
};

export function splitPiperTextIntoChunks(text, maxLength = 800) {
  const chunks = [];
  let remaining = text;

  while (remaining.length > maxLength) {
    const window = remaining.slice(0, maxLength);
    const boundary = /[\s.!?।॥]/gu;
    let end = 0;
    let match;
    while ((match = boundary.exec(window)) !== null) end = match.index + 1;
    if (!end) {
      end = maxLength;
      if (/[\uD800-\uDBFF]/u.test(remaining[end - 1])) end -= 1;
    }
    chunks.push(remaining.slice(0, end));
    remaining = remaining.slice(end);
  }

  if (remaining || chunks.length === 0) chunks.push(remaining);
  return chunks;
}

function getCacheDirectory(voiceId) {
  return voiceId.startsWith("hi_IN-") ? LEGACY_HINDI_CACHE_DIRECTORY : OPFS_DIRECTORY;
}

async function readCachedModel(voiceId, fileName) {
  try {
    const root = await navigator.storage.getDirectory();
    const directory = await root.getDirectoryHandle(getCacheDirectory(voiceId), { create: true });
    const file = await directory.getFileHandle(fileName);
    return await file.getFile();
  } catch (error) {
    if (error.name !== "NotFoundError" && error.name !== "TypeError") {
      console.warn("Piper voice cache read failed:", error);
    }
    return null;
  }
}

async function cacheModel(voiceId, fileName, blob) {
  try {
    const root = await navigator.storage.getDirectory();
    const directory = await root.getDirectoryHandle(getCacheDirectory(voiceId), { create: true });
    const file = await directory.getFileHandle(fileName, { create: true });
    const writable = await file.createWritable();
    await writable.write(blob);
    await writable.close();
  } catch (error) {
    console.warn("Piper voice could not be saved for offline reuse:", error);
  }
}

async function getModelFile(voiceId, url, fileName, onProgress) {
  const cached = await readCachedModel(voiceId, fileName);
  if (cached) return cached;

  const response = await fetch(url);
  if (!response.ok) throw new Error(`Piper voice download failed (${response.status}).`);

  const total = Number(response.headers.get("Content-Length")) || 0;
  if (!response.body) {
    const blob = await response.blob();
    if (blob.size < 1000) throw new Error("Piper voice download was incomplete.");
    await cacheModel(voiceId, fileName, blob);
    onProgress?.({ loaded: blob.size, total: total || blob.size });
    return blob;
  }

  const reader = response.body.getReader();
  const chunks = [];
  let loaded = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    loaded += value.byteLength;
    onProgress?.({ loaded, total: total || loaded });
  }

  const blob = new Blob(chunks);
  if (blob.size < 1000) throw new Error("Piper voice download was incomplete.");
  await cacheModel(voiceId, fileName, blob);
  onProgress?.({ loaded: blob.size, total: total || blob.size });
  return blob;
}

export function getPiperModelPath(voiceId) {
  const separator = voiceId.indexOf("-");
  const qualitySeparator = voiceId.lastIndexOf("-");
  if (separator < 1 || qualitySeparator <= separator) {
    throw new Error(`Invalid Piper voice ID: ${voiceId}`);
  }
  const locale = voiceId.slice(0, separator);
  const language = locale.split("_")[0];
  const speaker = voiceId.slice(separator + 1, qualitySeparator);
  const quality = voiceId.slice(qualitySeparator + 1);
  return `${language}/${locale}/${speaker}/${quality}/${voiceId}.onnx`;
}

async function createPiperSession(voiceId, onProgress) {
  // The package keeps this factory internal, but its WASM phonemizer handles Piper models.
  const { createPiperPhonemize } = await import(
    "../../node_modules/@mintplex-labs/piper-tts-web/dist/piper-o91UDS6e.js"
  );
  const modelPath = getPiperModelPath(voiceId);
  const baseUrl = `${MODEL_BASE_URL}/${modelPath}`;
  const [configResponse, modelFile] = await Promise.all([
    fetch(`${baseUrl}.json`),
    getModelFile(voiceId, baseUrl, `${voiceId}.onnx`, onProgress),
  ]);
  if (!configResponse.ok) throw new Error(`Piper voice configuration failed (${configResponse.status}).`);
  const config = await configResponse.json();
  if (config.phoneme_type !== "espeak") {
    throw new Error(`Piper voice ${voiceId} requires unsupported phoneme type: ${config.phoneme_type}.`);
  }

  env.wasm.wasmPaths = WASM_PATHS.onnxWasm;
  const availableThreads = navigator.hardwareConcurrency || 1;
  env.wasm.numThreads = availableThreads <= 4 ? 1 : Math.min(availableThreads - 2, 4);
  const modelSession = await InferenceSession.create(await modelFile.arrayBuffer());

  return {
    async predict(text) {
      let phonemeOutput = "";
      const phonemeModule = await createPiperPhonemize({
        locateFile: (file) => file.endsWith(".wasm") ? WASM_PATHS.piperWasm : WASM_PATHS.piperData,
        print: (data) => { phonemeOutput = data; },
        printErr: (message) => { throw new Error(message); },
      });
      phonemeModule.callMain([
        "-l",
        config.espeak.voice,
        "--input",
        JSON.stringify([{ text: text.trim() }]),
        "--espeak_data",
        "/espeak-ng-data",
      ]);

      if (!phonemeOutput) {
        throw new Error(`Piper phonemizer returned no output for ${config.espeak.voice}.`);
      }
      const phonemeIds = JSON.parse(phonemeOutput).phoneme_ids;
      const feeds = {
        input: new Tensor("int64", phonemeIds, [1, phonemeIds.length]),
        input_lengths: new Tensor("int64", [phonemeIds.length]),
        scales: new Tensor("float32", [
          config.inference.noise_scale,
          config.inference.length_scale,
          config.inference.noise_w,
        ]),
      };
      if (Object.keys(config.speaker_id_map || {}).length) {
        const speakerId = typeof config.default_speaker_id === "number"
          ? config.default_speaker_id
          : 0;
        feeds.sid = new Tensor("int64", [speakerId]);
      }

      const { output: { data: pcm } } = await modelSession.run(feeds);
      return pcmToWavBlob(pcm, config.audio.sample_rate);
    },
  };
}

export async function generatePiperSpeech(text, voiceId, onProgress) {
  if (!loadingSessions[voiceId] && !sessions[voiceId]) {
    loadingSessions[voiceId] = createPiperSession(
      voiceId,
      (progress) => onProgress?.({ stage: "model-download", ...progress })
    );
  }
  if (loadingSessions[voiceId]) {
    try {
      sessions[voiceId] = await loadingSessions[voiceId];
    } finally {
      delete loadingSessions[voiceId];
    }
  }

  const chunks = splitPiperTextIntoChunks(text);
  const audioChunks = [];
  for (let i = 0; i < chunks.length; i += 1) {
    onProgress?.({ type: "piper-chunk", chunk: i + 1, total: chunks.length });
    const chunk = chunks[i];
    audioChunks.push(await sessions[voiceId].predict(chunk));
  }
  return combineWavBlobs(audioChunks);
}

export function preloadPiperVoice(voiceId) {
  if (!voiceId) return Promise.resolve(null);
  if (sessions[voiceId]) return Promise.resolve(sessions[voiceId]);
  if (!loadingSessions[voiceId]) {
    loadingSessions[voiceId] = createPiperSession(voiceId)
      .then((session) => {
        sessions[voiceId] = session;
        return session;
      })
      .finally(() => {
        delete loadingSessions[voiceId];
      });
    loadingSessions[voiceId].catch((error) => {
      console.warn(`Unable to preload Piper voice ${voiceId}:`, error);
    });
  }
  return loadingSessions[voiceId];
}

export function isPiperVoiceReady(voiceId) {
  return !!sessions[voiceId];
}

function pcmToWavBlob(pcm, sampleRate) {
  const dataSize = pcm.length * 2;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);
  const writeString = (offset, value) => {
    for (let i = 0; i < value.length; i += 1) view.setUint8(offset + i, value.charCodeAt(i));
  };
  writeString(0, "RIFF");
  view.setUint32(4, 36 + dataSize, true);
  writeString(8, "WAVE");
  writeString(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeString(36, "data");
  view.setUint32(40, dataSize, true);
  for (let i = 0; i < pcm.length; i += 1) {
    const sample = Math.max(-1, Math.min(1, pcm[i]));
    view.setInt16(44 + i * 2, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
  }
  return new Blob([buffer], { type: "audio/wav" });
}

export async function combineWavBlobs(blobs) {
  if (blobs.length === 1) return blobs[0];
  const buffers = await Promise.all(blobs.map((blob) => blob.arrayBuffer()));
  const first = new DataView(buffers[0]);
  const dataSize = buffers.reduce((total, buffer) => total + buffer.byteLength - 44, 0);
  const output = new Uint8Array(44 + dataSize);
  output.set(new Uint8Array(buffers[0], 0, 44));
  let offset = 44;

  for (const buffer of buffers) {
    const header = new DataView(buffer);
    if (header.getUint32(24, true) !== first.getUint32(24, true)
      || header.getUint16(22, true) !== first.getUint16(22, true)) {
      throw new Error("Piper audio chunks have incompatible WAV formats.");
    }
    const audioData = new Uint8Array(buffer, 44);
    output.set(audioData, offset);
    offset += audioData.length;
  }

  const header = new DataView(output.buffer);
  header.setUint32(4, output.byteLength - 8, true);
  header.setUint32(40, dataSize, true);
  return new Blob([output], { type: "audio/wav" });
}
