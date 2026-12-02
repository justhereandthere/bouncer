# Security policy

Bouncer runs on the QoreChain **testnet** (diana) and holds test QOR only. Even so, if you find a way to get a
pass without the account's ML-DSA-87 key, to change a door without its admin's key, or to make the relayer do
anything the registry would refuse, we want to know.

## Reporting

Open a [private security advisory](https://github.com/justhereandthere/bouncer/security/advisories/new) on this
repository. Please include the transaction hashes or the exact request, and do not test against servers you do
not run yourself.

## In scope

- `contracts/src/BouncerRegistry.sol` (deployed at `0x16069B0610bcC3fdE4B395935019e992BE475A3C`)
- the API in `web/api` and `web/server`: tickets, the relayer, Discord request verification
- the pages in `web/src` where they build or display what a person signs

## Out of scope

- QoreChain itself, QoreX and the QoreChain kits (report those to the QoreChain team)
- Discord's own permission model
- denial of service by exhausting the testnet faucet

The design and its known limits are in [docs/THREAT_MODEL.md](docs/THREAT_MODEL.md).

## Reviews

An independent AI security review (1 December 2026) and what was done about each finding:
[docs/AI_SECURITY_REVIEW.md](docs/AI_SECURITY_REVIEW.md).
