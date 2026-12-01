# Bouncer

[![Built on QoreChain](https://build.qorechain.io/badge/bouncer.svg)](https://build.qorechain.io/p/bouncer) [![ci](https://github.com/justhereandthere/bouncer/actions/workflows/ci.yml/badge.svg)](https://github.com/justhereandthere/bouncer/actions/workflows/ci.yml)

**Discord roles that only a post-quantum key can open.**

Bouncer is a Discord bot that gives a role only to members who sign with their QoreChain account's
**ML-DSA-87** key. The decision is made on chain: `BouncerRegistry` rebuilds the exact text the member
signed, reads the account's key from the `pqcKeyStatus` precompile and checks the signature with
`pqcVerify`. Not our server, not a moderator, and not someone holding the member's stolen secp256k1 key
can let anyone in.

- **Live:** https://bouncer-qore.vercel.app
- **Demo video (2:20):** [on X](https://x.com/mcgrodeth/status/2126770125240242424) · [download](docs/bouncer-demo.mp4)
- **Try it:** join the demo server [Q-Day Lounge](https://discord.gg/GW8wShTgJv), type `/verify` ([two-minute guide](docs/TRY_IT.md))
- **Add it to your server:** the "Add Bouncer to Discord" button on the site
- **Forgery lab:** https://bouncer-qore.vercel.app/lab: seven forgeries against the live registry, run from your browser
- Built for [Build Before Q-Day](https://build.qorechain.io), Quantum Pass track: [project page](https://build.qorechain.io/p/bouncer). MIT licence.

![Bouncer](docs/cover.png)

---

## Why

Today's role bots (holder roles, verified roles, "connect your wallet" gates) trust a signature made with
the wallet's classical key. The day a quantum computer derives that key from its public key, the thief
signs as you and walks into every gated server you belong to.

A QoreChain account can hold a second key, ML-DSA-87 (FIPS 204). Once it is registered with a proof of
possession, the chain will not let anyone replace it with a classical signature alone. Bouncer makes that
key the only thing that opens the door.

| | Classical signature bots | Bouncer |
|---|---|---|
| A thief recovers your secp256k1 key | Signs as you and gets in | Cannot make an ML-DSA-87 signature; refused with `BadSignature` |
| Who decides | The bot operator's server | `BouncerRegistry`, on chain; anyone can run the same check for free |
| A copied signature | Often works twice | Bound to Discord user, server, one-time nonce, expiry and registry; replay refused with `NonceUsed` |
| Key rotated, wallet emptied | Role stays forever | The patrol re-checks every pass on chain and removes the role |
| Changing the rule | Any moderator with dashboard access | Signed by the admin's ML-DSA-87 key; only that key can change it |

## How it works

```
 Discord            Bouncer (Vercel)                 QoreX                   QoreChain diana
 ───────            ────────────────                 ─────                   ───────────────
 /verify  ───────►  one-time link (HMAC ticket:
                    server, user, nonce, expiry)
                         │ member opens it
                         ▼
                    page reads passMessage(r) ───────────────────────────►  BouncerRegistry (view)
                    "Sign with QoreX" ─────────────►  signArbitrary
                                                      secp256k1 + ML-DSA-87
                    ◄────────────────────────────────  signature
                    1. QoreSign verifyMessageWithChain (both halves, off chain)
                    2. checkPass(r, sig)  (eth_call) ────────────────────►  pqcKeyStatus 0x…0a02
                                                                             pqcVerify    0x…0a01
                    3. relayer: scoped EVM window, then issuePass ───────►  pass stored, nonce burned
                    4. Discord: add role
 role granted ◄────
```

**The signed text** comes from the contract itself (`passMessage`), so the page and the chain can never
disagree on a byte. QoreX signs `"qorechain-msg-v1|qorechain-diana|" + text` (QoreSign message-signing v1):

```
Bouncer door pass

Discord user 963498498781753395 holds this account and asks to enter server 1576292141355897148.

Account: 0x68e5bc90e79fdb8a084b20161047939e1104950d
Pass: 0x437abf47c27c9e7a1b79c72235c65f3c01cfddc71a95b08b1d2c42f6081919aa
Valid until: 1795889975
Registry: 0x16069b0610bcc3fde4b395935019e992be475a3c
```

**Admins** run `/setup`, pick the role and a QOR minimum, and sign a setup text the same way. Opening the
door also needs a **door fund**: a hybrid-signed (secp256k1 + ML-DSA-87) `MsgSend` of 0.5 test QOR from the
admin's account to the relayer, whose memo names the server and the setup nonce. The server checks it with
`inspectTransaction` (committed, tier `pqc`, ML-DSA-87 layer verified, right signer, amount and memo) before
it relays `configureGate`. The fund pays the gas for the server's passes.

**The patrol** (`api/recheck`, daily through Vercel Cron and every 10 minutes through the GitHub Actions
workflow in `.github/workflows/patrol.yml`) asks `standing(server, user)` for every pass: is the account's ML-DSA-87 key
still the one that signed it, still proven, and does the account still hold the minimum? When the answer
turns, the role goes. Members can ask the same question with `/status`.

### Commands

| Command | Who | What |
|---|---|---|
| `/verify` | anyone | A private one-time link to sign a door pass |
| `/status` | anyone | Re-checks your pass on chain now and syncs your role |
| `/door` | anyone | The server's rule, its door key and how many passes were issued |
| `/setup` | Manage Server | Set up or change the door, signed with your ML-DSA-87 key |

## Quantum Pass requirements → evidence

| Requirement | Where |
|---|---|
| Built with `create-qorechain-dapp` | First commit [`bd6eb97`](../../commit/bd6eb97) is the untouched output of `npx create-qorechain-dapp@0.14.0 web --template viem-wagmi --network testnet` and `… contracts --template foundry --network testnet`. `web/` and `contracts/` kept that structure; `contracts/scripts/window.ts` from the template registered the relayer's key and opened the deploy window. |
| Connects QoreX | `web/src/lib/qorex.ts`: `enable`, `getKey`, `signArbitrary`, `signAndBroadcast` through `@qorechain/qorex-types` |
| Deployed on testnet | `BouncerRegistry` [`0x16069B0610bcC3fdE4B395935019e992BE475A3C`](https://explore.qore.network/address/0x16069B0610bcC3fdE4B395935019e992BE475A3C?network=testnet), deploy tx `0x9787595b2487152ccf107b86f9b41495b1a0666e2ab425b40bb047f7d9eda2bc` |
| A hybrid-signed transaction | Door fund from QoreX, `EFF2E65C1A403AEE3ADFE18FF19DA92D4899493789037FD0D3991F4C0BA69355` (block 10922948), checked by the server with `inspectTransaction` before the door opened. The relayer's own windows are hybrid-signed too: `190DDAAFF12FA5E0563E54F3989640063F7B18E41D8F5D77BE35AD7B9CFA10E6` |
| PQC checked in a contract | `contracts/src/BouncerRegistry.sol`: `pqcKeyStatus` (0x…0a02, proof of possession required) and `pqcVerify` (0x…0a01) in `checkPass`, `checkSetup`, `issuePass`, `configureGate`, `standing`, `verifyPassSignature` |

### Testnet addresses and transactions (qorechain-diana, EVM chain 9800)

| What | Address / hash |
|---|---|
| BouncerRegistry | `0x16069B0610bcC3fdE4B395935019e992BE475A3C` |
| Relayer (attester) | `qor1c04psljul52dc7u0jq283s5yh2aylclp3skwda` / `0xC3eA187E5CfD14dC7B8f901478c284BAba4fE3E1` |
| Demo door admin | `qor1drjmey88nldc5zztyqtpq3unncgsf9gdc40345` |
| Relayer ML-DSA-87 key registration | `F80F361AFE9AAE982C17AADFCEA266B100CAB26BD976A527DDFC453FD164C1C3` |
| Relayer window scoped to the registry | `190DDAAFF12FA5E0563E54F3989640063F7B18E41D8F5D77BE35AD7B9CFA10E6` (`allowed_targets = [registry]`) |
| Door fund (hybrid-signed MsgSend) | `EFF2E65C1A403AEE3ADFE18FF19DA92D4899493789037FD0D3991F4C0BA69355` |
| `configureGate` (Q-Day Lounge) | `0x6d093f7e572ea9583184d026b039ed89fee80403039af49cef8c95fb53661728` |
| First `issuePass` | `0xc3d70787f949571efc7e6ca89007d8ab55735dc17644b15f020cfecb0f7f8a56` (block 10923016) |

## Security

The AI security review: independent findings, what was fixed and what remains is in
[docs/AI_SECURITY_REVIEW.md](docs/AI_SECURITY_REVIEW.md).

The full threat model is in [docs/THREAT_MODEL.md](docs/THREAT_MODEL.md). In short:

- **The member's key is the only thing that can make a pass.** The relayer can submit, never sign.
- **The relayer's EVM window is scoped to the registry** (`allowed_targets`, 25 QOR cap), so a leak of its
  classical key reaches nothing else. It opens a fresh window only when the current one runs low.
- **Proof of possession is required** (`pqcKeyStatus` fourth output): a key registered without one is refused.
- **Every request is bound** to the Discord user, server, account, one-time nonce, expiry (≤ 1 hour) and registry.
- **One account opens the door for one Discord user per server**; signing for a second user moves the pass.
- **Links travel in the URL fragment**, so tickets never reach server logs or `Referer` headers.
- **No owner, no upgrade path, no database.** The registry is the record; the bot is only its enforcer.

## Run it yourself

```bash
# contracts: 42 tests (one fuzzed), every signature a real ML-DSA-87 signature
cd contracts && pnpm install && pnpm run forge-std && forge test

# web + API (Vite dev server runs the same handlers as Vercel Functions)
cd web && pnpm install
pnpm test                    # 122 tests: the Discord handler, pass and setup flows (every refusal stops before
                             # the relayer), session, door, config and patrol endpoints, role hierarchy,
                             # tickets, Discord signatures, QoreX helpers, refusal codes, address encodings
cp .env.example .env.local   # BOUNCER_SECRET, RELAYER_MNEMONIC, DISCORD_*, CRON_SECRET, PUBLIC_URL
node --env-file=.env.local scripts/register-commands.mjs
pnpm dev                     # http://localhost:5190
npx tsx --env-file=.env.local scripts/ticket.ts pass <guildId> <userId>   # a /verify link, for local testing
```

The Foundry tests install stand-ins for the two precompiles with `vm.etch`. The `pqcVerify` stand-in runs a
real ML-DSA-87 verification (the QoreChain pqc kit, through `vm.ffi`), and the tests sign with real ML-DSA-87
keys, so a test passes only if the cryptography really holds.

## Layout

```
contracts/   Foundry (from create-qorechain-dapp's foundry template)
  src/BouncerRegistry.sol        the door list: passes, gates, standing, forgery-lab view
  test/                          42 tests (one fuzzed), real ML-DSA-87 through vm.ffi
web/         Vite + React (from create-qorechain-dapp's viem-wagmi template)
  api/       Vercel Functions: discord (interactions), session, pass, setup, recheck, door, config
  server/    tickets (HMAC), Discord REST, relayer (window + writes), streamed progress
  src/       landing, /pass, /setup, /doors, /door/:id, /lab
docs/        threat model, two-minute guide, signed-message spec, cover, demo video
```

## Credits

- Scaffolded with [create-qorechain-dapp](https://www.npmjs.com/package/create-qorechain-dapp) 0.14.0 (viem-wagmi and foundry templates).
- QoreChain kits: `@qorechain/sdk`, `@qorechain/evm`, `@qorechain/qoresign`, `@qorechain/qorex-types`, `@qorechain/pqc`.
- Open source libraries: viem, React, Vite, cosmjs-types, @cosmjs/stargate, @scure/base, tweetnacl, Foundry and forge-std.
- Fonts: Archivo, Inter Tight and JetBrains Mono (SIL Open Font Licence, via Fontsource).
- Built with AI assistance: see [AI_USAGE.md](AI_USAGE.md).
