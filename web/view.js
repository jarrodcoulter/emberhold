// Everything you see: arena, soldiers, particles, camera.
window.View = (() => {
  const T = THREE, coarse = matchMedia('(pointer:coarse)').matches;
  let R, scene, cam, sun, shake = 0, fov = 68, flash, boomLight, clock = 0;
  const rand = (a, b) => a + Math.random() * (b - a);
  const box = new T.BoxGeometry(1, 1, 1), ball = new T.SphereGeometry(1, 14, 10), tube = new T.CylinderGeometry(1, 1, 1, 12);

  function speckle(size, base, spots, lines) {
    const c = document.createElement('canvas'); c.width = c.height = size; const x = c.getContext('2d');
    x.fillStyle = base; x.fillRect(0, 0, size, size);
    for (let i = 0; i < spots; i++) { const v = Math.random() < .5 ? 0 : 255; x.fillStyle = `rgba(${v},${v * .95},${v * .86},${rand(.02, .09)})`; const s = rand(1, size / 14); x.fillRect(rand(-s, size), rand(-s, size), s, s * rand(.4, 1.4)); }
    lines?.(x, size);
    const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return t;
  }
  const slabs = (nx, ny) => (x, s) => {
    for (let j = 0; j < ny; j++) for (let i = 0; i <= nx; i++) {
      const w = s / nx, h = s / ny, ox = j % 2 ? -w / 2 : 0;
      x.fillStyle = `rgba(${Math.random() < .5 ? '0,0,0' : '255,240,215'},${rand(0, .09)})`; x.fillRect(i * w + ox, j * h, w, h);
      x.strokeStyle = 'rgba(12,10,8,.75)'; x.lineWidth = s / 110; x.strokeRect(i * w + ox, j * h, w, h);
      x.strokeStyle = 'rgba(255,240,215,.13)'; x.lineWidth = s / 220; x.beginPath(); x.moveTo(i * w + ox + 3, j * h + 4); x.lineTo(i * w + ox + w - 3, j * h + 4); x.stroke();
    }
    x.strokeStyle = 'rgba(10,8,6,.5)'; x.lineWidth = 1.4;
    for (let k = 0; k < 9; k++) { let px = rand(0, s), py = rand(0, s); x.beginPath(); x.moveTo(px, py); for (let q = 0; q < 6; q++) x.lineTo(px += rand(-22, 22), py += rand(-22, 22)); x.stroke(); }
  };
  const mat = (color, o = {}) => new T.MeshStandardMaterial({ color, roughness: .85, metalness: .05, ...o });
  const M = {};
  function part(parent, geo, m, sx, sy, sz, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
    const o = new T.Mesh(geo, m); o.scale.set(sx, sy, sz); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); o.castShadow = o.receiveShadow = true; parent.add(o); return o;
  }

  // Join meshes that share a parent and a material, so a soldier costs a few draws and not fifty.
  function weld(root) {
    const groups = []; root.traverse(o => o.isGroup && groups.push(o));
    for (const g of groups) {
      const sets = new Map(); for (const o of g.children) if (o.isMesh && !o.isInstancedMesh && !o.children.length) { const k = o.material.uuid + o.castShadow; sets.has(k) ? sets.get(k).push(o) : sets.set(k, [o]); }
      for (const list of sets.values()) if (list.length > 1) {
        const geos = list.map(o => { o.updateMatrix(); return (o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone()).applyMatrix4(o.matrix); }), out = new T.BufferGeometry();
        for (const [n, size] of [['position', 3], ['normal', 3], ['uv', 2]]) { const a = new Float32Array(geos.reduce((s, q) => s + q.attributes[n].array.length, 0)); let at = 0; for (const q of geos) { a.set(q.attributes[n].array, at); at += q.attributes[n].array.length; } out.setAttribute(n, new T.BufferAttribute(a, size)); }
        const m = new T.Mesh(out, list[0].material); m.castShadow = list[0].castShadow; m.receiveShadow = true; list.forEach(o => g.remove(o)); g.add(m);
      }
    }
  }

  function init(canvas) {
    R = new T.WebGLRenderer({ canvas, antialias: !coarse, powerPreference: 'high-performance' });
    R.shadowMap.enabled = true; R.shadowMap.type = T.PCFSoftShadowMap; R.toneMapping = T.ACESFilmicToneMapping; R.toneMappingExposure = 1.18;
    scene = new T.Scene(); scene.background = new T.Color('#a08f7e'); scene.fog = new T.Fog('#978777', 16, 78);
    cam = new T.PerspectiveCamera(68, 1, .08, 160);
    scene.add(new T.HemisphereLight('#dfe4e8', '#6a5540', 1.5));
    sun = new T.DirectionalLight('#ffd6a0', 3.3); sun.position.set(-20, 27, 17); sun.castShadow = true;
    sun.shadow.mapSize.setScalar(coarse ? 1024 : 2048); const k = sun.shadow.camera; k.left = -30; k.right = 30; k.top = 26; k.bottom = -26; k.near = 1; k.far = 80; sun.shadow.bias = -.0006; sun.shadow.normalBias = .04; scene.add(sun);
    flash = new T.PointLight('#ffb463', 0, 9, 1.6); boomLight = new T.PointLight('#ff8a3c', 0, 22, 1.4); scene.add(flash, boomLight);
    // A small painted sky gives the metal something to reflect.
    const env = new T.Scene(), dome = (c, y, s, h) => { const m = new T.Mesh(box, new T.MeshBasicMaterial({ color: c, side: T.DoubleSide })); m.position.y = y; m.scale.set(s, h, s); env.add(m); };
    dome('#a08a72', 0, 40, 40); dome('#fff1d8', 14, 22, 1); dome('#4a3d30', -12, 38, 1); scene.environment = new T.PMREMGenerator(R).fromScene(env, .05).texture;
    Object.assign(M, {
      stone: mat('#96928b', { map: speckle(256, '#c4b8a6', 500, slabs(3, 5)) }), cap: mat('#aca598', { map: speckle(128, '#cfc4b2', 260) }), dark: mat('#3b352f'),
      steel: mat('#565b60', { metalness: .75, roughness: .42 }), gun: mat('#2b2d30', { metalness: .8, roughness: .38 }), blade: mat('#b9bdc0', { metalness: .95, roughness: .25 }),
      armor: mat('#7d8c99', { metalness: .4, roughness: .5 }), pack: mat('#4a5058', { metalness: .3, roughness: .6 }), cloth: mat('#45433f'), skin: mat('#b58668'), hair: mat('#1c1612'),
      blue: new T.MeshBasicMaterial({ color: '#6fd6ff' }), ember: new T.MeshBasicMaterial({ color: '#ff5a1f' }), red: new T.MeshBasicMaterial({ color: '#ff3a22' }),
      grub: mat('#b3a48f', { roughness: .6 }), hide: mat('#5b4a3b'), plate: mat('#6e4a34', { metalness: .4, roughness: .55 }), warplate: mat('#7a1f17', { metalness: .5, roughness: .45 }), bone: mat('#d8cba9'), glow: new T.MeshBasicMaterial({ color: '#ff8a2a' }),
      white: new T.MeshBasicMaterial({ color: '#fff' }),
    });
    fxInit();
  }

  function arena(blocks, burrows) {
    const g = new T.Group(); scene.add(g);
    const gt = speckle(512, '#ada190', 1600, slabs(4, 4)); gt.repeat.set(11, 9);
    const floor = new T.Mesh(new T.PlaneGeometry(64, 52), mat('#8c867e', { map: gt })); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; g.add(floor);
    const outer = new T.Mesh(new T.PlaneGeometry(300, 300), mat('#6b5d4e')); outer.rotation.x = -Math.PI / 2; outer.position.y = -.05; g.add(outer);
    for (const b of blocks) {
      const w = b.hx * 2, d = b.hz * 2, tall = b.h > 2;
      const m = M.stone.clone(); m.map = M.stone.map.clone(); m.map.repeat.set(Math.max(w, d) / 2.2, b.h / 2.2); m.map.needsUpdate = true;
      part(g, box, m, w, b.h - .14, d, b.x, (b.h - .14) / 2, b.z);
      if (tall && w === d) {
        part(g, box, M.cap, w + .4, .5, d + .4, b.x, .25, b.z); part(g, box, M.cap, w + .36, .4, d + .36, b.x, b.h - .3, b.z); part(g, box, M.cap, w * .8, .5, d * .8, b.x + .1, b.h + .15, b.z, 0, .3, .08);
        for (const s of [-1, 1]) part(g, box, M.warplate, .02, 1.7, .8, b.x + s * (b.hx + .02), 3.2, b.z);
      } else {
        const n = Math.max(1, Math.round(Math.max(w, d) / 1.1));
        for (let i = 0; i < n; i++) { const u = (i + .5) / n - .5, along = w > d; part(g, box, M.cap, (along ? w / n : w) + .06, .17, (along ? d : d / n) + .1, b.x + (along ? u * w : 0), b.h - .08, b.z + (along ? 0 : u * d), 0, rand(-.03, .03), rand(-.015, .015)); }
      }
      for (let i = 0; i < 5; i++) { const s = rand(.08, .26), a = rand(0, 6.28); part(g, box, M.cap, s, s * .7, s, b.x + Math.cos(a) * (b.hx + .2), s * .3, b.z + Math.sin(a) * (b.hz + .2), rand(0, 1), rand(0, 3), rand(0, 1)); }
    }
    // Ruined cathedral walls around the courtyard.
    const wall = (x, z, ry, len) => {
      const w = new T.Group(); w.position.set(x, 0, z); w.rotation.y = ry; g.add(w); const n = Math.round(len / 5.2), step = len / n;
      const wm = M.stone.clone(); wm.map = M.stone.map.clone(); wm.map.repeat.set(1.6, 2); wm.map.needsUpdate = true;
      for (let i = 0; i < n; i++) {
        const cx = -len / 2 + step * (i + .5), h = rand(4.8, 9.5);
        part(w, box, wm, step, 2.5, 1, cx, 1.25, 0); part(w, box, M.cap, step, .25, 1.25, cx, 2.55, 0);
        part(w, box, wm, 1.25, h, 1.5, cx - step / 2, h / 2, 0); part(w, box, M.cap, 1.6, .35, 1.8, cx - step / 2, h * .62, 0); part(w, new T.ConeGeometry(.8, 1.9, 4), M.cap, 1, 1, 1, cx - step / 2, h + .9, 0, 0, Math.PI / 4);
        if (Math.random() < .7) { const arch = part(w, new T.TorusGeometry(step * .33, .28, 6, 14, Math.PI), M.cap, 1, 1.35, 1.6, cx, 4.3, 0); arch.castShadow = !coarse; for (const s of [-1, 1]) part(w, box, wm, .5, 2, .8, cx + s * step * .33, 3.5, 0); }
      }
    };
    wall(0, -20.6, 0, 54); wall(0, 20.6, Math.PI, 54); wall(-26.6, 0, Math.PI / 2, 42); wall(26.6, 0, -Math.PI / 2, 42);
    // Skyline, paler with distance.
    for (let i = 0; i < 46; i++) { const a = i / 46 * 6.283 + rand(-.05, .05), r = rand(46, 76), h = rand(9, 30), o = part(g, box, M.dark, rand(4, 9), h, rand(4, 9), Math.cos(a) * r, h / 2, Math.sin(a) * r, 0, rand(0, 1), rand(-.03, .03)); o.castShadow = false; if (i % 4 === 0) { const s = part(g, new T.ConeGeometry(2.4, 9, 4), M.dark, 1, 1, 1, o.position.x, h + 4, o.position.z); s.castShadow = false; } }
    for (const [x, z] of burrows) {
      const rim = new T.Group(); rim.position.set(x, 0, z); g.add(rim);
      const hole = new T.Mesh(new T.CircleGeometry(1.5, 20), new T.MeshBasicMaterial({ color: '#160603' })); hole.rotation.x = -Math.PI / 2; hole.position.y = .03; rim.add(hole);
      const ring = new T.Mesh(new T.RingGeometry(1.2, 1.62, 20), M.ember); ring.rotation.x = -Math.PI / 2; ring.position.y = .04; rim.add(ring);
      for (let i = 0; i < 13; i++) { const a = i / 13 * 6.283, s = rand(.35, .75); part(rim, box, M.dark, s, s * .8, s, Math.cos(a) * 1.8, .12, Math.sin(a) * 1.8, rand(0, 1), a, rand(0, 1)); }
      const l = new T.PointLight('#ff5a1f', 5, 6, 1.6); l.position.y = .8; rim.add(l);
    }
    const n = 260, rub = new T.InstancedMesh(box, M.cap, n), o = new T.Object3D(); rub.receiveShadow = true;
    for (let i = 0; i < n; i++) { const s = rand(.04, .17); o.position.set(rand(-25, 25), s * .3, rand(-19, 19)); o.rotation.set(rand(0, 3), rand(0, 3), rand(0, 3)); o.scale.set(s, s * .7, s * 1.2); o.updateMatrix(); rub.setMatrixAt(i, o.matrix); } g.add(rub); weld(g);
  }

  // ---- weapons ----
  function gunMesh(kind) {
    const g = new T.Group();
    if (kind === 0) { part(g, box, M.gun, .1, .16, .62, 0, 0, -.12); part(g, box, M.steel, .12, .1, .3, 0, .1, -.05); part(g, box, M.gun, .07, .24, .12, 0, -.18, -.08, .2); part(g, tube, M.gun, .025, .34, .025, 0, .03, -.55, Math.PI / 2); part(g, box, M.gun, .09, .15, .22, 0, -.03, .27); const saw = part(g, box, M.blade, .035, .11, .46, 0, -.1, -.52); saw.name = 'saw'; for (let i = 0; i < 7; i++) part(g, box, M.blade, .02, .05, .03, 0, -.165, -.33 - i * .065, .7); }
    else if (kind === 1) { part(g, tube, M.gun, .04, .62, .04, 0, .03, -.32, Math.PI / 2); part(g, tube, M.steel, .035, .5, .035, 0, -.05, -.28, Math.PI / 2); part(g, box, M.hide, .09, .09, .2, 0, -.05, -.35); part(g, box, M.gun, .1, .15, .34, 0, 0, .05); part(g, box, M.hide, .08, .15, .28, 0, -.05, .32, -.15); }
    else if (kind === 2) { part(g, tube, M.gun, .025, .95, .025, 0, .02, -.62, Math.PI / 2); part(g, box, M.steel, .09, .13, .5, 0, 0, -.05); part(g, tube, M.gun, .05, .34, .05, 0, .14, -.05, Math.PI / 2); part(g, box, M.gun, .08, .17, .32, 0, -.04, .32); part(g, box, M.gun, .06, .06, .1, 0, .02, -1.08); }
    else if (kind === 3) { part(g, box, M.steel, .07, .11, .32, 0, .03, -.12); part(g, box, M.gun, .06, .2, .09, 0, -.1, .02, -.2); }
    else if (kind === 5) { part(g, tube, M.gun, .13, .8, .13, 0, .03, -.25, Math.PI / 2); part(g, tube, M.glow, .09, .02, .09, 0, .03, -.66, Math.PI / 2); part(g, box, M.plate, .2, .2, .3, 0, -.02, .1); }
    else { for (let i = 0; i < 5; i++) { const a = i / 5 * 6.28; part(g, tube, M.gun, .035, .8, .035, Math.cos(a) * .08, Math.sin(a) * .08, -.45, Math.PI / 2); } part(g, box, M.warplate, .26, .28, .4, 0, 0, .1); }
    return g;
  }

  // ---- soldiers: a few joints, posed every frame ----
  function rig(kind) {
    const g = new T.Group(), P = { g, kind, phase: rand(0, 6), guns: [] }, hero = kind === 0;
    const S = [1.05, 1, .8, 1.06, 1.32, 1.7][kind]; g.scale.setScalar(S);
    const plate = hero ? M.armor : kind === 5 ? M.warplate : kind === 1 ? M.hide : M.plate, flesh = hero ? M.skin : M.grub, under = hero ? M.cloth : M.hide, wide = kind >= 4 ? 1.28 : kind === 2 ? .8 : 1.08;
    P.hip = new T.Group(); P.hip.position.y = .92; g.add(P.hip);
    part(P.hip, box, under, .38 * wide, .22, .27, 0, 0, 0); part(P.hip, box, plate, .42 * wide, .1, .31, 0, .08, 0);
    P.torso = new T.Group(); P.torso.position.y = .1; P.hip.add(P.torso);
    part(P.torso, box, under, .4 * wide, .3, .26, 0, .14, 0); part(P.torso, box, plate, .56 * wide, .36, .38, 0, .4, 0); part(P.torso, box, plate, .46 * wide, .16, .42, 0, .26, 0); part(P.torso, box, hero ? M.pack : M.gun, .34 * wide, .36, .16, 0, .38, .25); part(P.torso, tube, plate, .06, .34 * wide, .06, 0, .6, .25, 0, 0, Math.PI / 2);
    for (const s of [-1, 1]) { part(P.torso, ball, plate, .19, .16, .2, s * .37 * wide, .52, 0); part(P.torso, box, plate, .2, .06, .26, s * .38 * wide, .66, 0, 0, 0, s * -.3); part(P.torso, box, hero ? M.blue : M.ember, .06, .035, .015, s * .13, .44, -.2); part(P.torso, box, hero ? M.blue : M.ember, .03, .14, .015, s * .1, .4, .335); }
    P.head = new T.Group(); P.head.position.set(0, .66, 0); P.torso.add(P.head);
    part(P.head, ball, flesh, .125, .15, .135, 0, .1, 0); part(P.head, box, flesh, .15, .09, .12, 0, .02, -.05);
    if (hero) { part(P.head, ball, M.hair, .135, .1, .145, 0, .17, .012); part(P.head, box, M.hair, .27, .035, .27, 0, .16, 0); part(P.head, box, M.steel, .04, .09, .1, .135, .09, 0); }
    else { for (const s of [-1, 1]) part(P.head, box, kind === 5 ? M.glow : M.red, .035, .02, .02, s * .05, .11, -.13); part(P.head, box, M.bone, .13, .03, .03, 0, -.005, -.115); if (kind !== 2) { part(P.head, box, plate, .27, .09, .3, 0, .2, .02); part(P.head, box, plate, .05, .12, .24, 0, .27, .02); } if (kind === 5) for (const s of [-1, 1]) part(P.head, new T.ConeGeometry(.05, .3, 6), M.bone, 1, 1, 1, s * .16, .28, 0, 0, 0, s * -.6); }
    P.arms = new T.Group(); P.arms.position.y = .5; P.torso.add(P.arms);
    if (kind === 2) for (const s of [-1, 1]) { const a = new T.Group(); a.position.set(s * .3, 0, 0); P.arms.add(a); part(a, box, flesh, .1, .1, .5, 0, -.06, -.22, .25); part(a, box, flesh, .09, .09, .42, 0, -.2, -.6, .5); for (let i = -1; i < 2; i++) part(a, box, M.bone, .02, .03, .2, i * .035, -.34, -.84, .6); P[s < 0 ? 'cl' : 'cr'] = a; }
    else {
      part(P.arms, box, flesh, .14 * wide, .14, .34, .36 * wide, -.12, -.05, -.75); part(P.arms, box, flesh, .12, .12, .3, .3 * wide, -.2, -.25, .15, .35); part(P.arms, box, plate, .15, .13, .17, .29 * wide, -.19, -.24, .15, .35);
      part(P.arms, box, flesh, .14 * wide, .14, .36, -.34 * wide, -.12, -.1, -.55, -.25); part(P.arms, box, flesh, .12, .12, .36, -.17 * wide, -.18, -.42, .1, -.75); part(P.arms, box, plate, .15, .13, .17, -.2 * wide, -.18, -.38, .1, -.75);
      for (const k of hero ? [0, 1, 2, 3] : [kind === 1 ? 0 : kind === 3 ? 1 : kind === 4 ? 5 : 6]) { const m = gunMesh(k); m.position.set(.2, -.12, -.42); P.arms.add(m); P.guns.push(m); }
    }
    P.legs = [-1, 1].map(s => { const t = new T.Group(); t.position.set(s * .13 * wide, -.05, 0); P.hip.add(t); part(t, box, under, .19, .42, .21, 0, -.2, 0); part(t, box, plate, .2, .22, .08, 0, -.16, -.1); const k = new T.Group(); k.position.y = -.41; t.add(k); part(k, box, under, .16, .4, .18, 0, -.19, 0); part(k, box, plate, .19, .28, .12, 0, -.16, -.08); part(k, ball, plate, .1, .1, .1, 0, 0, -.07); part(k, box, M.gun, .19, .12, .33, 0, -.4, -.05); return { t, k }; });
    weld(g); scene.add(g); return P;
  }
  const lerp = (a, b, t) => a + (b - a) * t;
  function pose(P, o, dt) {
    const e = 1 - Math.exp(-14 * dt), sp = o.speed || 0; P.phase += dt * (3 + sp * 1.55) * (sp > .2 ? 1 : 0);
    const st = Math.min(1, sp / 3.4), sw = Math.sin(P.phase) * st * (o.run ? 1 : .62), c = o.crouch || 0;
    const L = [sw, -sw];
    P.legs.forEach((l, i) => { l.t.rotation.x = lerp(l.t.rotation.x, L[i] + c * 1.35 + (o.run ? .25 : 0), e); l.k.rotation.x = lerp(l.k.rotation.x, -Math.max(0, -L[i]) * 1.1 - c * 2.1 - (o.run ? .5 : .06), e); });
    P.hip.position.y = lerp(P.hip.position.y, .92 - c * .42 - (o.run ? .15 : 0) + Math.abs(Math.cos(P.phase)) * .05 * st, e);
    P.torso.rotation.x = lerp(P.torso.rotation.x, -(o.leanF || 0) - c * .12, e); P.torso.rotation.y = lerp(P.torso.rotation.y, o.twist || 0, e);
    P.head.rotation.x = lerp(P.head.rotation.x, (o.leanF || 0) * .8 + (o.pitch || 0) * .5, e);
    P.arms.rotation.x = lerp(P.arms.rotation.x, (o.pitch || 0) + (o.leanF || 0) + c * .12 - (o.low || 0), e); P.arms.position.z = lerp(P.arms.position.z, o.kick || 0, .5);
  }

  // ---- particles, tracers, decals ----
  const N = 520, bits = [], tr = [], decals = [], booms = [], obj = new THREE.Object3D(), col = new THREE.Color(); let bitMesh, bi = 0, ti = 0, di = 0;
  function fxInit() {
    bitMesh = new T.InstancedMesh(box, new T.MeshBasicMaterial({ color: '#fff' }), N); bitMesh.frustumCulled = false; scene.add(bitMesh);
    for (let i = 0; i < N; i++) { bits.push({ life: 0 }); obj.scale.setScalar(0); obj.updateMatrix(); bitMesh.setMatrixAt(i, obj.matrix); bitMesh.setColorAt(i, col.set('#fff')); }
    for (let i = 0; i < 48; i++) { const m = new T.Mesh(box, new T.MeshBasicMaterial({ color: '#ffd08a', transparent: true, blending: T.AdditiveBlending, depthWrite: false, fog: false })); m.visible = false; scene.add(m); tr.push({ m, life: 0 }); }
    const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); x.fillStyle = '#fff'; for (let i = 0; i < 26; i++) { const a = rand(0, 6.28), r = rand(0, 22) * (i / 26); x.beginPath(); x.arc(32 + Math.cos(a) * r, 32 + Math.sin(a) * r, rand(3, 11) * (1 - i / 40), 0, 7); x.fill(); }
    const dt = new T.CanvasTexture(c), pg = new T.PlaneGeometry(1, 1);
    for (let i = 0; i < 70; i++) { const m = new T.Mesh(pg, new T.MeshBasicMaterial({ map: dt, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })); m.rotation.x = -Math.PI / 2; m.visible = false; scene.add(m); decals.push(m); }
    for (let i = 0; i < 5; i++) { const m = new T.Mesh(ball, new T.MeshBasicMaterial({ color: '#ffb35c', transparent: true, blending: T.AdditiveBlending, depthWrite: false })); m.visible = false; scene.add(m); booms.push({ m, life: 0 }); }
  }
  function spray(x, y, z, n, color, v, size, life, up = 0, grav = 9) { for (let i = 0; i < n; i++) { const b = bits[bi], a = rand(0, 6.28), s = rand(.2, 1) * v; Object.assign(b, { x, y, z, vx: Math.cos(a) * s, vy: rand(-.3, 1) * v * .7 + up, vz: Math.sin(a) * s, size: size * rand(.5, 1.4), life: life * rand(.6, 1.2), max: life, grav }); bitMesh.setColorAt(bi, col.set(color)); bi = (bi + 1) % N; } bitMesh.instanceColor.needsUpdate = true; }
  function splat(x, z, size, color, op) { const m = decals[di]; di = (di + 1) % decals.length; m.position.set(x, .02 + di * .0004, z); m.rotation.z = rand(0, 6); m.scale.setScalar(size); m.material.color.set(color); m.material.opacity = op; m.visible = true; }
  function tracer(e, mine) { const t = tr[ti]; ti = (ti + 1) % tr.length; const a = new T.Vector3(e.x, e.y, e.z), b = new T.Vector3(e.a, e.b, e.c), d = a.distanceTo(b); t.m.position.lerpVectors(a, b, .5); t.m.lookAt(b); t.m.scale.set(mine ? .018 : .03, mine ? .018 : .03, d); t.m.material.color.set(mine ? '#ffdf9e' : '#ff6a3a'); t.life = t.max = mine ? .06 : .1; t.m.visible = true; flash.position.copy(a); flash.intensity = mine ? 16 : 9; if (mine) spray(e.x, e.y, e.z, 2, '#ffd890', 2.5, .04, .08, 0, 0); }
  function event(e, k, near) {
    switch (e.kind) {
      case 1: tracer(e, true); shake = Math.max(shake, k.gun === 0 ? .012 : .05); break;
      case 2: tracer(e, false); break;
      case 3: spray(e.x, e.y, e.z, 9, '#7d0d08', 2.6, .055, .5, .6); if (Math.random() < .5) splat(e.x + rand(-.5, .5), e.z + rand(-.5, .5), rand(.3, .8), '#4a0705', .75); break;
      case 4: spray(e.x, e.y, e.z, 6, '#b8aa95', 2, .05, .45, .5); spray(e.x, e.y, e.z, 2, '#ffd890', 4, .025, .2); break;
      case 5: spray(e.x, e.y, e.z, 22, '#6b0a06', 3.6, .08, .8, 1.4); splat(e.x, e.z, e.a >= 4 ? 3 : 1.9, '#430604', .85); break;
      case 6: { const b = booms.find(b => b.life <= 0) || booms[0]; b.m.position.set(e.x, e.y + .3, e.z); b.life = .32; b.r = e.a; b.m.visible = true; boomLight.position.set(e.x, e.y + 1, e.z); boomLight.intensity = 130; spray(e.x, e.y + .2, e.z, 40, '#ff9b3d', 9, .09, .5, 2); spray(e.x, e.y + .2, e.z, 34, '#4b423a', 5, .2, 1.3, 2.5, 3); splat(e.x, e.z, e.a * .8, '#0d0a08', .8); shake = Math.max(shake, .5 / (1 + near(e) * .13)); break; }
      case 11: shake = Math.max(shake, .06); break;
      case 12: spray(e.x, .3, e.z, 14, '#b8aa95', 2, .06, .5, .4); shake = Math.max(shake, .07); break;
      case 13: case 28: spray(e.x, .1, e.z, 8, '#a99b87', 1.6, .06, .4, .3); break;
      case 18: spray(e.x, 1.2, e.z, 80, '#7d0d08', 5, .1, 1, 2); splat(e.x, e.z, 3.4, '#430604', .9); shake = Math.max(shake, .12); break;
      case 25: spray(e.x, .2, e.z, 24, '#6b5a48', 3.4, .13, .9, 2.6); break;
    }
  }

  // ---- per-frame sync ----
  let hero; const pool = {}, shells = [], crates = [];
  const foeRig = (i, kind) => { const key = i + ':' + kind; return pool[key] ||= rig(kind); };
  function sync(S, dt, look, idle) {
    clock += dt; const mode = S.get('mode'), x = S.get('x'), z = S.get('z'), t = S.get('mode_t'), gun = S.get('gun'), aim = S.get('aiming'), sawT = S.get('saw_t'), lean = S.get('lean');
    hero ||= rig(0); const g = hero.g; g.position.set(x - S.get('nz') * lean * .95, S.get('y'), z + S.get('nx') * lean * .95);
    let by = S.get('body'), d = by - g.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d)); g.rotation.order = 'YXZ'; g.rotation.y += d * (1 - Math.exp(-16 * dt));
    const lowCover = mode === 1 && S.get('height') < 1.5, kick = S.get('cool') > 0 && sawT === 0 ? .05 : 0;
    g.rotation.x = 0; g.rotation.z = 0;
    if (mode === 3) { g.rotation.x = -Math.min(1, t / .5) * 6.283; g.position.y = .55 * Math.sin(Math.min(1, t / .5) * Math.PI); }
    if (mode === 6) { g.rotation.x = Math.min(1, t * 2.4) * 1.5; g.position.y = .12; }
    const melee = S.get('melee_t'), sawing = mode === 5 || sawT > 0;
    pose(hero, { speed: mode === 6 ? 0 : S.get('speed'), run: mode === 2, crouch: mode === 3 ? 1 : lowCover ? (S.get('height') < 1.2 ? 1 : .55) : 0, leanF: mode === 2 ? .75 : mode === 5 ? .2 : .08, pitch: mode === 2 || mode === 6 || lowCover && S.get('height') < 1.2 ? 0 : sawing ? Math.sin(clock * 60) * .03 + .1 : look.pitch, low: mode === 2 ? .7 : S.get('reload') > 0 ? .35 : aim ? 0 : .12, kick: melee > .2 ? -.35 : kick + (sawing ? Math.random() * .03 : 0), twist: melee > .25 ? .7 : 0 }, dt);
    hero.guns.forEach((m, i) => m.visible = i === gun);
    g.visible = !(aim && gun === 2);
    const live = new Set();
    S.rows('foes').forEach((f, i) => {
      if (!f.kind) return; const P = foeRig(i, f.kind); live.add(P); const G = P.g; G.visible = true; G.rotation.order = 'YXZ'; G.position.set(f.x, 0, f.z); G.rotation.set(0, f.yaw, 0);
      const wind = f.windup > 0 && f.kind !== 1;
      pose(P, { speed: f.speed, crouch: f.kind === 2 ? .55 : f.crouch, leanF: f.kind === 2 ? .7 : f.speed > 3 ? .3 : .1, low: f.speed > 2.5 ? .4 : 0, run: f.speed > 3.4 && f.kind !== 2, kick: wind ? .1 : 0 }, dt);
      if (f.kind === 2) for (const [n, s] of [['cl', 1], ['cr', -1]]) P[n].rotation.x = wind ? 1.1 - f.windup * 5 : Math.sin(P.phase + s) * .5;
      if (f.state === 1) G.position.y = -f.t * 1.9;
      if (f.state === 3) { P.head.rotation.x = -.5; G.rotation.z = Math.sin(clock * 14) * .06; }
      if (f.state === 4) { G.position.x += rand(-.03, .03); G.rotation.x = .22; }
      if (f.state === 5) { const k = Math.min(1, f.t * 3.2); G.rotation.x = k * 1.52; G.position.y = .16 * k - Math.max(0, f.t - 3.6) * .5; }
      G.scale.setScalar([1, 1, .8, 1.06, 1.32, 1.7][f.kind] * (f.flash > 0 ? 1.025 : 1));
    });
    for (const k in pool) if (!live.has(pool[k])) pool[k].g.visible = false;
    S.rows('shells').forEach((s, i) => { let m = shells[i]; if (!m) { m = shells[i] = new T.Group(); part(m, ball, M.gun, .1, .12, .1); part(m, tube, M.steel, .02, .4, .02, 0, .25, 0); m.tip = part(m, ball, M.ember, .07, .07, .07, 0, 0, 0); scene.add(m); } m.visible = !!s.kind; if (s.kind) { m.position.set(s.x, s.y, s.z); m.rotation.x += dt * 9; m.tip.scale.setScalar(s.kind === 2 ? .2 : Math.sin(clock * 30) > 0 ? .13 : .05); if (s.kind === 2) spray(s.x, s.y, s.z, 2, '#8a7a6a', .5, .1, .5, .2, 0); } });
    S.rows('crates').forEach((c, i) => { let m = crates[i]; if (!m) { m = crates[i] = new T.Group(); part(m, box, M.armor, .95, .5, .6, 0, .25, 0); part(m, box, M.gun, .99, .08, .64, 0, .4, 0); part(m, box, M.blue, .3, .05, .66, 0, .27, 0); const b = new T.Mesh(new T.CylinderGeometry(.28, .28, 5, 12, 1, true), new T.MeshBasicMaterial({ color: '#6fd6ff', transparent: true, opacity: .16, blending: T.AdditiveBlending, side: T.DoubleSide, depthWrite: false })); b.position.y = 2.6; m.add(b); scene.add(m); } m.visible = !!c.live; m.position.set(c.x, 0, c.z); });
    // particles
    for (let i = 0; i < N; i++) { const b = bits[i]; if (b.life <= 0) continue; b.life -= dt; b.vy -= b.grav * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; if (b.y < .03) { b.y = .03; b.vx *= .6; b.vz *= .6; b.vy = 0; } obj.position.set(b.x, b.y, b.z); obj.rotation.set(i + b.life * 6, i, 0); obj.scale.setScalar(b.life > 0 ? b.size * Math.min(1, b.life / b.max * 2) : 0); obj.updateMatrix(); bitMesh.setMatrixAt(i, obj.matrix); } bitMesh.instanceMatrix.needsUpdate = true;
    for (const q of tr) if (q.life > 0) { q.life -= dt; q.m.material.opacity = Math.max(0, q.life / q.max); if (q.life <= 0) q.m.visible = false; }
    for (const b of booms) if (b.life > 0) { b.life -= dt; const k = 1 - b.life / .32; b.m.scale.setScalar(b.r * .55 * Math.sqrt(k)); b.m.material.opacity = 1 - k; if (b.life <= 0) b.m.visible = false; }
    flash.intensity *= Math.exp(-28 * dt); boomLight.intensity *= Math.exp(-7 * dt); shake *= Math.exp(-7 * dt);
    if (idle) { const a = clock * .06 + 2.5; cam.position.set(Math.sin(a) * 6.2, 2.1, 6 + Math.cos(a) * 6.2); cam.lookAt(x, 1.5, z); fov = 52; }
    else {
      const run = mode === 2, bob = run ? Math.sin(clock * 13) : 0, s = shake * (mode === 5 ? 2 : 1) + (mode === 5 ? .02 : 0);
      cam.position.set(S.get('cam_x') + rand(-s, s), S.get('cam_y') + bob * .05 + rand(-s, s), S.get('cam_z') + rand(-s, s));
      cam.rotation.order = 'YXZ'; cam.rotation.set(look.pitch + rand(-s, s) * .15, look.yaw, bob * .012);
      const want = run ? 76 : aim ? (gun === 2 ? 17 : 48) : 66; fov += (want - fov) * (1 - Math.exp(-12 * dt));
    }
    if (Math.abs(cam.fov - fov) > .01) { cam.fov = fov; cam.updateProjectionMatrix(); }
    R.render(scene, cam);
  }
  function size(w, h) { const long = Math.min(devicePixelRatio || 1, coarse ? 1.4 : 1.75); R.setPixelRatio(View.scale ? long * View.scale : long); R.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); }
  return { init, arena, sync, event, size, scale: 1, get fov() { return fov; }, get calls() { return R.info.render.calls; } };
})();
