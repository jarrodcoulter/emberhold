# Asset generators

These built the files in `web/models`, `web/tex` and `web/snd`. You don't need them to play or build the game. They are one-off scripts, kept so the assets can be changed later, and they expect a `work/` folder holding the source packages named in `web/CREDITS-graphics.md` and `web/CREDITS-sound.md`.

- `art/`: signed-distance-field models (`chars.py`, `guns.py`, `env.py`) and textures (`tex.py`, `sky.py`).
- `sound/`: layers and masters the sound effects and music samples.

The model scripts write `.bin` files. Base64-encode them to `web/models/<name>.txt`, for example `base64 -w0 chars.bin > chars.txt`.
