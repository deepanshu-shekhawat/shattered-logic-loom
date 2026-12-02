# The Shattered Logic Loom

A top-down, open-world pixel-art RPG where every DSA challenge you solve visibly repairs the world. MERN stack, canvas game engine, real sandboxed code execution, server-authoritative XP.
Course: **CS1237 — MERN Semester Project**.

| | |
|---|---|
| **Team members & contributions** | _Fill in before submission:_ Name 1 — … · Name 2 — … · Name 3 — … |
| **Live URLs** | Frontend: _<deploy URL>_ · API: _<deploy URL>/api/health_ · Slides PDF: `docs/` _(add your PDF)_ |
| **Demo credentials** | **Admin:** `admin@loom.test` / `ChangeMe123!` (from `ADMIN_EMAIL`/`ADMIN_PASSWORD`) · **Player:** `player@loom.test` / `Player123!` · or register a new account |

**Art:** exclusively *Pixel Crawler – Free Pack (Exterior 0.1)* in `client/public/assets/pixel-crawler/` (read its `Terms.txt` before shipping). All UI is plain CSS. No other art, no AI sprites.

## Status
| Done and tested | Not done |
|---|---|
| **Firstlight Village** (Q01–Q08), **Emberforge — The Silent Forge** (Q09–Q16), and **The Abandoned House** PvE dungeon are playable | Crossroads, Archive, Runewilds, Frontier, Citadel regions: **sealed / teaser only** — Q17–Q50 are not written |
| Physical travel Firstlight → Emberforge through a progression-gated gate (opening animation, region banner, HUD region + completion %) | Real MongoDB was **not available** in the build sandbox (see *MongoDB validation*) |
| 8 Emberforge restorations persisted server-side; Fragment II; machinery gate; hidden collectibles (stored in `localStorage`, not the DB) | Gameplay needs a keyboard (layout is responsive, no touch controls yet) |
| Ambient roaming NPC "living world" in both regions | Process-level code sandbox only (see Security) |
| 4 new visualizers (linked list, stack, queue, heap) from real execution traces | Cinematic ending / boss / many achievements |
| 68 Jest tests (93 % line coverage) + real headless-browser E2E | |

**Q09–Q16 are project-authored and are *not* from the course workbook** (`source: 'project-authored'`). Q01–Q08 are tagged the same way. They are editable by an admin (`PUT /api/quests/:qid`).

### Emberforge quests
| ID | Quest | Topic | Restores |
|---|---|---|---|
| Q09 | The Broken Chain | linked lists (removal) | drive chain reconnects and moves |
| Q10 | Reforge the Sequence | linked lists (reverse) | conveyor starts |
| Q11 | The Furnace of Last In, First Out | stacks (balanced brackets) | small furnace lit |
| Q12 | The Unfinished Work Orders | queues (round-robin) | work orders move, storage tidied |
| Q13 | The Emergency Repair System | priority queues | repair machine + priority lamp |
| Q14 | The Heart of the Furnace | heaps (k largest) | main furnace fire + smoke |
| Q15 | The Master's Workshop | queue from two stacks | workbench repaired, tools organised |
| Q16 | The Forge Awakens | heap scheduling (SJF) | machinery starts, gate opens, **Loom Fragment II** rises |

Each has JS + Python starters, public + hidden tests, hints and time/space complexity. Every reference solution (JS and Python) is run against all visible and hidden tests in `server/tests/quests.test.js`.

### Visualizers (`client/src/viz/`)
`LinkedListViz`, `StackViz`, `QueueViz`, `HeapViz` (+ the earlier array viz for Q01–Q08). Traces come from **actually running the algorithm** on the quest's test input (`*Trace.js`), with Start/Pause/Reset/Prev/Next, speed, current operation, variables/pointers, explanation and a "Completed" state. Tests: `server/tests/visualizers.test.js`.

