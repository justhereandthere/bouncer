# Bouncer web and API

Scaffolded with `create-qorechain-dapp` (viem-wagmi template). The pages read the chain directly over
the EVM JSON-RPC; the API runs as Vercel Functions, and locally inside the Vite dev server.

## Pages

| Route | What |
|---|---|
| `/` | Landing, with the latest pass and live counts read from the registry |
| `/pass#<ticket>` | A member signs their door pass (opened from `/verify`) |
| `/setup#<ticket>` | An admin signs the door and sends the door fund (opened from `/setup`) |
| `/doors`, `/door/<server>` | Every door and pass, with each pass's live `standing()` |
| `/lab` | Seven forgeries of a real pass, run against the live registry |

Tickets travel in the URL fragment, so they never reach logs or `Referer` headers.

## API (`api/`)

| Endpoint | What |
|---|---|
| `POST /api/discord` | Discord HTTP interactions (Ed25519-checked): `/verify`, `/setup`, `/status`, `/door` |
| `POST /api/session` | What a pass or setup page needs: server, door, assignable roles |
| `POST /api/pass` | Verify, dry-run, relay `issuePass`, grant the role; streams NDJSON progress |
| `POST /api/setup` | Verify the setup and the door fund, relay `configureGate`; streams progress |
| `GET /api/recheck` | The patrol (bearer `CRON_SECRET`) |
| `GET /api/door?g=` | A server's public name, icon and role colour |
| `GET /api/config` | The invite link and the demo server |

`server/reads.ts` holds the chain reads and is all the Discord, session and door functions bundle, so they
start inside Discord's three-second window. `server/chain.ts` adds the relayer for `pass` and `setup`.

## Run locally

```bash
pnpm install
cp .env.example .env.local        # see the comments in the file
node --env-file=.env.local scripts/register-commands.mjs
pnpm dev                          # http://localhost:5190, pages and API together
npx tsx --env-file=.env.local scripts/ticket.ts pass <server> <user>   # a /verify link without Discord
pnpm test                         # server and helper tests
```

## Deploy

```bash
pnpm deploy                       # scripts/build-vercel.mjs, then vercel deploy --prebuilt --prod
```

`scripts/build-vercel.mjs` writes `.vercel/output` (Build Output API v3): the static site, the SPA and REST
routes, a daily cron for the patrol, and each function as one minified ESM bundle. Vercel's own TypeScript
step would compile the functions to CommonJS, which cannot `require()` the ESM-only crypto under cosmjs.
