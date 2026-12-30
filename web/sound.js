// Synthesised sound: no audio files.
window.Sound = (() => {
  let A, out, noise, sawNode, on = true;
  function wake() { if (A) { A.resume?.(); return; } try { A = new (window.AudioContext || window.webkitAudioContext)(); } catch { return; } const c = A.createDynamicsCompressor(); c.threshold.value = -16; c.ratio.value = 8; out = A.createGain(); out.gain.value = on ? .5 : 0; out.connect(c); c.connect(A.destination); noise = A.createBuffer(1, A.sampleRate, A.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
  function hiss(len, freq, vol, type = 'lowpass', q = .8, at = 0, end = freq * .3) { const t = A.currentTime + at, s = A.createBufferSource(), f = A.createBiquadFilter(), g = A.createGain(); s.buffer = noise; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(freq, t); f.frequency.exponentialRampToValueAtTime(Math.max(30, end), t + len); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + len); s.connect(f).connect(g).connect(out); s.start(t, Math.random() * .5, len + .05); }
  function tone(len, from, to, vol, type = 'sine', at = 0) { const t = A.currentTime + at, o = A.createOscillator(), g = A.createGain(); o.type = type; o.frequency.setValueAtTime(from, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + len); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + len); o.connect(g).connect(out); o.start(t); o.stop(t + len + .05); }
  const shots = [() => { hiss(.11, 2600, .5); tone(.09, 170, 55, .5, 'square'); }, () => { hiss(.35, 1900, 1); tone(.25, 120, 34, 1); hiss(.06, 3000, .25, 'bandpass', 3, .38); hiss(.06, 2200, .25, 'bandpass', 3, .5); }, () => { hiss(.6, 3800, 1); tone(.4, 200, 30, 1, 'triangle'); }, () => { hiss(.13, 3400, .6); tone(.1, 260, 70, .5, 'square'); }];
  function play(e, k, near) {
    if (!A) return; const v = Math.max(.06, 1 / (1 + near * .12));
    switch (e.kind) {
      case 1: shots[k.gun](); break; case 2: hiss(.09, 1500, .32 * v); tone(.08, 130, 50, .3 * v, 'square'); break; case 3: hiss(.08, 700, .3); break;
      case 5: tone(.4, e.a >= 4 ? 90 : 170, 45, .4 * v, 'sawtooth'); hiss(.25, 500, .5 * v); break; case 6: hiss(1.3, 900, 1.3 * v, 'lowpass', .6, 0, 50); tone(.8, 90, 22, 1.2 * v); break;
      case 7: hiss(.05, 2400, .3, 'bandpass', 4); hiss(.07, 1500, .3, 'bandpass', 4, .16); break; case 8: hiss(.05, 3500, .5, 'bandpass', 5); tone(.12, 880, 1320, .25, 'triangle'); tone(.2, 1320, 1320, .22, 'triangle', .09); break; case 9: hiss(.06, 3000, .5, 'bandpass', 5); break;
      case 10: tone(.16, 130, 90, .5, 'square'); hiss(.12, 900, .5, 'bandpass', 3); break; case 11: hiss(.12, 420, .7); tone(.1, 90, 50, .5); break; case 12: hiss(.16, 420, .9); tone(.14, 80, 35, .9); break; case 13: case 28: hiss(.22, 700, .4); break;
      case 14: tone(1.8, 62, 41, .9, 'sawtooth'); tone(1.8, 93, 61, .5, 'sawtooth'); hiss(1.2, 300, .5); break; case 15: [196, 247, 294, 392].forEach((f, i) => tone(.9, f, f, .22, 'triangle', i * .13)); break;
      case 16: tone(2, 150, 28, .8, 'sawtooth'); break; case 18: hiss(.5, 800, .9); break; case 19: hiss(.14, 900, .4, 'bandpass', 1.5); break; case 20: hiss(.03, 3000, .3, 'bandpass', 6); break; case 21: hiss(.5, 700, .7 * v, 'bandpass', 1, 0, 1800); tone(.2, 100, 40, .7 * v); break;
      case 22: hiss(.2, 1200, .3, 'bandpass', 1.5); break; case 23: tone(.1, 520, 520, .25, 'triangle'); tone(.2, 780, 780, .25, 'triangle', .1); break; case 24: tone(.07, 1700, 700, .4, 'square'); hiss(.15, 1400, .5); break; case 25: hiss(.7, 260, .7 * v); break; case 26: hiss(.07, 2200, .4, 'bandpass', 4); break; case 27: tone(.04, 1500, 1100, .2 * v, 'triangle'); break;
    }
  }
  function saw(level) { // 0 off, 1 revving, 2 cutting
    if (!A) return; if (!level) { if (sawNode) { sawNode.g.gain.setTargetAtTime(0, A.currentTime, .05); const n = sawNode; sawNode = null; setTimeout(() => n.o.forEach(o => o.stop()), 300); } return; }
    if (!sawNode) { const g = A.createGain(), f = A.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 1500; g.gain.value = 0; const o = [1, 1.51].map(k => { const x = A.createOscillator(); x.type = 'sawtooth'; x.frequency.value = 70 * k; x.connect(f); x.start(); return x; }); f.connect(g).connect(out); sawNode = { g, o, f }; }
    const t = A.currentTime, w = level === 2 ? 74 + Math.random() * 26 : 118; sawNode.g.gain.setTargetAtTime(level === 2 ? .34 : .2, t, .04); sawNode.o.forEach((o, i) => o.frequency.setTargetAtTime(w * (i ? 1.51 : 1), t, .03));
  }
  return { wake, play, saw, get on() { return on; }, toggle() { on = !on; if (out) out.gain.value = on ? .5 : 0; return on; } };
})();
