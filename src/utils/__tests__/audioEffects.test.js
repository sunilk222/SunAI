import { audioBufferToWavBlob, renderBlobWithEffects } from "../audioEffects";

test("encodes PCM audio buffers as WAV", async () => {
  const samples = new Float32Array([0, 0.5, -0.5]);
  const buffer = {
    numberOfChannels: 1,
    length: samples.length,
    sampleRate: 22050,
    getChannelData: () => samples,
  };
  const wav = audioBufferToWavBlob(buffer);
  expect(wav.type).toBe("audio/wav");
  expect(wav.size).toBe(44 + samples.length * 2);
  const reader = new FileReader();
  const header = await new Promise((resolve, reject) => {
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsArrayBuffer(wav.slice(0, 4));
  });
  expect(String.fromCharCode(...new Uint8Array(header))).toBe("RIFF");
});

test("does not re-render Piper audio when effects are unchanged", async () => {
  const wav = new Blob(["wav"], { type: "audio/wav" });
  await expect(renderBlobWithEffects(wav)).resolves.toBe(wav);
});

test("applies gentle speech clarity filters when enabled", async () => {
  const originalAudioContext = window.AudioContext;
  const originalOfflineAudioContext = window.OfflineAudioContext;
  const audioBuffer = {
    numberOfChannels: 1,
    length: 4,
    sampleRate: 22050,
    getChannelData: () => new Float32Array([0, 0.25, -0.25, 0]),
  };
  const audioContext = {
    decodeAudioData: jest.fn().mockResolvedValue(audioBuffer),
    close: jest.fn().mockResolvedValue(undefined),
  };
  const createFilter = () => ({
    type: "",
    frequency: { value: 0 },
    Q: { value: 0 },
    gain: { value: 0 },
    connect: jest.fn(),
  });
  const lowCut = createFilter();
  const presence = createFilter();
  const compressor = {
    threshold: { value: 0 },
    knee: { value: 0 },
    ratio: { value: 0 },
    attack: { value: 0 },
    release: { value: 0 },
    connect: jest.fn(),
  };
  const gain = { gain: { value: 0 }, connect: jest.fn() };
  const source = {
    buffer: null,
    playbackRate: { value: 1 },
    detune: { value: 0 },
    connect: jest.fn(),
    start: jest.fn(),
  };
  const offline = {
    destination: {},
    createBufferSource: jest.fn(() => source),
    createBiquadFilter: jest.fn()
      .mockReturnValueOnce(lowCut)
      .mockReturnValueOnce(presence),
    createDynamicsCompressor: jest.fn(() => compressor),
    createGain: jest.fn(() => gain),
    startRendering: jest.fn().mockResolvedValue(audioBuffer),
  };
  window.AudioContext = jest.fn(() => audioContext);
  window.OfflineAudioContext = jest.fn(() => offline);

  try {
    const wav = new Blob(["wav"]);
    wav.arrayBuffer = jest.fn().mockResolvedValue(new ArrayBuffer(0));
    const result = await renderBlobWithEffects(wav, { clarity: true });

    expect(result.type).toBe("audio/wav");
    expect(lowCut.type).toBe("highpass");
    expect(lowCut.frequency.value).toBe(80);
    expect(presence.type).toBe("peaking");
    expect(presence.frequency.value).toBe(3000);
    expect(presence.gain.value).toBe(2);
    expect(source.connect).toHaveBeenCalledWith(lowCut);
    expect(lowCut.connect).toHaveBeenCalledWith(presence);
    expect(presence.connect).toHaveBeenCalledWith(compressor);
    expect(compressor.connect).toHaveBeenCalledWith(gain);
    expect(audioContext.close).toHaveBeenCalledTimes(1);
  } finally {
    window.AudioContext = originalAudioContext;
    window.OfflineAudioContext = originalOfflineAudioContext;
  }
});