### Living world (`client/src/game/ambient.js`)
Pure game-logic module (no React renders): state machine **Idle → Turning → Walking → Pausing → Interacting**, seeded RNG (deterministic), same collision as the player, zones and patrol routes, yielding to the player, re-planning when blocked, 2 Hz throttling of offscreen agents, activities (hammering at anvils/workbenches, farmers watering, resting travellers, small groups) that depend on restoration flags, short contextual dialogue (E to talk). 19 agents, stable IDs, never persisted. Sprites: Body_A with colour variants plus the pack's Knight/Rogue/Wizard sheets.

## Run it
```bash
# needs MongoDB (or FerretDB), optionally Redis, Node 22, python3
cd server && cp .env.example .env && npm i && npm run seed && npm start      # API :4000
cd client && npm i && npm run dev                                            # game :5173 (proxies /api)
# or: JWT_SECRET=... ADMIN_PASSWORD=... docker compose up --build            # all-in-one on :4000
```
Tests: `cd server && npm test` (`TEST_MONGO_URI`, default `mongodb://127.0.0.1:27017/loom_test`); coverage: `npm run test:cov`. CI: `.github/workflows/ci.yml` (real `mongo:7` and `redis:7` service containers).

### MongoDB validation — honest status
The sandbox this was built in has **no MongoDB server**. All tests and the browser E2E ran against **FerretDB 1.24 (SQLite backend)**, a Mongo-wire-compatible server. That validates the Mongoose models, unique indexes (`RewardClaim{userId,qid}`, `InventoryItem{userId,itemId}`), exactly-once rewards under concurrent submits and persistence — **on FerretDB**. It does **not** prove production MongoDB compatibility. Point `TEST_MONGO_URI` / `MONGO_URI` at a real MongoDB and run `npm run test:cov`; the CI workflow does exactly that on `mongo:7`. Until you have seen that go green, treat MongoDB compatibility as unverified.

## Architecture
See `docs/ARCHITECTURE.md` for the architecture and ER diagrams (Mermaid).
```
client/  React + Vite · zustand · React Router (protected + admin routes) · CodeMirror 6
  src/game/   assets · worldgen · combat · dungeon registry/interiors · emberforge · engine · ambient · dialogue
  src/viz/    trace generators + visualizer components
  src/pages/  Landing, Auth, Game, Menus (map/journal/inventory/ranks/profile), Admin
server/  Express · Mongoose · zod · helmet · cors · express-rate-limit · ioredis
  src/routes/ (URL + middleware)  →  src/controllers/ (logic)  →  src/models.js (Mongo)
  src/middleware.js (auth/RBAC/validate/errors) · src/config.js · src/executor.js + sandbox
```
Collections (≥ 3, related): `users`, `quests`, `attempts`, `playerprogresses`, `worldstates`, `inventoryitems`, `rewardclaims`, legacy `dungeonprogresses`, `dungeonrunprogresses`, `dungeonclaims`.

**Gameplay loop:** E near an NPC → accept (`POST /quests/:id/accept`) → solve → `POST /submit` runs visible + hidden tests → the server grants XP/items/flags atomically → client refetches `/world` → map objects change. Hidden tests never leave the server. Quests Q09+ are blocked server-side until their prerequisites (Q08 for Emberforge) are passed — the gate is not just a client check.

### The Abandoned House
The first playable dungeon has eight connected rooms, a hidden passage, a chest, a collectible, a stack-based rune puzzle, skeletons, a slower zombie variant, and the Skeleton Guardian. Dungeon interiors and Mira's ordinary house use the same canvas engine and collision system. Rewards, prerequisites, completion, and one-time claims are validated by the server; legacy dungeon progress is read alongside the new per-dungeon records.

The asset pack has skeleton and Orc Warrior sprites but no zombie artwork, so the zombie variant uses the pack's Orc Warrior frames with a green-grey tint. No external art is loaded. See `client/public/assets/pixel-crawler/Terms.txt` for the asset terms.

### API (selection)
`POST /api/auth/register|login|logout`, `GET /api/auth/me` · `GET /api/quests` (pagination, `search`, `region`, `difficulty`, `status`) · `GET /api/quests/regions`, `/regions/me` (unlock status + completion %) · `POST /api/quests/:qid/accept|run|submit` · `GET /api/dungeons`, `POST /api/dungeons/:id/enter|claim`, `GET /api/dungeons/:id/puzzles/:pid`, `POST /api/dungeons/:id/puzzles/:pid/run|submit` · admin `POST/PUT/DELETE /api/quests` (cap 50) · `GET /api/progress|world|inventory|leaderboard` · admin `/api/admin/overview|users|system|cache-demo`.

