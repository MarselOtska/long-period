# Long Period - design direction
Big-wave surfing, late morning, sun behind the wave. Painterly-real, not neon.
- Personality: heavy, quiet, a bit terrifying. The wave is the hero; the UI stays out of its way.
- Type: Sofia Sans Extra Condensed Italic only (bundled, OFL). 800 for numbers and title, 500 for labels.
- Colour: foam #f4f1e6, ink #04222e, one accent, vest orange #ff6a2b (also the rider, so the eye finds both).
- Layout: HUD lives in the corners; tricks print low-centre. No cards, no glass, no badges.
- Motion: camera carries the drama (FOV with speed, drop on airs). UI only moves when something is scored. Reduced motion disables shake and radial blur.
- Rendering: raw WebGL2, no libraries. Sky, clouds and cliffs are raymarched once at load into a panorama; the wave is one parametric mesh shared by GLSL and physics.
