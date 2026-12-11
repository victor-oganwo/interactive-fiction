# Tonight: fast implementation + review guide

1. Download/extract the ZIP, then copy its files into a clean clone of `https://github.com/victor-oganwo/interactive-fiction.git` (the repo is currently empty).
2. From that clone: `npm install`, `npm run setup`, `npm test`, `npm start`.
3. Visit `http://localhost:3000`, create a story, add two scenes, choose the start, add a choice, mark the last scene as an ending, publish, then play.
4. Review every console error and fix any npm/Prisma/version issue **before committing**. The prepared migration was checked with SQLite but not executed through the Prisma CLI here.
5. First stable `main` commit should contain only the reviewed setup. Then move Story/Scene work to `feat/story-crud` and have Yuchen commit his improvements on `feat/choice-crud` / `feat/playthrough`.
6. Do not commit `node_modules`, `dev.db`, or `.env`. Do commit `prisma/migrations` and `package-lock.json` after installing.

**Mini defense explanation:**

- Story is a record; Scene belongs to Story; Choice is a directed edge from one Scene to another.
- `startSceneId` is nullable because the story is created before any scene exists.
- HTTP 400 = invalid data; 404 = not found; 409 = current state conflicts with the operation.
- Publish validation uses BFS with a queue and visited set. Each reachable scene is visited once.
- The browser never supplies the current scene in a move; the server reads it from the Playthrough table.
- `fetch` does not throw for 409, so the browser must check `response.ok`.

**If setup fails:** show the exact terminal output, installed Node version, `npm list prisma @prisma/client @prisma/adapter-better-sqlite3` and `git status`.