## Security notes
JWT in an httpOnly, SameSite cookie; bcrypt; RBAC (`player`/`admin`); helmet + CORS allow-list; zod validation everywhere; secrets only in `.env` (never committed). Code runs in a child process with empty env, throwaway cwd, 6 s wall-clock kill, 64 MB heap (JS) / RLIMIT_AS + CPU + NPROC (Python), `vm` with codegen disabled and a Python import allow-list. That is **process-level isolation, not a hardened sandbox** — for untrusted public use run it in a separate container/microVM.

## Advanced features (CS1237)
1. **Redis caching (what/why/how).** *What:* cache-aside for the quest catalog (300 s), regions, leaderboard (30 s). *Why:* these are read on every page load by every player and change rarely. *How:* `server/src/cache.js` wraps reads; admin quest edits invalidate by prefix; with no Redis it falls back to an in-process map and `/admin` says so. `/admin` → "Run cache demo" shows MISS then HIT with hit/miss counters.
2. **Rate limiting.** *What:* login 10/15 min, register 10/h, code execution 20/min, sensitive writes 60/min → HTTP 429 + message. *Why:* brute-force protection and because code execution is the expensive operation. *How:* `express-rate-limit` in `server/src/rateLimit.js`; `/admin` → "trigger login limiter".
3. **Automated testing with coverage ≥ 60 %.** 68 Jest/Supertest tests, 94 % lines / 84 % statements / 64 % branches (`npm run test:cov`; threshold enforced in `package.json`).
4. **Docker + CI/CD.** `Dockerfile`, `docker-compose.yml` (mongo + redis + app, read-only FS, dropped privileges) and a GitHub Actions workflow.

## Test results (this build)
* Jest: **6 suites, 68 tests passing** (auth, RBAC, catalog + cache, rate limit, sandbox, quest reference solutions JS+Python for Q01–Q16, Emberforge progression/bypass/XP-once/fragment-once/concurrency, visualizer traces, ambient NPC rules).
* Headless Chromium E2E (`/tmp` script, screenshots reviewed): sealed gate blocks a new player; existing Firstlight save loads; walk through the open gate into Emberforge; banner + HUD; Bram intro; Q09–Q16 each accepted, visualizer stepped, a wrong answer fails, the right answer passes, restoration flag appears in the world; server XP and 2 fragments; machinery gate opens; reload persistence of all 8 flags; Crossroads unlocked (teaser only); no console errors.

## Known limitations
* Crossroads onward is a teaser; Q17–Q50 not written.
* Existing overworld collectibles persist in browser `localStorage`; dungeon chests, keys, collectibles, and completion persist on the server.
* Keyboard-only gameplay; mobile layout is responsive but there are no touch controls.
* Sandbox is process-level; real MongoDB unverified here (see above).

## Roadmap
Done: Firstlight Village · Emberforge · The Abandoned House. Next: **Crossroads Kingdom** (hash maps / graphs, Q17–Q24, new visualizers), then Archive, Runewilds, Frontier, Citadel; touch controls; hardened sandbox service.

## Importing Q17–Q50
Add quest objects to `server/src/data/quests.js` (same shape as Q09–Q16) and run `npm run seed`, or `POST /api/quests` as admin.

## Asset tools
`python3 tools/slice_assets.py` and `python3 tools/aseprite_meta.py` regenerate `client/src/game/atlas.json` and `anim-meta.json`.

## E2E script & screenshots
`tools/e2e/e2e.cjs` (Playwright; set `EXECUTE_RATE_MAX=300` on the API so the 20/min execute limit does not throttle it). Result log and key screenshots: `docs/screenshots/`. The script passed 37/37 checks in the final two runs; one earlier run timed out waiting for the editor after accepting Q10 and was not reproduced in the next three runs — treat the E2E as lightly flaky.
