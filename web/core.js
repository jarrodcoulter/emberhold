// Loads the Blood module and reads its state by field name.
window.Ember = (() => {
  const L = window.EMBER_LAYOUT, G = L.Game.fields;
  const bytes = Uint8Array.from(atob(window.EMBER_WASM), c => c.charCodeAt(0));
  let ex, ptr, U, F;
  const refresh = () => { if (!U || U.buffer !== ex.memory.buffer) { U = new Uint32Array(ex.memory.buffer); F = new Float32Array(ex.memory.buffer); } };
  const isInt = t => t === 'u32';
  const get = k => { const f = G[k]; return isInt(f.type) ? U[(ptr >> 2) + f.at] : F[(ptr >> 2) + f.at]; };
  const row = (k, i) => {
    const f = G[k], S = L[f.type].fields, at = (ptr >> 2) + f.at + i * f.size, o = {};
    for (const n in S) o[n] = isInt(S[n].type) ? U[at + S[n].at] : F[at + S[n].at];
    return o;
  };
  return {
    has: k => k in G,
    async load() {
      const { instance } = await WebAssembly.instantiate(bytes, {}); // No imports: the game can touch nothing out here.
      ex = instance.exports; ex.__wasm_call_ctors?.();
      const size = L.Game.size * 4; ptr = ex.blood_alloc(size, 16) >>> 0;
      new Uint8Array(ex.memory.buffer, ptr, size).fill(0); refresh();
    },
    start(seed, wave = 1, score = 0) { ex.em_start(ptr, seed >>> 0, wave >>> 0, score >>> 0); refresh(); if (get('seal') !== 0xB100D) throw Error('State layout does not match the Wasm module'); },
    tick(dt, mx, mz, yaw, pitch, held) { ex.em_tick(ptr, dt, mx, mz, yaw, pitch, held); refresh(); },
    get, row, count: k => G[k].n,
    rows: k => Array.from({ length: G[k].n }, (_, i) => row(k, i)),
  };
})();
