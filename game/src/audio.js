// audio.js — tiny synthesized lantern-pluck sounds, no audio files.
// Every sound is a WebAudio oscillator with a soft decay, like a music box.

let ctx = null;
let muted = false;

export function setMuted(value) { muted = value; }
export function isMuted() { return muted; }

function ensureContext() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (AC) ctx = new AC();
  }
  if (ctx && ctx.state === "suspended") ctx.resume();
  return ctx;
}

function pluck(freq, delay = 0, gain = 0.12, type = "sine") {
  if (muted) return;
  const ac = ensureContext();
  if (!ac) return;
  const t = ac.currentTime + delay;
  const osc = ac.createOscillator();
  const amp = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  amp.gain.setValueAtTime(gain, t);
  amp.gain.exponentialRampToValueAtTime(0.0001, t + 0.55);
  osc.connect(amp).connect(ac.destination);
  osc.start(t);
  osc.stop(t + 0.6);
}

// Pentatonic lantern scale: chains literally climb the scale.
const SCALE = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5];

export const sounds = {
  deal: () => pluck(392, 0, 0.05, "triangle"),
  play: (chain = 1) => pluck(SCALE[Math.min(chain - 1, SCALE.length - 1)], 0, 0.14, "triangle"),
  counter: () => { pluck(1046.5, 0, 0.14); pluck(1318.5, 0.09, 0.14); },
  hurt: () => pluck(164.8, 0, 0.16, "sawtooth"),
  shield: () => pluck(329.6, 0, 0.09, "sine"),
  turn: () => pluck(440, 0, 0.06, "triangle"),
  victory: () => SCALE.forEach((f, i) => pluck(f, i * 0.13, 0.15, "triangle")),
  defeat: () => [392, 329.6, 261.6, 196].forEach((f, i) => pluck(f, i * 0.2, 0.13, "sine")),
};
