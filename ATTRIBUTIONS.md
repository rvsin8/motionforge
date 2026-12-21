# Asset and dependency attribution

## Original content

FORGE-01 geometry, its nineteen-bone skeleton, and all five numerical fixture clips were generated specifically for MOTIONFORGE. They contain no third-party character model or motion-capture recording.

## Reference footage

| Application asset | Original / author | License | Changes |
| --- | --- | --- | --- |
| `public/examples/reference.mp4` | [Walking in the sands](https://commons.wikimedia.org/wiki/File:Walking_in_the_sands.webm), sgu18ify | [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/) | 0–6 s excerpt, muted, resized to 640×360, H.264 transcode |
| `public/examples/reference-occluded.mp4` | Same source, sgu18ify | [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/) | Same excerpt, black lower-body rectangle added during 1.8–3.2 s |
| `public/examples/reference-side.mp4` | [Fit walking](https://commons.wikimedia.org/wiki/File:Fit_walking.webmhd.webm), Msrmesa | [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/) | 29–35 s excerpt, muted, resized to 640×480, H.264 transcode; derivative retains CC BY-SA 3.0 |

Sources and licensing were checked November 8, 2026. Credits are visible in the reference panel and included in project bundles. The occlusion fixture is synthetic modification of a real recording. None of these videos contains the application's model output; overlays appear only after actual inference.

## Models, fonts, and libraries

- MediaPipe Tasks Vision 0.10.22-rc.20250304: Apache-2.0. Google Pose Landmarker Lite float16 v1 is acquired from the official MediaPipe model bucket; source and byte checksums are in the model manifest. [Model guide](https://ai.google.dev/edge/mediapipe/solutions/vision/pose_landmarker), [Google site policies](https://developers.google.com/terms/site-policies).
- DM Sans and IBM Plex Mono: SIL Open Font License 1.1; license texts are bundled under `public/fonts`.
- Current Barlow and Barlow Condensed identity: SIL Open Font License 1.1; bundled licenses and upstream metadata are under `public/fonts/type-study/`. Newsreader, Source Sans 3 and Recursive specimens retain their licenses there as well. These are locally hosted study/identity assets, not exclusive typefaces.
- Three.js, React, Vite, Vitest, fflate, and Lucide: their respective MIT/ISC licenses, retained in installed packages.
- Khronos glTF Validator: Apache-2.0. Official validation output is retained in reports.
- Playwright: Apache-2.0.

Library authors and research sources are not project collaborators or endorsers.

## Cesium contact study

Cesium Man © 2017 Cesium. Creative Commons Attribution 4.0 International. Original source: https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/CesiumMan . The original texture, mesh, skin and walking animation are retained. Logos/trademarks remain those of their owner and no affiliation is implied. Model license: public/examples/cesium-man-LICENSE.md.

Motionforge adds two explicitly synthetic clips, freezing the walking pose at 0.5 s and translating its hips 4 cm or 10 cm in world X over one second. These are numerical studies, not captured gait. Original SHA-256 and calibration are in public/examples/contact-study.json; scripts/prepare-character.mjs reproduces the derivative from the pinned source. The virtual sole points are defined under each ankle on the posed mesh-minimum plane and must be reviewed for real work. This demonstrates the algorithm on declared markers, not measured physical contact.

## Browser-compatible reference copies

The three public/examples/reference*.webm files are VP9, muted 0–6 s transcodes of the corresponding already-credited MP4 excerpts above. They retain the same authors, licenses, framing and induced-occlusion modification. Original MP4s are retained. scripts/prepare-reference-webm.mjs reproduces them with FFmpeg; the browser decodes the real footage before replacing a reference and MediaPipe still computes the actual landmarks. WebM improves compatibility where the browser build lacks an H.264 decoder; it is not a prerecorded inference result.
