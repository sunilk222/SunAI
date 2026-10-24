function createAudioContext() {
  const Context = window.AudioContext || window.webkitAudioContext;
  if (!Context) throw new Error("Audio effects are not supported in this browser.");
  return new Context();
}

export function audioBufferToWavBlob(buffer) {
  const channels = buffer.numberOfChannels;
  const frameCount = buffer.length;
  const bytesPerSample = 2;
  const dataSize = frameCount * channels * bytesPerSample;
  const output = new ArrayBuffer(44 + dataSize);
  const view = new DataView(output);
  const writeString = (offset, value) => {
    for (let i = 0; i < value.length; i += 1) view.setUint8(offset + i, value.charCodeAt(i));
  };

  writeString(0, "RIFF");
  view.setUint32(4, 36 + dataSize, true);
  writeString(8, "WAVE");
  writeString(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, channels, true);
  view.setUint32(24, buffer.sampleRate, true);
  view.setUint32(28, buffer.sampleRate * channels * bytesPerSample, true);
  view.setUint16(32, channels * bytesPerSample, true);
  view.setUint16(34, 16, true);
  writeString(36, "data");
  view.setUint32(40, dataSize, true);

  const channelData = Array.from({ length: channels }, (_, channel) => buffer.getChannelData(channel));
  let offset = 44;
  for (let frame = 0; frame < frameCount; frame += 1) {
    for (let channel = 0; channel < channels; channel += 1) {
      const sample = Math.max(-1, Math.min(1, channelData[channel][frame]));
      view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
      offset += bytesPerSample;
    }
  }
  return new Blob([output], { type: "audio/wav" });
}

export async function renderBlobWithEffects(blob, { rate = 1, pitch = 1, volume = 1, clarity = false } = {}) {
  if (rate === 1 && pitch === 1 && volume === 1 && !clarity) return blob;
  const context = createAudioContext();
  try {
    const decoded = await context.decodeAudioData(await blob.arrayBuffer());
    const safeRate = Math.max(0.5, Math.min(2, Number(rate) || 1));
    const pitchNumber = Number(pitch);
    const safePitch = Math.max(0.5, Math.min(2, Number.isFinite(pitchNumber) ? pitchNumber : 1));
    const safeVolume = Math.max(0, Math.min(1, Number(volume)));
    const pitchFactor = Math.pow(2, safePitch - 1);
    const duration = Math.max(1, Math.ceil((decoded.length / (safeRate * pitchFactor)) * decoded.sampleRate));
    const OfflineContext = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    if (!OfflineContext) throw new Error("Offline audio processing is not supported in this browser.");
    const offline = new OfflineContext(decoded.numberOfChannels, duration, decoded.sampleRate);
    const source = offline.createBufferSource();
    source.buffer = decoded;
    source.playbackRate.value = safeRate;
    source.detune.value = Math.round((safePitch - 1) * 1200);
    let output = source;
    if (clarity) {
      const lowCut = offline.createBiquadFilter();
      lowCut.type = "highpass";
      lowCut.frequency.value = 80;
      lowCut.Q.value = 0.707;
      output.connect(lowCut);

      const presence = offline.createBiquadFilter();
      presence.type = "peaking";
      presence.frequency.value = 3000;
      presence.Q.value = 0.8;
      presence.gain.value = 2;
      lowCut.connect(presence);

      const compressor = offline.createDynamicsCompressor();
      compressor.threshold.value = -20;
      compressor.knee.value = 20;
      compressor.ratio.value = 2.5;
      compressor.attack.value = 0.003;
      compressor.release.value = 0.18;
      presence.connect(compressor);
      output = compressor;
    }
    const gain = offline.createGain();
    gain.gain.value = safeVolume;
    output.connect(gain);
    gain.connect(offline.destination);
    source.start(0);
    const rendered = await offline.startRendering();
    return audioBufferToWavBlob(rendered);
  } finally {
    await context.close();
  }
}
