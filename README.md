# Long Period

By [Marsel Otska](https://github.com/MarselOtska)

![Title screen](screenshots/title.png)

A big-wave surfing game in plain JavaScript and WebGL2. No engine, no libraries, no build step, no textures or models: open `index.html` in a desktop browser.

![Riding the wave](screenshots/ride.png)

| Key | On the wave | In the air |
| --- | --- | --- |
| Left / Right (A / D) | climb / drop | spin |
| Up / Down (W / S) | drive / stall | flip |
| Space | drive | grab |
| M, Esc, R | mute, pause, restart | |

Touch: drag on the left half to carve. Hold the right half to drive, or pull down to stall.

- Barrel: stall in the pocket until the lip lands over you, then drive out before the tube shuts.
- Air: drop low, then climb hard and hit the lip ahead of the break. Finish the spin before landing.
- Tricks raise the multiplier; it lapses after five seconds without one. Every 32 s the set gets bigger and faster.

Code: `src/wave.js` is the wave surface for physics and must match `SURF` in `src/shaders.js`. `src/render.js` holds the WebGL passes, `src/game.js` physics, camera, spray and scoring, `src/audio.js` the noise synth.

Font: Sofia Sans Extra Condensed, SIL Open Font License ([text](assets/OFL.txt)).

\#webgl2 #javascript #gamedev #surfing #shaders #glsl #raymarching #browsergame
