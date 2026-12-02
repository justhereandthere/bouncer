# Changelog

## 2 December 2026

- Independent AI security review; every finding reproduced, then fixed or documented
  ([docs/AI_SECURITY_REVIEW.md](docs/AI_SECURITY_REVIEW.md)).
- A pass that moves to another Discord account now loses its role (patrol and `/status`).
- `/setup` needs Manage Server and Manage Roles; roles with moderator powers are never offered.
- A standing pass for the same account is not re-issued (no gas); the patrol survives one member's error;
  stale Discord timestamps are refused; the cron secret is compared in constant time; no internal errors leak.
- 164 tests: 42 contract, 122 web.

## 1 December 2026

- Pass and setup flows tested end to end: every refusal (forged ticket, classical-only signature, no key,
  refused dry run, six kinds of bad door fund) stops before the relayer; the happy paths relay and grant.
- The config, door and patrol endpoints tested; the patrol grants, removes and skips exactly as it should.
- Regression test for Discord's role-position tie-break.
- Real gas on diana in the contracts README (issuePass 492,758; configureGate 410,567) and a gas snapshot.
- 147 tests in all: 42 contract, 105 web.

## 30 November 2026

- Contract tests: one nonce serves once across setups and passes; a pass in one server opens no other door;
  fuzzing shows any single flipped bit in a real ML-DSA-87 signature is refused.
- Web tests: the streamed progress parser and the server's progress stream, refusal mapping, Discord ids.
- `docs/SIGNED_MESSAGES.md`: the exact texts people sign, and how to check a pass with `cast`.
- 16 contract edge tests (time boundaries, setup replay, admin keys, signed role and minimum, events,
  counters, refused writes burn nothing) and the Discord handler, session API and QoreX helpers tested end
  to end with mocks. 116 tests in all: 42 contract, 74 web.

## 29 November 2026

- Server tests for tickets and Discord request signatures; CI on every push (contracts with real ML-DSA-87,
  type check, tests, production build).
- Tests for the members list, attester-only setup, formatting and the refusal codes.
- `docs/TRY_IT.md`, contract and web READMEs, `SECURITY.md`, pinned toolchain.

## 28 November 2026

- `BouncerRegistry` deployed on diana (`0x16069B0610bcC3fdE4B395935019e992BE475A3C`): passes and doors verified
  on chain with `pqcKeyStatus` and `pqcVerify`.
- Discord bot over HTTP interactions: `/verify`, `/setup`, `/status`, `/door`.
- Relayer with an EVM window scoped to the registry; door fund checked as a hybrid-signed transaction.
- Pages: landing, pass, setup, door list, forgery lab. Live at https://bouncer-qore.vercel.app.
- Demo server Q-Day Lounge, demo video, threat model, AI usage notes.
- Started from `create-qorechain-dapp` 0.14.0 (viem-wagmi and foundry templates).
