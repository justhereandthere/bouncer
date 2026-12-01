# AI security review

**Date:** 1 December 2026, the last day before submission.
**Reviewer:** an independent Claude Code subagent (Claude Opus 5.5).
**Scope:** the contract, every API route, the server modules, the build config and the patrol workflow, read-only.

The reviewer was given the code and the docs, not the builder's conclusions. It was asked for findings tied to a
`file:line` with a concrete attack, and for at least eight attacks the code already stops. The building agent
then reproduced each finding against the code before acting on it.

## Findings and what was done

| ID | Severity | Finding | Status |
|---|---|---|---|
| H-1 | High | A pass that moved to another Discord account kept its role: the patrol and `/status` skipped `NoPass`, so one wallet could open the door for any number of alts. A test even asserted the wrong behaviour. | **Fixed.** The patrol removes the role for any member without a standing pass, and `/status` does the same when the member holds the role. The tests were rewritten. |
| M-1 | Medium | A member with Manage Server but not Manage Roles could gate, and so hand out to themselves, any role below Bouncer's, including Administrator. | **Fixed.** `/setup` requires Manage Server **and** Manage Roles (or Administrator). Roles carrying Administrator, Ban, Kick, Manage Roles, Server, Channels, Messages, Webhooks or Moderate Members are never offered. 11 new tests. |
| M-2 | Medium | Repeated `/verify` from the same account re-issued the pass each time, spending relayer gas. | **Mitigated.** A member who already holds a standing pass for the same account gets the role back with no transaction (2 new tests). Per-IP rate limiting is not in place; it needs a shared store. |
| M-3 | Medium | The first account to set up a door owns it for good; there is no hand-over. | **Documented, by design.** The contract has no owner or upgrade path; changing that would mean a redeploy the day before submission. |
| L-1 | Low | Re-gating a door to a new role leaves the old role on members. | Documented. |
| L-2 | Low | One Discord error aborted the whole patrol. | **Fixed.** Errors are recorded per member and the patrol continues (1 new test). |
| L-3 | Low | Internal error text (up to 300 characters) was returned to anonymous callers. | **Fixed.** Details are kept in the server log only. |
| I-1 | Info | Discord interaction timestamps were never checked for freshness. | **Fixed.** Requests older than 5 minutes are refused (1 new test). |
| I-2 | Info | The cron secret was compared with `!==`. | **Fixed.** `timingSafeEqual` (1 new test). |
| I-3 to I-5 | Info | The patrol re-adds a manually removed role; 20-digit IDs can overflow `uint64`; an unused REST proxy. | Noted. |

## What the reviewer confirmed holds (selection)

- **Replay:** nonces are burned (`BouncerRegistry.sol:184`, `:197`).
- **Signature binding:** each signature is bound to the Discord user, the server, the account, the registry and the chain id (`:115-138`, `:278`).
- **Keys:** keys without proof of possession are refused (`:272`).
- **Tickets:** HMAC with `timingSafeEqual` (`token.ts:35`).
- **Discord requests:** the Ed25519 signature is checked before parsing.
- **Door funding:** a fake or reused fund transfer is refused (`setup.ts:94-115`).
- **Client bundle:** no secrets reach it.
- **Mentions:** `allowed_mentions` is set so replies can't mass-ping.

## Result

Tests went from 147 to 164 (42 contract, 122 web). The fixes were deployed to https://bouncer-qore.vercel.app and
smoke-tested in production.
