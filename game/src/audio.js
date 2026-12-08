// All sound is synthesised with WebAudio: no audio files, no network.
// A kick thump, a referee whistle, a goal cheer and a UI click.
export function createAudio() {
  let ctx = null;
  let muted = false;

  function ensure() {
    if (!ctx) {
      try {
        const AC = window.AudioContext || window.webkitAudioContext;
        ctx = new AC();
      } catch {
        ctx = null;
      }
    }
    if (ctx && ctx.state === 'suspended') void ctx.resume();
    return ctx;
  }

  function tone(freq, dur, type, gain, when = 0, slideTo = null) {
    const c = ensure();
    if (!c || muted) return;
    const t0 = c.currentTime + when;
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo !== null) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    g.gain.setValueAtTime(gain, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g).connect(c.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  function noise(dur, gain, when = 0, filterFreq = 1200) {
    const c = ensure();
    if (!c || muted) return;
    const t0 = c.currentTime + when;
    const len = Math.max(1, Math.floor(c.sampleRate * dur));
    const buf = c.createBuffer(1, len, c.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = c.createBufferSource();
    src.buffer = buf;
    const filter = c.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = filterFreq;
    const g = c.createGain();
    g.gain.setValueAtTime(gain, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(filter).connect(g).connect(c.destination);
    src.start(t0);
  }

  return {
    unlock() {
      ensure();
    },
    toggleMute() {
      muted = !muted;
      return muted;
    },
    kick(power = 1) {
      tone(150 + 60 * power, 0.12, 'sine', 0.5, 0, 55);
      noise(0.06, 0.25 * power, 0, 900);
    },
    pass() {
      tone(220, 0.07, 'triangle', 0.25, 0, 320);
    },
    whistle(long = false) {
      tone(2350, long ? 0.5 : 0.18, 'square', 0.12);
      tone(2350, long ? 0.5 : 0.18, 'square', 0.12, long ? 0.55 : 0.22);
      if (long) tone(2350, 0.7, 'square', 0.12, 1.1);
    },
    goalCheer() {
      noise(1.4, 0.5, 0, 1400);
      noise(1.1, 0.35, 0.15, 2400);
      [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.35, 'triangle', 0.22, 0.1 + i * 0.09));
    },
    click() {
      tone(660, 0.05, 'triangle', 0.18);
    },
  };
}
