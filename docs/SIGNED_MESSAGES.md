# What people sign

Bouncer asks for two kinds of signature, both through QoreX `signArbitrary` (QoreSign message-signing v1).
The registry builds these texts itself (`passMessage`, `setupMessage`), so they can be checked by anyone,
without trusting Bouncer.

QoreX signs, with the account's ML-DSA-87 key:

```
UTF-8("qorechain-msg-v1|" + chainId + "|") || text          chainId = "qorechain-diana"
```

and, separately, an ADR-36 secp256k1 signature over the same text. The registry checks the ML-DSA-87 half on
chain; the server checks both halves with `verifyMessageWithChain` before relaying.

## Door pass

```
Bouncer door pass

Discord user <user id> holds this account and asks to enter server <server id>.

Account: <0x account, lowercase>
Pass: <0x 32-byte nonce, lowercase>
Valid until: <unix seconds>
Registry: <0x registry, lowercase>
```

## Door setup

```
Bouncer door setup

This account runs the door of Discord server <server id>. It gives role <role id> to members whose account holds a proven ML-DSA-87 key[ and at least <n> QOR].

Account: <0x account, lowercase>
Setup: <0x 32-byte nonce, lowercase>
Valid until: <unix seconds>
Registry: <0x registry, lowercase>
```

The bracketed clause appears only when the minimum is above zero; with no minimum the sentence ends
`…a proven ML-DSA-87 key.`

## Rules every request obeys

- Numbers are decimal with no separators; addresses and nonces are lowercase `0x` hex.
- "Valid until" is at most one hour after the moment the registry checks it.
- Each nonce works once, for a pass or a setup, never both.
- The registry address is inside the text, so a signature for one deployment is useless at another.

## Checking a pass yourself

```bash
cast call 0x16069B0610bcC3fdE4B395935019e992BE475A3C \
  "verifyPassSignature((uint64,uint64,address,bytes32,uint64),bytes)(uint8)" \
  "(<server>,<user>,<account>,<nonce>,<expiry>)" <signature> --rpc-url https://evm-testnet.qore.host
```

`0` means the signature is a valid ML-DSA-87 signature by the account's registered, proven key. The
signature and the request of every pass are public: they are the arguments of its `issuePass` transaction.
