// Synthesized sound only: every effect is built from WebAudio oscillators and
// filtered noise, so the game ships no audio files and makes no network
// request. The context is created on the first user gesture; until then every
// call is a no-op, which keeps the screenshot path silent.

export function createSound() {
  let context = null;
  let muted = false;
  let alarmTimer = 0;

  function ensure() {
    if (context !== null) return context;
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return null;
      context = new AudioContext();
    } catch {
      context = null;
    }
    return context;
  }

  function tone(freq, dur, type, gain, when, slideTo) {
    const ctx = ensure();
    if (ctx === null || muted) return;
    const osc = ctx.createOscillator();
    const amp = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, ctx.currentTime + when);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, ctx.currentTime + when + dur);
    amp.gain.setValueAtTime(0.0001, ctx.currentTime + when);
    amp.gain.exponentialRampToValueAtTime(gain, ctx.currentTime + when + 0.01);
    amp.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + when + dur);
    osc.connect(amp);
    amp.connect(ctx.destination);
    osc.start(ctx.currentTime + when);
    osc.stop(ctx.currentTime + when + dur + 0.05);
  }

  function noise(dur, gain, when, lowpass) {
    const ctx = ensure();
    if (ctx === null || muted) return;
    const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = lowpass;
    const amp = ctx.createGain();
    amp.gain.value = gain;
    source.connect(filter);
    filter.connect(amp);
    amp.connect(ctx.destination);
    source.start(ctx.currentTime + when);
  }

  return {
    /** Call from the first gesture so later sounds are allowed. */
    unlock() {
      const ctx = ensure();
      if (ctx !== null && ctx.state === 'suspended') ctx.resume().catch(() => {});
    },
    toggleMute() {
      muted = !muted;
      return muted;
    },
    isMuted() {
      return muted;
    },
    /** The turkey's gobble: a fast run of falling square blips. */
    gobble() {
      for (let i = 0; i < 6; i += 1) tone(320 - i * 28, 0.07, 'square', 0.12, i * 0.07, 180 - i * 14);
    },
    jump() {
      noise(0.18, 0.12, 0, 900);
      tone(280, 0.16, 'sine', 0.1, 0, 520);
    },
    land() {
      noise(0.08, 0.1, 0, 500);
    },
    pickup() {
      tone(880, 0.09, 'sine', 0.14, 0);
      tone(1318, 0.14, 'sine', 0.12, 0.08);
    },
    feather() {
      tone(660, 0.1, 'triangle', 0.14, 0);
      tone(990, 0.1, 'triangle', 0.14, 0.09);
      tone(1320, 0.18, 'triangle', 0.14, 0.18);
    },
    hit() {
      noise(0.25, 0.25, 0, 400);
      tone(140, 0.3, 'sawtooth', 0.2, 0, 60);
    },
    stumble() {
      noise(0.15, 0.18, 0, 600);
      tone(220, 0.2, 'square', 0.1, 0, 110);
    },
    /** Short two-note alarm while the farmer has the turkey spotted. */
    spotted() {
      const now = performance.now();
      if (now - alarmTimer < 900) return;
      alarmTimer = now;
      tone(740, 0.12, 'square', 0.09, 0);
      tone(554, 0.14, 'square', 0.09, 0.14);
    },
    hide() {
      noise(0.3, 0.07, 0, 1200);
    },
    stageUp() {
      tone(523, 0.12, 'triangle', 0.14, 0);
      tone(659, 0.12, 'triangle', 0.14, 0.11);
      tone(784, 0.2, 'triangle', 0.14, 0.22);
    },
    caught() {
      tone(392, 0.25, 'sawtooth', 0.14, 0, 370);
      tone(311, 0.25, 'sawtooth', 0.14, 0.24, 294);
      tone(233, 0.55, 'sawtooth', 0.16, 0.48, 110);
    },
    escaped() {
      const notes = [523, 659, 784, 1046, 784, 1046];
      for (let i = 0; i < notes.length; i += 1) tone(notes[i], 0.22, 'triangle', 0.15, i * 0.14);
    },
    click() {
      tone(660, 0.06, 'sine', 0.1, 0);
    },
  };
}
