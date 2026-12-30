// Input, HUD and the frame loop.
{
  const $ = id => document.getElementById(id), S = Ember, gl = $('gl');
  const GUNS = ['Ripsaw rifle', 'Gutpunch shotgun', 'Longwatch rifle', 'Sidearm', 'Hailstorm', 'Skybreaker'], MAGS = [60, 8, 1, 12, 200, 5];
  // What each loot kind is called, and its marker colour.
  const LOOT = ['', ['Ammo', '#ffc14d'], ['Frags', '#8fe06a'], ['Armor', '#7fdcff'], ['Shotgun', '#ff8a4d'], ['Longwatch', '#ff8a4d'], ['Hailstorm', '#ff4d3a'], ['Skybreaker', '#ff4d3a']], GOT = ['', 'Ammo topped up', 'Frags +2', 'Armor +50', 'Gutpunch shotgun', 'Longwatch rifle', 'Hailstorm heavy gun', 'Skybreaker launcher'];
  const B = { fire: 1, aim: 2, act: 4, run: 8, reload: 16, saw: 32, frag: 64, w0: 128, w1: 256, w2: 512, w3: 1024, w4: 2048, w5: 4096, ready: 8192 };
  const KEYS = { Space: 'act', ShiftLeft: 'run', ShiftRight: 'run', KeyR: 'reload', KeyF: 'saw', KeyG: 'frag', Digit1: 'w0', Digit2: 'w1', Digit3: 'w2', Digit4: 'w3', Digit5: 'w4', Digit6: 'w5', Enter: 'ready', KeyE: 'ready' };
  const HELP = [['W A S D', 'Move'], ['Mouse', 'Look'], ['Left click', 'Fire'], ['Right click', 'Aim'], ['Space', 'Take cover, vault'], ['Tap Space', 'Roll'], ['Hold Space', 'Sprint'], ['R', 'Reload'], ['R again', 'Quick reload'], ['F', 'Melee, hold to saw'], ['G', 'Throw frag'], ['1 to 6', 'Weapons'], ['E', 'Start wave early']];
  const PAD = [['Left stick', 'Move'], ['Right side', 'Drag to look'], ['Cover', 'Cover, vault, roll'], ['Hold Cover', 'Sprint'], ['Reload', 'Tap twice to time it'], ['Saw', 'Hold to saw']];
  const coarse = matchMedia('(pointer:coarse)').matches;
  let held = 0, pulse = 0, keys = {}, yaw = 0, pitch = 0, state = 'menu', last = 0, best = 0, touch = { x: 0, y: 0 }, usePad = false, padDown = false, slow = 0, frames = 0, waveT = 0, hitT = 0, ptsT = 0, gunNow = 0, from = { wave: 1, score: 0 }, level = coarse ? 1 : 2;
  try { best = +localStorage.getItem('emberhold-best') || 0; } catch { }
  const set = (b, on) => { held = on ? held | B[b] : held & ~B[b]; };
  const clampP = () => { pitch = Math.max(-1.1, Math.min(.9, pitch)); };
  // The big banner: wave starts and clears.
  const say = (t, small, secs, good) => { const w = $('wave'); w.firstElementChild.textContent = t; w.lastElementChild.textContent = small; w.className = 'on' + (good ? ' good' : ''); waveT = secs; };
  const log = t => { const d = document.createElement('div'); d.textContent = t; $('log').append(d); if ($('log').children.length > 4) $('log').firstChild.remove(); setTimeout(() => d.remove(), 2600); };
  // Next gun the player is carrying, in direction `d`.
  const cycle = d => { for (let n = 1; n < 6; n++) { const g = (gunNow + d * n + 36) % 6; if (S.get('owned') >> g & 1) return B['w' + g]; } return 0; };

  function menu(title, msg, buttons) {
    $('ttl').textContent = title; $('msg').textContent = msg; $('btn').replaceChildren(...buttons.map(([t, f, c]) => { const b = document.createElement('button'); b.textContent = t; b.className = c || ''; b.onclick = f; return b; }));
    $('menu').hidden = false; if (coarse) $('touch').hidden = true;
  }
  const soundBtn = () => ['Sound ' + (Sound.on ? 'on' : 'off'), e => { e.target.textContent = 'Sound ' + (Sound.toggle() ? 'on' : 'off'); }, 'b'];
  function lock() { if (coarse) return; try { const p = gl.requestPointerLock?.(); p?.catch?.(() => { }); } catch { } }
  function play(wave = 1, score = 0) { S.start(Math.random() * 2 ** 32, wave, score); from = { wave, score }; yaw = pitch = 0; waveT = 0; $('wave').className = ''; $('log').replaceChildren(); resume(); }
  function resume() { Sound.wake(); Sound.quiet?.(false); held = 0; keys = {}; state = 'play'; $('menu').hidden = true; $('hud').hidden = false; $('touch').hidden = !coarse; gl.focus(); lock(); last = performance.now(); }
  function pause() { if (state !== 'play') return; state = 'pause'; Sound.saw(0); Sound.quiet?.(true); held = 0; menu('Paused', `Wave ${S.get('wave')}, ${S.get('score').toLocaleString()} points.`, [['Resume', resume], ['Restart', () => play(), 'b'], soundBtn()]); }
  function dead() { state = 'dead'; Sound.saw(0); Sound.quiet?.(true); document.exitPointerLock?.(); const w = S.get('wave'), s = S.get('score'), rec = s > best; if (rec) { best = s; try { localStorage.setItem('emberhold-best', s); } catch { } } menu('You fell', `Wave ${w}, ${S.get('kills')} kills, ${s.toLocaleString()} points.${rec ? ' New best.' : ` Best ${best.toLocaleString()}.`}`, [[`Retry wave ${w}`, () => play(w, 0)], ['Start over', () => play(), 'b'], soundBtn()]); }

  // ---- mouse and keyboard ----
  const turn = (dx, dy, k) => { const s = k * View.fov / 66; yaw -= dx * s; pitch -= dy * s; clampP(); };
  addEventListener('keydown', e => { if (e.repeat) { if (state === 'play') e.preventDefault(); return; } if (state === 'play' && (e.code === 'KeyP' || e.code === 'Escape')) { document.exitPointerLock?.(); pause(); return; } if (state !== 'play') return; keys[e.code] = 1; if (KEYS[e.code]) { set(KEYS[e.code], true); pulse |= B[KEYS[e.code]]; } if (KEYS[e.code] || /^(Key[WASD]|Arrow)/.test(e.code)) e.preventDefault(); });
  addEventListener('keyup', e => { delete keys[e.code]; if (KEYS[e.code] && !(KEYS[e.code] === 'run' && (keys.ShiftLeft || keys.ShiftRight))) set(KEYS[e.code], false); });
  gl.addEventListener('mousedown', e => { if (coarse || state !== 'play') return; if (document.pointerLockElement !== gl) lock(); set(e.button === 2 ? 'aim' : 'fire', true); e.preventDefault(); });
  addEventListener('mouseup', e => set(e.button === 2 ? 'aim' : 'fire', false));
  addEventListener('mousemove', e => { if (state === 'play' && !coarse) turn(Math.max(-250, Math.min(250, e.movementX)), Math.max(-250, Math.min(250, e.movementY)), .0023); });
  gl.addEventListener('contextmenu', e => e.preventDefault());
  addEventListener('wheel', e => { if (state === 'play' && Math.abs(e.deltaY) > 3) pulse |= cycle(e.deltaY > 0 ? 1 : -1); }, { passive: true });
  document.addEventListener('pointerlockchange', () => { if (!document.pointerLockElement) pause(); });
  addEventListener('blur', pause); document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });

  // ---- touch ----
  if (coarse) {
    const pads = [['Fire', 'fire', 24, 100, 84], ['Aim', 'aim', 118, 96], ['Cover', 'act', 100, 26], ['Reload', 'reload', 28, 26], ['Saw', 'saw', 172, 26], ['Frag', 'frag', 190, 96], ['Gun', 'gun', 28, 196], ['II', 'pause', 28, 268, 46], ['Go', 'ready', 84, 268, 46]];
    for (const [t, b, r, y, s] of pads) {
      const d = document.createElement('div'); d.className = 'k k-' + b; d.textContent = t; d.style.right = r + 'px'; d.style.bottom = y + 'px'; if (s) d.style.width = d.style.height = s + 'px'; $('touch').append(d); let lx, ly;
      d.addEventListener('pointerdown', e => { e.preventDefault(); d.setPointerCapture(e.pointerId); lx = e.clientX; ly = e.clientY; if (b === 'gun') pulse |= cycle(1); else if (b === 'pause') pause(); else if (b === 'aim') { set('aim', !(held & B.aim)); d.classList.toggle('on', !!(held & B.aim)); } else { set(b, true); d.classList.add('on'); } });
      d.addEventListener('pointermove', e => { if (lx != null && e.buttons) { turn(e.clientX - lx, e.clientY - ly, .0055); lx = e.clientX; ly = e.clientY; } });
      for (const n of ['pointerup', 'pointercancel']) d.addEventListener(n, () => { if (b !== 'aim' && B[b]) { set(b, false); d.classList.remove('on'); } });
    }
    const st = $('stick'), nub = st.firstElementChild;
    const mv = e => { const r = st.getBoundingClientRect(); let x = (e.clientX - r.left - 65) / 52, y = (e.clientY - r.top - 65) / 52; const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } touch = { x, y: -y }; nub.style.transform = `translate(${x * 38}px,${y * 38}px)`; };
    st.addEventListener('pointerdown', e => { st.setPointerCapture(e.pointerId); mv(e); }); st.addEventListener('pointermove', e => e.buttons && mv(e));
    for (const n of ['pointerup', 'pointercancel']) st.addEventListener(n, () => { touch = { x: 0, y: 0 }; nub.style.transform = ''; });
    let look = null; gl.addEventListener('pointerdown', e => { look = [e.pointerId, e.clientX, e.clientY]; }); gl.addEventListener('pointermove', e => { if (look && look[0] === e.pointerId) { turn(e.clientX - look[1], e.clientY - look[2], .0055); look = [e.pointerId, e.clientX, e.clientY]; } }); gl.addEventListener('pointerup', () => look = null);
  }

  // ---- gamepad ----
  function pad(dt) {
    let p; try { p = [...(navigator.getGamepads?.() || [])].find(p => p?.connected && p.mapping === 'standard'); } catch { } if (!p) return null;
    const dz = v => Math.abs(v) < .16 ? 0 : (v - Math.sign(v) * .16) / .84, b = i => p.buttons[i]?.pressed, x = dz(p.axes[2]), y = dz(p.axes[3]); if (p.buttons.some(b => b.pressed) || p.axes.some(a => Math.abs(a) > .3)) usePad = true;
    turn(x * Math.abs(x) * 950 * dt, y * Math.abs(y) * 620 * dt, .0032);
    const padWas = padDown; padDown = b(14) || b(15);
    return { mx: dz(p.axes[0]), mz: -dz(p.axes[1]), held: (p.buttons[7]?.value > .3 ? B.fire : 0) | (p.buttons[6]?.value > .3 ? B.aim : 0) | (b(0) ? B.act : 0) | (b(5) ? B.reload : 0) | (b(1) ? B.saw : 0) | (b(4) ? B.frag : 0) | (b(12) ? B.w0 : 0) | (b(15) && !padWas ? cycle(1) : 0) | (b(14) && !padWas ? cycle(-1) : 0) | (b(13) ? B.w3 : 0) | (b(3) ? B.ready : 0) };
  }
  // Thumbs get a gentle pull toward the nearest target while aiming.
  function assist(dt) { if (!coarse && !usePad || !S.get('aiming')) return; let bestA = .12, dy = 0; for (const f of S.rows('foes')) if (f.kind && f.state !== 5) { let a = Math.atan2(S.get('cam_x') - f.x, S.get('cam_z') - f.z) - yaw; a = Math.atan2(Math.sin(a), Math.cos(a)); if (Math.abs(a) < bestA) { bestA = Math.abs(a); dy = a; } } yaw += dy * Math.min(1, dt * 3.5); }

  // ---- HUD ----
  const marks = [...$('ret').children], near = e => Math.hypot(e.x - S.get('x'), e.z - S.get('z'));
  function events() {
    for (let i = 0, n = S.get('fx_count'); i < n; i++) {
      const e = S.row('fx', i), k = { gun: gunNow }; View.event(e, k, near); if (e.kind !== 1 || i === 0 || S.row('fx', i - 1).kind > 5) Sound.play(e, k, near(e));
      if (e.kind === 1 && (i === 0)) { pitch += [.004, .045, .03, .012, .003, .05][gunNow]; yaw += (Math.random() - .5) * [.004, .012, .01, .006, .006, .012][gunNow]; clampP(); }
      if (e.kind === 3) { hitT = .14; $('hit').setAttribute('stroke', '#fff'); }
      if (e.kind === 5) { hitT = .3; $('hit').setAttribute('stroke', '#e23a22'); $('pts').textContent = '+' + e.c + (e.b === 24 ? ' headshot' : e.b === 18 ? ' sawed' : ''); ptsT = 1.1; }
      if (e.kind === 14) say('Wave ' + S.get('wave'), S.get('wave') % 5 === 0 ? 'A Warlord is with them' : `${S.get('to_spawn')} enemies incoming`, 3.4);
      if (e.kind === 15) say('Wave cleared', 'Supplies are dropping. Gear up.', 3.4, true);
      if (e.kind === 23) log(GOT[e.a]);
      if (e.kind === 33) log('Armor broken');
    }
  }
  const txt = (id, t) => { const el = $(id); if (el.textContent !== t) el.textContent = t; };
  function hud(dt) {
    gunNow = S.get('gun'); const g = S.row('guns', gunNow), r = S.get('reload'), jam = S.get('jammed'), boost = S.get('boost'), hp = S.get('hp'), aim = S.get('aiming'), mode = S.get('mode'), ph = S.get('phase');
    txt('wv', 'Wave ' + S.get('wave')); txt('lf', ph ? `${S.get('to_spawn') + S.get('alive')} enemies left` : 'Gather supplies'); txt('sc', S.get('score').toLocaleString() + ' points');
    txt('gn', GUNS[gunNow] + (boost > 0 ? ', charged' : '')); if ($('am').dataset.v !== g.mag + '/' + g.reserve) { $('am').dataset.v = g.mag + '/' + g.reserve; $('am').innerHTML = `${g.mag} <small>${gunNow === 3 ? '∞' : gunNow > 3 ? '' : g.reserve}</small>`; } txt('fr', S.get('frags') + ' frags');
    $('bar').className = jam ? 'jam' : boost > 0 ? 'hot' : ''; for (const id of ['ok', 'pf', 'tk']) $(id).hidden = !r; $('tk').style.left = r * 100 + '%'; $('fill').style.width = r ? '0' : g.mag / MAGS[gunNow] * 100 + '%';
    $('ring').style.opacity = Math.max(0, .85 - hp / 100); $('pain').style.opacity = Math.max(0, 1 - hp / 75) * .9;
    const ht = S.get('hurt_t'), dir = $('dir'); dir.style.opacity = ht; if (ht) { const a = Math.atan2(S.get('x') - S.get('hurt_x'), S.get('z') - S.get('hurt_z')) - yaw; dir.style.transform = `rotate(${-a}rad)`; }
    const scope = aim && gunNow === 2; $('scope').style.opacity = scope ? 1 : 0; const gap = 5 + S.get('bloom') * 700 + (aim ? 0 : 9) + (gunNow === 1 ? 14 : 0), show = !scope && mode !== 2 && mode !== 5 && mode !== 6; $('ret').hidden = !show;
    if (show) [[-gap - 9, -1, 9, 2], [gap, -1, 9, 2], [-1, -gap - 9, 2, 9], [-1, gap, 2, 9]].forEach(([x, y, w, h], i) => Object.assign(marks[i].style, { left: x + 'px', top: y + 'px', width: w + 'px', height: h + 'px' }));
    hitT = Math.max(0, hitT - dt); $('hit').style.opacity = hitT > 0 ? 1 : 0; ptsT = Math.max(0, ptsT - dt); $('pts').style.opacity = Math.min(1, ptsT * 2); if (waveT > 0 && (waveT -= dt) <= 0) $('wave').className = '';
    const owned = S.get('owned'), sk = owned * 8 + gunNow; if ($('slots').dataset.v !== '' + sk) { $('slots').dataset.v = sk; $('slots').innerHTML = GUNS.map((_, i) => i > 3 && !(owned >> i & 1) ? '' : `<s class="${owned >> i & 1 ? 'own' : ''}${i === gunNow ? ' now' : ''}">${i + 1}</s>`).join(''); }
    const arm = S.get('armor'); $('plate').hidden = !arm; $('plate').firstElementChild.style.width = arm + '%';
    count(ph, S.get('phase_t'), S.get('wave')); markers(ph);
    const K = (k, t) => [coarse ? '' : usePad ? k[1] : k[0], t], foe = S.get('near_foe') < 14, inCover = mode === 1, low = inCover && S.row('blocks', S.get('cover')).h < 2;
    const tip = mode === 6 || mode === 5 ? null : foe ? K(['F', 'B'], coarse ? 'Hold Saw' : 'Hold to saw') : r > .08 && r < .5 && !jam ? K(['R', 'RB'], 'Tap in the bright band') : inCover && low && (keys.KeyW || touch.y > .5) ? K(['Space', 'A'], 'Vault') : !inCover && S.get('near_cover') < 99 && mode === 0 ? K(['Space', 'A'], 'Take cover') : null;
    const full = S.get('near_loot'), T2 = !tip && full ? ['', LOOT[full][0] + ' already full'] : tip, key = T2 ? T2.join('|') : ''; if ($('tip').dataset.v !== key) { $('tip').dataset.v = key; $('tip').replaceChildren(); if (T2) { if (T2[0]) { const k = document.createElement('kbd'); k.textContent = T2[0]; $('tip').append(k); } $('tip').append(T2[1]); } }
    Sound.saw(mode === 5 ? 2 : S.get('saw_t') > .1 ? 1 : 0);
  }

  // The break timer, which turns into a big countdown for the last five seconds.
  function count(ph, t, wave) {
    const el = $('count'), n = Math.ceil(t), hot = n <= 5; el.hidden = !!ph || waveT > 0 && !hot; if (el.hidden) return;
    const key = n + '/' + wave; if (el.dataset.v === key) return; el.dataset.v = key; el.className = hot ? 'hot' : '';
    const b = document.createElement('b'); b.textContent = n; el.replaceChildren(hot ? `Wave ${wave} incoming` : `Wave ${wave}${wave % 5 ? '' : ', with a Warlord,'} in`, b);
    if (!hot) { if (!coarse) { const k = document.createElement('kbd'); k.textContent = usePad ? 'Y' : 'E'; el.append(k); } el.append(coarse ? 'Tap Go to start now' : 'Start now'); }
  }
  // Labels pinned to loot: everything during a break, only what is close or heavy in a fight.
  const pins = Array.from({ length: 12 }, () => { const i = document.createElement('i'); i.hidden = true; $('marks').append(i); return i; });
  function markers(ph) {
    const placed = [];
    const W = innerWidth, H = innerHeight, x = S.get('x'), z = S.get('z');
    S.rows('loot').forEach((l, i) => {
      const el = pins[i], d = Math.hypot(l.x - x, l.z - z), p = l.kind && (!ph || d < 11 || l.kind > 5) && S.get('mode') !== 6 && View.project ? View.project(l.x, 1.25, l.z) : null; el.hidden = !p; if (!p) return;
      let px = p.x, py = p.y; if (p.behind) { px = px < W / 2 ? W : 0; py = H * .55; } px = Math.max(52, Math.min(W - (coarse && H < 560 ? 250 : 52), px)); py = Math.max(H * .2, Math.min(H * (coarse ? .46 : .74), py));
      // Stack labels that would sit on top of each other.
      for (let n = 0; n < 12 && placed.some(q => Math.abs(q[0] - px) < 92 && Math.abs(q[1] - py) < 34); n++) py -= 34; placed.push([px, py]);
      const t = `${LOOT[l.kind][0]}, ${Math.round(d)} m`; if (el.textContent !== t) el.textContent = t; el.style.setProperty('--c', LOOT[l.kind][1]); el.style.transform = `translate(${px}px,${py}px)`; el.style.opacity = l.life < 5 && l.life * 4 % 2 < 1 ? .3 : Math.abs(px - W / 2) < 70 && Math.abs(py - H / 2) < 50 ? .35 : 1;
    });
  }

  function frame(now) {
    requestAnimationFrame(frame); const real = Math.min(.1, (now - last) / 1000 || 0); last = now;
    if (state === 'play') {
      const p = pad(real); assist(real); let mx = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0) + touch.x, mz = (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0) + touch.y; if (p) { mx += p.mx; mz += p.mz; }
      const l = Math.hypot(mx, mz); if (l > 1) { mx /= l; mz /= l; } const bits = held | pulse | (p ? p.held : 0), n = Math.max(1, Math.ceil(real / .02)); pulse = 0;
      for (let i = 0; i < n; i++) { S.tick(real / n, mx, mz, yaw, pitch, bits); events(); }
      hud(real); if (S.get('mode') === 6 && S.get('mode_t') > 1.8) dead();
      // Drop resolution, once or twice, on machines that can't keep up.
      frames++; if (real > .024) slow++; if (frames === 120) { if (slow > 70) { if (level > 0) View.quality?.(--level); else if (View.scale > .5) { View.scale *= .75; fit(); } } frames = slow = 0; }
    }
    Sound.listen?.({ x: S.get('x'), z: S.get('z'), yaw, hp: S.get('hp'), phase: S.get('phase'), wave: S.get('wave'), alive: S.get('alive'), mode: S.get('mode') });
    if (state !== 'pause') View.sync(S, real, { yaw, pitch }, state === 'menu');
  }
  const fit = () => View.size(innerWidth, innerHeight); addEventListener('resize', fit);

  async function boot(saved) {
    $('keys').innerHTML = (coarse ? PAD : HELP).map(([k, t]) => `<div><dt><kbd>${k}</kbd></dt><dd>${t}</dd></div>`).join('');
    try { await S.load(); S.start(1); await View.init(gl); } catch (e) { menu('Emberhold', 'This game needs WebGL and WebAssembly, and one of them did not start here: ' + e.message, []); return; }
    View.arena(S.rows('blocks'), [[-22.5, -16.5], [22.5, -16.5], [-22.5, 16.5], [22.5, 16.5], [0, -17.8], [0, 17.8]]); fit();
    const w = saved?.wave > 1 ? saved.wave : 0; menu('Emberhold', 'Hold the courtyard. Between waves, supplies drop around the map: grab ammo, armor and bigger guns before the horn sounds. Every fifth wave brings a Warlord.' + (best ? ` Best ${best.toLocaleString()}.` : ''), [['Hold the line', () => play()], ...(w ? [[`Resume wave ${w}`, () => play(w, saved.score), 'b']] : []), soundBtn()]);
    window.claude?.hot?.snapshot?.(() => ({ wave: S.get('wave'), score: S.get('score') })); requestAnimationFrame(frame);
  }
  if (location.hash === '#test') window.__test = { S, play, look: (y, p) => { yaw = y; pitch = p; }, set, get state() { return state; } };
  window.claude?.hot?.ready ? window.claude.hot.ready(boot) : boot(window.claude?.hot?.data);
}
