# template-typescript-front-end

Front-end template: Bun + Next.js 16 + React 19 + Tailwind CSS 4 + shadcn/ui (Base UI) + Lucide + Valibot, linted by Biome, tested with `bun test` and Playwright, shipped as a Docker image.

It is the BFF of [`template-typescript-back-end`](https://github.com/alta-prima-indonesia/template-typescript-back-end): the Next.js server calls the API with `x-api-key`; the browser never does. It ships sign-in, sign-out, change password, a protected dashboard, session refresh in Proxy, error and state pages, and CI with a staging and production release.

## Quick Start

```bash
bun install
cp .env.example .env        # fill API_KEY (same as the back-end) and SESSION_SECRET
bun run check               # lint + typecheck + unit tests
bunx playwright install chromium
bun run test:e2e            # against a fake back-end, no server needed
bun run dev                 # http://localhost:3001, back-end on API_BASE_URL
```

## Docs

- [`AGENTS.md`](AGENTS.md): structure, rules, recipes, verification
- [`.github/workflows/README.md`](.github/workflows/README.md): CI, image tags, release and rollback
- [`templates/github-rulesets/`](templates/github-rulesets/README.md): branch rulesets to import
