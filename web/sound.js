// Emberhold audio: recorded samples (web/snd, see CREDITS-sound.md) through one mix with reverb, distance, ducking and a limiter.
// The score is sequenced live from single drum, string and brass hits, so it never repeats exactly.
window.Sound = (() => {
  // name: [takes, gain that brings the file to its place in the mix, is a loop]
  const BANK = { rifle: [4, 0.7], hail: [4, 0.813], pistol: [3, 0.776], shotgun: [3, 1.38], sniper: [3, 1.758], rocket: [2, 1.135], pump: [2, 0.331], bolt: [2, 0.26], frifle: [3, 0.861], fshot: [2, 0.724], fmini: [3, 0.75], frocket: [1, 0.944], boom: [3, 1.549], dirt: [2, 0.575], land: [1, 1.096], chip: [4, 0.339], flesh: [4, 0.871], head: [2, 0.933], gore: [3, 0.881], hurt: [3, 1.059], armor: [1, 1.303], cover: [2, 0.822], roll: [2, 0.335], melee: [2, 0.668], throw: [2, 0.302], bounce: [3, 0.363], snag: [2, 0.295], rl_mag: [2, 0.427], rl_heavy: [1, 0.245], rl_shell: [3, 0.676], rl_rocket: [1, 0.302], rl_done: [2, 0.49], rl_perfect: [1, 0.646], rl_good: [1, 0.661], rl_jam: [1, 0.822], empty: [2, 0.556], swap: [2, 0.398], swap_h: [1, 0.531], p_ammo: [1, 0.603], p_frag: [1, 0.417], p_armor: [1, 0.861], p_gun: [1, 0.624], snarl1: [2, 0.407], snarl2: [2, 0.372], snarl3: [2, 0.347], snarl4: [2, 0.525], snarl5: [2, 1.161], die1: [2, 0.335], die2: [2, 0.372], die3: [2, 0.398], die4: [1, 0.785], die5: [1, 1.259], burrow: [2, 1.109], step: [4, 0.327], run: [4, 0.347], stomp: [3, 0.603], claw: [3, 0.221], sawrev: [1, 0.335, 1], sawcut: [1, 0.631, 1], sawstart: [1, 0.513], sawkill: [1, 0.955], flight: [1, 0.432, 1], spin: [1, 0.145, 1], wind: [1, 0.074, 1], fire: [1, 0.041, 1], horn: [1, 1.479], hornboss: [1, 1.567], clear: [1, 0.596], tick: [1, 0.813], ticklast: [1, 1.023], dead: [1, 1.059], heart: [1, 0.531], m_lo: [2, 0.473], m_mid: [3, 0.427], m_rim: [2, 0.263], m_metal: [2, 0.351], m_timp: [2, 0.272], m_spic: [2, 0.24], m_brass: [1, 0.309], m_calm: [1, 0.157, 1], m_dark: [1, 0.188, 1] };
  // Loaded first to last: what a new player hears first comes first.
  const ORDER = 'rifle chip flesh frifle rl_mag rl_done rl_good rl_perfect rl_jam empty step run die1 die2 snarl1 snarl2 head gore hurt tick ticklast horn boom cover roll melee pistol shotgun pump sniper bolt burrow m_lo m_mid m_rim m_spic m_calm m_dark sawrev sawcut sawstart sawkill'.split(' ');
  const BASE = 'snd/', LEVEL = .68, MUSIC = .8, MAX = 40, CAP = { rifle: 5, hail: 6, frifle: 6, fmini: 5, chip: 5, flesh: 5, step: 3, run: 3, stomp: 4, claw: 4, boom: 4, dirt: 3, snarl1: 3, snarl2: 3, snarl3: 3, die1: 4, die2: 4, die3: 3, burrow: 3, bounce: 2 };
  const GAP = { chip: .03, flesh: .035, frifle: .025, fmini: .03, fshot: .03, stomp: .06, claw: .05, step: .12, run: .12, boom: .04, dirt: .1, burrow: .12, snarl1: .15, snarl2: .15, head: .05, gore: .05 };
  let A, on = true, silent = false, asked = 0, bus, bufs = {}, voices = [], last = {}, take = {}, loops = {}, noise, ears = { x: 0, z: 0, yaw: 0, hp: 100, phase: 0, wave: 1, mode: 0 }, heard = false, sawMode = 0, beatAt = 0, lowNow = -1;
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v, rnd = (a, b) => a + Math.random() * (b - a), now = () => A.currentTime;
  // A context that is not running would pile everything up and fire it at once when it wakes.
  const live = () => A && (A.state === 'running' || 'length' in A || performance.now() - asked < 600);
  const safe = f => (...a) => { try { return f(...a); } catch { } };
  const gain = (v, to) => { const g = A.createGain(); g.gain.value = v; if (to) g.connect(to); return g; };
  const glide = (p, v, tau, at = now()) => p.setTargetAtTime(v, at, tau);

  // ---- mix ----
  function room() { // a stone courtyard: a few hard slaps off the walls, then a short grey tail
    const n = Math.floor(A.sampleRate * 1.7), b = A.createBuffer(2, n, A.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = b.getChannelData(c); let lp = 0; for (let i = 0; i < n; i++) { const t = i / A.sampleRate, k = .12 + .62 * Math.min(1, t / 1.1); lp = lp * k + (Math.random() * 2 - 1) * (1 - k); d[i] = t < .018 ? 0 : lp * Math.exp(-t * 4.6) * .5; }
      for (const [t, g] of c ? [[.023, .5], [.041, -.42], [.067, .33], [.098, -.24], [.151, .2]] : [[.019, .52], [.047, -.4], [.061, .3], [.109, -.26], [.139, .18]]) { const o = Math.floor(t * A.sampleRate); for (let i = 0; i < 40; i++) d[o + i] += g * Math.exp(-i / 9) * (i % 2 ? -.4 : 1); }
      const f = Math.floor(n * .1); for (let i = 0; i < f; i++) d[n - 1 - i] *= i / f;
    }
    return b;
  }
  function build() {
    const out = A.createWaveShaper(), curve = new Float32Array(4097); // last resort: rounds off anything the limiter lets through, never above 0.93
    for (let i = 0; i < 4097; i++) { const x = (i / 2048 - 1) * 2, a = Math.abs(x), k = .7, y = a < k ? a : k + (.93 - k) * Math.tanh((a - k) / (.93 - k)); curve[i] = Math.sign(x) * y; } out.curve = curve; out.connect(A.destination);
    const comp = (thr, ratio, knee, att, rel) => { const c = A.createDynamicsCompressor(); c.threshold.value = thr; c.ratio.value = ratio; c.knee.value = knee; c.attack.value = att; c.release.value = rel; return c; };
    // Web Audio compressors add make-up gain by themselves; `trim` takes it off again.
    const makeup = (thr, ratio) => Math.pow(10, -thr * (1 - 1 / ratio) * .6 / 20);
    const lim = comp(-7, 20, 2, .001, .09), post = gain(.5 * 1.75 / makeup(-7, 20), out); lim.connect(post);
    const pre = gain(1 / makeup(-16, 2.5), lim), glue = comp(-16, 2.5, 10, .006, .16); glue.connect(pre);
    bus = { master: gain(on ? LEVEL : 0, glue) };
    bus.muffle = A.createBiquadFilter(); bus.muffle.type = 'lowpass'; bus.muffle.frequency.value = 20000; bus.muffle.Q.value = .3; bus.muffle.connect(bus.master);
    bus.world = gain(1, bus.muffle); bus.big = gain(1, bus.world); bus.sfx = gain(1, bus.world); // `sfx` ducks under `big`
    bus.ui = gain(1, bus.master); bus.duck = gain(1, bus.master); bus.music = gain(MUSIC, bus.duck);
    bus.verb = A.createConvolver(); bus.verb.normalize = true; bus.verb.buffer = room(); const wet = A.createBiquadFilter(); wet.type = 'highpass'; wet.frequency.value = 170; bus.wet = gain(1.5, bus.world); bus.verb.connect(wet); wet.connect(bus.wet);
    noise = A.createBuffer(1, A.sampleRate, A.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }

  // ---- loading ----
  function decode(data) { return new Promise((ok, no) => { const p = A.decodeAudioData(data, ok, no); p?.then?.(ok, no); }); }
  function start(b) { const d = b.getChannelData(0), n = Math.min(d.length, b.sampleRate * .12); for (let i = 0; i < n; i++) if (Math.abs(d[i]) > .004) return Math.max(0, i / b.sampleRate - .001); return 0; } // MP3 padding would make every shot late
  function seamless(b) { // some browsers leave padding on MP3s, so loops are cut and cross-faded here
    const r = b.sampleRate, s = b.getChannelData(0), e = Math.floor(.06 * r), n = s.length - 2 * e, f = Math.floor(Math.min(.35 * r, n / 4)), o = A.createBuffer(1, n - f, r), d = o.getChannelData(0);
    for (let i = 0; i < n - f; i++) d[i] = s[e + i]; for (let i = 0; i < f; i++) { const k = i / f; d[i] = s[e + i] * Math.sqrt(k) + s[e + n - f + i] * Math.sqrt(1 - k); } return o;
  }
  async function load() {
    const list = []; for (const n of [...ORDER, ...Object.keys(BANK)]) if (BANK[n] && !list.includes(n)) list.push(n);
    const jobs = []; for (const n of list) for (let i = 0; i < BANK[n][0]; i++) jobs.push([n, i]);
    const work = async () => { while (jobs.length) { const [n, i] = jobs.shift(); try { const r = await fetch(`${BASE}${n}${BANK[n][0] > 1 ? i + 1 : ''}.mp3`); if (!r.ok) continue; const b = await decode(await r.arrayBuffer()); (bufs[n] ||= []).push(BANK[n][2] ? { b: seamless(b), at: 0 } : { b, at: start(b) }); } catch { } } };
    await Promise.all([1, 2, 3, 4, 5, 6].map(work));
  }
  const revive = () => { if (A && asked && A.state !== 'running' && A.state !== 'closed' && !document.hidden) try { A.resume()?.catch?.(() => { }); } catch { } };
  const wake = safe(() => {
    asked = performance.now(); if (A) { revive(); return; }
    A = new (window.AudioContext || window.webkitAudioContext)(); try { build(); } catch (e) { A = null; throw e; }
    revive(); Sound.ready = load().catch(() => { });
    // Calls, alarms and tab switches interrupt the context on phones; the next touch or return brings it back.
    for (const t of ['pointerdown', 'touchend', 'keydown']) addEventListener(t, revive, { passive: true, capture: true });
    document.addEventListener('visibilitychange', () => { try { document.hidden ? A.suspend?.()?.catch?.(() => { }) : revive(); } catch { } });
  });

  // ---- voices ----
  // Where a sound sits: null = in the player's hands.
  function place(e, near) {
    const dx = e.x - ears.x, dz = e.z - ears.z, d = Number.isFinite(near) ? near : Math.hypot(dx, dz), h = Math.hypot(dx, dz) || 1, s = Math.sin(ears.yaw), c = Math.cos(ears.yaw);
    if (!heard || !Number.isFinite(dx + dz)) return { d: d || 0, pan: 0, front: 1 }; const wide = Math.min(1, h / 4); return { d, pan: (dx * c - dz * s) / h * wide * .85, front: -(dx * s + dz * c) / h };
  }
  function end(v, t = .02) { if (v.done) return; v.done = true; try { v.g.gain.cancelScheduledValues(0); v.g.gain.setTargetAtTime(0, now(), t / 3); v.s.stop(now() + t * 2); } catch { } }
  function hit(name, o = {}) { // o: v gain, r rate, jit, at delay, pos, bus, wet, pri, reach, tag, max length
    if (!live() || silent && o.bus !== bus.ui) return; const t = now() + (o.at || 0), meta = BANK[name]; if (!meta) return;
    if (GAP[name] && t - (last[name] ?? -9) < GAP[name] && t >= (last[name] ?? 0)) return; last[name] = t;
    const p = o.pos, reach = o.reach || 11, far = p ? 1 / (1 + Math.pow(p.d / reach, 1.5)) : 1; let v = (o.v ?? 1) * far; if (v < .012) return;
    const pri = (o.pri ?? 5) * Math.sqrt(v), list = bufs[name]; voices = voices.filter(x => !x.done && x.end > now());
    const same = voices.filter(x => x.n === name); if (same.length >= (CAP[name] || 6)) end(same.reduce((a, b) => b.t < a.t ? b : a));
    if (voices.length >= MAX) { const w = voices.reduce((a, b) => b.pri < a.pri ? b : a); if (w.pri > pri) return; end(w); }
    const jit = o.jit ?? .04, rate = (o.r || 1) * (1 + rnd(-jit, jit)); v *= Math.pow(10, rnd(-1.1, 1.1) * Math.min(1, jit * 25) / 20);
    const s = A.createBufferSource(); let at = 0, len, cut = p ? clamp(19000 * Math.exp(-p.d / 26) * (p.front < 0 ? 1 + .45 * p.front : 1), 700, 20000) : 20000;
    if (list?.length) { let i = Math.floor(Math.random() * list.length); if (list.length > 1 && i === take[name]) i = (i + 1) % list.length; take[name] = i; s.buffer = list[i].b; at = list[i].at; len = (s.buffer.duration - at) / rate; v *= meta[1]; }
    else { const f = spare(name); if (!f) return; s.buffer = noise; at = Math.random() * .3; len = f[0]; v *= f[2]; cut = Math.min(cut, f[1]); }
    if (o.max) len = Math.min(len, o.max);
    const g = A.createGain(); if (list?.length && !o.max) g.gain.value = v; else { g.gain.setValueAtTime(v, t); g.gain.setTargetAtTime(0, t + (o.max ? len * .7 : .004), o.max ? len * .08 : len / 5); }
    s.playbackRate.value = rate; let tail = s; if (cut < 16000) { const f = A.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = .4; f.frequency.value = cut; tail.connect(f); tail = f; } tail.connect(g); let outN = g;
    if (p && Math.abs(p.pan) > .02 && A.createStereoPanner) { const q = A.createStereoPanner(); q.pan.value = clamp(p.pan, -1, 1); g.connect(q); outN = q; }
    outN.connect(o.bus || bus.sfx); const w = (o.wet ?? .18) * (p ? .7 + Math.min(1.4, p.d / 16) : 1); let snd; if (w > .01 && o.bus !== bus.ui) { snd = gain(w, bus.verb); outN.connect(snd); }
    const voice = { n: name, s, g, t, pri, end: t + len, tag: o.tag }; s.onended = () => { voice.done = true; try { outN.disconnect(); snd?.disconnect(); } catch { } }; s.start(t, at, len * rate + .02); voices.push(voice); return voice;
  }
  // Until its file is in, a sound that matters is a shaped burst of noise: [length, brightness, level]. The rest stay silent.
  const spare = n => ({ rifle: [.16, 5000, .5], hail: [.14, 4000, .5], pistol: [.16, 6000, .45], shotgun: [.5, 2600, 1], sniper: [.7, 4200, 1], rocket: [.8, 1500, .9], frifle: [.15, 2400, .3], fshot: [.4, 1600, .5], fmini: [.14, 2000, .35], frocket: [.7, 900, .5], boom: [1.6, 700, 1.4], chip: [.06, 5000, .12], flesh: [.07, 1500, .2], head: [.1, 3500, .4], hurt: [.15, 700, .5], cover: [.16, 600, .4], horn: [2.4, 260, 1.2], hornboss: [3, 200, 1.4], tick: [.09, 500, .4], ticklast: [.3, 400, .6], rl_done: [.05, 5000, .15], rl_perfect: [.12, 7000, .3], rl_jam: [.2, 900, .4], empty: [.02, 6000, .15] })[n];
  const drop = tag => voices.forEach(v => v.tag === tag && end(v, .05));
  function duck(depth, hold, back) { const t = now(); for (const [p, k] of [[bus.sfx.gain, depth], [bus.duck.gain, depth * .8]]) { p.cancelScheduledValues(t); p.setTargetAtTime(k, t, .012); p.setTargetAtTime(1, t + hold, back); } }

  // ---- loops ----
  function loop(name, level, o = {}) { // level 0 leaves it running silent, then it is let go
    let l = loops[name]; if (!l) { if (!level || !bufs[name] || !live()) return; const s = A.createBufferSource(), g = gain(0), p = A.createStereoPanner?.(); s.buffer = bufs[name][0].b; s.loop = true; s.connect(g); (p ? (g.connect(p), p) : g).connect(o.bus || bus.sfx); if (o.wet) { const w = gain(o.wet, bus.verb); g.connect(w); } s.start(now(), Math.random() * s.buffer.duration * .5); l = loops[name] = { s, g, p, level: -1, idle: 0 }; }
    const v = level * BANK[name][1]; if (Math.abs(v - l.level) > .002) { l.level = v; l.g.gain.cancelScheduledValues(now()); glide(l.g.gain, v, o.tau || .06); }
    if (o.rate) glide(l.s.playbackRate, o.rate, o.bend || .06); if (l.p && o.pan !== undefined) glide(l.p.pan, clamp(o.pan, -1, 1), .05);
    if (v) l.idle = 0; else if (!l.idle) l.idle = now(); else if (now() - l.idle > (o.tau || .06) * 8 + .2) { try { l.s.stop(); } catch { } l.g.disconnect(); delete loops[name]; }
  }
  const saw = safe(level => { // 0 off, 1 revving, 2 cutting
    if (!live()) return; if (silent) level = 0; sawMode = level; const wob = Math.sin(now() * 9) * .05;
    loop('sawrev', level === 1 ? 1 : level === 2 ? .22 : 0, { wet: .1, tau: level ? .05 : .09, rate: level === 1 ? 1.06 + wob * .5 : level ? .86 + wob : .6 }); loop('sawcut', level === 2 ? 1 : 0, { wet: .1, tau: .04, rate: 1 + wob + Math.random() * .04 });
  });

  // ---- score: E minor-ish with a flat second, 16 steps to a bar ----
  const song = { mood: '', next: 0, step: 0, bar: 0, seed: 1, hold: 0, omen: 0 };
  const PAT = [ // lo, mid, rim, string steps
    ['x.....x...x.....', '......x.......xx', '..x.x.x...x.x.x.'], ['x..x..x.....x...', '....x.....x..xx.', 'x.x.x.x.x.x.x.x.'],
    ['x.....x.x.....x.', '...x......x...x.', '..x...x...x...x.'], ['x...x...x...x...', '..x...x...x..xxx', 'x..x..x.x..x..x.']];
  const RIFF = [[0, 0, 3, 0, 0, 1, 0, 0], [0, 0, 0, 3, 0, 0, 5, 1], [0, 0, 1, 0, 0, 3, 1, 0]];
  function note(name, v, t, r = 1, wet = .12) { hit(name, { v, r, jit: .012, at: Math.max(0, t - now()), bus: bus.music, wet, pri: 3 }); }
  function score() {
    const t = now(), boss = ears.wave % 5 === 0, dead = ears.mode === 6, mood = dead ? 'dead' : ears.phase ? boss ? 'boss' : 'wave' : 'calm';
    if (mood !== song.mood) { if (mood === 'wave' || mood === 'boss') { song.hold = t + (song.mood ? boss ? 4.4 : 3.2 : .5); song.next = song.hold; song.step = song.bar = 0; } song.mood = mood; song.omen = t + rnd(5, 9); }
    const war = mood === 'wave' || mood === 'boss', up = war && t > song.hold - 1.5;
    loop('m_calm', mood === 'calm' ? 1 : 0, { bus: bus.music, tau: 1.6 }); loop('m_dark', up ? boss ? 1.25 : 1 : 0, { bus: bus.music, tau: 1.2, rate: boss ? .944 : 1 });
    loop('wind', war ? .7 : 1, { bus: bus.world, tau: 1.5 }); loop('fire', 1, { bus: bus.world, tau: 1.5 });
    if (mood === 'calm' && t > song.omen) { song.omen = t + rnd(7, 15); const k = Math.random(); if (k < .45) note('m_timp', .4, t + .05, rnd(.72, .8), .8); else if (k < .75) note('m_metal', .35, t + .05, rnd(.45, .6), 1); else { note('m_spic', .4, t + .05, 1, .7); note('m_spic', .32, t + .5, 1.0595, .7); } }
    if (!war || t < song.hold - .3) return; const step = 60 / (boss ? 104 : 96) / 4, key = boss ? .944 : 1; if (song.next < t - .3) song.next = t + .05; // lost time (hidden tab, slow frame): carry on from here
    for (let n = 0; song.next < t + .28 && n < 16; n++) {
      const i = song.step, bar = song.bar, part = Math.floor(bar / 4) % 4, p = PAT[(Math.floor(bar / 2) + song.seed) % 4], at = song.next + rnd(0, .006), full = boss || part !== 3, fill = bar % 8 === 7 && i >= 8;
      if (p[0][i] === 'x') note('m_lo', i ? .8 : 1, at, key); if (p[1][i] === 'x' && (part > 0 || boss) && full || fill) note('m_mid', fill ? .55 + i * .03 : .8, at, key * (fill ? 1.2 - i * .02 : 1)); if (p[2][i] === 'x' && full) note('m_rim', i % 4 ? .55 : .9, at, 1, .05);
      if ((part === 1 || part === 2 || boss) && i % 2 === 0) note('m_spic', i % 8 ? .6 : 1, at, key * Math.pow(2, RIFF[(bar + song.seed) % 3][i / 2] / 12), .1);
      if (i === 0 && bar % 4 === 0) note('m_timp', .9, at, key); if (boss && (i === 4 || i === 12)) note('m_metal', .8, at, .8, .3); if (boss && bar % 2 === 0 && (i === 0 || i === 6 && bar % 4 === 2)) note('m_brass', 1, at, key * (i ? 1.0595 : 1), .25);
      song.next += step; if (++song.step > 15) { song.step = 0; song.bar++; if (song.bar % 16 === 0) song.seed = Math.floor(Math.random() * 12); }
    }
  }

  // ---- every frame ----
  const listen = safe(s => {
    if (!s) return; ears = { ...ears, ...s }; heard = true; if (!live() || silent) return; const t = now(), dead = ears.mode === 6, hurt = dead ? 1 : clamp((42 - ears.hp) / 34, 0, 1), low = dead ? 420 : hurt ? 6500 * Math.pow(.13, hurt) : 20000;
    if (Math.abs(low - lowNow) > 60) { lowNow = low; glide(bus.muffle.frequency, low, .18); }
    if (hurt > .05 && !dead && t > beatAt) { beatAt = t + 1.02 - hurt * .42; hit('heart', { v: .45 + hurt * .75, r: 1 + hurt * .08, jit: .01, bus: bus.ui, pri: 9 }); }
    score();
    let near = null, best = 45; const shells = s.shells || window.Ember?.rows?.('shells') || []; for (const m of shells) if (m.kind === 2 || m.kind === 3) { const d = Math.hypot(m.x - ears.x, m.z - ears.z); if (d < best) { best = d; near = m; } }
    if (near) { const p = place(near, best); loop('flight', 1.2 / (1 + Math.pow(best / 9, 1.4)), { wet: .3, pan: p.pan, tau: .04, rate: clamp(1.25 - best * .012, .75, 1.25) }); } else loop('flight', 0, { tau: .07 });
    if (loops.spin && t > spinUntil) loop('spin', 0, { tau: .22, rate: .35, bend: .3 });
  });
  let spinUntil = 0;

  // ---- events ----
  const shooter = e => { let k = 1, best = 9; try { for (const f of window.Ember.rows('foes')) if (f.kind && f.state !== 5) { const d = (f.x - e.x) ** 2 + (f.z - e.z) ** 2; if (d < best) { best = d; k = f.kind; } } } catch { } return k; };
  const kindOf = a => clamp(Math.round(a) || 1, 1, 5);
  const reloads = [
    () => { hit('rl_mag', { tag: 'load' }); hit('snag', { at: .3, tag: 'load' }); }, () => { for (let i = 0; i < 3; i++) hit('rl_shell', { at: .06 + i * .27, tag: 'load', r: 1 + i * .03 }); },
    () => { hit('bolt', { v: .8, max: .3, tag: 'load' }); hit('rl_mag', { at: .28, r: .9, tag: 'load' }); }, () => { hit('rl_mag', { r: 1.18, tag: 'load' }); hit('snag', { at: .22, tag: 'load' }); },
    () => { hit('rl_heavy', { tag: 'load', r: .92 }); hit('rl_shell', { at: .8, r: .8, tag: 'load' }); }, () => { hit('rl_rocket', { tag: 'load' }); }];
  const guns = [
    () => hit('rifle', { bus: bus.big, wet: .1, pri: 9, jit: .035 }), () => { hit('shotgun', { bus: bus.big, wet: .3, pri: 10 }); hit('pump', { at: .34, tag: 'load' }); duck(.6, .06, .14); }, () => { hit('sniper', { bus: bus.big, wet: .42, pri: 10, jit: .025 }); hit('bolt', { at: .2, v: .8, tag: 'load' }); duck(.5, .1, .22); },
    () => hit('pistol', { bus: bus.big, wet: .16, pri: 9 }), () => { hit('hail', { bus: bus.big, wet: .1, pri: 9, jit: .03 }); spinUntil = now() + .16; loop('spin', 1, { tau: .05, rate: 1.05, bend: .12 }); }, () => { hit('rocket', { bus: bus.big, wet: .34, pri: 10 }); duck(.6, .1, .2); }];
  let settled = -9;
  const play = safe((e, k, near) => {
    if (!live() || !e) return; const p = place(e, near), a = e.a, ui = bus.ui;
    switch (e.kind) {
      case 1: (guns[k?.gun ?? 0] || guns[0])(); break;
      case 2: { const f = shooter(e); if (f === 3) hit('fshot', { pos: p, reach: 13, wet: .3, pri: 6 }); else if (f === 5) hit('fmini', { pos: p, reach: 17, wet: .22, pri: 7 }); else hit('frifle', { pos: p, reach: 12, wet: .28, pri: 5, r: f === 2 ? 1.2 : 1 }); break; }
      case 3: hit('flesh', { pos: p, reach: 16, wet: .06, pri: 5 }); break;
      case 4: hit('chip', { pos: p, reach: 8, wet: .12, pri: 2, jit: .1 }); break;
      case 5: { const f = kindOf(a); hit('die' + f, { pos: p, reach: 17, wet: .25, pri: 7, jit: .06, bus: f === 5 ? bus.big : bus.sfx }); if (e.b !== 18) hit('gore', { pos: p, reach: 11, at: .03, pri: 4, wet: .08 }); if (f > 3) hit('stomp', { pos: p, at: .55, v: 1.8, r: .8 }); break; }
      case 6: { const s = clamp((a || 4) / 4.5, .7, 1.5); hit('boom', { pos: p, reach: 20, v: .75 + s * .3, r: 1.12 - s * .12, bus: bus.big, wet: .4, pri: 12 }); hit('dirt', { pos: p, at: .32, v: 1.2, pri: 2 }); const c = clamp(1 - p.d / 26, 0, 1); if (c > .05) duck(1 - .7 * c, .12 + .16 * c, .35); break; }
      case 7: drop('load'); (reloads[k?.gun ?? 0] || reloads[0])(); break;
      case 8: drop('load'); settled = now(); hit('rl_perfect', { bus: ui, jit: .004, pri: 11 }); break;
      case 9: drop('load'); settled = now(); hit('rl_good', { pri: 9, wet: .05 }); break;
      case 10: drop('load'); settled = now(); hit('rl_jam', { bus: ui, jit: .01, pri: 11 }); break;
      case 11: hit('hurt', { pri: 11, wet: .04 }); break;
      case 12: hit('cover', { pri: 7, wet: .1 }); break;
      case 13: hit('roll', { pri: 6, wet: .06 }); break;
      case 14: { const boss = ears.wave % 5 === 0; hit(boss ? 'hornboss' : 'horn', { bus: ui, jit: .004, pri: 20 }); if (boss) hit('snarl5', { at: 3.6, v: .8, wet: .8, bus: bus.big, pri: 12 }); { const t = now(), g = bus.duck.gain; g.cancelScheduledValues(t); g.setTargetAtTime(.35, t, .08); g.setTargetAtTime(1, t + (boss ? 4.2 : 3.2), .5); } break; }
      case 15: hit('clear', { bus: ui, jit: .003, pri: 15 }); break;
      case 16: drop('load'); hit('dead', { bus: ui, jit: 0, pri: 20 }); hit('hurt', { bus: ui, v: 1.1, r: .8, pri: 12 }); break;
      case 17: hit('sawstart', { pri: 9, wet: .1 }); break;
      case 18: hit('sawkill', { pri: 11, wet: .16, bus: bus.big }); break;
      case 19: hit('melee', { pri: 7, wet: .06 }); break;
      case 20: hit('empty', { pri: 8, wet: .02 }); break;
      case 21: hit('frocket', { pos: p, reach: 18, wet: .4, pri: 9, bus: bus.big }); break;
      case 22: hit('throw', { pri: 6, wet: .03 }); break;
      case 23: { const n = { 1: 'p_ammo', 2: 'p_frag', 3: 'p_armor' }[a] || (a > 3 ? 'p_gun' : 'p_ammo'); hit(n, { bus: ui, jit: .01, pri: 10, r: a > 5 ? .92 : 1 }); break; }
      case 24: hit('head', { pos: { ...p, d: p.d * .5 }, reach: 20, wet: .08, pri: 9 }); break;
      case 25: hit('burrow', { pos: p, reach: 13, wet: .2, pri: 5, jit: .08 }); break;
      case 26: if (now() - settled > .3) { drop('load'); hit('rl_done', { pri: 8, wet: .04, r: [1, .96, .94, 1.12, .82, .8][k?.gun ?? 0] || 1, v: (k?.gun ?? 0) > 3 ? 1.4 : 1 }); } break;
      case 27: hit('bounce', { pos: p, reach: 10, pri: 4, jit: .08 }); break;
      case 28: hit('snag', { pri: 6, v: 1.4 }); hit('cover', { at: .12, v: .5, r: 1.15, pri: 5 }); break;
      case 29: if (a <= 1) hit('ticklast', { bus: ui, jit: 0, pri: 14 }); else hit('tick', { bus: ui, jit: 0, pri: 14, r: 1 + (5 - clamp(a, 2, 5)) * .05 }); break;
      case 30: hit('land', { pos: p, reach: 19, wet: .35, pri: 9, bus: bus.big, v: a > 3 ? 1.25 : 1, r: a > 3 ? .9 : 1.05 }); break;
      case 31: { const f = kindOf(a); hit('snarl' + f, { pos: p, reach: f === 5 ? 34 : f === 4 ? 18 : 12, wet: f === 5 ? .6 : .22, pri: f === 5 ? 12 : 5, jit: f === 5 ? .02 : .08, bus: f === 5 ? bus.big : bus.sfx }); if (f === 5) duck(.7, .8, .5); break; }
      case 32: if (a < 10) hit(a ? 'run' : 'step', { pri: 3, wet: .04, jit: .06 }); else { const f = kindOf(a - 10); if (f === 2) hit('claw', { pos: p, reach: 7, pri: 1, jit: .1 }); else if (f > 3) hit('stomp', { pos: p, reach: f === 5 ? 18 : 12, pri: 4, r: f === 5 ? .78 : 1, v: f === 5 ? 1.6 : 1, wet: .2 }); else hit('step', { pos: p, reach: 6, pri: 1, r: f === 3 ? .75 : .92, v: f === 3 ? 1.4 : 1 }); } break;
      case 33: hit('armor', { pri: 12, wet: .08, bus: ui }); break;
      case 34: drop('load'); hit(a > 3 ? 'swap_h' : 'swap', { pri: 8, wet: .03, r: a === 3 ? 1.12 : a === 1 ? .92 : 1 }); break;
    }
  });
  const quiet = safe(q => { q = !!q; if (q === silent) return; silent = q; if (!A) return; const t = now(); if (q) { for (const v of voices) if (v.g && v.t > t) end(v); saw(0); } glide(bus.world.gain, q ? 0 : 1, .06); glide(bus.music.gain, q ? MUSIC * .3 : MUSIC, .25); lowNow = -1; });
  return { wake, play, saw, listen, quiet, ready: null, get on() { return on; }, toggle() { on = !on; safe(() => { if (A) { bus.master.gain.cancelScheduledValues(0); glide(bus.master.gain, on ? LEVEL : 0, .015); } })(); return on; } };
})();
