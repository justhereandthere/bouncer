# BouncerRegistry

The on-chain door list behind Bouncer. Scaffolded with `create-qorechain-dapp` (foundry template);
the template's `scripts/window.ts` is kept and was used to register the relayer's ML-DSA-87 key and
open its deploy window.

Deployed on the diana testnet: `0x16069B0610bcC3fdE4B395935019e992BE475A3C`
(`qor1zcrfkpsshnplme9njkf4qx0fj2lywk3uy5sd2t`). No owner, no upgrade path.

## What it checks

Every request is a text the member or admin signed in QoreX (QoreSign message-signing v1). The contract
rebuilds that text itself and verifies the ML-DSA-87 signature over
`"qorechain-msg-v1|" + chainId + "|" + text` against the key the account registered:

1. `pqcKeyStatus` (`0x…0a02`): registered, algorithm ML-DSA-87, **proof of possession**
2. `pqcVerify` (`0x…0a01`): the signature over the rebuilt bytes

| Function | Kind | What |
|---|---|---|
| `passMessage(r)` / `setupMessage(s)` | view | The exact text to sign |
| `checkPass(r, sig)` / `checkSetup(s, sig)` | view | Every check, as a free dry run; returns a `Refusal` |
| `issuePass(r, sig)` / `configureGate(s, sig)` | relayer | The same checks, then write; burns the nonce |
| `standing(server, user)` | view | Does the pass still stand: same key, still proven, enough QOR? |
| `verifyPassSignature(r, sig)` | view | Only the cryptography, for the forgery lab |
| `gateOf`, `passOf`, `holderOf`, `members`, `guildAt`, `nonceUsed` | view | Reads |

## Refusal codes

| Code | Name | Meaning |
|---|---|---|
| 0 | None | Accepted |
| 1 | Expired | Past its signed "valid until" |
| 2 | NonceUsed | Replay |
| 3 | NoGate | The server has no door |
| 4 | NoKey | No ML-DSA-87 key on chain |
| 5 | KeyNotProven | Key registered without proof of possession |
| 6 | BadSignature | `pqcVerify` refused |
| 7 | LowBalance | Below the server's QOR minimum |
| 8 | NotAdmin | Another account holds this door |
| 9 | KeyChanged | The key on chain is not the one that signed the pass |
| 10 | NoPass | No pass for this user |
| 11 | TooLong | Valid for more than an hour |

## Tests

```bash
pnpm install && pnpm run forge-std
forge test
```

Foundry's EVM has no QoreChain precompiles, so `test/mocks/PqcPrecompiles.sol` installs stand-ins with
`vm.etch`. The `pqcVerify` stand-in runs a **real** ML-DSA-87 verification through `vm.ffi`
(`test/ffi/mldsa87.mjs`, the QoreChain pqc kit), and the tests sign with real ML-DSA-87 keys, so a test
passes only if the cryptography really holds. Gas for one `pqcVerify` on diana is about 85,000-90,000.

## Gas on diana

Measured from the real transactions, not estimated:

| Call | Gas used | Transaction |
|---|---|---|
| `issuePass` (first pass, new storage) | 492,758 | `0xc3d70787f949571efc7e6ca89007d8ab55735dc17644b15f020cfecb0f7f8a56` |
| `configureGate` (first door) | 410,567 | `0x6d093f7e572ea9583184d026b039ed89fee80403039af49cef8c95fb53661728` |
| deployment | 2,186,249 | `0x9787595b2487152ccf107b86f9b41495b1a0666e2ab425b40bb047f7d9eda2bc` |

Most of a pass is the ML-DSA-87 check itself: the 2,592-byte public key and the 4,627-byte signature go to
`pqcVerify` as calldata (25,000 + 8 gas per byte), and `pqcKeyStatus` returns the key once more.
`.gas-snapshot` records the test suite's gas with the precompile stand-ins (`forge snapshot`); it tracks
regressions in the contract's own logic, not the precompiles' price.

## Deploy

```bash
cp .env.example .env               # QORE_MNEMONIC of the deployer (quoted), QORE_NETWORK=testnet
pnpm window register               # once: ML-DSA-87 key with proof of possession
pnpm window open                   # an unscoped window, needed for contract creation
forge create src/BouncerRegistry.sol:BouncerRegistry --rpc-url qorechain_testnet \
  --private-key <deployer key> --broadcast --constructor-args <attester 0x…> qorechain-diana
```
