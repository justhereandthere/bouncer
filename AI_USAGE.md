# How AI was used to build Bouncer

Bouncer was built by **Claude Code** (Anthropic's coding agent, model Claude Opus 5.5) working in the
terminal, on the live testnet, in Discord and in the browser, with one human setting direction and the bar.
This file is the full record: how the work was split, how the agent worked, how its output was checked,
what went wrong, and what the agent could not do.

## At a glance

| | |
|---|---|
| Agent | Claude Code, Claude Opus 5.5, with shell, file, browser (AppleScript into Chrome) and screen access |
| Human | Chose the track and the idea, set the bar ("no AI-slop design, top quality only"), approved every wallet action, solved Discord's human checks |
| Time | 28 November to 1 December 2026: built in the first two days, then hardened and extended |
| Code | About 6,100 lines (Solidity, TypeScript, CSS), excluding generated ABIs and libraries |
| Tests | 164: 42 Foundry tests (every signature real ML-DSA-87) and 122 vitest tests |
| Commits | 41, every one authored by the human's account; commits the agent wrote carry a `Co-Authored-By: Claude` line |
| Live | Vercel app, a Discord bot in a demo server, `BouncerRegistry` on diana, a patrol that re-checks every pass every 10 minutes |

## Who did what

| The agent | The human |
|---|---|
| Read the fest rules, the prizes, the builder FAQ and all 64 Quantum Pass entries, and mapped which ideas were taken; a Discord role gate signed with ML-DSA-87 had no entry among the 237 projects | Picked the Quantum Pass track and this idea |
| Designed and wrote `BouncerRegistry.sol`, its tests and the ML-DSA-87 FFI helper | Set the bar for design and for tests |
| Wrote the Discord interactions endpoint, the signed one-time tickets, the relayer, the admin "door" flow, the patrol, the forgery lab, the pages, the styles and the docs | Entered the Discord password where the bot token needed it, and solved Discord's captchas (the agent does not solve them) |
| Created the Discord application, the demo server, its role and channel, and registered the slash commands | Owns the QoreX account that holds the demo server's door key; approved every signature and transfer |
| Deployed the contract and the app, set up CI and the patrol workflow | Authorized creating the public repository and setting the repository secret |
| Produced the demo video end to end: recording, captions, original music, editing | Posted the video on X |
| Filled in the fest project page and its fields | Reviewed the flows, the video and the submission |

## How the agent worked

1. **Research before code.** The agent read every Quantum Pass entry's description and repository before
   proposing anything, so the idea would be both new and squarely inside the track.
2. **Prove the risky part first.** Before writing the contract, the agent asked QoreX for a real
   `signArbitrary` signature and called the `pqcVerify` precompile directly with `cast`: the original text
   returned `true`, one changed character returned `false`. That fixed the design: the contract rebuilds the
   exact text a member signs (`passMessage`) and checks it on chain.
3. **Docs and types as ground truth.** The agent read the QoreChain docs (precompiles, the EVM window,
   QoreX dApp integration, QoreSign message-signing v1) and the installed kits' type definitions, and built
   against them rather than from memory. That is how it found that ordinary QoreX accounts cannot send EVM
   transactions, so a relayer with its own ML-DSA-87 key submits passes inside a hybrid-signed EVM window
   scoped to the registry.
4. **Tests with real cryptography.** The `pqcVerify` stand-in in the Foundry tests runs real FIPS 204
   ML-DSA-87 through `vm.ffi`; every test signature is a real one. The web suite covers the Discord request
   signatures, the one-time tickets, every refusal path and the step-streaming API.
5. **End to end on localhost, then on testnet, then in Discord.** The agent drove QoreX and the pages in
   Chrome: it set up the demo server's door (the admin's signature, a hybrid-signed door fund and a relayed
   `configureGate`), issued the first pass, then read the role back from Discord and the pass back from chain.
6. **Keep the role honest after the fact.** The patrol (a GitHub Actions schedule calling `/api/recheck`)
   asks the registry whether each pass still stands and removes the Discord role when the key changed or
   the balance dropped.
7. **Visual review.** Every page was screenshotted and fixed (type scale, an overflowing ticket, a grid bug
   in the admin list) before it was committed.
8. **The forgery lab.** To let judges check the claims themselves, the agent built `/lab`: seven forgeries
   run from the visitor's browser against the live registry's free check functions, each refused with its own
   code.

## The demo video, made by the agent

- **Recording:** the agent drove the real flow in Chrome and Discord while recording the screen with
  `ffmpeg` (avfoundation, cropped and scaled to 1920×1080), marking each scene's start in a log.
- **QoreX popups:** QoreX opens its approval windows on their own macOS space, which recorded as black. The
  agent detected those frames by brightness, froze the page just before, and composited the cropped popup
  over it, so every approval is shown on screen.
- **Captions:** written as HTML, rendered by headless Chrome to transparent PNGs, and overlaid scene by scene.
- **Music:** original, synthesized by the agent in Python (numpy), soft and royalty-free by construction,
  then loudness-normalized (EBU R128, −23 LUFS) under the cut.

## The AI as an independent security reviewer

On the last day the building agent did not grade its own work. It started a separate reviewer agent with
read-only access, the code and the docs, and none of the builder's conclusions. The reviewer was asked for
findings tied to a `file:line` with a concrete attack, and for at least eight attacks the code already stops.

The reviewer reported 1 High, 3 Medium, 3 Low and 5 Info findings. The agent reproduced each one, fixed the High (a moved pass kept its Discord role, so one wallet could open the door for many accounts) and M-1 (Manage Server alone could gate an Administrator role), plus four smaller issues and a gas mitigation, and documented the rest. The tests rose from 147 to 164.

The full report, finding by finding, is [docs/AI_SECURITY_REVIEW.md](docs/AI_SECURITY_REVIEW.md). The loop has three steps:

1. An independent AI review.
2. The building agent reproduces each finding in the code.
3. A fix with a test, or a documented limit, then deploy and a production smoke test.

That loop is how AI was used on correctness, not only on speed.

## Bugs the agent caught

| What | How | Fix |
|---|---|---|
| Two Discord roles at the same position are ordered by ID; a strict comparison found no assignable role | The first live `/verify` | Tie-break by the lower ID |
| The SDK returns the relayer's private key as a hex string, not bytes | A type error at runtime | Handle both |
| The RPC caps `eth_getLogs` at 10,000 blocks | A failing list page | Pages read the registry's own enumeration instead of scanning events |
| Vercel compiled the functions to CommonJS, which cannot `require()` the ESM-only crypto in the kits (`ERR_REQUIRE_ESM`) | The first deploy | A prebuilt Build Output: each function bundled by esbuild as ESM |
| Discord allows 3 seconds for an interaction reply; a cold function importing the whole relayer risked missing it | Reviewing the cold-start path | Light functions import only a read module; bundles minified |
| Editing server code reloaded the page and lost a half-finished flow | Local testing | The dev plugin ignores hot updates under `api/` and `server/` |

## What the agent could not do, or did not do

- It does not solve captchas: the human did.
- It did not post publicly in the human's name; the human posted the video.

## Reproduce it

```bash
cd contracts && pnpm install && pnpm run forge-std && forge test     # 42, real ML-DSA-87 via vm.ffi
cd ../web && pnpm install && pnpm test                                 # 122
```
