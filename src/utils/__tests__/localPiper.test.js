import {
  combineWavBlobs,
  getPiperModelPath,
  splitPiperTextIntoChunks,
} from "../localPiper";

function makeWav(samples, sampleRate = 22050) {
  const dataSize = samples.length * 2;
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
  samples.forEach((sample, index) => view.setInt16(44 + index * 2, sample, true));
  return new Blob([buffer], { type: "audio/wav" });
}

function readBlob(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsArrayBuffer(blob);
  });
}

beforeAll(() => {
  Blob.prototype.arrayBuffer = function arrayBuffer() {
    return readBlob(this);
  };
});

describe("splitPiperTextIntoChunks", () => {
  test("preserves all text in 5000 words across safe chunk sizes", () => {
    const text = Array(5000).fill("निबंध").join(" ");
    const chunks = splitPiperTextIntoChunks(text);

    expect(chunks).toHaveLength(38);
    expect(chunks.join("")).toBe(text);
    expect(chunks.join("").match(/\S+/gu)).toHaveLength(5000);
    chunks.forEach((chunk) => expect(chunk.length).toBeLessThanOrEqual(800));
  });

  test("does not split Unicode surrogate pairs", () => {
    const text = `${"a".repeat(799)}😀end`;
    const chunks = splitPiperTextIntoChunks(text);

    expect(chunks.join("")).toBe(text);
    expect(chunks[0]).toBe("a".repeat(799));
  });
});

describe("getPiperModelPath", () => {
  test.each([
    ["hi_IN-pratham-medium", "hi/hi_IN/pratham/medium/hi_IN-pratham-medium.onnx"],
    ["te_IN-venkatesh-medium", "te/te_IN/venkatesh/medium/te_IN-venkatesh-medium.onnx"],
    ["pt_PT-tugão-medium", "pt/pt_PT/tugão/medium/pt_PT-tugão-medium.onnx"],
  ])("resolves %s to the official Piper repository path", (voiceId, path) => {
    expect(getPiperModelPath(voiceId)).toBe(path);
  });

  test("rejects malformed voice IDs", () => {
    expect(() => getPiperModelPath("invalid")).toThrow("Invalid Piper voice ID");
  });
});

describe("combineWavBlobs", () => {
  test("joins audio samples and updates the WAV data sizes", async () => {
    const combined = await combineWavBlobs([makeWav([1, 2]), makeWav([3, 4, 5])]);
    const buffer = await readBlob(combined);
    const header = new DataView(buffer);

    expect(combined.type).toBe("audio/wav");
    expect(buffer.byteLength).toBe(54);
    expect(header.getUint32(4, true)).toBe(46);
    expect(header.getUint32(40, true)).toBe(10);
    expect(Array.from(new Int16Array(buffer, 44))).toEqual([1, 2, 3, 4, 5]);
  });

  test("rejects chunks with incompatible audio formats", async () => {
    await expect(combineWavBlobs([makeWav([1]), makeWav([2], 16000)]))
      .rejects.toThrow("Piper audio chunks have incompatible WAV formats.");
  });
});
