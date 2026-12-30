// Plays the real Wasm headless with basic tactics, to judge difficulty. Usage: node bot.mjs [first wave] [games]
import { readFileSync } from 'node:fs'; import vm from 'node:vm';
globalThis.window = globalThis; for (const f of ['sim.js', 'core.js']) vm.runInThisContext(readFileSync(new URL('web/' + f, import.meta.url), 'utf8'));
const S = globalThis.Ember; await S.load(); const res = [], NAME = ['', 'rifler', 'skitter', 'breaker', 'bruiser', 'warlord'], first = +process.argv[2] || 1, blocks = (S.start(1), S.rows('blocks'));
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const open = (ax, az, bx, bz, h) => { for (const k of blocks) if (k.h > h) for (let i = 1; i < 24; i++) { const x = ax + (bx - ax) * i / 24, z = az + (bz - az) * i / 24; if (Math.abs(x - k.x) < k.hx && Math.abs(z - k.z) < k.hz) return false; } return true; };
for (let seed = 1; seed <= (+process.argv[3] || 12); seed++) {
  S.start(seed * 7919, first); let loot = 0, yaw = 0, pitch = 0, t = 0, hurt = {}, hp = 100, held = 0, prevTap = 0, frag = 0, worst = 0;
  while (t < 900 && S.get('mode') !== 6) {
    const x = S.get('x'), z = S.get('z'), cx = S.get('cam_x'), cy = S.get('cam_y'), cz = S.get('cam_z'), mode = S.get('mode'), D = f => Math.hypot(f.x - x, f.z - z);
    const foes = S.rows('foes').filter(f => f.kind && f.state !== 5 && f.state !== 1).sort((a, b) => D(a) - D(b)), seen = foes.filter(f => open(x, z, f.x, f.z, 1.7) && (f.crouch < .5 || D(f) < 4)), b = seen[0] || foes[0]; held = 0; let mx = 0, mz = 0, tap = 0;
    if (b) {
      const d = D(b), da = wrap(Math.atan2(cx - b.x, cz - b.z) - yaw); yaw += Math.max(-.07, Math.min(.07, da)) + (Math.random() - .5) * .014; pitch = Math.atan2((b.kind === 2 ? .55 : 1.25) - cy, Math.hypot(b.x - cx, b.z - cz));
      const hot = S.get('hp') < 45, gun = S.get('gun'), mags = S.rows('guns');
      if (d < 2 && b.kind !== 5) held |= 32; else { if (!hot || d < 6) { held |= 2; if (Math.abs(da) < .05 && seen.length) held |= 1; } const own = S.get('owned'), want = own & 16 ? 4 : own & 32 && d > 7 ? 5 : d < 7 && own & 2 && mags[1].mag + mags[1].reserve ? 1 : 0; if (want !== gun && !S.get('reload')) tap |= [128, 256, 0, 0, 2048, 4096][want]; }
      if (d < 5 && mode !== 1 || b.kind >= 4 && d < 8) { mz = -1; if (hot && t % 1 < .02) tap |= 4; }
      if (foes.filter(f => Math.hypot(f.x - b.x, f.z - b.z) < 5).length > 2 && d > 8 && d < 15 && t - frag > 4) { tap |= 64; frag = t; }
      if (hot && mode === 1 && d < 5) { mz = -1; }
    } else if (!S.get('phase')) {
      // Scavenge: walk to the nearest thing worth having, sliding around walls.
      const full = S.get('near_loot'), c = S.rows('loot').filter(c => c.kind && c.kind !== full).sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z))[0];
      if (c) { yaw += Math.max(-.12, Math.min(.12, wrap(Math.atan2(x - c.x, z - c.z) - yaw))); mz = 1; if (S.get('speed') < 2.5) mx = Math.floor(t / 1.5) % 2 ? 1 : -1; if (mode === 1) tap |= 4; }
    }
    if (mode === 0 && b && D(b) > 6 && S.get('near_cover') < 99) tap |= 4;
    const r = S.get('reload'); if (r > .51 && r < .56 || !r && !seen.length && S.rows('guns')[S.get('gun')].mag < 5) tap |= 16;
    const send = held | (tap & ~prevTap); prevTap = tap; const t0 = performance.now(); S.tick(1 / 60, mx, mz, yaw, pitch, send); worst = Math.max(worst, performance.now() - t0); t += 1 / 60; for (let i = 0; i < S.get('fx_count'); i++) if (S.row('fx', i).kind === 23) loot++;
    const now = S.get('hp'); if (now < hp) { const f = S.rows('foes').filter(f => f.kind).sort((a, b) => Math.hypot(a.x - S.get('hurt_x'), a.z - S.get('hurt_z')) - Math.hypot(b.x - S.get('hurt_x'), b.z - S.get('hurt_z')))[0], n = NAME[f?.kind] || '?'; hurt[n] = Math.round((hurt[n] || 0) + hp - now); } hp = now;
  }
  res.push({ wave: S.get('wave'), secs: Math.round(t), kills: S.get('kills'), score: S.get('score'), damage: hurt, worst, loot });
}
const w = res.map(r => r.wave).sort((a, b) => a - b), sum = {}; for (const r of res) for (const k in r.damage) sum[k] = (sum[k] || 0) + r.damage[k];
console.log(`from wave ${first}: reached ${w.join(' ')} | avg ${Math.round(res.reduce((s, r) => s + r.secs, 0) / res.length)}s, ${Math.round(res.reduce((s, r) => s + r.kills, 0) / res.length)} kills, ${Math.round(res.reduce((s, r) => s + r.loot, 0) / res.length)} pickups | damage by`, sum, `| slowest tick ${Math.max(...res.map(r => r.worst)).toFixed(1)} ms`);
