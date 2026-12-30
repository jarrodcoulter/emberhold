// Everything you see: arena, soldiers, weapons, particles, sky, camera and post-processing.
// Models and textures are baked offline (see CREDITS-graphics.md); this file loads, lights and animates them.
window.View = (() => {
  const T = THREE, coarse = matchMedia('(pointer:coarse)').matches, PI = Math.PI, { sin, cos, min, max, abs, sqrt, exp, hypot, atan2, random } = Math;
  const rand = (a, b) => a + random() * (b - a), clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b - a) * t, ease = (v, to, r, dt) => v + (to - v) * (1 - exp(-r * dt)), smooth = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
  let R, scene, cam, sun, clock = 0, shake = 0, fov = 68, level = coarse ? 1 : 2, ready = false, queued = null, W = innerWidth || 640, H = innerHeight || 360, booms = [], burrowAt = [], heat = 0;
  const flash = new T.PointLight('#ffb060', 0, 11, 1.7), boomLight = new T.PointLight('#ff8a3c', 0, 24, 1.5);
  // The sunset in the sky photo sits at this azimuth; the key light comes from the same side, higher up.
  const SUN = new T.Vector3(-.80, .52, -.36).normalize(), SUNFLAT = new T.Vector3(SUN.x, .06, SUN.z).normalize();
  const FIRES = 14, U = {
    uTime: { value: 0 }, uFire: { value: Array.from({ length: FIRES }, () => new T.Vector4(0, -99, 0, 0)) }, uSunD: { value: SUNFLAT },
    uFogA: { value: new T.Color(.150, .128, .126) }, uFogB: { value: new T.Color(.62, .30, .13) }, uFogD: { value: .0165 },
    uHdr: { value: 1 }, tDet: { value: null }, tFx: { value: null }, tSky: { value: null },
  };

  // ---------------------------------------------------------------- shaders
  const FOG = `uniform vec3 uFogA,uFogB,uSunD; uniform float uFogD;
    float fogAmt(vec3 wp){ float L=distance(wp,cameraPosition); float f=1.-exp(-pow(L*uFogD,1.55)); return f+(1.-f)*.16*exp(-max(wp.y,0.)*.9)*smoothstep(5.,34.,L); }
    vec3 fogCol(vec3 wp){ vec3 d=normalize(wp-cameraPosition); float s=max(dot(d,uSunD),0.); return mix(uFogA,uFogB,s*s*s*.8); }`;
  const FIREV = `uniform vec4 uFire[${FIRES}]; vec3 fireAt(vec3 p,vec3 n){ float s=0.; for(int i=0;i<${FIRES};i++){ vec3 d=uFire[i].xyz-p; float r2=dot(d,d); s+=uFire[i].w*max(dot(n,d)/sqrt(r2+.01)*.75+.25,0.)/(1.+r2*.55)*smoothstep(150.,20.,r2); } return vec3(1.,.42,.13)*s; }`;
  const VHEAD = `attribute vec4 aCol,aPbr; varying vec4 vCol,vPbr; varying vec3 vRest,vRN,vWP,vWN,vFire; uniform float uTime; ${FIREV}\n`;
  const VMAIN = `
    vec4 w_=vec4(transformed,1.); vec3 n_=objectNormal;
    #ifdef USE_INSTANCING
    w_=instanceMatrix*w_; n_=mat3(instanceMatrix)*n_;
    #endif
    w_=modelMatrix*w_; n_=normalize(mat3(modelMatrix)*n_); vCol=aCol; vPbr=aPbr; vRest=position; vRN=normal; vWP=w_.xyz; vWN=n_; vFire=fireAt(w_.xyz,n_);`;
  const FHEAD = `varying vec4 vCol,vPbr; varying vec3 vRest,vRN,vWP,vWN,vFire; uniform float uTime; ${FOG}\n`;
  const LIT = `reflectedLight.indirectDiffuse*=ao_; reflectedLight.indirectSpecular*=ao_*ao_; reflectedLight.directDiffuse*=mix(1.,ao_,.45); reflectedLight.directSpecular*=ao_; reflectedLight.indirectDiffuse+=vFire*(diffuseColor.rgb+.06*metalnessFactor)*ao_;`;
  const TAIL = `#include <opaque_fragment>\n gl_FragColor.rgb=clamp(gl_FragColor.rgb,0.,14.); gl_FragColor.rgb=mix(gl_FragColor.rgb,fogCol(vWP),fogAmt(vWP));`;
  function hook(m, key, uni, frag, extraV = '') {
    m.fog = false; m.customProgramCacheKey = () => key;
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, U, uni); m.shader = s;
      s.vertexShader = VHEAD + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n' + extraV).replace('#include <fog_vertex>', VMAIN);
      s.fragmentShader = frag(s.fragmentShader).replace('#include <aomap_fragment>', LIT).replace('#include <opaque_fragment>', TAIL);
    }; return m;
  }
  // Characters, weapons and props: colour, metalness, roughness, cavity and edge wear come from the vertices, fine grain from one packed texture.
  function modelMat(o = {}) {
    const uni = { uFlash: { value: 0 }, uRim: { value: new T.Color(o.rim || '#000') }, uGlow: { value: o.glow ?? 4 }, uDet: { value: o.det || 3.2 }, uFill: { value: o.fill ?? .07 } };
    const m = hook(new T.MeshStandardMaterial({ side: o.side || T.FrontSide, envMapIntensity: 1.5 }), 'model' + (o.wave ? 'w' : ''), uni, f => FHEAD + `uniform sampler2D tDet; uniform float uFlash,uGlow,uDet,uFill; uniform vec3 uRim; float det_,wear_,ao_;
      vec3 bumpy(vec3 p,vec3 n,float h,float k){ vec3 dx=dFdx(p),dy=dFdy(p); vec2 g=vec2(dFdx(h),dFdy(h))*k; vec3 r1=cross(dy,n),r2=cross(n,dx); float d=dot(dx,r1); if(abs(d)<1e-9) return n; return normalize(abs(d)*n-sign(d)*(g.x*r1+g.y*r2)); }\n` + f
      .replace('#include <color_fragment>', `{ vec3 a=abs(vRN),q=vRest*uDet,qx=dFdx(q),qy=dFdy(q); vec2 uv,ux,uy; if(a.x>a.y&&a.x>a.z){uv=q.zy;ux=qx.zy;uy=qy.zy;} else if(a.y>a.z){uv=q.xz;ux=qx.xz;uy=qy.xz;} else {uv=q.xy;ux=qx.xy;uy=qy.xy;}
        vec3 t=textureGrad(tDet,uv,ux,uy).rgb; det_=vPbr.x>.35?t.r:vPbr.y>.84?t.b:t.g; ao_=vPbr.z; wear_=vPbr.x>.3?smoothstep(.30,.72,vPbr.w+(t.r-.5)*1.1):0.;
        vec3 c=pow(vCol.rgb,vec3(2.2))*(.42+1.16*det_)*(vPbr.x>.35?1.75:1.45); c=mix(c,vec3(.50,.47,.43),wear_*.8); diffuseColor.rgb=c; }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=clamp(mix(vPbr.y+(.5-det_)*.35,.30,wear_*.8),.12,1.);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor=mix(vPbr.x,1.,wear_*.6);')
      .replace('#include <normal_fragment_maps>', 'normal=bumpy(-vViewPosition,normal,det_,vPbr.x>.35?.0035:.007);')
      .replace('#include <emissivemap_fragment>', `{ vec3 v=normalize(vViewPosition); float r=1.-max(dot(normal,v),0.); totalEmissiveRadiance=pow(vCol.rgb,vec3(2.2))*vCol.a*uGlow+diffuseColor.rgb*ao_*uFill*(1.-r)*(.6+.4*vWN.y)+uRim*r*r*r*(.35+.65*clamp(vWN.y+.4,0.,1.))*ao_+vec3(1.,.32,.12)*uFlash*(.15+r); }`),
      o.wave ? 'float wv_=(aPbr.w)*(sin(uTime*2.1+position.x*1.7+position.y*2.3+position.z)*.09+sin(uTime*3.7+position.y*4.1)*.03); transformed+=objectNormal*wv_;' : '');
    m.u = uni; return m;
  }
  // Stone in world space: one sample along the dominant axis, so no block ever stretches.
  function stoneMat(map, nrm, scale, o = {}) {
    const uni = { tMap: { value: map }, tNrm: { value: nrm }, uScale: { value: scale }, uGain: { value: o.gain || 1.9 } };
    return hook(new T.MeshStandardMaterial(), 'stone' + (o.floor ? 'f' : ''), uni, f => FHEAD + `uniform sampler2D tMap,tNrm; uniform float uScale,uGain; float ao_,ro_,wet_=0.; vec3 wn_;\n` + f
      .replace('#include <color_fragment>', `{ vec3 N=normalize(vWN),a=abs(N),Tn,B; if(a.y>a.x&&a.y>a.z){Tn=vec3(1,0,0);B=vec3(0,0,-sign(N.y));} else if(a.x>a.z){Tn=vec3(0,0,-sign(N.x));B=vec3(0,1,0);} else {Tn=vec3(sign(N.z),0,0);B=vec3(0,1,0);}
        vec3 dx=dFdx(vWP)*uScale,dy=dFdy(vWP)*uScale; float id=${o.floor ? '0.' : 'floor(vCol.a*255.+.5)'}; vec2 uv=vec2(dot(vWP,Tn),dot(vWP,B))*uScale+id*vec2(.377,.619),ux=vec2(dot(dx,Tn),dot(dx,B)),uy=vec2(dot(dy,Tn),dot(dy,B));
        vec3 t=textureGrad(tMap,uv,ux,uy).rgb,n=textureGrad(tNrm,uv,ux,uy).rgb; float mac=textureGrad(tMap,uv.yx*.113+.3,ux*.113,uy*.113).g; ro_=n.b; ao_=vPbr.z;
        vec2 nx=(n.xy*2.-1.)*1.15; vec3 c=pow(t,vec3(2.2))*uGain*pow(vCol.rgb/.55,vec3(1.6))*mix(1.,mac*2.7,.55);
        ${o.floor ? `float p=texture2D(tMap,vWP.xz*.021+.17).g+texture2D(tMap,vWP.zx*.047).g*.5; wet_=smoothstep(.56,.40,p+(dot(t,vec3(.33))-.36)*.5)*.85; c*=mix(1.,.50,wet_); nx*=1.-wet_*.72;` : 'c*=1.+vPbr.w*.35;'}
        wn_=normalize(Tn*nx.x+B*nx.y+N*sqrt(max(1.-dot(nx,nx),.05))); diffuseColor.rgb=c; }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=mix(clamp(ro_,.45,1.),mix(.13,.3,wet_*0.+ro_*.6),wet_);').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=0.;')
      .replace('#include <normal_fragment_maps>', 'normal=normalize((viewMatrix*vec4(wn_,0.)).xyz);'));
  }

  // ---------------------------------------------------------------- loading
  const GEO = {}, TX = {}, MM = {};
  const HERE = (document.currentScript?.src || location.href).replace(/[^/]*$/, '');
  const tex = (name, srgb, wrap = true) => new Promise((ok, no) => new T.TextureLoader().load(HERE + 'tex/' + name + '.webp', t => { if (wrap) t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = coarse ? 2 : 6; TX[name] = t; ok(t); }, undefined, () => no(Error('missing texture ' + name))));
  async function bin(name) {
    // Base64 text, because hosts may refuse to serve raw binary files to public visitors.
    const b = Uint8Array.from(atob(await (await fetch(HERE + 'models/' + name + '.txt')).text()), c => c.charCodeAt(0)).buffer, n = new DataView(b).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n))).m;
    for (const k in head) {
      const h = head[k], v = h.v; let at = 4 + n + h.at; const al = () => at = (at + 3) & ~3, take = (A, c) => { al(); const a = new A(b, at, c); at += a.byteLength; return a; };
      const q = take(Int16Array, v * 3), p = new Float32Array(v * 3); for (let i = 0; i < v * 3; i++) p[i] = q[i] * h.k + h.c[i % 3];
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(p, 3)); g.setAttribute('normal', new T.BufferAttribute(take(Int8Array, v * 4), 4, true)); g.setAttribute('aCol', new T.BufferAttribute(take(Uint8Array, v * 4), 4, true)); g.setAttribute('aPbr', new T.BufferAttribute(take(Uint8Array, v * 4), 4, true));
      if (h.skin) { const s = take(Uint8Array, v * 4), a = new Uint8Array(v * 4), w = new Uint8Array(v * 4); for (let i = 0; i < v; i++) { a[i * 4] = s[i * 4]; a[i * 4 + 1] = s[i * 4 + 1]; w[i * 4] = 255 - s[i * 4 + 2]; w[i * 4 + 1] = s[i * 4 + 2]; } g.setAttribute('skinIndex', new T.BufferAttribute(a, 4)); g.setAttribute('skinWeight', new T.BufferAttribute(w, 4, true)); }
      g.setIndex(new T.BufferAttribute(take(v < 65536 ? Uint16Array : Uint32Array, h.i), 1)); g.computeBoundingSphere(); g.computeBoundingBox(); GEO[k] = g;
    }
  }

  async function init(canvas) {
    R = new T.WebGLRenderer({ canvas, antialias: !coarse, powerPreference: 'high-performance' });
    R.shadowMap.enabled = true; R.shadowMap.type = T.PCFSoftShadowMap; R.toneMapping = T.ACESFilmicToneMapping; R.toneMappingExposure = 1.25; R.info.autoReset = false;
    if (!R.extensions.has('EXT_color_buffer_float') && !R.extensions.has('EXT_color_buffer_half_float')) { level = 0; U.uHdr.value = .09; }
    scene = new T.Scene(); cam = new T.PerspectiveCamera(68, 1, .08, 220); scene.matrixWorldAutoUpdate = true;
    scene.add(new T.HemisphereLight('#a9b4cf', '#5d4a3b', .85));
    sun = new T.DirectionalLight('#ffb878', 4.3); sun.position.copy(SUN).multiplyScalar(48); sun.castShadow = true;
    sun.shadow.mapSize.setScalar(coarse ? 1024 : 2048); const k = sun.shadow.camera; k.left = -33; k.right = 33; k.top = 24; k.bottom = -24; k.near = 1; k.far = 100; sun.shadow.bias = -.0005; sun.shadow.normalBias = .05; scene.add(sun, flash, boomLight);
    await Promise.all([...['floor', 'floor_n', 'stone', 'stone_n', 'masonry', 'masonry_n', 'detail', 'fx', 'sky'].map(n => tex(n, 0, n !== 'fx' && n !== 'sky')), bin('chars'), bin('props'), bin('env')]);
    U.tDet.value = TX.detail; U.tFx.value = TX.fx; U.tSky.value = TX.sky; TX.sky.wrapS = T.RepeatWrapping; TX.sky.generateMipmaps = false; TX.sky.minFilter = T.LinearFilter;
    MM.prop = modelMat(); MM.loot = modelMat({ fill: .55, rim: '#5a4a38', glow: 5 }); MM.wave = modelMat({ wave: 1, side: T.DoubleSide, det: 1.2 });
    MM.floor = stoneMat(TX.floor, TX.floor_n, 1 / 7, { floor: 1, gain: 1.75 }); MM.stone = stoneMat(TX.stone, TX.stone_n, 1 / 2.3, { gain: 2.05 }); MM.mason = stoneMat(TX.masonry, TX.masonry_n, 1 / 4.4, { gain: 1.95 });
    skyInit(); fxInit(); postInit(); ready = true;
    if (queued) { arena(...queued); queued = null; } size(W, H);
  }

  // ---------------------------------------------------------------- sky, light from the sky
  let dome;
  function skyInit() {
    const m = new T.ShaderMaterial({ side: T.BackSide, depthWrite: false, depthTest: false, uniforms: { ...U, uOff: { value: .63 - (atan2(SUN.z, SUN.x) / (2 * PI)) }, uGnd: { value: 0 } },
      vertexShader: 'varying vec3 vD; void main(){ vD=position; vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.); gl_Position=p.xyww; }',
      fragmentShader: `varying vec3 vD; uniform sampler2D tSky; uniform float uOff,uGnd,uTime; ${FOG} void main(){ vec3 d=normalize(vD); float v=asin(clamp(d.y,-1.,1.))/1.5708; vec2 uv=vec2(atan(d.z,d.x)/6.28318+uOff,max(v,.004)); vec3 c=textureLod(tSky,uv,0.).rgb; c=pow(c,vec3(2.2)); float l=max(c.r,max(c.g,c.b)); c*=.78+l*l*2.6;
        float s=max(dot(d,uSunD),0.); vec3 f=mix(uFogA,uFogB,s*s*s*.8); c=mix(c,f*1.05,exp(-max(v,0.)*9.)*.92); c+=vec3(1.,.42,.14)*pow(s,24.)*.35; if(uGnd>.5&&d.y<0.) c=mix(f,vec3(.05,.042,.036),smoothstep(0.,-.15,d.y));
        gl_FragColor=vec4(c,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` });
    dome = new T.Mesh(new T.SphereGeometry(1, 48, 24), m); dome.frustumCulled = false; dome.renderOrder = -10; scene.add(dome);
    const es = new T.Scene(), em = m.clone(); em.uniforms = { ...U, uOff: m.uniforms.uOff, uGnd: { value: 1 } }; em.toneMapped = false; const e = new T.Mesh(dome.geometry, em); e.frustumCulled = false; es.add(e);
    const pm = new T.PMREMGenerator(R); scene.environment = pm.fromScene(es, .02, .1, 10).texture; pm.dispose();
  }

  // ---------------------------------------------------------------- arena
  // Merges many small pieces into one mesh with our vertex attributes.
  function Bag() { const P = [], N = [], C = [], B = [], I = []; return {
    add(g, m, tint = 1, id = 0, pbr = null) { const p = g.attributes.position, n = g.attributes.normal, o = P.length / 3, v = new T.Vector3(), nm = new T.Matrix3().getNormalMatrix(m), c = g.attributes.aCol, q = g.attributes.aPbr; for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(m); P.push(v.x, v.y, v.z); v.fromBufferAttribute(n, i).applyMatrix3(nm).normalize(); N.push(v.x, v.y, v.z); const t = c ? 0 : tint * .55 * 255; C.push(...(c ? [c.getX(i) * 255 * tint, c.getY(i) * 255 * tint, c.getZ(i) * 255 * tint, c.getW(i) * 255] : [t, t, t, id & 255])); const ao = g.ao ? g.ao[i] : 1; B.push(...(q ? [q.getX(i) * 255, q.getY(i) * 255, q.getZ(i) * 255, q.getW(i) * 255] : [0, 230, (pbr ? pbr(P[P.length - 3], P[P.length - 2], P[P.length - 1]) : 1) * ao * 255, g.wear ? g.wear[i] * 255 : 0])); } const ix = g.index; for (let i = 0; i < ix.count; i++) I.push(ix.getX(i) + o); },
    mesh(mat, shadow = true) { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(N, 3)); g.setAttribute('aCol', new T.BufferAttribute(Uint8Array.from(C, x => clamp(x, 0, 255)), 4, true)); g.setAttribute('aPbr', new T.BufferAttribute(Uint8Array.from(B, x => clamp(x, 0, 255)), 4, true)); g.setIndex(I); const m = new T.Mesh(g, mat); m.castShadow = shadow; m.receiveShadow = true; m.matrixAutoUpdate = false; return m; } }; }
  // A dressed stone: bevelled box with knocked corners. `worn` edges are pale, the others sit in dark joints.
  function stone(w, h, d, bev = .035, chip = .03, worn = 0) {
    const ax = s => { const b = min(bev, s * .3); return [-s / 2, -s / 2 + b, s / 2 - b, s / 2]; }, X = [ax(w), ax(h), ax(d)], P = [], N = [], A = [], Wr = [], I = [], half = [w / 2, h / 2, d / 2], off = Array.from({ length: 8 }, () => [rand(0, chip), rand(0, chip), rand(0, chip)]); if (random() < .3 && chip > .01) { const o = off[random() * 8 | 0]; o[0] += chip * 2.4; o[1] += chip * 2; o[2] += chip * 2.4; }
    for (let a = 0; a < 3; a++) for (const s of [-1, 1]) { const u = (a + 1) % 3, v = (a + 2) % 3, base = P.length / 3;
      for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { const p = [0, 0, 0]; p[a] = s * half[a]; p[u] = X[u][i]; p[v] = X[v][j]; const c = p.map((q, k) => { const b = min(bev, half[k] * .6); return clamp(q, -half[k] + b, half[k] - b); }), e = p.map((q, k) => q - c[k]), l = hypot(...e) || 1, n = e.map(q => q / l), b = min(bev, half[0] * .6, half[1] * .6, half[2] * .6), edge = (i % 3 === 0 ? 1 : 0) + (j % 3 === 0 ? 1 : 0), q = c.map((x, k) => x + n[k] * (edge ? b : l)), o = off[(p[0] > 0 ? 1 : 0) + (p[1] > 0 ? 2 : 0) + (p[2] > 0 ? 4 : 0)]; for (let k = 0; k < 3; k++) q[k] -= Math.sign(p[k]) * o[k] * (edge ? 1 : .35); P.push(...q); if (edge) N.push(...n); else { const f = [0, 0, 0]; f[a] = s; N.push(...f); } A.push(worn ? 1 : edge ? .5 : 1); Wr.push(worn && edge ? .8 : 0); }
      for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) { const q = base + i * 4 + j; s > 0 ? I.push(q, q + 4, q + 1, q + 1, q + 4, q + 5) : I.push(q, q + 1, q + 4, q + 1, q + 5, q + 4); } }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(N, 3)); g.setIndex(I); g.ao = A; g.wear = Wr; return g;
  }
  const mx = (x, y, z, rx = 0, ry = 0, rz = 0, s = 1) => new T.Matrix4().compose(new T.Vector3(x, y, z), new T.Quaternion().setFromEuler(new T.Euler(rx, ry, rz)), new T.Vector3(s, s, s));
  let flames = [], torchAt = [];
  function arena(blocks, burrows) {
    if (!ready) { queued = [blocks, burrows]; return; }
    const g = new T.Group(); scene.add(g); burrowAt = burrows; const bag = Bag(), props = Bag(), gao = (x, y, z) => .38 + .62 * smooth(-.05, .55, y);
    const fl = new T.PlaneGeometry(84, 72, 56, 48); fl.rotateX(-PI / 2); const fb = Bag(); fb.add(fl, new T.Matrix4()); const fm = fb.mesh(MM.floor, false); g.add(fm);
    const far = new T.PlaneGeometry(420, 420, 8, 8); far.rotateX(-PI / 2); const fa = Bag(); fa.add(far, mx(0, -.06, 0), .8); g.add(fa.mesh(MM.stone, false));
    const course = (b, y0, h, len, cap = 0) => { // one course of stones around a block, `cap` = overhang
      const w = b.hx * 2 + cap * 2, d = b.hz * 2 + cap * 2, along = w >= d, L = along ? w : d, D = along ? d : w, n = max(1, Math.round(L / len)), cuts = [0]; for (let i = 1; i < n; i++) cuts.push((i + rand(-.16, .16)) / n * L); cuts.push(L);
      for (let i = 0; i < n; i++) { const l = cuts[i + 1] - cuts[i] - .012, c = (cuts[i] + cuts[i + 1]) / 2 - L / 2, st = stone(along ? l : D, h - .008, along ? D : l, cap ? .028 : .035, cap ? .022 : .016, cap ? 1 : 0); bag.add(st, mx(b.x + (along ? c : 0), y0 + h / 2, b.z + (along ? 0 : c), 0, rand(-.008, .008), cap ? rand(-.006, .006) : 0), rand(.86, 1.12) * (cap ? 1.1 : 1), random() * 255 | 0, gao); } };
    blocks.forEach((b, bi) => {
      const w = b.hx * 2, d = b.hz * 2, tall = b.h > 2;
      if (tall && abs(w - d) < .1) { // pier with plinth, shaft, capital and a fire bowl
        const c = (dx, y, h, q = 0) => course({ x: b.x, z: b.z, hx: b.hx + dx, hz: b.hz + dx }, y, h, q ? .85 : 3, 0); c(.1, 0, .34); c(.05, .34, .16);
        let y = .5, i = 0; while (y < b.h - .75) { const h = min(rand(.5, .72), b.h - .62 - y), n = i++ % 2; for (const s of [-1, 1]) { const st = n ? stone(w / 2 - .008, h - .008, d, .035, .02) : stone(w, h - .008, d / 2 - .008, .035, .02); bag.add(st, mx(b.x + (n ? s * w / 4 : 0), y + h / 2, b.z + (n ? 0 : s * d / 4)), rand(.86, 1.1), random() * 255 | 0, gao); } y += h; }
        c(.05, b.h - .62, .14); c(.12, b.h - .48, .2); c(.2, b.h - .28, .28); for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) bag.add(stone(.16, 3.4, .16, .05, .008), mx(b.x + sx * b.hx, 2.35, b.z + sz * b.hz), .95, 7, gao);
        torchAt.push([b.x, b.h + .72, b.z, 1.15]); props.add(GEO.brazier, mx(b.x, b.h + .72, b.z, 0, random() * 6, 0, 1.0));
        for (const s of [-1, 1]) banner(b.x + s * (b.hx + .09), 4.15, b.z, s * PI / 2, bi);
      } else if (tall) { let y = 0, i = 0; course({ ...b, hx: b.hx + .08, hz: b.hz + .08 }, 0, .3, 1.3); y = .3; while (y < b.h - .3) { const h = min(rand(.44, .6), b.h - .24 - y); course(b, y, h, i++ % 2 ? .95 : 1.25); y += h; } course(b, b.h - .24, .24, 1.1, .06);
        if (w > 4) { const n = 3; for (let i = 0; i < n; i++) for (const s of [-1, 1]) bag.add(stone(.3, b.h - .5, .16, .05, .02), mx(b.x + (i - 1) * w * .42, (b.h - .3) / 2 + .1, b.z + s * (b.hz + .03)), 1.02, 40 + i, gao); torchAt.push([b.x, b.h + .62, b.z, 1]); props.add(GEO.brazier, mx(b.x, b.h + .62, b.z, 0, 1, 0, .85)); } }
      else if (bi % 3 === 1 || max(w, d) < 3.5 && bi % 2) { // tomb: plinth, carved sides, heavy lid
        course(b, 0, .16, 9); const e = .05, L = max(w, d), along = w > d, D = min(w, d), B2 = { ...b, hx: b.hx - e, hz: b.hz - e }; course(B2, .16, b.h - .36, 9); const n = Math.round(L / .62);
        for (let i = 0; i <= n; i++) for (const s of [-1, 1]) { const c = (i / n - .5) * (L - .14), o = s * (D / 2 - e * .5), q = stone(.12, b.h - .36, e + .03, .02, .006); bag.add(q, mx(b.x + (along ? c : o), .16 + (b.h - .36) / 2, b.z + (along ? o : c), 0, along ? 0 : PI / 2), 1.12, i * 9, gao); if (i < n) { const m = c + (L - .14) / n / 2; for (const t of [-1, 1]) { const r = stone(.07, .30, e, .018, .004); const mm = mx(b.x + (along ? m + t * .115 : o), b.h - .42, b.z + (along ? o : m + t * .115), 0, along ? 0 : PI / 2).multiply(mx(0, 0, 0, 0, 0, (along ? 1 : -1) * t * .62)); bag.add(r, mm, 1.1, i * 5 + t, gao); } } }
        course(b, b.h - .2, .2, L > 4 ? 2.1 : 9, .045); bag.add(stone(along ? L * .8 : D * .5, .07, along ? D * .5 : L * .8, .03, .01, 1), mx(b.x, b.h + .015, b.z), 1.05, 99, gao);
      } else { const hs = random() < .5 ? [.36, .33, .3] : [.5, .49], k = (b.h - .16) / hs.reduce((a, c) => a + c); let y = 0; hs.forEach((h, i) => { course(b, y, h * k, i % 2 ? .82 : 1.05); y += h * k; }); course(b, b.h - .16, .16, .95, .035);
      }
      for (let i = 0; i < 7; i++) { const s = rand(.06, .22), a = rand(0, 6.28), ex = b.hx + s * .7, ez = b.hz + s * .7, t = max(abs(cos(a)) / ex, abs(sin(a)) / ez); bag.add(GEO.chunk, mx(b.x + cos(a) / t, s * .22, b.z + sin(a) / t, rand(0, 6), rand(0, 6), rand(0, 6), s * .9), rand(.8, 1.1), i * 31); }
    });
    for (let i = 0; i < 300; i++) { const s = rand(.03, .13), e = random() < .5; bag.add(GEO.chunk, mx(e ? rand(-26, 26) : (random() < .5 ? -1 : 1) * rand(23, 26), s * .25, e ? (random() < .5 ? -1 : 1) * rand(17.5, 20) : rand(-20, 20), rand(0, 6), rand(0, 6), rand(0, 6), s), rand(.7, 1.1), i); }
    g.add(bag.mesh(MM.stone));
    const inst = (geo, list, mat, shadow = true) => { const m = new T.InstancedMesh(GEO[geo], mat, list.length); list.forEach((q, i) => m.setMatrixAt(i, q)); m.castShadow = shadow; m.receiveShadow = shadow; m.matrixAutoUpdate = false; m.computeBoundingSphere(); g.add(m); return m; };
    // Ruined cloister walls round the courtyard, broken open toward the sunset.
    const bays = [[], [], [], []], pattern = [0, 0, 1, 3, 0, 2, 1, 0, 3, 1, 2, 0]; let pn = 0;
    const wall = (cx, cz, ry, len, low) => { const n = Math.round(len / 5.4), st = len / n, q = new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), ry); for (let i = 0; i < n; i++) { let k = pattern[pn++ % 12]; if (low && k !== 2 && i % 3 !== 0) k = i % 2 ? 1 : 2; const o = new T.Vector3((i + .5 - n / 2) * st, 0, 0).applyQuaternion(q); bays[k].push(new T.Matrix4().compose(new T.Vector3(cx + o.x, 0, cz + o.z), q, new T.Vector3(st / 5.4, rand(.96, 1.05), 1))); } };
    wall(0, -20.75, 0, 54, 0); wall(0, 20.75, PI, 54, 0); wall(-26.75, 0, PI / 2, 42, 1); wall(26.75, 0, -PI / 2, 42, 0); bays.forEach((l, i) => l.length && inst('bay' + i, l, MM.mason));
    for (const [x, z] of [[-26.9, -20.9], [26.9, -20.9], [-26.9, 20.9], [26.9, 20.9]]) { const b = Bag(); let y = 0; while (y < 8.5) { b.add(stone(2.3, .9, 2.3, .06, .05), mx(x, y + .45, z, 0, rand(-.02, .02)), rand(.9, 1.1), y * 9 | 0, gao); y += .9; } g.add(b.mesh(MM.mason)); }
    // Skyline: one great minster and a ring of gutted towers fading into the haze.
    const A = [], B = [], tw = (l, a, r, s, y = 0) => l.push(new T.Matrix4().compose(new T.Vector3(cos(a) * r * 1.15, y, sin(a) * r), new T.Quaternion().setFromEuler(new T.Euler(rand(-.03, .03), -a + PI / 2 + rand(-.5, .5), rand(-.04, .04))), new T.Vector3(s, s * rand(.85, 1.2), s)));
    for (let i = 0; i < 15; i++) { const a = i / 15 * 6.283 + rand(-.13, .13), r = rand(48, 88); tw(i % 3 === 1 ? A : B, a, r, rand(.75, 1.25), -1); } for (let i = 0; i < 16; i++) tw(i % 4 ? B : A, i / 16 * 6.283 + rand(-.1, .1), rand(95, 125), rand(1.1, 1.7), -3);
    const face = (x, z, s) => new T.Matrix4().compose(new T.Vector3(x, -1, z), new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), atan2(-x, -z)), new T.Vector3(s, s, s)); inst('towA', A, MM.mason, false); inst('towB', B, MM.mason, false); inst('minster', [face(7, -52, 1), face(-58, 40, .9)], MM.mason, false);
    burrows.forEach(([x, z]) => props.add(GEO.crater, mx(x, .02, z, 0, random() * 6, 0, 1.02)));
    for (const [x, z] of [[-25.8, -9.8], [25.8, 9.8], [-12.5, 19.75], [12.5, -19.75]]) { props.add(GEO.brazier, mx(x, 1.0, z, 0, 1, 0, 1.0)); torchAt.push([x, 1.0, z, 1]); }
    for (const [x, z, a] of [[-7, -19.7, 0], [8.4, 19.7, 0], [-25.75, 3, 1], [25.75, -2, 1], [18, -19.7, 0], [-17, 19.7, 0]]) for (let r = 0; r < 4; r++) for (let i = 0; i < 5 - r; i++) { const o = (i - (4 - r) / 2) * .5; props.add(GEO.sandbag, mx(x + (a ? 0 : o), .085 + r * .155, z + (a ? o : 0), rand(-.05, .05), (a ? PI / 2 : 0) + rand(-.14, .14), rand(-.06, .06), .92), rand(.8, 1.05)); }
    g.add(props.mesh(MM.prop)); if (flags.n) { const m = flags.mesh(MM.wave, false); g.add(m); }
    torchAt.forEach((t, i) => i < FIRES && U.uFire.value[i].set(t[0], t[1] + .55, t[2], 0)); burrows.forEach(([x, z], i) => torchAt.length + i < FIRES && U.uFire.value[torchAt.length + i].set(x, .7, z, 0));
    // Soft contact shade where blocks meet the floor.
    { const p = [], a = [], ix = []; for (const b of blocks) { const o = p.length / 3, e = .55; for (const [q, k] of [[0, .55], [e, 0]]) for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { p.push(b.x + sx * (b.hx + q), .006, b.z + sz * (b.hz + q)); a.push(k); } for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; ix.push(o + i, o + j, o + 4 + i, o + j, o + 4 + j, o + 4 + i); } } const q = new T.BufferGeometry(); q.setAttribute('position', new T.Float32BufferAttribute(p, 3)); q.setAttribute('a', new T.Float32BufferAttribute(a, 1)); q.setIndex(ix); const m = new T.Mesh(q, new T.ShaderMaterial({ side: T.DoubleSide, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1, blending: T.MultiplyBlending, vertexShader: 'attribute float a; varying float v; void main(){ v=a; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'varying float v; void main(){ gl_FragColor=vec4(vec3(1.-v*v*1.7),1.); }' })); m.renderOrder = 1; g.add(m); }
    blocksRef = blocks; warm();
  }
  let blocksRef = [];
  const flags = Object.assign(Bag(), { n: 0 });
  function banner(x, y, z, ry, i) { // torn cloth with a painted ember sigil, waves in the vertex shader
    flags.n++; const w = .92, h = 2.5, nx = 6, ny = 12, P = [], N = [], C = [], B = [], I = [], cut = Array.from({ length: nx + 1 }, () => rand(0, .5)); for (let j = 0; j <= ny; j++) for (let k = 0; k <= nx; k++) { const u = k / nx - .5, v = j / ny; P.push(u * w, -v * (h - cut[k] * (v > .7 ? 1 : 0)), 0); N.push(0, 0, 1); const e = abs(abs(u) * 2 * .55 + abs(v - .42) * 1.9 - .42) < .11 || hypot(u * w, (v - .42) * h) < .1, edge = abs(u) > .42, t = 1 - v * .35; C.push((e || edge ? .62 : .42) * t, (e || edge ? .42 : .085) * t, (e || edge ? .20 : .06) * t, 0); B.push(0, .95, .85, v); }
    for (let j = 0; j < ny; j++) for (let k = 0; k < nx; k++) { const q = j * (nx + 1) + k; I.push(q, q + nx + 1, q + 1, q + 1, q + nx + 1, q + nx + 2); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(N, 3)); g.setAttribute('aCol', new T.Float32BufferAttribute(C, 4)); g.setAttribute('aPbr', new T.Float32BufferAttribute(B, 4)); g.setIndex(I); flags.add(g, mx(x, y, z, 0, ry));
  }

  // ---------------------------------------------------------------- particles: one instanced draw for everything soft
  // Frames in the atlas: 0-3 smoke, 4-5 fire, 6 flash front, 7 flash side, 8 dot, 9 mist, 10 drops, 11 ring | decals 12 scorch, 13 bullet hole, 14 blood pool | 15 beam
  const NP = 760, NT = 420, CAP = NP + NT, pf = new Float32Array(NP * 20), pbuf = new Float32Array(CAP * 12), tbuf = new Float32Array(NT * 12), keys = new Float64Array(CAP); let pi = 0, nt = 0, pmesh, pattr;
  // p: 0-2 pos, 3-5 vel, 6 size, 7 grow, 8 life, 9 max, 10 frame, 11-13 rgb, 14 alpha, 15 additive, 16 gravity, 17 drag, 18 rotation, 19 spin (99 = stretch along velocity)
  function puff(x, y, z, vx, vy, vz, size, grow, life, frame, r, g, b, a, add = 0, grav = 0, drag = 0, spin = null) { const o = pi * 20; pi = (pi + 1) % NP; pf[o] = x; pf[o + 1] = y; pf[o + 2] = z; pf[o + 3] = vx; pf[o + 4] = vy; pf[o + 5] = vz; pf[o + 6] = size; pf[o + 7] = grow; pf[o + 8] = pf[o + 9] = life; pf[o + 10] = frame; pf[o + 11] = r; pf[o + 12] = g; pf[o + 13] = b; pf[o + 14] = a; pf[o + 15] = add; pf[o + 16] = grav; pf[o + 17] = drag; pf[o + 18] = random() * 6.28; pf[o + 19] = spin ?? rand(-.8, .8); }
  // A sprite that lives for this frame only. mode 0 faces the camera, 1 stretches along (dx,dy,dz), 2 lies on the ground.
  function glow(x, y, z, size, frame, r, g, b, a, add = 1, rot = 0, mode = 0, dx = 0, dy = 0, dz = 0) { if (nt >= NT) return; const o = nt++ * 12; tbuf[o] = x; tbuf[o + 1] = y; tbuf[o + 2] = z; tbuf[o + 3] = size; tbuf[o + 4] = mode === 1 ? dx : rot; tbuf[o + 5] = dy; tbuf[o + 6] = dz; tbuf[o + 7] = frame + mode * 32 + add * 128; tbuf[o + 8] = r; tbuf[o + 9] = g; tbuf[o + 10] = b; tbuf[o + 11] = a; }
  const ND = 120, NB = 40, dbuf = new Float32Array((ND + NB) * 12); let di = 0, nb = 0, dmesh, dattr;
  const chunks = [], shellsOut = []; let chunkMesh, caseMesh, ci = 0, si = 0; const obj = new T.Object3D();
  function quadGeo(buf) { const g = new T.InstancedBufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute([-.5, -.5, 0, .5, -.5, 0, .5, .5, 0, -.5, .5, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); const b = new T.InstancedInterleavedBuffer(buf, 12, 1); b.setUsage(T.DynamicDrawUsage); g.setAttribute('iA', new T.InterleavedBufferAttribute(b, 4, 0)); g.setAttribute('iB', new T.InterleavedBufferAttribute(b, 4, 4)); g.setAttribute('iC', new T.InterleavedBufferAttribute(b, 4, 8)); g.instanceCount = 0; return [g, b]; }
  function fxInit() {
    let g; [g, pattr] = quadGeo(pbuf);
    const m = new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.CustomBlending, blendEquation: T.AddEquation, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, uniforms: U,
      vertexShader: `attribute vec4 iA,iB,iC; varying vec2 vUv; varying vec4 vC; varying vec3 vW; varying float vAdd,vFr;
        void main(){ float f=iB.w; vAdd=step(127.5,f); f-=vAdd*128.; float mode=floor(f/32.+.001); f-=mode*32.; vFr=f; vC=iC; vec2 q=position.xy; vec3 c=iA.xyz,wp; vec3 rt=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]),up=vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1]);
          if(mode<.5){ float s=sin(iB.x),k=cos(iB.x); vec2 r=vec2(q.x*k-q.y*s,q.x*s+q.y*k)*iA.w; wp=c+rt*r.x+up*r.y; }
          else if(mode<1.5){ vec3 ax=iB.xyz; vec3 sd=normalize(cross(ax,c+ax*.5-cameraPosition)+vec3(1e-5)); wp=c+ax*(q.x+.5)+sd*q.y*iA.w; if(f>14.5) q=vec2(q.y,q.x); }
          else { float s=sin(iB.x),k=cos(iB.x); wp=c+vec3(q.x*k-q.y*s,0.,q.x*s+q.y*k)*iA.w; }
          vW=wp; vUv=(vec2(mod(f,4.),3.-floor(f/4.))+clamp(q+.5,.006,.994))/4.; vec4 v=viewMatrix*vec4(wp,1.); vC.a*=mode>.5&&mode<1.5?1.:smoothstep(.25,1.3,-v.z); gl_Position=projectionMatrix*v; }`,
      fragmentShader: `uniform sampler2D tFx; uniform float uHdr; varying vec2 vUv; varying vec4 vC; varying vec3 vW; varying float vAdd,vFr; ${FOG}
        void main(){ vec3 t=texture2D(tFx,vUv).rgb; float a=t.g*vC.a; if(vAdd<.5&&vFr<9.5) a*=smoothstep(-.02,.4,vW.y+.05); if(a<.003) discard; vec3 c=vC.rgb*t.r; if(vAdd>.5) c+=vC.rgb*t.b*vec3(1.,.8,.55)*1.2; float f=fogAmt(vW); c=vAdd>.5?c*(1.-f)*uHdr:mix(c,fogCol(vW),f);
          gl_FragColor=vec4(c,1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          if(uHdr<.5&&vAdd>.5){ vec3 k=vC.rgb/max(1.,max(vC.r,max(vC.g,vC.b))); float L=max(vC.r,max(vC.g,vC.b)); a=min(1.,a*clamp(L*1.1,1.,6.)); float hot=min(1.,pow(t.r,.5)*(1.1+min(L,4.)*.12)); vec3 q=mix(pow(k,vec3(.6)),vec3(1.,.95,.82),min(.6,t.b*.5)*step(k.b,k.r))*hot*(1.-f); gl_FragColor=vec4(q*a,a*hot*.85); return; }
          gl_FragColor=vec4(gl_FragColor.rgb*a,a*(1.-vAdd)); }` });
    pmesh = new T.Mesh(g, m); pmesh.frustumCulled = false; pmesh.renderOrder = 6; scene.add(pmesh);
    [g, dattr] = quadGeo(dbuf); // decals darken what is under them, so they work in any light
    dmesh = new T.Mesh(g, new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, blending: T.MultiplyBlending, uniforms: U,
      vertexShader: `attribute vec4 iA,iB,iC; varying vec2 vUv; varying vec4 vC; varying vec3 vW; void main(){ vec3 n=iB.xyz,t=abs(n.y)>.5?vec3(1,0,0):normalize(cross(vec3(0,1,0),n)),b=cross(n,t); float an=fract(iB.w)*6.2832,f=floor(iB.w),s=sin(an),k=cos(an); vec2 q=position.xy,r=vec2(q.x*k-q.y*s,q.x*s+q.y*k)*iA.w; vec3 wp=iA.xyz+n*.012+t*r.x+b*r.y; vW=wp; vC=iC; vUv=(vec2(mod(f,4.),3.-floor(f/4.))+clamp(q+.5,.006,.994))/4.; gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.); }`,
      fragmentShader: `uniform sampler2D tFx; varying vec2 vUv; varying vec4 vC; varying vec3 vW; ${FOG} void main(){ vec3 t=texture2D(tFx,vUv).rgb; float a=t.g*vC.a*(1.-fogAmt(vW)); gl_FragColor=vec4(mix(vec3(1.),vC.rgb*(.5+t.r*.7),a),1.); }` })); dmesh.frustumCulled = false; dmesh.renderOrder = 2; scene.add(dmesh);
    chunkMesh = new T.InstancedMesh(GEO.chunk, MM.prop, 48); caseMesh = new T.InstancedMesh(GEO.casing, MM.prop, 40); for (const [q, l] of [[chunkMesh, chunks], [caseMesh, shellsOut]]) { q.frustumCulled = false; q.castShadow = q === chunkMesh; obj.scale.setScalar(0); obj.updateMatrix(); for (let i = 0; i < q.count; i++) { q.setMatrixAt(i, obj.matrix); l.push({ life: 0 }); } scene.add(q); }
    // Embers and ash drifting past the camera, animated entirely on the GPU.
    const n = 190, p = new Float32Array(n * 4); for (let i = 0; i < n * 4; i++) p[i] = random(); const eg = new T.BufferGeometry(); eg.setAttribute('position', new T.Float32BufferAttribute(new Float32Array(n * 3), 3)); eg.setAttribute('s', new T.BufferAttribute(p, 4));
    ash = new T.Points(eg, new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, uniforms: { ...U, uPx: { value: 500 } }, vertexShader: `attribute vec4 s; uniform float uTime,uPx; varying vec3 vC; varying float vA; void main(){ float hot=step(.62,s.w); vec3 b=vec3(26.,9.,26.); vec3 p=s.xyz*b+vec3(uTime*(.5+s.w*.7)+sin(uTime*.9+s.x*40.)*.5,uTime*(hot>.5?.45:-.28)*(.6+s.y),uTime*.22+cos(uTime*.7+s.z*50.)*.5); vec3 c=vec3(cameraPosition.x,4.,cameraPosition.z); p=mod(p-c+b*.5,b)-b*.5+c; vec4 v=viewMatrix*vec4(p,1.); float d=-v.z; vA=smoothstep(.6,2.2,d)*smoothstep(13.,7.,d)*(.55+.45*sin(uTime*7.*s.w+s.x*60.)); vC=mix(vec3(.055,.05,.05),vec3(5.,1.5,.35),hot); if(hot<.5) vA*=.8; gl_Position=projectionMatrix*v; gl_PointSize=clamp((hot>.5?.017:.024)*(.5+s.z)*uPx/max(d,.1),1.,9.); }`, fragmentShader: `varying vec3 vC; varying float vA; void main(){ float r=length(gl_PointCoord-.5)*2.,a=smoothstep(1.,.2,r)*vA; gl_FragColor=vec4(vC,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      gl_FragColor=vec4(gl_FragColor.rgb*a,a*step(vC.r,1.)); }` })); ash.frustumCulled = false; ash.renderOrder = 7; scene.add(ash);
  }
  let ash;
  function decal(x, y, z, nx, ny, nz, size, frame, r, g, b, a) { const o = di * 12; di = (di + 1) % ND; dbuf[o] = x + nx * di * .00012; dbuf[o + 1] = y + ny * di * .00012; dbuf[o + 2] = z + nz * di * .00012; dbuf[o + 3] = size; dbuf[o + 4] = nx; dbuf[o + 5] = ny; dbuf[o + 6] = nz; dbuf[o + 7] = frame + random() * .999; dbuf[o + 8] = r; dbuf[o + 9] = g; dbuf[o + 10] = b; dbuf[o + 11] = a; }
  function blob(x, z, size, a) { if (nb >= NB) return; const o = (ND + nb++) * 12; dbuf[o] = x; dbuf[o + 1] = 0; dbuf[o + 2] = z; dbuf[o + 3] = size; dbuf[o + 4] = 0; dbuf[o + 5] = 1; dbuf[o + 6] = 0; dbuf[o + 7] = 8; dbuf[o + 8] = 0; dbuf[o + 9] = 0; dbuf[o + 10] = 0; dbuf[o + 11] = a; }
  const pool6 = (l, i) => l[i % l.length];
  function debris(x, y, z, n, v, s) { for (let i = 0; i < n; i++) { const c = pool6(chunks, ci++), a = rand(0, 6.28), q = rand(.3, 1) * v; c.x = x; c.y = y + .1; c.z = z; c.vx = cos(a) * q; c.vz = sin(a) * q; c.vy = rand(.4, 1.1) * v; c.s = s * rand(.5, 1.5); c.r = random() * 6; c.w = rand(-9, 9); c.life = rand(1.6, 3); } }
  function casing(x, y, z, yaw, big) { const c = pool6(shellsOut, si++), rx = cos(yaw), rz = -sin(yaw), v = rand(1.6, 2.8); c.x = x; c.y = y; c.z = z; c.vx = rx * v + rand(-.4, .4); c.vz = rz * v + rand(-.4, .4); c.vy = rand(1.6, 2.8); c.s = big; c.r = random() * 6; c.w = rand(-22, 22); c.life = 2.6; }
  function tumble(l, mesh, dt, r) { let live = false; for (let i = 0; i < l.length; i++) { const c = l[i]; if (c.life <= 0) continue; live = true; c.life -= dt; c.vy -= 13 * dt; c.x += c.vx * dt; c.y += c.vy * dt; c.z += c.vz * dt; const f = r * c.s; if (c.y < f) { c.y = f; if (c.vy < -1.2) c.vy *= -.35; else c.vy = 0; c.vx *= .6; c.vz *= .6; c.w *= .6; } c.r += c.w * dt; obj.position.set(c.x, c.y, c.z); obj.rotation.set(c.r, c.r * .7 + i, c.w ? c.r * .3 : 0); obj.scale.setScalar(c.life > 0 ? c.s * min(1, c.life * 4) : 0); obj.updateMatrix(); mesh.setMatrixAt(i, obj.matrix); } if (live) mesh.instanceMatrix.needsUpdate = true; }
  function sparks(x, y, z, n, v, life = .28, r = 6, g = 2.6, b = .7) { for (let i = 0; i < n; i++) { const a = rand(0, 6.28), q = rand(.3, 1) * v; puff(x, y, z, cos(a) * q, rand(-.2, 1) * v * .8, sin(a) * q, rand(.012, .026), 0, life * rand(.5, 1.3), 8, r, g, b, 1, 1, 11, 1.2, 99); } }
  function smoke(x, y, z, n, v, size, life, c = .16, a = .5, up = .6, spread = .1) { for (let i = 0; i < n; i++) { const t = c * rand(.75, 1.3); puff(x + rand(-spread, spread), y + rand(-spread, spread) * .6, z + rand(-spread, spread), rand(-v, v), up * rand(.4, 1.3), rand(-v, v), size * rand(.7, 1.3), size * 1.6, life * rand(.7, 1.3), random() * 4 | 0, t * 1.08, t * .97, t * .88, a, 0, -.15, 1.8); } }
  function blood(x, y, z, n, v, big = 1) { for (let i = 0; i < n; i++) puff(x, y, z, rand(-v, v), rand(-.1, 1) * v, rand(-v, v), rand(.12, .28) * big, .8 * big, rand(.25, .5), 9, .20, .012, .008, .75, 0, 3, 2.5); for (let i = 0; i < n * 1.4; i++) puff(x, y, z, rand(-v, v) * 1.5, rand(0, 1.3) * v, rand(-v, v) * 1.5, rand(.2, .5) * big, .5, rand(.3, .55), 10, .16, .008, .005, .95, 0, 8, .6); }
  // Which face of which block a point lies on, for bullet holes.
  function faceAt(x, y, z) { if (y < .08) return [0, 1, 0]; for (const b of blocksRef) { const dx = x - b.x, dz = z - b.z; if (abs(dx) < b.hx + .12 && abs(dz) < b.hz + .12 && y < b.h + .12) { const px = b.hx - abs(dx), pz = b.hz - abs(dz), py = b.h - y; return py < px && py < pz ? [0, 1, 0] : px < pz ? [Math.sign(dx), 0, 0] : [0, 0, Math.sign(dz)]; } } return null; }
  function explode(x, y, z, r, near) {
    const s = r / 4.5; boomLight.position.set(x, y + 1.1, z); boomLight.intensity = 190; booms.push({ x, y, z, r, t: 0 }); lastBoom = { x, y, z, t: clock };
    for (let i = 0; i < 16; i++) { const a = rand(0, 6.28), v = rand(.5, 4.4) * s; puff(x + cos(a) * .3, y + rand(.1, .7), z + sin(a) * .3, cos(a) * v, rand(.6, 4) * s, sin(a) * v, rand(.8, 1.7) * s, 4.4 * s, rand(.28, .62), 4 + (random() * 2 | 0), 7, 2.5, .6, .9, 1, -1, 3.2); }
    for (let i = 0; i < 15; i++) { const a = rand(0, 6.28), v = rand(.5, 3.6) * s, t = rand(.035, .10); puff(x + cos(a) * .4, y + rand(.2, .9), z + sin(a) * .4, cos(a) * v, rand(.8, 3) * s, sin(a) * v, rand(1, 1.8) * s, 1.9 * s, rand(1.2, 2.7), random() * 4 | 0, t * 1.1, t, t * .92, .8, 0, -.6, 2); }
    for (let i = 0; i < 12; i++) { const a = i / 12 * 6.28; puff(x + cos(a) * .5, .15, z + sin(a) * .5, cos(a) * 7 * s, .3, sin(a) * 7 * s, .8 * s, 2.4 * s, rand(.6, 1.1), random() * 4 | 0, .20, .17, .145, .42, 0, 0, 3.4); }
    sparks(x, y + .3, z, 34, 13 * s, .6); debris(x, y, z, 14, 6 * s, .17); decal(x, 0, z, 0, 1, 0, r * 1.25, 12, .10, .09, .085, .92); shake = max(shake, .55 / (1 + near * .12));
  }
  let lastBoom = { t: -9 }; const heroGun = { x: 0, y: 0, z: 0, ok: false };
  function shot(e, mine, k) {
    const dx0 = e.a - e.x, dy0 = e.b - e.y, dz0 = e.c - e.z; let x = e.x, y = e.y, z = e.z; const g = k.gun | 0;
    if (mine && heroGun.ok) { x = heroGun.x; y = heroGun.y; z = heroGun.z; }
    const dx = e.a - x, dy = e.b - y, dz = e.c - z, L = hypot(dx, dy, dz) || 1, ux = dx / L, uy = dy / L, uz = dz / L;
    const len = min(L, mine ? (g === 2 ? L : 7) : 5), sp = mine ? 210 : 120, w = mine ? (g === 2 ? .05 : g === 4 ? .042 : .03) : .05, t = max(.02, min((L - len) / sp, .2) + .02);
    if (g === 2 && mine) { puff(x, y, z, ux * L * 60, uy * L * 60, uz * L * 60, .05, 0, .13, 15, 3, 2.3, 1.4, .9, 1, 0, 0, 97); for (let i = 1; i < 9; i++) smoke(x + dx * i / 14, y + dy * i / 14, z + dz * i / 14, 1, .05, .07, .5, .4, .14, .05, 0); }
    else { const o = pi * 20; puff(x, y, z, ux * sp, uy * sp, uz * sp, w, 0, t, 7, mine ? 7 : 9, mine ? 3.6 : 1.5, mine ? 1.3 : .35, 1, 1, 0, 0, 98); pf[o + 7] = len; }
    if (mine && clock - lastShot < .001) return; if (mine) lastShot = clock; // pellets share one flash
    const big = mine ? [1, 1.7, 1.5, .75, 1.25, 1.6][g] : 1; flash.position.set(x + ux * .3, y + .1, z + uz * .3); flash.intensity = mine ? 13 * big : 9;
    puff(x + ux * .05, y + uy * .05, z + uz * .05, 0, 0, 0, .34 * big, 1.5, .045, 6, 6, 3.1, 1.1, 1, 1); const o = pi * 20; puff(x, y, z, ux, uy, uz, .2 * big, 0, .045, 7, 7, 3.4, 1.2, 1, 1, 0, 0, 98); pf[o + 7] = .55 * big;
    smoke(x + ux * .3, y + uy * .3, z + uz * .3, g === 4 ? 1 : 2, .25, .10 * big, .55, .28, .20, .5, .03);
    if (mine) { const h = hero; h.kick = min(1.6, h.kick + [.38, 1.3, 1.2, .7, .3, 1.5][g]); h.fired = 1.1; if (g !== 5 && g !== 2) { const yaw = h.yaw; casing(x - ux * .55 + cos(yaw) * .06, y - .02, z - uz * .55 - sin(yaw) * .06, yaw, g === 1 ? 1.7 : g === 3 ? .8 : 1.15); } if (g === 5) smoke(x - ux * 1.4, y, z - uz * 1.4, 9, 1.4, .3, 1.1, .3, .5, .5, .2); shake = max(shake, [.012, .06, .05, .014, .02, .10][g]); }
  }
  let lastShot = -1;
  function event(e, k, nearFn) {
    if (!ready) return; const near = () => typeof nearFn === 'function' ? nearFn(e) : +nearFn || 0, { x, y, z } = e;
    switch (e.kind) {
      case 1: shot(e, true, k); break;
      case 2: { shot(e, false, {}); let b = null, bd = 2.2; for (const r of rigs) if (r.live) { const d = hypot(r.x - x, r.z - z); if (d < bd) { bd = d; b = r; } } if (b) { b.kick = min(1.2, b.kick + .5); b.fired = .8; } break; }
      case 3: { blood(x, y, z, 5, 1.5); if (random() < .45) decal(x + rand(-.6, .6), 0, z + rand(-.6, .6), 0, 1, 0, rand(.4, 1), 14, .30, .035, .025, .85); let b = null, bd = 1.3; for (const r of rigs) if (r.live) { const d = hypot(r.x - x, r.z - z); if (d < bd) { bd = d; b = r; } } if (b) { b.hx = e.a; b.hz = e.c; b.hy = y; b.flinch = 1; } break; }
      case 4: { const n = faceAt(x, y, z); smoke(x, y, z, 3, .5, .13, .7, .30, .5, .5, .03); sparks(x, y, z, 5, 4, .2); if (random() < .5) debris(x, y, z, 1, 2, .05); if (n) decal(x, y < .08 ? 0 : y, z, ...n, rand(.16, .26), 13, .26, .24, .22, .95); if (k.gun === 1 && random() < .3) shake = max(shake, .01); break; }
      case 5: blood(x, y, z, 9, 2.2, e.a >= 4 ? 1.7 : 1.2); decal(x, 0, z, 0, 1, 0, e.a >= 4 ? 3.4 : 2.1, 14, .26, .03, .02, .92); break;
      case 6: explode(x, y, z, e.a || 4, near()); break;
      case 11: shake = max(shake, .055); hero && (hero.flinch = 1); break;
      case 12: smoke(x, .5, z, 6, .7, .25, .8, .28, .4, .4, .4); debris(x, .6, z, 3, 1.6, .05); shake = max(shake, .06); break;
      case 13: smoke(x, .15, z, 5, .9, .28, .7, .26, .36, .25, .3); break; case 28: smoke(x, 1.0, z, 4, .7, .2, .6, .28, .35, .2, .3); break;
      case 14: heat = 1.6; for (const [bx, bz] of burrowAt) { smoke(bx, .3, bz, 7, 1.2, .7, 2.2, .10, .6, 2.4, .6); for (let i = 0; i < 6; i++) puff(bx + rand(-.6, .6), .2, bz + rand(-.6, .6), rand(-.5, .5), rand(2, 5), rand(-.5, .5), rand(.6, 1.2), 1.2, rand(.5, 1), 4 + (i & 1), 5, 1.4, .3, .8, 1, -1, 1); sparks(bx, .4, bz, 12, 7, 1); } shake = max(shake, .05); break;
      case 16: blood(x, 1.1, z, 9, 1.8, 1.2); decal(x, 0, z, 0, 1, 0, 1.8, 14, .28, .03, .02, .9); break;
      case 18: blood(x, 1.3, z, 26, 3.4, 1.7); decal(x, 0, z, 0, 1, 0, 3.6, 14, .24, .025, .018, .95); for (let i = 0; i < 4; i++) decal(x + rand(-1.6, 1.6), 0, z + rand(-1.6, 1.6), 0, 1, 0, rand(.6, 1.3), 14, .26, .03, .02, .9); shake = max(shake, .12); lastSaw = clock; break;
      case 19: hero && (hero.swing = 1); break;
      case 21: { let b = null, bd = 3; for (const r of rigs) if (r.live) { const d = hypot(r.x - x, r.z - z); if (d < bd) { bd = d; b = r; } } if (b) { b.kick = 1.6; b.fired = 1; const u = b.yaw; smoke(x + sin(u) * 1.5, y, z + cos(u) * 1.5, 9, 1.2, .4, 1.3, .25, .55, .5, .3); } puff(x, y, z, 0, 0, 0, 1, 2, .07, 6, 7, 3, 1, 1, 1); flash.position.set(x, y, z); flash.intensity = 22; break; }
      case 22: hero && (hero.toss = 1); break;
      case 23: { const c = LOOT[e.a | 0]?.c || [3, 2, .6]; for (let i = 0; i < 14; i++) { const a = rand(0, 6.28); puff(x + cos(a) * .4, rand(.2, 1.4), z + sin(a) * .4, cos(a) * .5, rand(.8, 2.4), sin(a) * .5, rand(.03, .07), 0, rand(.4, .9), 8, ...c, 1, 1, -1, .5); } break; }
      case 24: blood(x, y, z, 5, 2.2); sparks(x, y, z, 6, 4, .25); break;
      case 25: smoke(x, .25, z, 9, 1.2, .5, 1.3, .13, .6, 1.4, .5); debris(x, .1, z, 7, 3.6, .11); sparks(x, .3, z, 8, 4, .7); shake = max(shake, .03 / (1 + near() * .2)); break;
      case 27: smoke(x, y, z, 1, .2, .1, .4, .3, .3, .2, 0); break;
      case 30: { const c = LOOT[e.a | 0]?.c || [3, 2, .6]; smoke(x, .15, z, 10, 1.8, .5, 1.1, .26, .5, .4, .4); debris(x, .05, z, 5, 2.4, .07); for (let i = 0; i < 10; i++) { const a = rand(0, 6.28); puff(x, .15, z, cos(a) * 3, rand(.5, 2), sin(a) * 3, .04, 0, .6, 8, ...c, 1, 1, 6, 1, 99); } shake = max(shake, .05 / (1 + near() * .2)); break; }
      case 31: { for (const r of rigs) if (r.live && hypot(r.x - x, r.z - z) < 1.2) r.snarl = 1; break; }
      case 32: if (e.a === 1 || e.a >= 14) smoke(x, .06, z, e.a >= 14 ? 3 : 1, .4, .16, .6, .26, .26, .2, .1); if (e.a === 15) shake = max(shake, .03 / (1 + near() * .15)); break;
      case 33: for (let i = 0; i < 18; i++) { const a = rand(0, 6.28); puff(x, 1.25, z, cos(a) * 3, rand(0, 3), sin(a) * 3, .04, 0, rand(.3, .7), 8, .8, 2.6, 5, 1, 1, 9, 1, 99); } debris(x, 1.2, z, 6, 2.6, .06); shake = max(shake, .07); break;
      case 34: hero && (hero.swap = 1); break;
    }
  }
  let lastSaw = -9;
  function particles(dt) {
    const cx = cam.position.x, cy = cam.position.y, cz = cam.position.z; let n = 0;
    for (let i = 0; i < NP; i++) {
      const o = i * 20; let life = pf[o + 8]; if (life <= 0) continue; const mode = pf[o + 19], born = life === pf[o + 9]; life = pf[o + 8] = life - dt; if (life <= 0 && !born) continue;
      const drag = exp(-pf[o + 17] * dt), k = clamp(1 - life / pf[o + 9], 0, 1), q = n * 12;
      if (mode < 96) { pf[o + 3] *= drag; pf[o + 5] *= drag; pf[o + 4] = pf[o + 4] * drag - pf[o + 16] * dt; pf[o] += pf[o + 3] * dt; pf[o + 1] += pf[o + 4] * dt; pf[o + 2] += pf[o + 5] * dt; pf[o + 6] += pf[o + 7] * dt * (1 - k * .6); pf[o + 18] += pf[o + 19] * dt; if (pf[o + 1] < .02 && pf[o + 16] > 0) { pf[o + 1] = .02; pf[o + 4] *= -.3; } }
      else if (mode === 99) { pf[o + 3] *= drag; pf[o + 5] *= drag; pf[o + 4] = pf[o + 4] * drag - pf[o + 16] * dt; pf[o] += pf[o + 3] * dt; pf[o + 1] += pf[o + 4] * dt; pf[o + 2] += pf[o + 5] * dt; if (pf[o + 1] < .02) { pf[o + 1] = .02; pf[o + 4] *= -.4; } }
      else if (mode === 98 && !born) { pf[o] += pf[o + 3] * dt; pf[o + 1] += pf[o + 4] * dt; pf[o + 2] += pf[o + 5] * dt; }
      const x = pf[o], y = pf[o + 1], z = pf[o + 2], add = pf[o + 15], fade = add ? (mode >= 97 ? 1 - k * .5 : 1 - k * k) : min(1, k * 7 + .25) * (1 - k) * (1 + k * .5);
      pbuf[q] = x; pbuf[q + 1] = y; pbuf[q + 2] = z; pbuf[q + 3] = pf[o + 6];
      if (mode >= 96) { const s = mode === 99 ? .035 : mode === 98 ? pf[o + 7] / (hypot(pf[o + 3], pf[o + 4], pf[o + 5]) || 1) : 1 / 60; pbuf[q + 4] = pf[o + 3] * s; pbuf[q + 5] = pf[o + 4] * s; pbuf[q + 6] = pf[o + 5] * s; } else { pbuf[q + 4] = pf[o + 18]; pbuf[q + 5] = pbuf[q + 6] = 0; }
      pbuf[q + 7] = pf[o + 10] + (mode >= 96 ? 32 : 0) + add * 128; pbuf[q + 8] = pf[o + 11]; pbuf[q + 9] = pf[o + 12]; pbuf[q + 10] = pf[o + 13]; pbuf[q + 11] = pf[o + 14] * fade; n++;
    }
    pbuf.set(tbuf.subarray(0, nt * 12), n * 12); n += nt; nt = 0;
    // Back to front, so smoke hides the fire behind it.
    for (let i = 0; i < n; i++) { const o = i * 12, d = min(400, hypot(pbuf[o] - cx, pbuf[o + 1] - cy, pbuf[o + 2] - cz)); keys[i] = Math.round((400 - d) * 1000) * 2048 + i; }
    const ks = keys.subarray(0, n).sort(); for (let i = 0; i < n; i++) { const s = (ks[i] % 2048) * 12, o = i * 12; for (let j = 0; j < 12; j++) sorted[o + j] = pbuf[s + j]; }
    pattr.array.set(n ? sorted.subarray(0, n * 12) : sorted.subarray(0, 0)); pattr.clearUpdateRanges(); pattr.addUpdateRange(0, n * 12); pattr.needsUpdate = n > 0; pmesh.geometry.instanceCount = n;
    dattr.needsUpdate = true; dmesh.geometry.instanceCount = ND + nb; for (let i = nb; i < NB; i++) dbuf[(ND + i) * 12 + 11] = 0; nb = 0;
    tumble(chunks, chunkMesh, dt, .25); tumble(shellsOut, caseMesh, dt, .012);
    for (let i = booms.length - 1; i >= 0; i--) { const b = booms[i]; b.t += dt; const k = b.t / .38; if (k > 1) { booms.splice(i, 1); continue; } glow(b.x, .12, b.z, b.r * 2.4 * sqrt(k), 11, 3, 1.5, .7, (1 - k) * .55, 1, 0, 2); if (k < .3) glow(b.x, b.y + .6, b.z, b.r * 1.5, 8, 10, 5, 2, 1 - k * 3); }
  }
  const sorted = new Float32Array(CAP * 12);

  // ---------------------------------------------------------------- post-processing
  let rtMain, rtAO, rtAO2, mips = [], fsScene, fsCam, fsMesh, PM = {};
  const pass = (frag, uni, o = {}) => new T.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: uni, vertexShader: 'varying vec2 vUv; void main(){ vUv=position.xy*.5+.5; gl_Position=vec4(position.xy,0.,1.); }', fragmentShader: frag, ...o });
  function postInit() {
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)); fsMesh = new T.Mesh(g); fsMesh.frustumCulled = false; fsScene = new T.Scene(); fsScene.add(fsMesh); fsCam = new T.Camera();
    const t = () => ({ value: null }), px = () => ({ value: new T.Vector2() });
    PM.pre = pass(`varying vec2 vUv; uniform sampler2D t; uniform vec2 px; void main(){ vec3 s=vec3(0.); float w=0.; for(int i=0;i<4;i++){ vec2 o=vec2(float(i%2)*2.-1.,float(i/2)*2.-1.)*px*.9; vec3 c=min(texture2D(t,vUv+o).rgb,vec3(24.)); float k=1./(1.+max(c.r,max(c.g,c.b))); s+=c*k; w+=k; } s/=w; float l=max(s.r,max(s.g,s.b)); gl_FragColor=vec4(s*max(0.,l-.95)/max(l,1e-4)*smoothstep(.95,1.6,l)+s*.012,1.); }`, { t: t(), px: px() });
    PM.down = pass('varying vec2 vUv; uniform sampler2D t; uniform vec2 px; void main(){ gl_FragColor=vec4((texture2D(t,vUv).rgb*4.+texture2D(t,vUv+px).rgb+texture2D(t,vUv-px).rgb+texture2D(t,vUv+vec2(px.x,-px.y)).rgb+texture2D(t,vUv+vec2(-px.x,px.y)).rgb)/8.,1.); }', { t: t(), px: px() });
    PM.up = pass('varying vec2 vUv; uniform sampler2D t; uniform vec2 px; void main(){ vec3 s=(texture2D(t,vUv+vec2(px.x,0.)).rgb+texture2D(t,vUv-vec2(px.x,0.)).rgb+texture2D(t,vUv+vec2(0.,px.y)).rgb+texture2D(t,vUv-vec2(0.,px.y)).rgb)*2.+texture2D(t,vUv+px).rgb+texture2D(t,vUv-px).rgb+texture2D(t,vUv+vec2(px.x,-px.y)).rgb+texture2D(t,vUv+vec2(-px.x,px.y)).rgb; gl_FragColor=vec4(s/12.,1.); }', { t: t(), px: px() }, { blending: T.AdditiveBlending, transparent: true });
    PM.ao = pass(`varying vec2 vUv; uniform sampler2D tD; uniform vec2 px; uniform vec4 pj; uniform vec2 nf; float vz(vec2 u){ float d=texture2D(tD,u).r*2.-1.; return 2.*nf.x*nf.y/(nf.y+nf.x-d*(nf.y-nf.x)); } vec3 vp(vec2 u){ float z=vz(u); return vec3((u*2.-1.)*pj.xy*z,-z); }
      void main(){ vec3 p=vp(vUv); if(p.z<-60.){ gl_FragColor=vec4(1.); return; } vec3 r=vp(vUv+vec2(px.x,0.)),l=vp(vUv-vec2(px.x,0.)),u=vp(vUv+vec2(0.,px.y)),d=vp(vUv-vec2(0.,px.y)); vec3 dx=abs(r.z-p.z)<abs(p.z-l.z)?r-p:p-l,dy=abs(u.z-p.z)<abs(p.z-d.z)?u-p:p-d; vec3 n=normalize(cross(dx,dy));
        float an=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))*6.2832,s=0.; float rad=.75; vec2 sc=rad/(pj.xy*-p.z)*.5; for(int i=0;i<11;i++){ float k=(float(i)+.5)/11.; float a=an+float(i)*2.39996; vec2 q=vUv+vec2(cos(a),sin(a))*sqrt(k)*k*sc; vec3 v=vp(q)-p; float dd=dot(v,v); s+=max(0.,dot(v,n)-.02-.0015*-p.z)/(dd+.03)*max(0.,1.-dd/(rad*rad)); }
        gl_FragColor=vec4(clamp(1.-s*rad*.36,0.,1.),0.,0.,1.); }`, { tD: t(), px: px(), pj: { value: new T.Vector4() }, nf: { value: new T.Vector2() } });
    PM.blur = pass('varying vec2 vUv; uniform sampler2D t,tD; uniform vec2 px; void main(){ float d=texture2D(tD,vUv).r,s=0.,w=0.; for(int i=-2;i<3;i++) for(int j=-2;j<3;j++){ vec2 u=vUv+vec2(float(i),float(j))*px; float k=step(abs(texture2D(tD,u).r-d),.0016*(1.-d)*18.+1e-5)+.001; s+=texture2D(t,u).r*k; w+=k; } gl_FragColor=vec4(s/w,0.,0.,1.); }', { t: t(), tD: t(), px: px() });
    PM.out = pass(`varying vec2 vUv; uniform sampler2D t,tB,tA; uniform float uAO,uTime,uHurt,uShaft; uniform vec2 uSun; 
      vec3 aces(vec3 v){ v=mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777)*v; vec3 a=v*(v+.0245786)-.000090537,b=v*(.983729*v+.4329510)+.238081; return clamp(mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602)*(a/b),0.,1.); }
      void main(){ vec3 c=texture2D(t,vUv).rgb; if(uAO>.5) c*=mix(1.,texture2D(tA,vUv).r,.85); vec3 b=texture2D(tB,vUv).rgb; c+=b*.16;
        if(uShaft>.01){ vec2 d=(uSun-vUv)/14.; vec2 u=vUv+d*fract(sin(dot(gl_FragCoord.xy,vec2(12.9,78.2)))*43758.5); vec3 s=vec3(0.); float w=1.; for(int i=0;i<12;i++){ s+=min(texture2D(tB,u).rgb,vec3(3.))*w; w*=.9; u+=d; } c+=s*uShaft*vec3(1.,.72,.45)*.022; }
        c=aces(c*2.3); float l=dot(c,vec3(.2126,.7152,.0722)); c=mix(vec3(l),c,.86); c=mix(c*vec3(.90,.99,1.10),c*vec3(1.07,1.,.90),smoothstep(.05,.6,l)); c=pow(c,vec3(1./2.2)); c=mix(c,c*c*(3.-2.*c),.32);
        vec2 q=vUv-.5; float v=1.-dot(q,q)*.95; c*=mix(1.,v,.75); c+=(fract(sin(dot(gl_FragCoord.xy+fract(uTime)*91.7,vec2(12.9898,78.233)))*43758.5453)-.5)*.028*(1.-l*.6); gl_FragColor=vec4(c,1.); }`, { t: t(), tB: t(), tA: t(), uAO: { value: 0 }, uTime: U.uTime, uHurt: { value: 0 }, uShaft: { value: 0 }, uSun: { value: new T.Vector2() } });
  }
  function targets() {
    for (const r of [rtMain, rtAO, rtAO2, ...mips]) r?.dispose(); mips = []; rtMain = rtAO = rtAO2 = null; if (!level || !ready) return; const s = R.getDrawingBufferSize(new T.Vector2()), w = max(2, s.x), h = max(2, s.y), o = { type: T.HalfFloatType, depthBuffer: false, minFilter: T.LinearFilter, magFilter: T.LinearFilter };
    rtMain = new T.WebGLRenderTarget(w, h, { ...o, depthBuffer: true, samples: coarse ? 2 : 4 }); if (level > 1) { rtMain.depthTexture = new T.DepthTexture(w, h, T.UnsignedIntType); const a = { ...o, type: T.UnsignedByteType }; rtAO = new T.WebGLRenderTarget(w >> 1, h >> 1, a); rtAO2 = new T.WebGLRenderTarget(w >> 1, h >> 1, a); }
    let a = max(1, w >> 1), b = max(1, h >> 1); for (let i = 0; i < 6 && (!i || min(a, b) > 6); i++) { mips.push(new T.WebGLRenderTarget(a, b, o)); a = max(1, a >> 1); b = max(1, b >> 1); }
  }
  function blit(m, to, src, sw, sh) { fsMesh.material = m; if (src !== undefined) m.uniforms.t.value = src; if (m.uniforms.px) m.uniforms.px.value.set(1 / sw, 1 / sh); R.setRenderTarget(to); R.render(fsScene, fsCam); }
  const v3 = new T.Vector3();
  function draw() {
    R.info.reset(); R.shadowMap.autoUpdate = false; if (level > 1 && !coarse || (odd = !odd)) R.shadowMap.needsUpdate = true; if (!level || !rtMain) { R.setRenderTarget(null); R.render(scene, cam); return; }
    const w = rtMain.width, h = rtMain.height; R.setRenderTarget(rtMain); R.render(scene, cam); R.autoClear = false;
    if (rtAO) { const e = cam.projectionMatrix.elements; PM.ao.uniforms.tD.value = PM.blur.uniforms.tD.value = rtMain.depthTexture; PM.ao.uniforms.pj.value.set(1 / e[0], 1 / e[5], 0, 0); PM.ao.uniforms.nf.value.set(cam.near, cam.far); blit(PM.ao, rtAO, undefined, w, h); blit(PM.blur, rtAO2, rtAO.texture, w / 2, h / 2); }
    blit(PM.pre, mips[0], rtMain.texture, w, h); for (let i = 1; i < mips.length; i++) blit(PM.down, mips[i], mips[i - 1].texture, mips[i - 1].width, mips[i - 1].height); for (let i = mips.length - 1; i > 0; i--) blit(PM.up, mips[i - 1], mips[i].texture, mips[i].width, mips[i].height);
    const u = PM.out.uniforms; u.tB.value = mips[0].texture; u.tA.value = rtAO2?.texture || null; u.uAO.value = rtAO ? 1 : 0; u.uShaft.value = 0; if (level > 1) { v3.copy(SUNFLAT).multiplyScalar(100).add(cam.position); v3.y += 6; const f = v3.clone().sub(cam.position).normalize().dot(cam.getWorldDirection(tmpA)); if (f > .1) { v3.project(cam); u.uSun.value.set(v3.x * .5 + .5, v3.y * .5 + .5); u.uShaft.value = smooth(.1, .7, f) * smooth(2.2, .8, hypot(v3.x, v3.y)); } }
    blit(PM.out, null, rtMain.texture, w, h); R.autoClear = true;
  }
  const tmpA = new T.Vector3();

  // ---------------------------------------------------------------- soldiers
  // Bones are free-standing (no hierarchy). A pose is a set of joint points in body space, solved with two-bone IK,
  // so boots stay planted, both hands stay on the gun, and a dead body can hand its joints to a small ragdoll.
  const HIP = 0, CHEST = 1, HEAD = 2, AL = 3, FL = 4, HL = 5, AR = 6, FR = 7, HR = 8, TL = 9, SL = 10, BL = 11, TR = 12, SR = 13, BR = 14, PL = 15, PR = 16, NBONE = 17;
  const KIND = [
    { geo: 'hero', S: 1.0, w: 1.16, shx: .292, hand: 1.12, guns: [0, 1, 2, 3, 4, 5], rim: '#26343f' },
    { geo: 'foe1', S: 1.9 / 1.875, w: 1.02, shx: .262, hand: 1.05, guns: [6], rim: '#a8381a' },
    { geo: 'foe2', S: 1.0, w: 1, shx: .18, hand: 1, guns: [], rim: '#a8381a', dog: 1 },
    { geo: 'foe3', S: 2.0 / 1.88, w: 1.24, shx: .312, hand: 1.2, guns: [1], rim: '#a8381a' },
    { geo: 'foe4', S: 2.5 / 1.87, w: 1.36, shx: .355, hand: 1.5, guns: [7], rim: '#a8421a' },
    { geo: 'foe5', S: 3.2 / 1.90, w: 1.34, shx: .345, hand: 1.34, guns: [8], rim: '#b03010' }];
  // left hand spot [x,y,z] and roll; `at` = grip position from the shoulders when aimed; muzzle z
  const GUN = [
    { m: 'ripsaw', l: [-.012, -.055, -.27, 1.95], at: [.265, -.045, -.36], tip: [0, .052, -.72] }, { m: 'gutpunch', l: [0, -.002, -.38, 1.95], at: [.265, -.05, -.34], tip: [0, .055, -.67] },
    { m: 'longwatch', l: [0, .0, -.35, 1.95], at: [.255, -.055, -.34], tip: [0, .035, -1.24] }, { m: 'sidearm', l: [-.012, -.085, .012, 0, 1], at: [.15, -.05, -.46], tip: [0, .047, -.29] },
    { m: 'hailstorm', b: 'hailstormB', l: [0, .17, -.11, .35], at: [.30, -.34, -.26], tip: [0, 0, -.83], low: 1 }, { m: 'skybreaker', l: [0, -.08, -.305, 0, 1], at: [.215, .02, -.22], tip: [0, .09, -.78] },
    { m: 'spitter', l: [0, .015, -.28, 1.95], at: [.15, -.08, -.28], tip: [0, .035, -.74] }, { m: 'boomtube', l: [0, -.08, -.305, 0, 1], at: [.255, .05, -.24], tip: [0, .09, -.78] }, { m: 'doomspitter', b: 'doomspitterB', l: [0, .17, -.11, .35], at: [.23, -.36, -.27], tip: [0, 0, -.83], low: 1 }];
  const Q = () => new T.Quaternion(), V3 = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), rigs = []; let hero;
  const q1 = Q(), q2 = Q(), q3 = Q(), va = V3(), vb = V3(), vc = V3(), vd = V3(), eu = new T.Euler(0, 0, 0, 'YXZ'), m4 = new T.Matrix4(), one = V3(1, 1, 1);
  // Orientation whose -Y runs along `d` and whose -Z leans toward (fx,fy,fz).
  function limbQ(out, dx, dy, dz, fx, fy, fz) { vb.set(-dx, -dy, -dz).normalize(); vc.set(-fx, -fy, -fz); va.crossVectors(vb, vc); if (va.lengthSq() < 1e-6) va.set(1, 0, 0); va.normalize(); vc.crossVectors(va, vb); return out.setFromRotationMatrix(m4.makeBasis(va, vb, vc)); }
  function rig(kind) {
    const K = KIND[kind], geo = GEO[K.geo], mat = modelMat({ rim: K.rim, glow: kind ? 5 : 1.5, fill: kind ? .42 : .20 }), b = [], inv = [], w = K.w, mesh = new T.SkinnedMesh(geo, mat);
    const bind = K.dog ? [[0, .6, .36], [0, .62, -.05], [0, .67, -.42], [-.18, .60, -.22], [-.18, .34, -.22], [-.18, .09, -.22], [.18, .60, -.22], [.18, .34, -.22], [.18, .09, -.22], [-.135, .58, .38], [-.155, .33, .38], [-.155, .10, .38], [.135, .58, .38], [.155, .33, .38], [.155, .10, .38], [0, 0, 0], [0, 0, 0]]
      : [[0, .93, 0], [0, 1.12, 0], [0, 1.58, 0], [-1, 1.46, 0], [-1, 1.17, 0], [-1, .90, 0], [1, 1.46, 0], [1, 1.17, 0], [1, .90, 0], [-.105 * w, .93, 0], [-.118 * w, .52, 0], [-.118 * w - .004, .10, .02], [.105 * w, .93, 0], [.118 * w, .52, 0], [.118 * w + .004, .10, .02], [-1, 1.46, 0], [1, 1.46, 0]];
    for (let i = 0; i < NBONE; i++) { const o = new T.Bone(); o.matrixAutoUpdate = o.matrixWorldAutoUpdate = false; b.push(o); inv.push(new T.Matrix4().makeTranslation(-bind[i][0], -bind[i][1], -bind[i][2])); }
    mesh.bind(new T.Skeleton(b, inv), new T.Matrix4()); mesh.matrixAutoUpdate = false; mesh.castShadow = mesh.receiveShadow = true; mesh.boundingSphere = new T.Sphere(V3(), 1.7 * K.S); mesh.computeBoundingSphere = () => { }; scene.add(mesh);
    const r = { kind, K, mesh, mat, b, q: Array.from({ length: NBONE }, Q), p: Array.from({ length: NBONE }, V3), wp: Array.from({ length: NBONE }, V3), guns: [], x: 0, y: 0, z: 0, yaw: 0, px: 0, pz: 0, vx: 0, vz: 0, ph: random(), s: { crouch: 0, lean: 0, up: 0, pitch: 0, run: 0, side: 0, tilt: 0, bank: 0, tuck: 0, st: 0 }, kick: 0, fired: 0, flinch: 0, hx: 0, hz: 0, hy: 1.4, snarl: 0, swing: 0, toss: 0, swap: 0, spin: 0, spinV: 0, seed: random() * 9, rag: null, muz: V3(), new: true };
    for (const i of K.guns) { const g = GUN[i], m = new T.Mesh(GEO[g.m], MM.prop), o = { i, g, m }; m.castShadow = true; m.matrixAutoUpdate = false; m.visible = false; scene.add(m); if (g.b) { o.barrel = new T.Mesh(GEO[g.b], MM.prop); o.barrel.castShadow = true; o.barrel.matrixAutoUpdate = false; scene.add(o.barrel); } if (i === 0) { o.chain = new T.Mesh(GEO.chain, MM.prop); o.chain.matrixAutoUpdate = false; scene.add(o.chain); } r.guns[i] = o; }
    rigs.push(r); return r;
  }
  function show(r, on, gun = -1) { r.live = on; r.mesh.visible = on; for (const o of r.guns) if (o) { const v = on && o.i === gun; o.m.visible = v; if (o.barrel) o.barrel.visible = v; if (o.chain) o.chain.visible = v; } }
  const IK = { mx: 0, my: 0, mz: 0, ex: 0, ey: 0, ez: 0 };
  function ik(a, tx, ty, tz, l1, l2, px, py, pz) { let dx = tx - a.x, dy = ty - a.y, dz = tz - a.z, d = hypot(dx, dy, dz) || 1e-4; dx /= d; dy /= d; dz /= d; d = clamp(d, abs(l1 - l2) + .02, (l1 + l2) * .998); const k = (d * d + l1 * l1 - l2 * l2) / (2 * d), h = sqrt(max(0, l1 * l1 - k * k)), dt = px * dx + py * dy + pz * dz; px -= dx * dt; py -= dy * dt; pz -= dz * dt; const l = hypot(px, py, pz) || 1; IK.mx = a.x + dx * k + px / l * h; IK.my = a.y + dy * k + py / l * h; IK.mz = a.z + dz * k + pz / l * h; IK.ex = a.x + dx * d; IK.ey = a.y + dy * d; IK.ez = a.z + dz * d; }
  function limb(r, a, b, c, tx, ty, tz, l1, l2, px, py, pz, back) { // place upper bone a, lower b, end c
    ik(r.p[a], tx, ty, tz, l1, l2, px, py, pz); r.p[b].set(IK.mx, IK.my, IK.mz); r.p[c].set(IK.ex, IK.ey, IK.ez); const A = r.p[a], B = r.p[b], C = r.p[c], s = back ? -1 : 1; let hx = B.x - (A.x + C.x) / 2, hy = B.y - (A.y + C.y) / 2, hz = B.z - (A.z + C.z) / 2; if (hypot(hx, hy, hz) < .02) { hx = px; hy = py; hz = pz; } limbQ(r.q[a], B.x - A.x, B.y - A.y, B.z - A.z, hx * s, hy * s, hz * s); limbQ(r.q[b], C.x - B.x, C.y - B.y, C.z - B.z, hx * s, hy * s, hz * s); }
  const eulerQ = (q, x, y, z) => q.setFromEuler(eu.set(x, y, z, 'YXZ'));
  const FT = { along: 0, up: 0, pitch: 0 };
  function gait(p, L, st, lift, run) { p = p - Math.floor(p); if (p < st) { const k = p / st; FT.along = (.5 - k) * L; FT.up = max(0, k - .62) * .34 * (run ? 1.25 : .7); FT.pitch = k < .15 ? (.15 - k) * 1.6 : -max(0, k - .55) * 1.7; } else { const k = (p - st) / (1 - st), e = k * k * (3 - 2 * k); FT.along = (e - .5) * L; FT.up = sin(PI * pow(k, run ? .75 : .9)) * lift + (1 - k) * .10; FT.pitch = -sin(PI * min(1, k * 1.25)) * (run ? 1.15 : .6) - (1 - k) * .6 + k * .24; } }
  const pow = Math.pow;
  // Move the body, advance the stride by real distance covered, then pose.
  function pose(r, o, dt) {
    const K = r.K, S = K.S, s = r.s, P = r.p, q = r.q; if (r.new) { r.px = r.x; r.pz = r.z; r.new = false; }
    const idt = dt > 1e-4 ? 1 / dt : 0; let vx = (r.x - r.px) * idt, vz = (r.z - r.pz) * idt; if (hypot(vx, vz) > 16) vx = vz = 0; r.px = r.x; r.pz = r.z; r.vx = ease(r.vx, vx, 16, dt); r.vz = ease(r.vz, vz, 16, dt);
    const sp = hypot(r.vx, r.vz), cy = cos(r.yaw), sy = sin(r.yaw), lx = (r.vx * cy - r.vz * sy) / S, lz = (r.vx * sy + r.vz * cy) / S, v = sp / S; let dyaw = r.yaw - (r.lastYaw ?? r.yaw); dyaw = atan2(sin(dyaw), cos(dyaw)); r.lastYaw = r.yaw;
    s.st = ease(s.st, v > .25 || abs(dyaw) * idt > 1.2 ? 1 : 0, 12, dt); for (const k of ['crouch', 'lean', 'up', 'run', 'side', 'tilt', 'bank', 'tuck']) s[k] = ease(s[k], o[k] || 0, k === 'up' ? 16 : 13, dt); s.pitch = ease(s.pitch, o.pitch || 0, 24, dt);
    r.kick = ease(r.kick, 0, 13, dt); r.fired = max(0, r.fired - dt); r.flinch = ease(r.flinch, 0, 8, dt); r.snarl = ease(r.snarl, 0, 3, dt); r.swing = max(0, r.swing - dt * 2.6); r.toss = max(0, r.toss - dt * 2.4); r.swap = max(0, r.swap - dt * 3.6);
    if (K.dog) return poseDog(r, o, dt, v, lx, lz);
    const run = s.run, cyc = clamp(o.stride ? o.stride / S : 1.15 + v * .34, 1.1, 4.2), stf = lerp(.56, .27, run), L = min(cyc * stf, 1.12) * s.st; r.ph += (v + abs(dyaw) * idt * .18) * dt / cyc; r.ph -= Math.floor(r.ph); const ph = r.ph * 2 * PI, mvx = v > .1 ? lx / v : 0, mvz = v > .1 ? lz / v : -1, cr = s.crouch;
    // hips
    const breathe = sin(clock * 1.7 + r.seed) * .006, bob = -cos(ph * 2 + .5) * lerp(.018, .042, run) * s.st; let hy = .925 - cr * .40 - run * .075 - .02 - s.st * .022 + bob + breathe - (o.sink || 0), hz = cr * .10 + s.lean * .04;
    P[HIP].set(sin(ph) * .018 * s.st, hy, hz); eulerQ(q[HIP], -s.lean * .35 - cr * .12, sin(ph) * .16 * s.st * -mvz + s.side * .3, sin(ph) * .035 * s.st);
    // chest
    const two = 1 - run * .75, fl = r.flinch, c0 = cos(-r.yaw), s0 = sin(-r.yaw), hlx = r.hx * c0 + r.hz * s0, hlz = -r.hx * s0 + r.hz * c0, reload = o.reload || 0;
    va.set(0, .19, 0).applyQuaternion(q[HIP]); P[CHEST].copy(P[HIP]).add(va);
    eulerQ(q[CHEST], -s.lean - cr * .34 + s.pitch * .22 * s.up + r.kick * .045 + fl * hlz * .32 - (o.hunch || 0), -.40 * two * (o.twist ?? 1) - sin(ph) * .20 * run - r.swing * 1.0 * sin(r.swing * PI) + fl * hlx * .3 + (o.turn || 0), -s.side * .30 + sin(ph) * .03 * run + s.bank); const cq = q[CHEST];
    va.set(0, .46, -.005).applyQuaternion(cq); P[HEAD].copy(P[CHEST]).add(va);
    eulerQ(q[HEAD], s.pitch * .75 * (1 - run) - run * .16 - (o.nod || 0) + r.snarl * .3 * sin(clock * 40) * .3, (o.look || 0) - .10 * two, -s.side * .12 - (o.cant || 0)); 
    for (const [i, sx] of [[AL, -1], [AR, 1]]) { va.set(sx * K.shx, .335, .012).applyQuaternion(cq); P[i].copy(P[CHEST]).add(va); }
    // weapon: low-ready, aimed, or carried across the chest at a sprint
    const G = o.gun >= 0 ? GUN[o.gun] : null; let sh = P[CHEST], gx = 0, gy = 0, gz = 0;
    if (G) {
      const up = s.up, low = G.low ? .35 : 1, sw = sin(ph) * run, rec = r.kick;
      eulerQ(q1, s.pitch * up - (1 - up) * lerp(.24 * low, -.15, run) + rec * .055 + cr * (1 - up) * 1.12 * (1 - s.st * .4) + reload * .38 - r.swap * 1.1 + s.tilt, (1 - up) * lerp(-.03, 1.02, run) + sw * .08 + r.swing * 1.5 * sin(r.swing * PI) + reload * .35, reload * -.55 + (1 - up) * run * .25 + (o.roll || 0));
      gx = lerp(lerp(max(.33, G.at[0]), .06, run), G.at[0], up); gy = lerp(G.at[1] - lerp(.17, .17, run) * low + cr * .10, G.at[1], up); gz = lerp(lerp(G.at[2] + .02, -.30, run), G.at[2], up) + rec * .075 + reload * .05 + cr * (1 - up) * .16; gy += sin(ph * 2) * .012 * s.st - r.swap * .18; if (o.thrust) { gz -= o.thrust; }
      va.set(0, .335, 0).applyQuaternion(cq); vb.copy(sh).add(va); va.set(gx * S0(K), gy, gz); if (up > .01) { eulerQ(q2, s.pitch * up, 0, 0); va.applyQuaternion(q2); } r.gp = (r.gp || V3()).copy(vb).add(va); r.gq = (r.gq || Q()).copy(q1);
      // right hand on the pistol grip
      const h = K.hand; q2.setFromAxisAngle(va.set(1, 0, 0), PI / 2 - .28); q[HR].copy(q1).multiply(q2); va.set(0, -.078 * h, 0).applyQuaternion(q[HR]); vb.set(0, -.075, .02).applyQuaternion(q1).add(r.gp).sub(va); limb(r, AR, FR, HR, vb.x, vb.y, vb.z, .29, .27, .75, -1 + (G === GUN[5] || G === GUN[7] ? .3 : 0), .35, true);
      // left hand on the fore grip; it leaves to work the magazine, throw, or balance a sprint
      const rl = reload ? sin(PI * clamp(reload * 1.15, 0, 1)) : 0, free = max(rl, r.toss); va.set(G.l[0], G.l[1], G.l[2]); if (rl) va.lerp(vc.set(-.05, -.22 - .14 * sin(reload * 12), -.10), min(1, rl * 1.6)); vb.copy(va).applyQuaternion(q1).add(r.gp); if (G.l[4]) { q2.setFromAxisAngle(va.set(1, 0, 0), PI / 2 - .25); } else q2.setFromAxisAngle(va.set(0, 0, 1), G.l[3]); q[HL].copy(q1).multiply(q2); va.set(0, -.078 * h, 0).applyQuaternion(q[HL]); vb.sub(va);
      if (r.toss > 0) { const t = 1 - r.toss, a = lerp(1.9, -1.6, smooth(.15, .75, t)); vc.copy(P[AL]).add(va.set(-.12, .32 * sin(a) + .22, .42 * -cos(a - .5) * .8)); vb.lerp(vc, smooth(0, .2, t) * smooth(1, .75, t)); }
      if (o.plant) { vc.set(-.34, o.plant, -.32); vb.lerp(vc, .9); } limb(r, AL, FL, HL, vb.x, vb.y, vb.z, .29, .27, -.75, -1, .25, true); if (free > .5 || o.plant) q[HL].copy(q[FL]);
    } else for (const [a, f, h, sx] of [[AL, FL, HL, -1], [AR, FR, HR, 1]]) { limb(r, a, f, h, P[a].x + sx * .12, P[a].y - .42, P[a].z - .12, .29, .27, sx * .5, -.2, 1, true); q[h].copy(q[f]); }
    if (o.reach) for (const [a, f, h, sx] of [[AL, FL, HL, -1]]) { limb(r, a, f, h, P[a].x + sx * .05, P[a].y + .42 * o.reach, P[a].z - .34, .29, .27, sx, -.3, .4, true); q[h].copy(q[f]); }
    // legs: the stance foot moves back exactly as fast as the body moves on
    const w = K.w, idleL = 1 - s.st; for (const [t, k, f, sx, off] of [[TL, SL, BL, -1, 0], [TR, SR, BR, 1, .5]]) {
      va.set(sx * .105 * w, 0, 0).applyQuaternion(q[HIP]); P[t].copy(P[HIP]).add(va); gait(r.ph + off, L, stf, lerp(.10, .30, run) + cr * .02, run > .5); const wide = .118 * w + idleL * .055 + cr * .06; let fx = sx * wide + mvx * FT.along, fz = .02 + mvz * -FT.along * -1, fy = .10 + FT.up * s.st;
      fz += idleL * (sx < 0 ? -.17 - cr * .10 : .15 + cr * .24); if (o.legs) { fx = lerp(fx, sx * .13 + o.legs[0], o.legs[3]); fy = lerp(fy, o.legs[1], o.legs[3]); fz = lerp(fz, o.legs[2] + sx * .12, o.legs[3]); }
      const knee = cr > .55 && sx > 0 && idleL > .5 ? .06 : 0; limb(r, t, k, f, fx, fy + knee, fz, .41, .42, sx * .14 + mvx * .1, .05, -1, false); eulerQ(q[f], (FT.pitch * s.st) * (mvz < 0 ? 1 : -.6) - (knee ? .75 : 0) - (o.legs ? o.legs[3] * .7 : 0), sx * -.16, 0);
    }
    finish(r, o, dt);
  }
  const S0 = K => K.w > 1.2 ? 1.12 : 1;
  function poseDog(r, o, dt, v, lx, lz) {
    const s = r.s, P = r.p, q = r.q, fast = smooth(2.2, 4, v), cyc = 1.0 + v * .20, stf = lerp(.55, .34, fast), L = min(cyc * stf, .72) * s.st; r.ph += v * dt / cyc; r.ph -= Math.floor(r.ph); const ph = r.ph * 2 * PI, mvx = v > .1 ? lx / v : 0, mvz = v > .1 ? lz / v : -1, w = o.wind || 0, bite = r.kick;
    const pit = sin(ph) * .16 * fast * s.st + w * .55 - bite * .25 + r.flinch * .12, y = .60 + abs(sin(ph)) * .07 * fast * s.st + sin(clock * 2.6 + r.seed) * .008 - (o.sink || 0);
    P[CHEST].set(0, y + .02 + w * .06, -.05 - bite * .14); eulerQ(q[CHEST], pit, sin(ph) * .05 + r.flinch * r.hx * .2, sin(ph * .5) * .02); va.set(0, .05, -.37).applyQuaternion(q[CHEST]); P[HEAD].copy(P[CHEST]).add(va); eulerQ(q[HEAD], pit * .2 - .05 + sin(clock * 9 + r.seed) * .03 + r.snarl * .35 + w * .25, (o.look || 0) + sin(clock * 1.3 + r.seed) * .12, r.snarl * sin(clock * 30) * .15); P[HIP].copy(P[CHEST]); q[HIP].copy(q[CHEST]);
    for (const [a, f, h, sx, off, hz, l1, l2, fr] of [[AL, FL, HL, -1, 0, -.17, .26, .25, 1], [AR, FR, HR, 1, lerp(.5, .12, fast), -.17, .26, .25, 1], [TL, SL, BL, -1, lerp(.5, .52, fast), .43, .25, .23, 0], [TR, SR, BR, 1, lerp(0, .64, fast), .43, .25, .23, 0]]) {
      va.set(sx * (fr ? .18 : .135), -.02, hz).applyQuaternion(q[CHEST]); P[a].copy(P[CHEST]).add(va); gait(r.ph + off, L, stf, .16 + .08 * fast, fast > .5); let fx = sx * (fr ? .23 : .19) + mvx * FT.along, fy = (fr ? .09 : .10) + FT.up * s.st * .8, fz = P[a].z + (fr ? -.06 : .06) + mvz * FT.along;
      if (fr && w) { fx = lerp(fx, sx * .26, w); fy = lerp(fy, .62 + .1 * sx * sin(clock * 20), w); fz = lerp(fz, P[a].z - .30, w); } if (fr && bite > .05) { fy = lerp(fy, .35, min(1, bite)); fz = lerp(fz, P[a].z - .44, min(1, bite)); }
      limb(r, a, f, h, fx, fy, fz, l1, l2, sx * .25, .1, fr ? 1 : -1, fr); eulerQ(q[h], fr && w ? .9 * w : FT.pitch * s.st * .7, sx * -.1, 0); }
    finish(r, o, dt);
  }
  // Body space to world, then bones, gun and shoulder plates.
  const bq = Q(), bp = V3();
  function finish(r, o, dt) {
    const S = r.K.S, P = r.p, q = r.q; eulerQ(bq, o.pit || 0, r.yaw, o.rol || 0); const pv = o.pivot || 0; va.set(0, pv * S, 0).applyQuaternion(bq); bp.set(r.x - va.x, r.y + pv * S - va.y, r.z - va.z);
    for (let i = 0; i < PL; i++) { P[i].multiplyScalar(S).applyQuaternion(bq).add(bp); q[i].premultiply(bq); } if (r.gp) { r.gp.multiplyScalar(S).applyQuaternion(bq).add(bp); r.gq.premultiply(bq); }
    commit(r, o, dt);
  }
  function commit(r, o, dt) {
    const S = r.K.S, P = r.p, q = r.q; one.setScalar(S); if (!r.K.dog) for (const [p, a] of [[PL, AL], [PR, AR]]) { P[p].copy(P[a]); q[p].copy(q[CHEST]).slerp(q[a], .42); }
    for (let i = 0; i < NBONE; i++) r.b[i].matrixWorld.compose(P[i], q[i], one); r.mesh.boundingSphere.center.copy(P[CHEST]); r.mat.u.uFlash.value = o.flash || 0;
    const g = o.gun >= 0 && r.guns[o.gun]; if (g && r.gp) {
      g.m.matrix.compose(r.gp, r.gq, one); g.m.matrixWorldNeedsUpdate = true; r.muz.set(...g.g.tip).multiplyScalar(S).applyQuaternion(r.gq).add(r.gp);
      if (g.barrel) { r.spinV = ease(r.spinV, o.spin ? 34 : 0, o.spin ? 9 : 1.8, dt); r.spin += r.spinV * dt; q3.setFromAxisAngle(va.set(0, 0, 1), r.spin); q3.premultiply(r.gq); g.barrel.matrix.compose(r.gp, q3, one); g.barrel.matrixWorldNeedsUpdate = true; }
      if (g.chain) { const j = o.saw ? (Math.floor(clock * 60) % 3 - 1) * .011 : 0; va.set(0, 0, j).applyQuaternion(r.gq).add(r.gp); g.chain.matrix.compose(va, r.gq, one); g.chain.matrixWorldNeedsUpdate = true; } }
  }

  // ---- ragdoll: joints as points, bones as sticks
  const RL = [[0, 1], [1, 2], [2, 3], [2, 4], [1, 3], [1, 4], [3, 4], [0, 3], [0, 4], [0, 9], [0, 10], [9, 10], [1, 9], [1, 10], [3, 9], [4, 10], [3, 5], [5, 7], [4, 6], [6, 8], [9, 11], [11, 13], [10, 12], [12, 14]], RP = [HIP, CHEST, HEAD, AL, AR, FL, FR, HL, HR, TL, TR, SL, SR, BL, BR];
  function dropDead(r, vx, vy, vz, spin) {
    const p = new Float32Array(15 * 6), S = r.K.S; for (let i = 0; i < 15; i++) { const w = r.p[RP[i]]; let y = w.y, x = w.x, z = w.z; if (i === 1) { va.set(0, .34 * S, 0).applyQuaternion(r.q[CHEST]); if (!r.K.dog) { x += va.x; y += va.y; z += va.z; } } if (i === 2) { va.set(0, r.K.dog ? 0 : .16 * S, r.K.dog ? -.16 * S : 0).applyQuaternion(r.q[HEAD]); x += va.x; y += va.y; z += va.z; } if (i === 0 && r.K.dog) { va.set(0, 0, .43).applyQuaternion(r.q[CHEST]); x += va.x; z += va.z; y += va.y; } const k = .35 + .9 * clamp((y - r.y) / (1.5 * S), 0, 1.2); p[i * 6] = x; p[i * 6 + 1] = max(.06, y); p[i * 6 + 2] = z; p[i * 6 + 3] = x - (vx * k + rand(-.5, .5) + spin * (z - r.z)) / 60; p[i * 6 + 4] = y - (vy * k + rand(-.3, .3)) / 60; p[i * 6 + 5] = z - (vz * k + rand(-.5, .5) - spin * (x - r.x)) / 60; }
    const len = RL.map(([a, b]) => hypot(p[a * 6] - p[b * 6], p[a * 6 + 1] - p[b * 6 + 1], p[a * 6 + 2] - p[b * 6 + 2])); const ref = {}; for (const i of [HIP, CHEST, HEAD]) ref[i] = r.q[i].clone(); r.rag = { p, len, t: 0, acc: 0, f0: ragFrames(r, p, r.K.dog).map(q => q.clone()), ref, off: [] };
    for (const i of [HIP, CHEST, HEAD]) { const f = r.rag.f0[i], inv = f.clone().invert(); r.rag.off[i] = [inv.clone().multiply(r.q[i]), r.p[i].clone().sub(va.fromArray(p, [0, 1, 2][i] * 6)).applyQuaternion(inv)]; }
    r.gv = { y: 0, vy: 1.2, vx: vx * .3 + rand(-.7, .7), vz: vz * .3 + rand(-.7, .7), w: rand(-4, 4) };
  }
  const rf = [Q(), Q(), Q()];
  function frameQ(out, p, a, b, c, d) { vb.set(p[b * 6] - p[a * 6], p[b * 6 + 1] - p[a * 6 + 1], p[b * 6 + 2] - p[a * 6 + 2]).normalize(); va.set(p[d * 6] - p[c * 6], p[d * 6 + 1] - p[c * 6 + 1], p[d * 6 + 2] - p[c * 6 + 2]); vc.crossVectors(va, vb).normalize(); va.crossVectors(vb, vc); return out.setFromRotationMatrix(m4.makeBasis(va, vb, vc)); }
  function ragFrames(r, p) { frameQ(rf[0], p, 0, 1, 9, 10); frameQ(rf[1], p, 0, 1, 3, 4); frameQ(rf[2], p, 1, 2, 3, 4); return rf; }
  function ragdoll(r, o, dt) {
    const g = r.rag, p = g.p, S = r.K.S, rad = [.13, .15, .11, .10, .10, .06, .06, .05, .05, .11, .11, .07, .07, .06, .06]; g.t += dt; g.acc = min(.05, g.acc + dt);
    while (g.acc > 1 / 60) { g.acc -= 1 / 60; if (g.t > 2.6) { g.acc = 0; break; }
      for (let i = 0; i < 15; i++) { const o_ = i * 6; for (let a = 0; a < 3; a++) { const v = (p[o_ + a] - p[o_ + 3 + a]) * .992; p[o_ + 3 + a] = p[o_ + a]; p[o_ + a] += v - (a === 1 ? 14 / 3600 : 0); } }
      for (let it = 0; it < 6; it++) { for (let k = 0; k < RL.length; k++) { const a = RL[k][0] * 6, b = RL[k][1] * 6, dx = p[b] - p[a], dy = p[b + 1] - p[a + 1], dz = p[b + 2] - p[a + 2], d = hypot(dx, dy, dz) || 1e-4, e = (d - g.len[k]) / d * .5; p[a] += dx * e; p[a + 1] += dy * e; p[a + 2] += dz * e; p[b] -= dx * e; p[b + 1] -= dy * e; p[b + 2] -= dz * e; }
        for (const [a, b, m] of [[2, 0, .52], [7, 1, .16], [8, 1, .16], [13, 9, .34], [14, 10, .34], [11, 12, .12], [13, 14, .12], [2, 7, .15], [2, 8, .15]]) { const A = a * 6, B = b * 6, dx = p[B] - p[A], dy = p[B + 1] - p[A + 1], dz = p[B + 2] - p[A + 2], d = hypot(dx, dy, dz) || 1e-4, q = m * S * (r.K.dog ? .5 : 1); if (d < q) { const e = (d - q) / d * .4; p[A] += dx * e; p[A + 1] += dy * e; p[A + 2] += dz * e; p[B] -= dx * e; p[B + 1] -= dy * e; p[B + 2] -= dz * e; } }
        for (let i = 0; i < 15; i++) { const o_ = i * 6, f = rad[i] * S * (r.K.dog ? .7 : 1); if (p[o_ + 1] < f) { p[o_ + 1] = f; p[o_ + 3] += (p[o_] - p[o_ + 3]) * .34; p[o_ + 5] += (p[o_ + 2] - p[o_ + 5]) * .34; } if (it === 5) for (const b of blocksRef) { const ex = b.hx + f - abs(p[o_] - b.x), ez = b.hz + f - abs(p[o_ + 2] - b.z); if (ex > 0 && ez > 0 && p[o_ + 1] < b.h + f) { const ey = b.h + f - p[o_ + 1]; if (ey < ex && ey < ez) p[o_ + 1] += ey; else if (ex < ez) p[o_] += Math.sign(p[o_] - b.x) * ex; else p[o_ + 2] += Math.sign(p[o_ + 2] - b.z) * ez; } } } } }
    const P = r.p, q = r.q, sink = o.sinkBy || 0, at = (v, i) => v.set(p[i * 6], p[i * 6 + 1] - sink, p[i * 6 + 2]); ragFrames(r, p);
    for (const i of [HIP, CHEST, HEAD]) { q[i].copy(rf[i]).multiply(g.off[i][0]); at(P[i], i); P[i].add(va.copy(g.off[i][1]).applyQuaternion(rf[i])); }
    for (const [a, b, c, i, j, k, s] of [[AL, FL, HL, 3, 5, 7, -1], [AR, FR, HR, 4, 6, 8, -1], [TL, SL, BL, 9, 11, 13, 1], [TR, SR, BR, 10, 12, 14, 1]]) { at(P[a], i); at(P[b], j); at(P[c], k); vd.set(0, 0, -1).applyQuaternion(q[i < 5 ? CHEST : HIP]); let fx = vd.x, fy = vd.y, fz = vd.z; const hx = P[b].x - (P[a].x + P[c].x) / 2, hy = P[b].y - (P[a].y + P[c].y) / 2, hz = P[b].z - (P[a].z + P[c].z) / 2; if (hypot(hx, hy, hz) > .05 * S) { fx = fx * .15 + hx * s; fy = fy * .15 + hy * s; fz = fz * .15 + hz * s; } limbQ(q[a], P[b].x - P[a].x, P[b].y - P[a].y, P[b].z - P[a].z, fx, fy, fz); limbQ(q[b], P[c].x - P[b].x, P[c].y - P[b].y, P[c].z - P[b].z, fx, fy, fz); q[c].copy(q[b]); if (s > 0) q[c].multiply(q3.setFromAxisAngle(va.set(1, 0, 0), -.45)); }
    if (r.gp) { const v = r.gv; if (v.vy !== 0) { v.vy -= 14 * dt; r.gp.x += v.vx * dt; r.gp.z += v.vz * dt; r.gp.y += v.vy * dt; q3.setFromAxisAngle(va.set(.3, .8, .5).normalize(), v.w * dt); r.gq.premultiply(q3); if (r.gp.y < .07 * S) { r.gp.y = .07 * S; v.vy = 0; eu.setFromQuaternion(r.gq, 'YXZ'); r.gqT = eulerQ(Q(), 0, eu.y, PI / 2 - .1); } } else if (r.gqT) r.gq.slerp(r.gqT, min(1, dt * 12)); if (sink) r.gp.y = .07 * S - sink; }
    commit(r, o, dt);
  }

  // ---------------------------------------------------------------- supplies
  const LOOT = [null, { m: 'lammo', c: [3.4, 2.1, .45] }, { m: 'lfrag', c: [1.2, 3.2, .5] }, { m: 'larmor', c: [.5, 1.9, 3.6], s: 1 }, { m: 'gutpunch', c: [3.6, 1.35, .35], g: 1 }, { m: 'longwatch', c: [3.6, 1.35, .35], g: 1 }, { m: 'hailstorm', b: 'hailstormB', c: [4.2, .5, .22], g: 1, s: 1.05 }, { m: 'skybreaker', c: [4.2, .5, .22], g: 1 }], lootMesh = [], shellMesh = [];
  function supplies(S, dt, idle) {
    if (!(S.has ? S.has('loot') : false)) return; const rows = S.rows('loot');
    for (let i = 0; i < rows.length; i++) {
      const c = rows[i]; let m = lootMesh[i]; if (!m) { m = lootMesh[i] = { a: new T.Mesh(GEO.lammo, MM.loot), b: new T.Mesh(GEO.hailstormB, MM.loot) }; for (const q of [m.a, m.b]) { q.castShadow = q.receiveShadow = true; q.visible = false; scene.add(q); } }
      const D = LOOT[c.kind]; m.a.visible = !!D; m.b.visible = !!D?.b; if (!D) continue; m.a.geometry = GEO[D.m]; const fall = clamp(1 - c.age / .8, 0, 1), dying = c.life < 5 && Math.floor(c.life * (c.life < 2 ? 9 : 5)) % 2 === 0, y = fall * 24, s = D.s || 1, [r, g, b] = D.c, pulse = .8 + .2 * sin(clock * 4 + i);
      const spin = D.g ? clock * 1.3 + i : i * 2.1 + fall * 9, lift = D.g ? .92 + sin(clock * 2.1 + i) * .05 : .01; m.a.position.set(c.x, y + lift, c.z); m.a.rotation.set(D.g ? -.12 : fall * .4, spin, fall * .5, 'YXZ'); m.a.scale.setScalar(s * (D.g ? 1.5 : 1.1)); if (D.g) { va.set(0, 0, .32 * 1.5).applyEuler(m.a.rotation); m.a.position.add(va); } if (D.b) { m.b.position.copy(m.a.position); m.b.rotation.copy(m.a.rotation); m.b.scale.copy(m.a.scale); }
      if (dying) { m.a.visible = m.b.visible = false; }
      if (fall > 0) { for (let k = 0; k < 2; k++) smoke(c.x, y + 1 + k * .8, c.z, 1, .3, .35, 1.6, .30, .5, .3, .15); puff(c.x, y + .8, c.z, rand(-1, 1), rand(1, 3), rand(-1, 1), .04, 0, .6, 8, r * 2, g * 2, b * 2, 1, 1, 5, 1, 99); glow(c.x, y + 1.1, c.z, 2.6, 8, r * 2, g * 2, b * 2, .9); }
      const k = dying ? .25 : 1; glow(c.x, y, c.z, .95, 15, r * .42, g * .42, b * .42, .75 * pulse * k, 1, 0, 1, 0, 6.5, 0); glow(c.x, .03, c.z, 2.3 + .2 * sin(clock * 3), 11, r * .5, g * .5, b * .5, .55 * k * (1 - fall), 1, clock, 2); glow(c.x, .05, c.z, 2.6, 8, r * .3, g * .3, b * .3, .5 * k * (1 - fall), 1, 0, 2); blob(c.x, c.z, D.g ? 1.1 : 1.5, .55 * (1 - fall));
      if (random() < dt * 5) puff(c.x + rand(-.5, .5), .1, c.z + rand(-.5, .5), 0, rand(.4, 1), 0, .035, 0, rand(.8, 1.6), 8, r, g, b, 1, 1, 0, 0);
    }
  }
  function projectiles(S, dt) {
    const rows = S.rows('shells'); for (let i = 0; i < rows.length; i++) { const s = rows[i]; let m = shellMesh[i]; if (!m) { m = shellMesh[i] = new T.Mesh(GEO.frag, MM.prop); m.castShadow = true; m.visible = false; scene.add(m); m.k = 0; } m.visible = !!s.kind; if (!s.kind) { m.k = 0; continue; } const fresh = m.k !== s.kind; m.k = s.kind;
      if (s.kind === 1) { m.geometry = GEO.frag; m.position.set(s.x, s.y, s.z); m.scale.setScalar(1.15); m.rotation.x += dt * hypot(s.vx, s.vz) * 1.6; m.rotation.z += dt * 3; const bl = s.fuse < .7 ? sin(clock * 60) > 0 : sin(clock * 22) > .2; if (bl) glow(s.x, s.y, s.z, .55, 8, 6, 1.6, .3, .9); if (hypot(s.vx, s.vy, s.vz) > 2 && random() < dt * 50) smoke(s.x, s.y, s.z, 1, .05, .06, .4, .4, .3, .05, 0); }
      else { m.geometry = GEO.rocket; m.position.set(s.x, s.y, s.z); m.scale.setScalar(s.kind === 3 ? 1.15 : 1.35); va.set(s.vx, s.vy, s.vz); const v = va.length() || 1; va.divideScalar(v); if (fresh) { m.lx = s.x; m.ly = s.y; m.lz = s.z; } m.quaternion.setFromUnitVectors(vb.set(0, 0, -1), va); const n = min(9, max(1, Math.ceil(hypot(s.x - m.lx, s.y - m.ly, s.z - m.lz) / .32))); for (let k = 0; k < n; k++) { const t = (k + random()) / n, x = lerp(m.lx, s.x, t) - va.x * .3, y = lerp(m.ly, s.y, t) - va.y * .3, z = lerp(m.lz, s.z, t) - va.z * .3; smoke(x, y, z, 1, .22, .16, 1.0, .30, .55, .12, .03); if (k & 1) puff(x, y, z, 0, 0, 0, .3, -.5, .13, 4, 7, 2.6, .6, .9, 1); } m.lx = s.x; m.ly = s.y; m.lz = s.z; const e = s.kind === 2 ? [9, 2.0, .5] : [8, 4.5, 1.6]; glow(s.x - va.x * .28, s.y - va.y * .28, s.z - va.z * .28, s.kind === 2 ? 1.3 : .8, 8, e[0] * .5, e[1] * .5, e[2] * .5, .8); glow(s.x - va.x * .2, s.y - va.y * .2, s.z - va.z * .2, .34, 7, 9, 4.4, 1.4, 1, 1, 0, 1, -va.x * 1.1, -va.y * 1.1, -va.z * 1.1); }
    }
  }

  // ---------------------------------------------------------------- frame
  const pool = {}; let mistT = 0;
  function sync(S, dt, look, idle) {
    if (!ready || !blocksRef.length) return; clock += dt; U.uTime.value = clock; dt = min(dt, .1);
    const mode = S.get('mode'), x = S.get('x'), z = S.get('z'), t = S.get('mode_t'), gun = S.get('gun'), aim = S.get('aiming'), sawT = S.get('saw_t'), lean = S.get('lean'), hgt = S.get('height'), speed = S.get('speed'), reload = S.get('reload'), phase = S.get('phase'), phT = S.get('phase_t');
    // ---- hero
    hero ||= rig(0); const h = hero; h.x = x - S.get('nz') * lean * .95; h.z = z + S.get('nx') * lean * .95; h.y = S.get('y'); let d = S.get('body') - h.yaw; d = atan2(sin(d), cos(d)); h.yaw += d * (1 - exp(-17 * dt));
    if (h.wasDead && mode !== 6) { h.rag = null; h.wasDead = false; h.new = true; h.yaw = S.get('body'); }
    const inCover = mode === 1, low = inCover && hgt < 1.5, sawing = mode === 5 || sawT > .02, firing = h.fired > .75 || S.get('cool') > .02; h.ready = aim || firing || sawing ? 1.3 : max(0, (h.ready || 0) - dt); const up = (h.ready > 0 || reload > 0) && mode !== 2 && mode !== 3 && mode !== 4;
    const o = hO; Object.assign(o, { gun, stride: mode === 2 ? 4.2 : 3.0, run: mode === 2 ? 1 : 0, up: up && !(low && !aim && !firing) ? 1 : 0, pitch: mode === 2 || mode === 6 ? 0 : look.pitch, lean: mode === 2 ? .55 : aim ? .10 : .07, crouch: low ? (hgt < 1.2 ? 1 : .55) : 0, reload: reload > 0 ? max(.02, reload) : 0, side: inCover ? lean * .45 : 0, tilt: 0, hunch: 0, legs: null, plant: 0, pit: 0, rol: 0, pivot: 0, sink: 0, thrust: 0, flash: 0, spin: gun === 4 && S.get('cool') > .001, saw: sawing, look: 0, cant: aim && gun !== 4 ? .10 : 0, roll: 0, twist: 1, turn: 0 });
    if (mode === 3) { const k = min(1, t / .5), e = k * k * (3 - 2 * k); o.pit = -e * 2 * PI; o.pivot = .52; o.crouch = 1; o.hunch = .75; o.sink = .02; h.y += .06 * sin(k * PI); o.legs = [0, .34, -.18, sin(k * PI)]; o.up = 0; o.nod = .5; } else o.nod = 0;
    if (mode === 4) { const k = clamp(t / .45, 0, 1), a = sin(k * PI); o.legs = [.34, .62, .12 - k * .5, a]; o.rol = -a * .28; o.lean = .35; o.plant = a > .25 ? .72 : 0; o.up = 0; h.y += a * .10; }
    if (sawing) { const j = mode === 5 ? .012 : .005; o.pitch = mode === 5 ? .30 + sin(t * 9) * .05 : .06; o.thrust = mode === 5 ? .10 : .02; o.lean = mode === 5 ? .26 : .12; h.x += rand(-j, j); h.z += rand(-j, j); if (mode === 5) o.roll = .12; }
    const melee = S.get('melee_t'); if (melee > .3 && mode !== 5) o.thrust = .12;
    if (mode === 6) { if (!h.rag) { h.wasDead = true; pose(h, o, dt); const a = atan2(x - S.get('hurt_x'), z - S.get('hurt_z')); dropDead(h, sin(a) * 2.2, .8, cos(a) * 2.2, rand(-1, 1)); } ragdoll(h, o, dt); } else pose(h, o, dt);
    const scope = aim && gun === 2 && mode !== 6 && !idle, camD = hypot(S.get('cam_x') - h.x, S.get('cam_y') - 1.4, S.get('cam_z') - h.z); show(h, !scope && (idle || camD > .55), gun);
    if (scope) heroGun.ok = false; else { heroGun.x = h.muz.x; heroGun.y = h.muz.y; heroGun.z = h.muz.z; heroGun.ok = mode !== 6; } blob(h.x, h.z, 1.25, .5);
    if (sawing && gun === 0 && !scope) { va.set(0, -.045, -.6).applyQuaternion(h.gq).add(h.gp); if (mode === 5) { const f = va; if (random() < dt * 60) blood(f.x, f.y, f.z, 2, 2.4); if (random() < dt * 30) sparks(f.x, f.y, f.z, 3, 5, .25); } else if (random() < dt * 14) smoke(va.x, va.y, va.z + .2, 1, .2, .06, .4, .22, .35, .4, .05); }
    // ---- foes
    const foes = S.rows('foes'); for (const k in pool) pool[k].seen = false;
    for (let i = 0; i < foes.length; i++) {
      const f = foes[i]; if (!f.kind || !KIND[f.kind]) continue; const key = i * 8 + f.kind, r = pool[key] ||= rig(f.kind), K = r.K, S_ = K.S; r.seen = true;
      if (f.state !== 5 && r.rag || !r.live && f.state !== 5) { r.rag = null; r.new = true; r.s.crouch = f.crouch; r.gqT = null; r.fired = r.kick = 0; }
      r.x = f.x; r.z = f.z; r.y = 0; r.yaw = f.yaw; const g = K.guns.length ? K.guns[0] : -1, dx = x - f.x, dz = z - f.z, dist = hypot(dx, dz), wind = f.windup > 0 ? 1 : 0, o = fO, moving = f.speed > 2.2;
      Object.assign(o, { gun: g, stride: 0, run: f.speed > 3.6 && K.guns.length ? smooth(3.6, 5, f.speed) : 0, up: f.state === 2 && (!moving || r.fired > 0 || f.kind === 5) ? 1 : 0, pitch: atan2(hgt * .75 - 1.3 * S_ * (1 - f.crouch * .4), max(1.5, dist)), lean: f.kind === 4 ? .16 : f.kind === 5 ? .06 : .12, crouch: f.crouch * .95 * .95 / S_ / .46 * .82, side: 0, tilt: 0, reload: 0, reach: 0, hunch: f.crouch * .10 / S_, legs: null, plant: 0, pit: 0, rol: 0, pivot: 0, sink: 0, thrust: 0, flash: f.flash > 0 ? min(1, f.flash * 6) : 0, spin: f.kind === 5 && (wind || r.fired > 0), look: 0, nod: 0, cant: g === 6 ? .1 : 0, roll: 0, twist: 1, turn: 0, wind: 0, saw: 0, sinkBy: 0 });
      if (f.kind === 2) o.wind = wind ? smooth(0, .12, f.windup) : 0; if (f.kind === 2 && r.wasWind && !wind) r.kick = 1.3; r.wasWind = wind; if (wind && f.kind >= 4) { o.lean -= .05; const mz = r.muz; glow(mz.x, mz.y, mz.z, .5 + random() * .3, 8, 5, 1.3, .25, .8); }
      if (f.state === 1) { const k = clamp(f.t, 0, 1.2); r.y = -k * 1.55 * S_; o.up = 0; o.reach = smooth(0, .4, k); o.lean = .3; o.rol = sin(clock * 9 + i) * .05; if (random() < dt * 22) smoke(f.x + rand(-.5, .5), .15, f.z + rand(-.5, .5), 1, .5, .3, .9, .12, .5, .7, .1); }
      if (f.state === 3) { o.up = 0; o.hunch = .35; o.rol = sin(clock * 5 + i) * .10; o.pit = .10; o.nod = .5 + sin(clock * 11) * .1; o.crouch = .25; o.turn = sin(clock * 6) * .2; }
      if (f.state === 4) { r.x += rand(-.02, .02); r.z += rand(-.02, .02); o.up = 0; o.hunch = -.35; o.pit = .14; o.nod = -.5; o.reach = .5; r.y = .07 * min(1, t * 3); }
      if (f.state === 5) { if (!r.rag) { r.live || pose(r, o, dt); pose(r, o, 0); let vx = -sin(f.yaw + PI) * -1, vz = -cos(f.yaw + PI) * -1, vy = .6, k = 1.5; const boom = clock - lastBoom.t < .2 ? hypot(f.x - lastBoom.x, f.z - lastBoom.z) : 99; if (boom < 7) { vx = (f.x - lastBoom.x) / (boom || 1); vz = (f.z - lastBoom.z) / (boom || 1); k = 6.5; vy = 4.6; } else if (clock - lastSaw < .15) { vx = f.x - x; vz = f.z - z; k = 1.4; vy = 1.6; } else if (r.flinch > .05) { vx = r.hx; vz = r.hz; k = gun === 1 ? 4.6 : gun === 2 ? 4 : 2.3; vy = gun === 1 ? 1.8 : .5; } k /= sqrt(S_); if (random() < .25 && k < 4) { k *= -.35; } dropDead(r, vx * k, vy, vz * k, rand(-1.6, 1.6)); }
        o.sinkBy = max(0, f.t - 3.1) * .75 * S_; ragdoll(r, o, dt); if (r.rag.t < 1.2 && random() < dt * 9) decal(r.p[CHEST].x, 0, r.p[CHEST].z, 0, 1, 0, rand(.5, 1.1), 14, .28, .03, .02, .5); }
      else pose(r, o, dt);
      show(r, true, g); blob(r.p[HIP].x, r.p[HIP].z, (f.kind === 2 ? 1.2 : 1.15 * S_), .55 * (f.state === 5 ? .6 : 1));
      if (f.state === 2 && r.snarl > .05) { const e = r.p[HEAD]; glow(e.x - sin(f.yaw) * .2, e.y + .12 * S_, e.z - cos(f.yaw) * .2, .7 * S_, 8, 5, .7, .2, r.snarl * .8); }
    }
    for (const k in pool) if (!pool[k].seen && pool[k].live) { show(pool[k], false); pool[k].rag = null; pool[k].new = true; }
    supplies(S, dt, idle); projectiles(S, dt);
    // ---- fires, burrows, mist
    heat = max(ease(heat, 0, .5, dt), phase ? .55 : phT < 5 ? 1 - phT / 5 : .12); const FU = U.uFire.value;
    for (let i = 0; i < torchAt.length && i < FIRES; i++) { const a = torchAt[i], fl = .78 + .22 * sin(clock * 11 + i * 2.1) * sin(clock * 7.3 + i) + .1 * sin(clock * 23 + i * 5); FU[i].w = 1.5 * a[3] * fl; const s = a[3]; for (let k = 0; k < 3; k++) { const u = (clock * (.9 + k * .13) + k * .37 + i * .21) % 1; glow(a[0] + sin(clock * 3 + k * 2 + i) * .07, a[1] + .16 + u * .85 * s, a[2] + cos(clock * 2.6 + k + i) * .07, (1.15 - u * .65) * s, 4 + (k & 1), 5, 1.75, .38, (1 - u) * min(1, u * 6) * .85, 1, clock * (k - 1) + k * 2 + i); } glow(a[0], a[1] + .45, a[2], 3.6 * s, 8, 1.5, .5, .12, .42 * fl); if (random() < dt * 1.6) puff(a[0], a[1] + .5, a[2], rand(-.3, .3), rand(.8, 1.8), rand(-.3, .3), .035, 0, rand(.8, 1.7), 8, 6, 2, .5, 1, 1, -.4, .4); if (level && random() < dt * 1.3) smoke(a[0], a[1] + 1.2, a[2], 1, .15, .45, 2.4, .07, .28, .9, .1); }
    burrowAt.forEach(([bx, bz], i) => { const j = torchAt.length + i, fl = .8 + .2 * sin(clock * 5 + i * 1.7); if (j < FIRES) FU[j].w = (.35 + heat * 1.5) * fl; glow(bx, .08, bz, 3.6, 8, 2.2, .55, .1, (.2 + heat * .55) * fl, 1, 0, 2); glow(bx, .2, bz, 1.1, 15, 1.6, .42, .1, heat * .38 * fl, 1, 0, 1, 0, 2.4 + heat * 2, 0); if (random() < dt * (1.2 + heat * 5)) puff(bx + rand(-.8, .8), .1, bz + rand(-.8, .8), rand(-.2, .2), rand(.6, 1.8), rand(-.2, .2), .035, 0, rand(.7, 1.6), 8, 6, 1.7, .35, 1, 1, -.3, .3); if (level && random() < dt * (.6 + heat)) smoke(bx, .3, bz, 1, .2, .6, 2.6, .07, .3, .8, .4); });
    if (level) { mistT -= dt; if (mistT < 0) { mistT = coarse ? .5 : .26; const a = rand(0, 6.28), r = rand(7, 20), c = rand(.13, .19); puff(cam.position.x + cos(a) * r, rand(.3, .8), cam.position.z + sin(a) * r, rand(.15, .5), 0, rand(-.1, .2), rand(4, 6), .3, rand(5, 8), random() * 4 | 0, c * 1.05, c * .97, c * .95, coarse ? .10 : .13, 0, 0, 0, rand(-.05, .05)); } }
    flash.intensity *= exp(-26 * dt); boomLight.intensity *= exp(-7.5 * dt); shake *= exp(-7 * dt);
    // ---- camera
    if (idle) { const a = clock * .055 + 2.6, r = 4.6; cam.position.set(h.x + sin(a) * r, 1.15 + .2 * sin(clock * .11), h.z + cos(a) * r); cam.lookAt(h.x + cos(a) * 1.0, 1.45, h.z - sin(a) * 1.0); fov = 46; }
    else {
      const run = mode === 2, st = h.ph * 2 * PI * 2, k = run ? 1 : min(1, speed / 6) * .3 * (aim ? .3 : 1), s = shake * (mode === 5 ? 2 : 1) + (mode === 5 ? .014 : 0);
      cam.position.set(S.get('cam_x') + rand(-s, s), max(.25, S.get('cam_y') + sin(st) * .032 * k + rand(-s, s)), S.get('cam_z') + rand(-s, s));
      cam.rotation.order = 'YXZ'; cam.rotation.set(look.pitch + rand(-s, s) * .15, look.yaw, sin(st * .5) * .010 * k + (mode === 3 ? sin(min(1, t / .5) * PI) * .03 : 0));
      const want = run ? 76 : aim ? (gun === 2 ? 17 : gun === 5 ? 44 : 48) : 66; fov += (want - fov) * (1 - exp(-12 * dt));
    }
    if (abs(cam.fov - fov) > .01) { cam.fov = fov; cam.updateProjectionMatrix(); } cam.updateMatrixWorld();
    ash.material.uniforms.uPx.value = R.domElement.height / (2 * Math.tan(cam.fov * PI / 360)); particles(dt); draw();
  }
  const hO = {}, fO = {};

  // Draw everything once, off to the side, so no shader compiles in the middle of a fight.
  function warm() {
    size(W, H); const S = [1, 2, 3, 4, 5].map((k, i) => { const r = pool[i * 8 + k] ||= rig(k); r.x = (i - 2) * 2; r.z = -8; Object.assign(fO, { gun: r.K.guns[0] ?? -1, up: 1 }); pose(r, fO, .016); show(r, true, fO.gun); return r; }); hero ||= rig(0); hero.x = 0; hero.z = -4; for (let g = 0; g < 6; g++) { pose(hero, { gun: g, up: 1 }, .016); } show(hero, true, 0); for (const o of hero.guns) o.m.visible = true;
    cam.position.set(0, 2, 2); cam.lookAt(0, 1, -6); cam.updateMatrixWorld(); glow(0, 1, -5, 1, 0, 1, 1, 1, 1); decal(0, -9, 0, 0, 1, 0, .1, 12, 1, 1, 1, 0); particles(.001); draw(); for (const r of S) { show(r, false); r.new = true; } hero.new = true;
  }
  function size(w, h) { W = w; H = h; if (!R) return; const long = min(devicePixelRatio || 1, coarse ? 1.4 : 1.6); const cap = sqrt((coarse ? 1.25e6 : level > 1 ? 2.6e6 : 2.2e6) / max(1, w * h)); R.setPixelRatio(min(long, max(.6, cap)) * (View.scale || 1)); R.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); targets(); }
  let odd = false;
  function quality(l) { l = clamp(l | 0, 0, 2); if (R && !R.extensions.has('EXT_color_buffer_float') && !R.extensions.has('EXT_color_buffer_half_float')) l = 0; if (l === level && (l === 0 || rtMain)) return; level = l; U.uHdr.value = l ? 1 : .09; if (ready) size(W, H); if (sun) sun.castShadow = true; }
  function project(x, y, z) { if (!cam) return { x: 0, y: 0, behind: true }; v3.set(x, y, z).applyMatrix4(cam.matrixWorldInverse); const behind = v3.z > -cam.near; v3.applyMatrix4(cam.projectionMatrix); return { x: (v3.x * .5 + .5) * W, y: (.5 - v3.y * .5) * H, behind }; }
  return { init, arena, sync, event, size, quality, project, scale: 1, get level() { return level; }, get fov() { return fov; }, get calls() { return R ? R.info.render.calls : 0; }, get triangles() { return R ? R.info.render.triangles : 0; } };
})();
