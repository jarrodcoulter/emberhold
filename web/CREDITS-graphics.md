# Graphics credits

## Third-party source material (all CC0 1.0, public domain dedication)

Taken from the npm package `aframe-enviropacks` 0.10.0 (https://www.npmjs.com/package/aframe-enviropacks). Its Readme states that its
HDRIs come from HDRI Haven and its textures from Texture Haven and CC0 Textures, all "licensed CC0". (HDRI Haven and Texture Haven are now Poly Haven.)

| Source file set | Original | Licence | Used in |
| --- | --- | --- | --- |
| `rock_05` diffuse, normal, roughness, AO | Texture Haven / Poly Haven, https://polyhaven.com/a/rock_05 | CC0 | `tex/floor*.webp`, `tex/stone*.webp`, `tex/masonry*.webp` |
| `sandstone_cracks` diffuse, normal, roughness, AO | Texture Haven / Poly Haven, https://polyhaven.com/a/sandstone_cracks | CC0 | same as above |
| `the_sky_is_on_fire` panorama | HDRI Haven / Poly Haven, https://polyhaven.com/a/the_sky_is_on_fire | CC0 | `tex/sky.webp` (upper half, regraded, horizon buildings removed) |

The stone layouts, joints, cracks, moss and stains were generated and composited over those scans.

## Original work made for this game

- `tex/detail.webp`, `tex/fx.webp`: generated procedurally.
- `models/chars.txt`, `models/props.txt`, `models/env.txt` (base64): every soldier, creature, weapon, supply and ruin was modelled as signed distance
  fields and baked to meshes. No third-party models.
- `view.js`: shaders, animation, ragdolls, particles and post-processing.
