# Source provenance

This source-only candidate is staged from the owner’s Motionforge Reliability Kit. The kit identifies source commit `38d4d7c83d51dcb9d9e8dc7639c7cca11049565e` (app 0.3.0), which matches the managed Site’s saved version 11 source ID. It is not a complete export of the Site and does not change the private live app.

The staged runtime, configured build tools, tests, and selected sample assets were checked against the kit’s manifest. `SHA256-original-files.json` tracks 143 unchanged files from that archive. Each of these 143 files also independently matched the saved version’s Git blob at the exact path. The README, this provenance note, gitignore additions, and unavailable-by-default pose manifest are release-specific. No original Git history, private hosting configuration, build output, diagnostic logs, user recordings, or imported motion files are included. Optional pose inference downloads the pinned MediaPipe model/runtime locally through `npm run assets:setup`; binaries are not vendored.

Public demo materials are credited in `ATTRIBUTIONS.md`. The example character and its texture retain the Cesium attribution and license. The three reference videos and their browser-compatible transcodes retain the respective source credits, license and disclosed modifications. The deterministic FORGE-01 fixture is a synthesized rig, not captured human motion. The contact figure illustrates the problem; it is not measured output.

Asset checks in this review:
- All three WebM transcodes matched the project's byte counts and SHA-256 record.
- The compressed study restored the exact original GLB.
- Text screening found no standard private-key, GitHub-token, OpenAI-token, Google-key, AWS-key or MongoDB credential signatures in the staged paths; this is not a general security certification.

No live deployment or browser certification is implied by this source snapshot.

Fresh verification on the staged snapshot: Node 24, locked npm dependencies, 85 tests passed across 11 files, including synthetic GLB output validation and fresh reload. The production build completed; all six regenerated application JS/CSS bundles matched the owner kit byte-for-byte. The optional reference-pose runtime and browser workflows were not rerun for this release.

### December 30 source cleanup

Removed `src/components/ContactOpening.tsx`, which had no imports or runtime route. The original archive SHA-256 manifest remains historical; it still identifies the source as it was staged. The exact pre/post candidate produced byte-identical index.html and all six application JS/CSS bundles. All 119 CPU tests, compiler lint and production build passed. No rendering or deployment is implied.
