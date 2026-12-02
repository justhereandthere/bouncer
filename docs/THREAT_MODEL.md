# Bouncer threat model

What Bouncer protects: **a Discord role must only go to a Discord user who controls a QoreChain account's
registered ML-DSA-87 key, and who still meets the server's rule.**

## Parties and what they hold

| Party | Holds | Trusted for |
|---|---|---|
| Member | QoreX account: secp256k1 key + ML-DSA-87 key | Nothing beyond their own signature |
| Server admin | QoreX account (the door key) | Choosing the role and the rule |
| Relayer (Bouncer's server) | An eth-native account with its own ML-DSA-87 key; the Discord bot token; the ticket HMAC secret | Attesting *which Discord user* ran `/verify` and *which admin* ran `/setup`; paying gas |
| BouncerRegistry | Gates, passes, used nonces | Every cryptographic check |
| QoreChain | `pqcKeyStatus`, `pqcVerify`, the account key registry | Key registration rules and signature verification |

## Attacks and what stops them

| # | Attack | Result | Mechanism |
|---|---|---|---|
| 1 | **Q-Day: thief recovers a member's secp256k1 key** and asks for a pass | Refused, `BadSignature` | The pass needs an ML-DSA-87 signature by the key on chain. QoreChain refuses to register a different key over an existing one with a classical signature alone. Lab experiment 5 signs with a fresh thief key. |
| 2 | Thief recovers the secp256k1 key of an account **with no ML-DSA-87 key** and registers their own | Thief can pass *as that account* | Out of Bouncer's reach: the account was never post-quantum. Bouncer refuses any account without a key (`NoKey`) and any key registered without proof of possession (`KeyNotProven`), and the landing page tells members to register early. |
| 3 | Replay a used pass, or a screenshot of one | Refused, `NonceUsed` | The nonce comes from the one-time ticket and is burned by `issuePass`. |
| 4 | Move a signature to another Discord user or server | Refused, `BadSignature` | User ID, server ID, account, nonce, expiry and registry address are all inside the signed text, rebuilt by the contract. |
| 5 | Old signature, used much later | Refused, `Expired` / `TooLong` | Expiry is signed and must be within one hour of the check. |
| 6 | Flip bits in a signature | Refused, `BadSignature` | `pqcVerify`. |
| 7 | One wallet handing roles to many alt accounts | The pass moves | `holderOf[server][account]`: signing for a second user deletes the first user's pass; the patrol and `/status` remove the role from anyone without a standing pass, moved ones included (fixed 2 Dec after the AI review). |
| 8 | Member rotates or loses their key, or empties the wallet | Role removed at the next patrol | `standing()` compares the current key's hash with the pass's and re-checks the balance. |
| 9 | Moderator, or a thief with the admin's classical key, rewrites the door | Refused, `NotAdmin` / `BadSignature` | After the first setup only the door key's ML-DSA-87 signature can change it. |
| 10 | **Relayer secp256k1 key leaks** | Thief can only submit what the registry would accept anyway | The relayer's EVM window is scoped with `allowed_targets = [registry]` and a 25 QOR cap; it cannot sign passes. It could also be used to refuse service. |
| 11 | **Relayer fully compromised** (key, bot token, HMAC secret) | Can attest false Discord facts and change Discord roles directly | Cannot forge any member's or admin's ML-DSA-87 signature, so every pass on chain stays a real member's choice and the door list exposes anything inconsistent. With the bot token it could add roles in Discord directly; that is true of every Discord bot. |
| 12 | Stolen ticket link | Useless to the thief | The ticket names the Discord user; the thief can only sign for that user with their own key, which gives the victim a pass bound to the thief's account. The thief gains nothing, and the victim can re-verify, which frees it. |
| 13 | Phishing page imitating Bouncer | Can collect a signature over Bouncer's text | The text names the exact registry and server; it is useless outside Bouncer's registry. QoreX shows every word before signing. |
| 14 | Fake door fund (classical-only, or reused) | Refused | `inspectTransaction` must report tier `pqc` with a verified ML-DSA-87 layer, the admin as signer, the relayer as recipient, ≥ 0.5 QOR and the memo naming this server and this setup nonce. |

## Privacy

Every pass is public: the registry links a Discord user ID to a QoreChain account. That is the price of a
door anyone can audit, and the setup page says so to admins. Bouncer stores nothing else: no database, no
logs of tickets (they travel in the URL fragment), no message content (the bot reads none).

## Known limits

- Discord facts are attested by the relayer, not proven on chain; Discord offers no signature a contract could check.
- The patrol runs on a schedule, so a role can outlive its pass by up to one patrol interval. `/status` re-checks at once.
- The balance rule reads the EVM-lane balance of native QOR at the time of the check.
- The first account to set up a door keeps it: the contract has no owner and no hand-over by design.
- Re-gating a door to a new role leaves the old role on members; remove it by hand in Discord.
- No per-IP rate limit on the API; on testnet a flood costs test QOR only.
- Testnet only: `pqcVerify` and `pqcKeyStatus` are not active on QoreChain mainnet yet.
