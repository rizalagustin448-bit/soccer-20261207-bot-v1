// audio.js — every sound is synthesized with WebAudio: no audio files, no network.
// One clear job: whistle, kick, cheer, horn and UI clicks, with a mute switch.

export function makeAudio() {
  return {
    ctx: null,
    muted: false,
    cheerNodes: null,
  };
}

function ensure(audio) {
  if (!audio.ctx) {
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      audio.ctx = new AC();
    } catch {
      audio.ctx = null;
    }
  }
  if (audio.ctx && audio.ctx.state === 'suspended') audio.ctx.resume();
  return audio.ctx;
}

export function toggleMute(audio) {
  audio.muted = !audio.muted;
  if (audio.muted) stopCheer(audio);
  return audio.muted;
}

// A short filtered-noise thump: a boot striking the ball.
export function playKick(audio, power = 0.5) {
  if (audio.muted) return;
  const ctx = ensure(audio);
  if (!ctx) return;
  const t = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(150, t);
  osc.frequency.exponentialRampToValueAtTime(55, t + 0.09);
  gain.gain.setValueAtTime(0.25 + power * 0.45, t);
  gain.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
  osc.connect(gain).connect(ctx.destination);
  osc.start(t);
  osc.stop(t + 0.14);
}

// The referee's whistle: two tones, the second longer, like a real pea whistle.
export function playWhistle(audio, long = false) {
  if (audio.muted) return;
  const ctx = ensure(audio);
  if (!ctx) return;
  const blow = (start, dur) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    osc.type = 'square';
    osc.frequency.value = 2350;
    lfo.type = 'sine';
    lfo.frequency.value = 32;
    lfoGain.gain.value = 90;
    lfo.connect(lfoGain).connect(osc.frequency);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(0.11, start + 0.02);
    gain.gain.setValueAtTime(0.11, start + dur - 0.03);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    osc.connect(gain).connect(ctx.destination);
    osc.start(start);
    osc.stop(start + dur + 0.02);
    lfo.start(start);
    lfo.stop(start + dur + 0.02);
  };
  const t = ctx.currentTime;
  blow(t, 0.22);
  blow(t + 0.28, long ? 0.85 : 0.22);
  if (long) blow(t + 1.2, 0.85);
}

// The crowd: looping filtered noise that swells, then fades after a goal.
export function playCheer(audio, seconds = 2.5) {
  if (audio.muted) return;
  const ctx = ensure(audio);
  if (!ctx) return;
  stopCheer(audio);
  const dur = seconds;
  const bufferSize = ctx.sampleRate * dur;
  const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < bufferSize; i++) data[i] = Math.random() * 2 - 1;
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = 900;
  filter.Q.value = 0.6;
  const gain = ctx.createGain();
  const t = ctx.currentTime;
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(0.30, t + 0.15);
  gain.gain.setValueAtTime(0.30, t + dur - 0.7);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(filter).connect(gain).connect(ctx.destination);
  src.start(t);
  src.stop(t + dur);
  audio.cheerNodes = { src, gain };
}

export function stopCheer(audio) {
  if (audio.cheerNodes) {
    try { audio.cheerNodes.src.stop(); } catch { /* already stopped */ }
    audio.cheerNodes = null;
  }
}

// A goal horn: a low brass-like blast made of stacked sawtooth waves.
export function playHorn(audio) {
  if (audio.muted) return;
  const ctx = ensure(audio);
  if (!ctx) return;
  const t = ctx.currentTime;
  for (const freq of [196, 246.9, 293.7]) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.07, t + 0.05);
    gain.gain.setValueAtTime(0.07, t + 0.55);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.8);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.85);
  }
}

// A soft UI click for menu buttons.
export function playClick(audio) {
  if (audio.muted) return;
  const ctx = ensure(audio);
  if (!ctx) return;
  const t = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'triangle';
  osc.frequency.value = 660;
  gain.gain.setValueAtTime(0.12, t);
  gain.gain.exponentialRampToValueAtTime(0.001, t + 0.07);
  osc.connect(gain).connect(ctx.destination);
  osc.start(t);
  osc.stop(t + 0.08);
}

// A dull thud when the ball smacks the post or the crossbar.
export function playPost(audio) {
  if (audio.muted) return;
  const ctx = ensure(audio);
  if (!ctx) return;
  const t = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'square';
  osc.frequency.setValueAtTime(320, t);
  osc.frequency.exponentialRampToValueAtTime(140, t + 0.1);
  gain.gain.setValueAtTime(0.14, t);
  gain.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
  osc.connect(gain).connect(ctx.destination);
  osc.start(t);
  osc.stop(t + 0.14);
}

// A rising "charge" tick while a shot is being powered up.
export function playChargeTick(audio, level) {
  if (audio.muted) return;
  const ctx = ensure(audio);
  if (!ctx) return;
  const t = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.value = 300 + level * 500;
  gain.gain.setValueAtTime(0.05, t);
  gain.gain.exponentialRampToValueAtTime(0.001, t + 0.05);
  osc.connect(gain).connect(ctx.destination);
  osc.start(t);
  osc.stop(t + 0.06);
}
