// Everything the page and the server agree on about the network and the registry.
// No secrets here: this file is shipped to the browser.

export const CHAIN_ID = "qorechain-diana";
export const EVM_CHAIN_ID = 9800;
export const EVM_RPC = "https://evm-testnet.qore.host";
export const REST = "https://api-testnet.qore.host";
export const RPC = "https://rpc-testnet.qore.host";

/** BouncerRegistry on the diana testnet. */
export const REGISTRY = "0x16069B0610bcC3fdE4B395935019e992BE475A3C" as const;
export const REGISTRY_DEPLOY_TX = "0x9787595b2487152ccf107b86f9b41495b1a0666e2ab425b40bb047f7d9eda2bc";
/** The relayer: attests the Discord side, pays the gas, and can sign for nobody. */
export const RELAYER_EVM = "0xC3eA187E5CfD14dC7B8f901478c284BAba4fE3E1" as const;
export const RELAYER_QOR = "qor1c04psljul52dc7u0jq283s5yh2aylclp3skwda";

/** What a server admin puts in the door fund when the door opens: it pays the relayer's gas. */
export const DOOR_FUND_UQOR = 500_000n; // 0.5 QOR

export const PQC_VERIFY = "0x0000000000000000000000000000000000000a01" as const;
export const PQC_STATUS = "0x0000000000000000000000000000000000000a02" as const;

export const explorerTx = (hash: string) =>
  `https://explore.qore.network/tx/${hash.replace(/^0x/, "").toUpperCase()}?network=testnet`;
export const explorerEvmTx = (hash: string) => `https://explore.qore.network/tx/${hash}?network=testnet`;
export const explorerAddress = (addr: string) => `https://explore.qore.network/address/${addr}?network=testnet`;

/** The memo of the admin's door-fund transfer. It names the server and the setup, so it cannot be reused. */
export const doorFundMemo = (guild: string, nonce: string) => `Bouncer door fund · server ${guild} · setup ${nonce.slice(2, 14)}`;

/** BouncerRegistry.Refusal, in words people can act on. Index = enum value. */
export const REFUSALS = [
  { code: "None", title: "Accepted", detail: "Every check passed." },
  { code: "Expired", title: "This link has expired", detail: "Run /verify again in Discord for a fresh one." },
  { code: "NonceUsed", title: "This pass was already used", detail: "Each signed pass works once. A copy of it is a replay, and the registry refuses it." },
  { code: "NoGate", title: "This server has no door yet", detail: "An admin has to run /setup first." },
  { code: "NoKey", title: "No post-quantum key on chain", detail: "The account has not registered an ML-DSA-87 key. QoreX registers it with the account's first transaction." },
  { code: "KeyNotProven", title: "Key registered without proof", detail: "The ML-DSA-87 key was registered without a proof of possession, so nothing proves its owner holds it." },
  { code: "BadSignature", title: "The ML-DSA-87 signature does not verify", detail: "pqcVerify refused it: the text was changed, or it was signed by a different key." },
  { code: "LowBalance", title: "Not enough QOR", detail: "This server asks members to hold a minimum amount of QOR." },
  { code: "NotAdmin", title: "Another account runs this door", detail: "Only the post-quantum key that first set up the door can change it." },
  { code: "KeyChanged", title: "The key changed", detail: "The account's ML-DSA-87 key is no longer the one that signed the pass. Verify again." },
  { code: "NoPass", title: "No pass", detail: "This member holds no pass in this server." },
  { code: "TooLong", title: "Validity too long", detail: "A signed request may be valid for an hour at most." },
] as const;

export type RefusalCode = (typeof REFUSALS)[number]["code"];

/** The 2:20 demo, as posted on X. */
export const DEMO_VIDEO = "https://x.com/mcgrodeth/status/2126770125240242424";
