# How AI was used to build Bouncer

Bouncer was built with **Claude Code** (Anthropic), working in the terminal and driving the browser,
with a human making the product, design and judgement calls. This file records the workflow, what the
AI generated, and what the human decided and checked.

## Workflow

1. **Research before code.** The agent read the fest rules, prizes and builder FAQ, and the description and
   repository of all 64 Quantum Pass entries, and mapped which ideas were taken. A Discord role gate signed
   with ML-DSA-87 had no entry in any of the 237 projects, so that is what we built.
2. **Proving the risky part first.** Before writing the contract, the agent asked QoreX for a real
   `signArbitrary` signature and called the `pqcVerify` precompile directly with `cast`: the original text
   returned `true`, one changed character returned `false`. That fixed the design: the contract rebuilds the
   exact text and checks it on chain.
3. **Docs as ground truth.** The agent read the QoreChain docs (precompiles, EVM window reference,
   QoreX dApp integration, QoreSign message-signing v1) and the installed kits' type definitions, and built
   against them rather than from memory. It found, for example, that ordinary QoreX accounts cannot send
   EVM transactions, which is why a relayer submits passes.
4. **Tests that use real cryptography.** The precompile stand-in in the Foundry tests runs real ML-DSA-87
   verification through `vm.ffi`, and the tests sign with real keys.
5. **End to end on localhost, then on testnet.** The agent drove QoreX and the pages in Chrome: it set up the
   demo server's door (signature + hybrid-signed door fund + relayed `configureGate`) and issued the first
   pass, then read the role back from Discord and the standing back from the chain.
6. **Visual review.** Every page was screenshotted and fixed (type scale, overflowing ticket, a grid bug in
   the admin list) before it was committed.

## What the AI generated

- `BouncerRegistry.sol`, its tests and the ML-DSA-87 FFI helper
- The Vercel Functions (`web/api`), the server modules (`web/server`) and the React pages
- The visual design (type, palette, ticket, lattice stamp), the copy, the README and the threat model
- The demo-server setup script and the slash-command registration

## What the human contributed

- Chose the track, the idea and the bar ("no AI-slop design, top quality only")
- Approved every wallet action, solved Discord's human checks and entered the Discord password for the bot token
- Owns the QoreX account that holds the demo server's door key
- Reviewed the flows in the browser, the video and the submission

## Bugs the agent caught along the way

- Discord role-position ties: two roles at the same position are ordered by ID; the first version used a
  strict comparison and found no assignable role.
- The SDK returns the relayer's private key as a hex string, not bytes.
- The RPC caps `eth_getLogs` at 10,000 blocks, so pages list passes through the registry's own enumeration
  instead of scanning events.
