// Synthesised sound effects, no audio files: every effect is an oscillator or
// a burst of filtered noise through the Web Audio API (the Tone.js pattern —
// synths, envelopes and a noise source — hand-rolled so nothing is vendored).
// Browsers play no audio until the user clicks or presses a key, so the
// context is created on the first gesture (unlock) and stays silent before
// that; the game is fully playable muted, sound is a bonus only.
export function createAudio() {
  let context = null;
  let master = null;
  let muted = false;

  function unlock() {
    if (context !== null) {
      if (context.state === 'suspended') context.resume();
      return;
    }
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return;
      context = new AudioContext();
      master = context.createGain();
      master.gain.value = 0.22;
      master.connect(context.destination);
    } catch {
      context = null;
    }
  }

  function tone(freqFrom, freqTo, seconds, type, volume) {
    if (context === null || muted) return;
    const now = context.currentTime;
    const osc = context.createOscillator();
    const gain = context.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqFrom, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(1, freqTo), now + seconds);
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + seconds);
    osc.connect(gain);
    gain.connect(master);
    osc.start(now);
    osc.stop(now + seconds + 0.02);
  }

  function noise(seconds, volume, cutoff) {
    if (context === null || muted) return;
    const now = context.currentTime;
    const length = Math.max(1, Math.floor(context.sampleRate * seconds));
    const buffer = context.createBuffer(1, length, context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
    const source = context.createBufferSource();
    source.buffer = buffer;
    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = cutoff;
    const gain = context.createGain();
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + seconds);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    source.start(now);
  }

  return {
    unlock,
    toggleMute() {
      muted = !muted;
      return muted;
    },
    get muted() {
      return muted;
    },
    laser() {
      tone(920, 240, 0.09, 'square', 0.16);
    },
    explosion(big) {
      noise(big ? 0.5 : 0.28, big ? 0.5 : 0.3, big ? 900 : 1400);
      tone(big ? 160 : 220, 40, big ? 0.5 : 0.3, 'sawtooth', 0.22);
    },
    pickup(combo) {
      const base = 520 + Math.min(combo, 8) * 60;
      tone(base, base * 1.5, 0.12, 'sine', 0.3);
      tone(base * 1.5, base * 2, 0.1, 'sine', 0.18);
    },
    danger() {
      tone(300, 900, 0.16, 'triangle', 0.3);
    },
    powerup() {
      tone(440, 440, 0.09, 'sine', 0.25);
      tone(660, 660, 0.09, 'sine', 0.25);
      tone(880, 880, 0.14, 'sine', 0.25);
    },
    hit() {
      noise(0.2, 0.4, 700);
      tone(180, 60, 0.25, 'sawtooth', 0.3);
    },
    bomb() {
      noise(0.7, 0.5, 500);
      tone(120, 30, 0.7, 'sine', 0.4);
    },
    waveHorn() {
      tone(196, 196, 0.18, 'triangle', 0.25);
      tone(294, 294, 0.22, 'triangle', 0.25);
    },
    gameOver() {
      tone(392, 392, 0.22, 'triangle', 0.25);
      tone(311, 311, 0.22, 'triangle', 0.25);
      tone(233, 180, 0.5, 'triangle', 0.28);
    },
  };
}
