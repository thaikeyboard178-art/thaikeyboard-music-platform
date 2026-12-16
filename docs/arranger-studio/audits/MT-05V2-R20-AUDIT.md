# MT-05V2-R20 — Style Library & Personal Style Management

## Checkpoints and scope

GitHub branch `mt-05v2-arranger-studio` started at `fdddfc6`. Module 5 Sites V19 started at `78ed3d5fe1dddfde5975afb752fefddae4a3f5e3`. Existing files in the R20 diff matched the staging baseline before copying the change set. [Approved scope](../MT-05V2-R20.md).

- `c8d2468` records the specification.
- `7c7fa8f` adds the Worker endpoints, transactional D1 storage and authorization tests.
- `1cc5a19` integrates both Studio modes, the Admin panel and the reviewed SQLite migration metadata.
- `1fd3e84` and `9d4dc3a` extend workflow and data separation checks.

## Storage and access

Migration 0007 adds only style_personal, style_versions, style_limits, style_stars and style_submissions with indexes. Drizzle proposed removing scored_sessions.configuration due to pre-existing drift. That SQL was discarded before execution and the previous snapshot entry was retained. No shared table DDL, role, auth, Worker entry point, R2 or engine changes.

- GET /api/styles/personal returns the authenticated account's active heads, stars, storage limit and active categories. POST to the same route supports create, update, rename, duplicate, delete, favorite and submit. The existing Worker write context checks origin, content type and account. Identity comes from the server session.
- GET /api/styles/my_<id> and /api/styles/my_<id>/revisions/<n> resolve playback for the owner only. Every read of a playable revision checks its original Factory pin. Soft withdrawal keeps old pins available. Hard revocation blocks subsequent playback fetches, including derived personal copies. Already downloaded bytes cannot be recalled.
- The server materializes normalized tracks and section data from a published pin or an owned revision, applies the accepted rule proposal and whitelists per-track mix and compatible sound IDs. Gzip documents contain sound references. Project-only chords, timeline, bus/master overrides, solo, recording lanes and history do not enter the request contract. Project JSON continues to hold style ID and revision. A new revision or a tombstone never overwrites the payload referenced by an older Project. Updates do not repin an open project automatically.
- The five-slot default has one server definition with per-owner overrides. Creation and duplication use a conditional D1 guard in the same batch as insertion. Updates and deletions compare the exact head in the write transaction. Stale writes and capacity conflicts return 409. Deleted heads and stars do not count. Historical storage is retained and will need a separate retention policy if volume grows.
- Feature access remains open for both modes. No generation counter is consumed by preview or save. Source types reserve AI-generated separately from rule-based. The client cannot claim arbitrary AI provenance. A future provider needs an independent quota and a server-validated generation/acceptance path. No provider, billing, subscription or cloud project storage is active.
- POST submit requires explicit publish-v1 consent and references an immutable revision. GET /api/styles/submissions and GET /api/styles/submissions/<ticket> are Admin only. POST accept/reject to the queue requires Admin and an undecided ticket. Acceptance and independent Factory draft creation commit together. Editing happens in the existing Factory editor after intake. The draft requires separate rights confirmation and publication. A rejected ticket never creates a Factory Style.

## Evidence

- TypeScript passed. Full Vitest run with one worker and 30 s timeout had 2,227 passes and three skips, no failures. The Style Library suite passed 181/181 on the reviewed migration. The final expanded HTTP test file passed 25/25 separately. These are overlapping runs. The first consent test expected HTTP 400 instead of the existing validation contract 422. Corrected the expectation and verified refusal.
- HTTP tests exercise forged owner, another account reading and writing, malicious project fields, accepted rule proposal, sound substitution, gain/pan/mute, stale writes, concurrent quota, deletion, draft permissions, publication, soft withdrawal and hard revoke. The tests use a SQLite D1 adapter and simulated platform headers.
- Additional workerd/Miniflare checks using a clone of local test data gave 200 and 409 for two concurrent creates at four slots. Two simultaneous Admin decisions created exactly one draft. A different member could fetch the newly published Factory copy but received 404 on the private source. The original content hash stayed unchanged.
- Chromium with isolated contexts and test identities verified Save as My Style, Favorites, Simple load, Studio update, preview from a second session, explicit submission and isolation. These sessions simulate devices and accounts. No private staging account was used for these tests.
- The Sites staging checkout built successfully with existing chunk and config-script warnings. Smoke passed 5/5. Initial extended browser workflow failed at a missing File-menu mapping in the test helper. Added the mapping and restarted against a fresh test database.
- The separate Chromium library workflow passed with local workerd and test accounts. Run tools/check-library.cjs with ARRANGER_TESTBED_PORT pointing at an isolated style-server-testbed seeded with one published test style. It saves in Simple, changes mix and tempo, updates in Studio, verifies the Project JSON pin stays at revision 1, tests another browser context, Favorites, consent and isolation, previews in Admin and opens the draft. It then deletes the personal head, reloads, imports the earlier JSON, starts playback and exports nonempty WAV (5,537,404 bytes) and MP3 (754,207 bytes). File existence and WAV signal were checked, not subjective quality. The independent API publication test reconfirmed rights and verified the second account only sees the public copy.
- A supplemental run of check-r18-multitrack.mjs with ARRANGER_TEST_PERSONAL=1 loaded a personal revision, renamed and tombstoned it, recorded MIDI and audio using simulated devices, and passed MIDI editing. Chromium subsequently stalled dispatching a history shortcut in the audio editing checks. One retry encountered occupied ports. Another on separate ports stalled at a MIDI history shortcut. Those runs were stopped and are not counted as a complete R19 multitrack pass. No recording or editor code was changed. Physical devices and two live Sites accounts were not verified. The Project unit and storage suites passed. There is no new Project schema.

