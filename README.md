# Motionforge

I built Motionforge after noticing a foot-slide bug in my own open-world story game, which I was building for single-player and multiplayer. A foot would look planted, but the character kept drifting over it. I wanted to inspect that failure frame by frame before attempting a fix.

Motionforge is a browser workbench for inspecting and repairing humanoid foot contact in an embedded GLB. Start with a synthetic slide, calibrate the floor and joint mapping, then approve or reject contact intervals. Preview the correction on the same timeline as the original. Export is a separate step: the workbench validates the output and checks its measurements after reloading it.

## Quick start

Use Node 22 or newer.

```sh
npm ci
npm run dev
```

Start with the built-in contact study. The 4 cm and 10 cm translated-hip cases are generated fixtures, not motion-capture measurements. For optional pose reference, run `npm run assets:setup` before starting the dev server. This downloads the pinned MediaPipe assets; contact inspection runs independently.

```sh
npm test
npm run test:e2e
npm run build
```

## Scope

- Target: humanoid rigs that fit the supported joint map and a calibrated flat floor.
- The contact proposals and corrections depend on that calibration. An algorithmically planted foot is not a physical contact measurement.
- This is a standalone prototype. It is not evidence that the original game’s foot-slide bug was fixed in production.
- No personal gameplay video, private recordings, or user-imported motion data is included in this repository.

See [ATTRIBUTIONS.md](ATTRIBUTIONS.md) for bundled reference, character and typeface credits, and [SOURCE.md](SOURCE.md) for source provenance and the checks run on this snapshot.

