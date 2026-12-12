// WebAudio-only sound: no audio files, unlocked on the first user gesture.

let ctx = null;

export function unlockAudio() {
  if (ctx) {
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    return;
  }
  try {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
  } catch {
    ctx = null;
  }
}

function tone(freq, seconds, { type = 'sine', gain = 0.08, delay = 0, slideTo = null } = {}) {
  if (!ctx) return;
  const t0 = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const amp = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + seconds);
  amp.gain.setValueAtTime(gain, t0);
  amp.gain.exponentialRampToValueAtTime(0.0001, t0 + seconds);
  osc.connect(amp).connect(ctx.destination);
  osc.start(t0);
  osc.stop(t0 + seconds + 0.02);
}

export const sfx = {
  step() { tone(180 + Math.random() * 40, 0.05, { type: 'triangle', gain: 0.015 }); },
  stamp() { tone(880, 0.12, { gain: 0.05 }); tone(1318, 0.18, { gain: 0.04, delay: 0.07 }); },
  deliver() { [523, 659, 784].forEach((f, i) => tone(f, 0.22, { gain: 0.06, delay: i * 0.09 })); },
  bell() { tone(392, 0.9, { gain: 0.07 }); tone(587, 0.7, { gain: 0.03, delay: 0.02 }); },
  hurt() { tone(220, 0.3, { type: 'sawtooth', gain: 0.05, slideTo: 110 }); },
  blocked() { tone(140, 0.09, { type: 'square', gain: 0.02 }); },
  win() { [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.35, { gain: 0.06, delay: i * 0.13 })); },
  lose() { [392, 330, 262].forEach((f, i) => tone(f, 0.4, { type: 'triangle', gain: 0.06, delay: i * 0.16 })); },
};