## Release gate — Sites V20 deployed, live signed-in acceptance pending

- GitHub application checkpoint 63a47ead9fb062833ab73c137d2ac444cf5f6002. Owner approved a fast-forward of the separate Module 5 staging repository from 78ed3d5 to 9e1061529ed23171307b233ed2c241dc2b56ee64. Sites confirmed V20 deployment appgdep_6b22947cd84c819186ff5ee32a4baa92 succeeded on appgprj_6b1bee9dcce08191850c13d5a960d8cd. [Studio](https://thaikeyboard-module5-staging.glassypigeon4.chatgpt.site/arranger-studio) · [Admin](https://thaikeyboard-module5-staging.glassypigeon4.chatgpt.site/admin/styles).
- Submitted archive SHA-256 4f922aec54c5100385f1a41fec6c50959cf506ed0a8cc9ba075bd41d13127e90. Migration 0007 in the archive matched the staging checkout. No R2 writes.
- Owner confirmed saving the Style JSON and D1 recorded backup.export. The owner's file was not independently hashed or restored. A restricted snapshot outside Git backed up the other 12 tables. Immediately before deployment the 13 table projections matched the baseline after export.
- DB after migration contained 18 tables. All five new tables were empty at first inspection. All 13 prior table projections matched, including two profiles (admin and student), three Styles, nine categories, 27 sound references and five revisions with matching stored content hashes. Sites truncates compressed document values, so this comparison does not independently verify every compressed byte.
- Live anonymous requests to /arranger-studio, /api/styles/personal and /api/styles/submissions returned HTTP 401 at the Sites gate. No Worker errors returned during the initial check. No authenticated cloud session was available to exercise the live member and Admin workflows or fill a real account.
- Post-deployment isolated API rerun passed 25/25. Cross-account reads and edits returned 404, non-Admin review returned 403, and two concurrent creates with four occupied slots returned 200 and 409, leaving exactly five. These tests used simulated identities and a SQLite adapter.
- No failing live check triggered rollback. If needed, restore V19 application code and retain additive tables and user records. GitHub main and production Sites V42 remained at 8d960db691aee07c9efff226f468ee6bff9ceb9b. Production deployment appgdep_6b17cc0cb26881918a876b7045c34ec9 unchanged. R21 remains paused.

## Files
- client/src/modules/arranger-studio/studio/ArrangerStudio.tsx
- client/src/modules/arranger-studio/studio/PersonalForm.tsx
- client/src/modules/arranger-studio/studio/StudioLibrary.tsx
- client/src/modules/arranger-studio/studio/personal.css
- client/src/modules/arranger-studio/style-library/http-store.ts
- client/src/modules/arranger-studio/style-library/server/d1-store.ts
- client/src/modules/arranger-studio/style-library/server/http.ts
- client/src/modules/arranger-studio/style-library/server/personal.ts
- client/src/modules/arranger-studio/style-library/server/style-api.test.ts
- client/src/modules/arranger-studio/style-manager/StyleCatalogAdmin.tsx
- client/src/modules/arranger-studio/tools/check-personal.mjs
- client/src/modules/arranger-studio/tools/check-r18-multitrack.mjs
- client/src/modules/arranger-studio/tools/studio-menu.mjs
- db/schema.ts
- docs/arranger-studio/MT-05V2-R20.md
- drizzle/0007_personal_styles.sql
- drizzle/meta/0007_snapshot.json
- drizzle/meta/_journal.json
- client/src/modules/arranger-studio/tools/check-library.cjs
- docs/arranger-studio/audits/MT-05V2-R20-AUDIT.md
- PROJECT_STATUS.md
