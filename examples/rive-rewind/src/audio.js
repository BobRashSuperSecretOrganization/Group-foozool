// A short, original synth preview. All notes are generated on the device.
export const beatSeconds = 60 / 120;

export function makePreview() {
  let context;
  let volume;
  let source;
  let startTime = 0;
  const buffers = new Map();
  let level = 0.5;
  const length = 12;

  function makeLoop(root) {
    if (buffers.has(root)) return buffers.get(root);
    const rate = 22050;
    const buffer = context.createBuffer(1, rate * length, rate);
    const out = buffer.getChannelData(0);
    const notes = [0, 7, 12, 14, 3, 10, 7, 15];
    for (let i = 0; i < out.length; i++) {
      const t = i / rate;
      const beat = t % beatSeconds;
      const tick = t % (beatSeconds / 2);
      const note = root * 4 * 2 ** (notes[Math.floor(t / (beatSeconds / 2)) % notes.length] / 12);
      const lead = Math.sin(2 * Math.PI * note * tick) * Math.exp(-13 * tick);
      const bass = Math.sin(2 * Math.PI * root * beat) * Math.exp(-5 * beat);
      const kick = Math.sin(2 * Math.PI * (48 * beat + 1.8 * (1 - Math.exp(-35 * beat)))) * Math.exp(-20 * beat);
      const edge = Math.min(1, t * 80, (length - t) * 80);
      out[i] = (0.25 * lead + 0.25 * bass + 0.35 * kick) * edge;
    }
    buffers.set(root, buffer);
    return buffer;
  }

  return {
    length,
    async play(root, offset) {
      context ??= new AudioContext();
      volume ??= context.createGain();
      volume.disconnect();
      volume.connect(context.destination);
      volume.gain.value = level;
      // Initiate resume in the click handler. Start only after resume succeeds.
      await context.resume();
      this.stop();
      source = context.createBufferSource();
      source.buffer = makeLoop(root);
      source.connect(volume);
      const when = context.currentTime;
      startTime = when - offset;
      source.start(when, offset);
    },
    stop() {
      if (source) { source.stop(); source.disconnect(); source = null; }
    },
    position() { return Math.min(length, context.currentTime - startTime); },
    setVolume(value) {
      level = Math.max(0, Math.min(1, value));
      if (volume) volume.gain.value = level;
    }
  };
}
