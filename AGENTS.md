<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# AGENTS.md

Operating guide for AI agents and humans working in this repository. Read it fully before you change code.

## 1. What This Is

- A blank front-end template: Bun + Next.js 16 (App Router) + React 19 + Tailwind CSS 4 + shadcn/ui (Base UI) + Lucide + Valibot, written in TypeScript, linted and formatted by Biome, shipped as a Docker image (`output: 'standalone'`). It holds the core infrastructure only (BFF client, session, sign-in, change password, error and state pages, tests, CI) and no business pages.
- It is the BFF of [`template-typescript-back-end`](https://github.com/alta-prima-indonesia/template-typescript-back-end). The browser never calls the back-end: Server Components and Server Actions call it from the Next.js server with `x-api-key`, `x-client-ip` and `x-client-timezone`.
- `src/api-schemas/` is the API contract, pulled from the back-end's `src/schemas/` by `bun run schemas:sync` and committed (the image build needs no access to the back-end). Never edit it here.
- `src/lib/api/contract.ts` lists the endpoints the BFF may call, built only from `src/api-schemas/`. `callApi()` (`src/lib/api/client.ts`) validates `body` and `query` before the request leaves the BFF and answers `status: 0` when the back-end is unreachable.
- Session: the back-end's access token lives in an HMAC-signed, HttpOnly cookie (`session_access`) with its expiry; the opaque refresh token in `session_refresh`. `src/proxy.ts` (Next.js Proxy) checks the cookie on every page, refreshes an expiring session once per token (single-flight), and redirects by route access (`src/lib/auth/routes.ts`).
- A login with `isPasswordChangeRequired` goes to `/change-password`; until the password changes, every other guarded back-end route answers 403.
- No i18n library: UI copy is English, written in the components. Dark mode follows `prefers-color-scheme` (no theme switcher). Fonts: the system stack (no `next/font` download at build).
- Next.js config (`next.config.ts`): Cache Components, partial prefetching, React Compiler, typed routes, standalone output, baseline security headers, `poweredByHeader: false`.

## 2. Setup (Fresh Clone)

1. `bun install` (Bun 1.4.4, see `packageManager`; `bun.lock` pins the installed versions, `bunfig.toml` sets the isolated linker and a 3-day minimum release age).
2. `cp .env.example .env` and fill it. `API_KEY` must equal the back-end's `API_KEY`; `SESSION_SECRET`: `openssl rand -base64 48`.
3. Start the back-end ([its setup](https://github.com/alta-prima-indonesia/template-typescript-back-end/blob/main/AGENTS.md#2-setup-fresh-clone)) on `API_BASE_URL`. Both default to port 3000, so `.env.example` runs this app on 3001.
4. `bun run check` must be green. It needs no back-end.
5. `bunx playwright install chromium` once, then `bun run test:e2e`. E2E runs against `e2e/fake-api.ts`, not the real back-end.
6. `bun run dev`, then open `http://localhost:3001`.

## 3. Commands

| Command                         | Use                                                                                     |
| :------------------------------ | :-------------------------------------------------------------------------------------- |
| `bun run dev`                   | Dev server on `PORT`                                                                    |
| `bun run check`                 | **The gate**: lint + typecheck + unit tests. Must pass before you finish.               |
| `bun run typecheck`             | `next typegen` (typed routes) then `tsc --noEmit`                                       |
| `bun run lint` / `bun run fix`  | Biome check / apply safe fixes (format, sorted keys, organized imports)                 |
| `bun run test`                  | Unit tests in `src/` (`*.test.ts`) and `scripts/`                                       |
| `bun test <file>` / `-t <name>` | Run one test file / test by name                                                        |
| `bun run test:e2e`              | Playwright: builds the standalone server, runs it on :3100 against the fake API (:3101) |
| `bun run build`                 | `next build` (standalone output in `.next/standalone`)                                  |
| `bun run start:standalone`      | Run the standalone build the way the image does                                         |
| `bun run schemas:sync [ref]`    | Pull `src/schemas/` from the back-end (`BACKEND_REPO_URL`) into `src/api-schemas/`      |
| `bun run deps:upgrade`          | Upgrade dependencies (`scripts/upgrade-deps.ts`)                                        |
| `bun run deps:check`            | After an upgrade: deprecated direct dependencies, `bun audit`, then `check`             |
| `bun run maintain-loop`         | Delete `node_modules`, `.next` and `bun.lock`, reinstall, upgrade, `biome migrate`      |
| `bun scripts/smoke.ts`          | Smoke check of a running instance (`SMOKE_BASE_URL`)                                    |
| `bun scripts/deploy.ts`         | Coolify deploy used by CI (`COOLIFY_URL`, `COOLIFY_TOKEN`, `COOLIFY_APP_UUID`)          |

Verification commands, in order:

| Step      | Command                         |
| :-------- | :------------------------------ |
| Install   | `bun install --frozen-lockfile` |
| Lint      | `bun run lint`                  |
| Typecheck | `bun run typecheck`             |
| Test      | `bun run test`                  |
| Build     | `bun run build`                 |
| E2E       | `bun run test:e2e`              |

## 4. Golden Rules

1. **Server-only back-end.** Only server code (Server Components, Server Actions, `src/proxy.ts`, route handlers) calls the back-end, through `callApi()` and an entry in `API` (`src/lib/api/contract.ts`). Never `fetch` the back-end directly, never from a Client Component.
2. **Secrets.** `API_BASE_URL`, `API_KEY` and `SESSION_SECRET` never get a `NEXT_PUBLIC_` prefix and are never imported into a client module. Tokens stay in HttpOnly cookies; never pass them to a Client Component.
3. **Contract.** `src/api-schemas/` is generated: change the contract in the back-end, then `bun run schemas:sync` and commit the result. Validate a form with Valibot in `src/lib/schemas/<form>.ts`, built from the synced schema where one exists.
4. **Routes.** A page is protected unless `src/lib/auth/routes.ts` lists it as guest-only or open. Path constants live there; link with them, never with a literal path.
5. **Back-end errors.** Map a failed `callApi()` result by `status` and `code` into form or page state (see `toChangePasswordState`). A 401 clears the session and redirects to sign-in. `status: 0` means the back-end is unavailable; say so instead of throwing.
6. **Components.** shadcn/ui on Base UI only (`components.json`, style `base-*`); add one with `bunx shadcn@latest add <name>` and keep it Biome-clean. Icons from `lucide-react`. Links with `next/link`, images with `next/image` (Biome blocks raw `<a>` and `<img>`).
7. **Styling.** Tailwind utilities and the tokens in `src/styles/global.css` (`bg-primary`, `text-muted-foreground`, …). No hard-coded colors; a new token gets a light and a dark value.
8. **Exports and style.** Named exports only; default exports only where Next.js requires them (`src/app/**`, `src/proxy.ts`) and configs. `type` (not `interface`), `as const` objects (no `enum`), `@/` imports.
9. **Packages.** Do not add a package for something that can be built natively and simply. `date-fns` is the accepted choice once dates need formatting beyond `Intl`.
10. **Tests.** Pure logic gets `src/**/<name>.test.ts`; rendered behavior (routing, redirects, headers, forms) gets `e2e/*.spec.ts` against `e2e/fake-api.ts`. Assert visible text and roles: production builds strip `data-testid`.
11. **Comments.** Concise technical English that says _why_ or states a constraint. Mark open work as `TODO(<scope>):` only.
12. **Done** means `bun run check` and `bun run test:e2e` pass and `AGENTS.md` / `README.md` still match the code (update them in the same change).

Biome enforces the import, export, `<a>` / `<img>` and style rules. Run `bun run lint` to see violations.

## 5. Where Things Go

| You need                         | Put it in                                                                                      |
| :------------------------------- | :--------------------------------------------------------------------------------------------- |
| A protected page                 | `src/app/(protected)/<segment>/page.tsx` (shares the signed-in header)                         |
| A guest or open page             | `src/app/(public)/<segment>/page.tsx` + the path in `src/lib/auth/routes.ts`                   |
| A back-end endpoint              | `src/lib/api/contract.ts` (`API`), a wrapper in `src/lib/api/<area>.ts`                        |
| A form action (mutation)         | `src/lib/<area>/actions.ts` (`'use server'`)                                                   |
| Form validation and error state  | `src/lib/schemas/<form>.ts` + test                                                             |
| Session cookies, refresh, IP     | `src/lib/auth/`                                                                                |
| A feature component              | `src/components/<name>.tsx`                                                                    |
| A shadcn/ui component            | `src/components/ui/` (via the shadcn CLI)                                                      |
| Design tokens                    | `src/styles/global.css`                                                                        |
| Site name, description, metadata | `src/lib/site.ts`                                                                              |
| Security headers, Next.js config | `next.config.ts` (+ `src/lib/next-config.test.ts`)                                             |
| A unit test                      | Next to the file: `src/**/<name>.test.ts`                                                      |
| An e2e test                      | `e2e/<feature>.spec.ts`; fake back-end answers in `e2e/fake-api.ts`, data in `e2e/fixtures.ts` |
| Environment variable             | `.env.example` (and the CI `image` step when the server needs it to start)                     |

## 6. Recipes

**Add a protected page** (example: `/reports`)

1. `src/app/(protected)/reports/page.tsx`: a Server Component. Read data in an async child behind `<Suspense>` (Cache Components) and show a skeleton as the fallback.
2. Export the path as a constant from `src/lib/auth/routes.ts` when other code links to it.
3. An e2e test: a guest is sent to sign-in, a signed-in user sees the page.

**Call a new back-end endpoint** (example: `GET /v1/products`)

1. Add the endpoint in the back-end, push it, then `bun run schemas:sync` here.
2. Add `products: { list: { method: 'GET', path: …, query: …, response: … } }` to `API`, from the synced constants and schemas.
3. A wrapper `src/lib/api/products.ts` calls `callApi(API.products.list, { accessToken, clientIp, query })`.
4. Answer it in `e2e/fake-api.ts` and cover the page with an e2e test.

**Add a guest or open page**: put it in `src/app/(public)/`, then add the path to `GUEST_ONLY_PATHS` (signed-in users are sent to the dashboard) or `OPEN_PATHS` (no session check), and a case in `src/lib/auth/routes.test.ts`.

**Add a form**: a Valibot parser and an error-state mapper in `src/lib/schemas/<form>.ts` (+ test), a Server Action that maps the `callApi()` result, and a Client Component with `useActionState` (see `change-password-form.tsx`).

**Start a project from this template**: rename `name` in `package.json`, `site` in `src/lib/site.ts`, the icon in `src/app/icon.tsx` and the `README.md` heading; point `BACKEND_REPO_URL` at the project's back-end and run `bun run schemas:sync`; then follow the setup in [`.github/workflows/README.md`](.github/workflows/README.md#5-setup): branches, rulesets from `templates/github-rulesets/`, Coolify variables and secrets, and the runner architecture.

## 7. Stop and Ask the User First

- Adding or upgrading a dependency.
- A change to the session cookies, the refresh flow, or route access (`src/lib/auth/`, `src/proxy.ts`).
- A change to the API contract: it belongs in the back-end.
- Removing a `TODO(...)` marker.
- A change to a rule in this file.

## 8. Never

- Edit `src/api-schemas/` by hand, or `.env*` files (except `.env.example`), or commit them.
- Call the back-end from the browser, or expose a server-only variable or a token to a Client Component.
- Use default exports (outside Next.js convention files and configs), relative imports inside `src/` (config files at the root excepted), `console.*` for user-visible errors, `any` or `enum`.
- Write a `biome-ignore` comment anywhere, or relax a lint rule in `biome.jsonc`, without the user's agreement. Fix the code instead.
- Push to a remote unless the user asks.

## 9. Commits

```text
[TYPE] lowercase imperative summary

- area or file: what changed and why
- ...

Co-Authored-By: <agent> (when an agent wrote it)
```

`TYPE` is one of `FEAT`, `FIX`, `REFACTOR`, `PERF`, `TEST`, `DOCS`, `BUILD`, `CHORE`. Keep one coherent change per commit.

## 10. Sensitive Areas

Flag any change here in the PR description.

| Path                                                     | Why                                                       |
| :------------------------------------------------------- | :-------------------------------------------------------- |
| `src/lib/auth/`, `src/proxy.ts`                          | Session cookie signing, refresh rotation, route access    |
| `src/lib/api/client.ts`                                  | API key and client headers; the only path to the back-end |
| `src/api-schemas/`, `scripts/sync-schemas.ts`            | API contract synced from the back-end                     |
| `next.config.ts`                                         | Security headers and build output                         |
| `.env.example`                                           | Config and secret handling; never commit `.env*` values   |
| `Dockerfile`, `.github/workflows/`, `scripts/deploy*.ts` | Image build, CI, staging deploy and production release    |

## 11. How to Verify a Change

1. Finish setup ([§2](#2-setup-fresh-clone)).
2. Run every command in the [§3](#3-commands) verification table. All must pass.
3. A change in `src/lib/auth/`, `src/proxy.ts`, `next.config.ts` or a page: `bun run test:e2e`.
4. Branch flow: working branch → `development` → `staging` → `main`, each step through a pull request. A pull request into `development` runs no CI: run `bun run check` and `bun run test:e2e` before you push. `ci.yaml` runs on pull requests into `staging` and `main` and on pushes to `staging`; `validate` passes only when lint, typecheck, test, build and e2e pass and the pull request comes from `development` (into `staging`) or `staging` (into `main`). A push to `staging` builds and smoke-tests the image, pushes it and deploys staging; a push to `main` runs `release.yaml`, which promotes the staging image to production. Details: [`.github/workflows/README.md`](.github/workflows/README.md).
5. A change to the `Dockerfile`: `docker build .`, run the image (`API_BASE_URL`, `API_KEY`, `SESSION_SECRET`) and `bun scripts/smoke.ts` against it.
