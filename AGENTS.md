# AGENTS.md

## Cursor Cloud specific instructions

### Product overview

Sofie Core is a Node.js monorepo (Meteor was removed upstream in Sofie-Automation/sofie-core#1805; the server lives in `packages/sofie-core`) for TV studio automation. The main dev stack is:

| Service | Port | Purpose |
|---------|------|---------|
| Core server (`packages/sofie-core`) | 3000 | Backend API, DDP, job-worker host |
| Vite WebUI | 3005 | React frontend (proxies API to the Core server) |
| Dev MongoDB | (spawned by `yarn dev`) | `mongodb-memory-server` replica set, data under the dev data dir (`packages/sofie-core/scripts/dev-mongo.mjs`) |

See `DEVELOPER.md` for full developer documentation.

### Node.js and Yarn

- Requires **Node.js >= 22.20.0** (`.nvmrc` / `.node-version`: `22.22.0`).
- Uses **Yarn 4.14.1** via corepack (`packageManager` in root `package.json`).
- On Cloud Agent VMs, `/exec-daemon/node` may shadow nvm. **Prepend nvm's bin to PATH** before running yarn:

```bash
export NVM_DIR="$HOME/.nvm" && . "$NVM_DIR/nvm.sh" && nvm use 22.22.0
export PATH="$NVM_DIR/versions/node/v22.22.0/bin:/usr/local/bin:$PATH"
```

### Common commands

All commands run from the repo root unless noted.

| Task | Command |
|------|---------|
| Install deps | `yarn install` |
| Build packages | `node ./scripts/install-and-build.mjs` |
| Start dev (Core server + dev MongoDB + Vite + watchers) | `yarn dev` |
| Full setup + dev | `yarn start` |
| Unit tests (all packages except `@sofie-automation/openapi`) | `yarn unit` |
| OpenAPI tests (generates client + test server; **needs Java**, see `packages/openapi/README.md`) | `yarn workspace @sofie-automation/openapi genclient:ts && yarn workspace @sofie-automation/openapi unit` |
| Core integration tests (real MongoDB) | `cd packages/sofie-core && yarn run -T jest --selectProjects integration` |
| Lint (all) | `yarn lint` |
| Reset everything | `yarn reset` then `yarn start` |

Use a **tmux session** for `yarn dev` — it is long-running and starts multiple concurrent processes.

### Health check

- UI: `http://localhost:3005` (title "Sofie", Rundowns landing page)
- Backend health JSON: `http://localhost:3000/health`
- Fresh dev DB may show `FAIL` / version-mismatch warnings until migrations run; the UI still loads and connects.

### Optional services (not needed for core dev)

- Playout gateway: `cd packages/playout-gateway && yarn dev`
- MOS gateway: `cd packages/mos-gateway && yarn dev`
- Docs site: `yarn docs:serve` → port 4000

### Gotchas

- First `yarn install` is slow (monorepo packages).
- `NODE_ENV` must **not** be `production` during install.
- `yarn dev --ui-only` reduces CPU/memory if you only edit WebUI or Core server code (skips the package/worker watchers).
- Pre-commit hook runs `yarn lint-staged` (via husky).
- **Caspar AMCP patches are dormant:** `.yarn/patches/` (repo root) ships
  `casparcg-connection-*.patch` (emits `DECKLINK DEVICE <n>` for PlayDecklink/LoadbgDecklink)
  and `casparcg-state-*.patch` (`STING OVERLAY=`), but **neither is registered in
  `resolutions`/`patchedDependencies`** — `yarn.lock` resolves plain `npm:7.0.0`/`npm:4.0.0`
  and the patch files target nightly versions. The fixes are NOT applied to a fresh install;
  `playout-gateway` `decklinkAmcp.spec.ts` covers the intended serialization. To activate,
  re-target the patches at the locked versions and add `patch:` resolutions.

### Fork delta vs upstream (`Sofie-Automation/sofie-core`)

`main` carries ~29 local commits over upstream `ddf17f57e`. The load-bearing additions:

| Area | What |
|------|------|
| Peripheral API — content status | `peripheralDevice.packageManager.getContentStatusForRundown` → `packages/sofie-core/src/api/integration/rundownContentStatus.ts`. Studio-scoped; per-piece status is evaluated sequentially (slow on big rundowns). |
| Peripheral API — playout state | `peripheralDevice.ingest.getRundownPlayoutState` → `api/integration/rundownPlayoutState.ts`. Drives the Rundown Editor on-air System locks. |
| Peripheral API — part settings | `getRundownPartSettings` + `getRundownPartAutoNext` → `api/integration/rundownPartSettings.ts` / `rundownPartAutoNext.ts`. Two near-identical methods; the second is the one the RE uses. |
| vMix input polling | `packages/playout-gateway/src/vmix/VmixInputPoller.ts` — polls vMix XML API every 5 s into Core mediaObjects. No fetch timeout; change detection keys on `{key,title,type}` only. |
| Caspar patches | `.yarn/patches/` — casparcg-connection `DECKLINK DEVICE` + casparcg-state `STING OVERLAY=` patch files **present but not applied** (not in `resolutions`; see gotcha above). |
| Ingest/playout fixes | `insertPiece` pieces marked `dynamicallyInserted`; timeline regenerated after ingest part changes (`job-worker/src/ingest/syncChangesToPartInstance.ts`). |
| WebUI fixes | Null `tTimers`/missing studio-settings crash, `withTiming` import cycle, `react-router-bootstrap` removal (`useNavigate` crash). |

[Megarepo README → Changes from upstream](../README.md#changes-from-upstream) has the full
merged-PR catalogue.

