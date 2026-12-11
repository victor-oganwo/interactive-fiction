# Interactive Fiction

Web Programming 2 · EPITA · Marc Deschamps · Deadline **Friday 11 December 2026**

A full-stack editor/player for branching stories. Scenes are vertices; choices are directed edges. Written with vanilla JavaScript, Node.js, Express, SQLite, and **Prisma 7**.

> **Status:** prepared development scaffold. Full live installation/HTTP verification still needs to run on a computer with npm registry access. Do not claim this is submitted or fully tested until you run the commands below.

## Installation (fresh clone)

Requires Node.js 22.12+ and npm.

```bash
npm install
npm run setup
npm start
```

Open **http://localhost:3000**. `npm run setup` generates the Prisma client and applies the committed SQLite migration. The server uses `prisma/dev.db` unless `DATABASE_URL` is set. The database file and `.env` are excluded from Git.

Optional original example story (eight scenes):

```bash
npm run seed
```

Development and testing:

```bash
npm run dev          # restart Node on file changes
npm test             # graph unit tests + isolated HTTP integration tests
npm run db:migrate   # create new Prisma migration after changing schema
npm run db:studio    # inspect local SQLite data
```

## What it does

- Story list with create, search, published filter, and pagination (max 50 items/page)
- Story and scene create/read/update/delete
- Starting scene selector and **publish validation**
- Choice create/update/delete, only within the source story
- Persistent playthroughs with server-validated moves
- HTTP 400/404/409 and 204, centralized Prisma error handling
- Browser loading states, success messages, and readable errors

## API

| Method | Route | Function |
|---|---|---|
| GET, POST | `/api/stories` | list with `q`, `published`, `page`, `perPage`; create |
| GET, PATCH, DELETE | `/api/stories/:id` | read/update/delete story |
| POST | `/api/stories/:id/publish` | graph validation; 409 with details if broken |
| GET, POST | `/api/stories/:id/scenes` | read and create scenes |
| GET, PATCH, DELETE | `/api/scenes/:id` | scene CRUD |
| POST | `/api/scenes/:id/choices` | create choice; 400 cross-story |
| PATCH, DELETE | `/api/choices/:id` | update/delete choice |
| POST | `/api/plays` | begin published story, `{ "storyId": 1 }` |
| GET | `/api/plays/:id` | current persisted scene, choices |
| POST | `/api/plays/:id/choices` | `{ "choiceId": 4 }`; 409 for illegal move |

## Design choices for live defense

**Start scene:** nullable `Story.startSceneId`, rather than `Scene.isStart`. Exactly one pointer per story; nullable lets you create a story before any scenes exist. Server checks the selected scene belongs to that story. Named relations distinguish `StoryScenes` from `StoryStartScene`.

**Choice relations:** the same `Scene` table is referenced twice, as `ChoiceSource` and `ChoiceTarget`. Each needs a distinct named relation, because Prisma cannot infer which arrow is incoming or outgoing.

**Deletion:** deleting a story deletes its edges and playthroughs first, then its scenes. A single scene with incoming choices or active playthroughs is **not deleted**; HTTP 409 explains why. Other outgoing choices cascade. Incoming edges and current-scene references use `Restrict` to avoid dangling references. Deleting the designated start scene sets the pointer to `null`.

**Rule 1 (400):** bad input: the target scene is outside the source scene's story. Both create and edit check.

**Rule 2 (409):** a choice can be valid in the database but illegal in the **current state** of this playthrough. The current scene is loaded from SQLite; a conditional update prevents overwriting concurrent moves. Invalid choices never advance the playthrough.

**Rule 3 (409):** BFS follows outgoing choices from the designated start. Publication is refused unless every scene is reachable and every non-ending scene has a choice. The response lists `unreachable` and `deadEnds` objects with IDs and titles.

**Published flag:** editing the structure, a scene, or a choice reverts the story to draft. This prevents a formerly valid published graph from remaining published after an edit.

## Division of work / contributions

**Proposed responsibilities, to confirm with the team and adapt as code is reviewed and committed:**

- Victor: setup, Story/Scene, list and editor, graph validation, README and integration.
- Yuchen: Choice/Playthrough, player and choice editor, Rule 1/2, relevant integration tests.

**Both partners must each commit meaningful feature work, review all four screens, Prisma, Express and fetch, and be able to explain any line in the defense.** Do not state that Yuchen implemented code he has not personally reviewed, changed and committed. All files in this scaffold are provided for review; commit contributions must be genuine.

Feature branch workflow: `main` is stable, develop on `feat/story-crud`, `feat/choice-crud`, `feat/player-ui`, etc. Create small commits, open Pull Requests, review, and merge. Pull current `main` before branching again.

## Assessment evidence

- [ ] Verify clean-clone `npm install && npm run setup && npm start`
- [ ] `npm test` passes on both computers
- [ ] Real browser run through all 4 screens
- [ ] Confirm both authors appear in `git shortlog -sn`
- [ ] Record and link a 3–5 minute demonstration: create → refused publish → fix/publish → full play → illegal 409 + unchanged current scene
- [ ] 5-minute live defense, both partners explaining the opposite feature
- [ ] Update honest achieved level and outstanding defects before submission

**Video:** add a video URL here after recording. It has not been recorded yet.

**Target grade:** level 18, **not yet verified**. Bonuses (JSON import/export, graph preview, player history, deployment) are optional and should wait until all tests pass.
