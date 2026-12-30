# Motionforge

Motionforge is a browser workbench for inspecting and repairing humanoid foot contact in GLB animations. It began with a sliding-foot bug in my open-world game: a foot appeared planted while the character drifted over it. Start with a synthetic slide, calibrate the floor and joint mapping, then approve or reject contact intervals. Preview the correction on the same timeline as the original. Export is a separate step: the workbench validates the output and checks its measurements after reloading it.

![Original foot-contact study illustration; explanatory artwork, not a screenshot or measurement](public/artwork/Motionforge_Contact_1600x1000.png)

*Contact-study illustration; not a screenshot or measured result.*

## Quick start

Use Node 22 or newer.

```sh
npm ci
npm run dev
```

Start with the built-in contact study. The 4 cm and 10 cm translated-hip cases are generated fixtures, not motion-capture measurements. For optional pose reference, run `npm run assets:setup` before starting the dev server. This downloads the pinned MediaPipe assets; contact inspection runs independently.

```sh
npm test
npm run test:e2e   # focused MF06 fixture, not a browser test
npm run build
npm run test:browser   # Playwright; browsers must be installed
```

## Studio workbench

The editor keeps the original and repair preview on a matched slate stage, with copper and blue sole markers matching the actual left/right trajectories. The contact ruler, approved contact lanes and numeric inspector use the same clip time. The workflow indicator reads live calibration, analysis, approvals and preview state; "previewed" does not mean every requested correction was possible. Use the inspector to see the exact refusals and the Export dialog for verification.

The original contact-study illustration remains available under **About the foot-contact study**; it is explanatory artwork, not a gameplay screenshot or measured output.

## A repair can help without fixing the whole contact

The [contact review build](https://github.com/rvsin8/motionforge/tree/e087472150d02a3682d5c0cb0059772db64c9386) lets you select an approved contact and jump straight to its comparison. On the built-in synthetic left-foot contact, slide inside the contact fell from 4.00 to below 0.01 cm/s. Positional drift across the full one-second window fell from 11.74 to 4.55 mm RMS, but the full-window slide rate stayed essentially the same once the transition ramps were counted. The unreachable stress case is refused and left unchanged.

These are measurements from the synthetic fixture, not motion capture or a browser performance result. The comparison is in the review branch, not the default build.

## Export and backup safeguards

The export verifier refuses stale analysis revisions, missing or duplicate contact rows, non-finite metrics, and changes above the declared numerical tolerance. Rotation-only correction must stay within the existing 0.1% segment-length limit in the source, preview and reloaded export. The corrected clip is checked for added, removed, duplicated or altered unrelated channels before serialization. Project import also refuses ZIPs with duplicate recognized filenames instead of accepting whichever entry comes last.

Run `npm test` and `npm run typecheck` to replay the checks. The default tests do not modify tracked fixtures or write evidence into the source tree. To retain a new generated original/corrected GLB and numerical reports for review, run `MF_EVIDENCE_DIR=/path/to/new-evidence npm test`; roundtrip and benchmark subdirectories refuse to overwrite previous runs. The build preserves the canonical compressed starter whenever its decoded source bytes are unchanged. The procedural GLB test serializes, validates and reloads the actual corrected clip; the shipped derived contact-study asset tests geometry and numerical behavior without GPU texture rendering. These checks establish bounded fixture behavior, not arbitrary production rigs, physical contact or real-device graphics.
 
## Scope

- Target: humanoid rigs that fit the supported joint map and a calibrated flat floor.
- The contact proposals and corrections depend on that calibration. An algorithmically planted foot is not a physical contact measurement.
- This is a standalone prototype. It is not evidence that the original game’s foot-slide bug was fixed in production.
- No personal gameplay video, private recordings, or user-imported motion data is included in this repository.

See [ATTRIBUTIONS.md](ATTRIBUTIONS.md) for bundled reference, character and typeface credits, and [SOURCE.md](SOURCE.md) for source provenance and the checks run on this snapshot.


### December 29 export integrity check

An unrelated animation can legitimately share the corrected clip's display
name. The export verifier now checks every ordered clip and every serialized
channel (identity, interpolation, duration, key times and values) before
measuring the selected clip by its index. The new same-name regression failed
on the former implementation and passes on this one.

The CPU round-trip suite also exercises the bundled Cesium Man skinned mesh
and original walk, stripping textures only in the test's in-memory materials.
The Khronos validator reports zero errors and the corrected metrics stay within
the declared numeric tolerance. This does not validate textures, device rendering,
or physical contact ground truth. `npm test` (120 Vitest checks plus one starter compression test) and `npm run build`
passed on the December 30 maintenance candidate, alongside four local software-rendered Chromium checks of export hashes, diagnostic privacy, live-view continuity and offscreen editing. Physical GPU/device performance and real-motion validation remain open.
