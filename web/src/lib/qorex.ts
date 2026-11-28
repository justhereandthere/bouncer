// QoreX on the QoreChain native lane: connect, sign a message (ML-DSA-87 + secp256k1), and send
// the one hybrid-signed transfer an admin makes when opening a door.
import {
  QOREX_DOWNLOAD_URLS,
  getQorexNative,
  hasCapability,
  qorexSignAndBroadcast,
  type QorexNativeProvider,
} from "@qorechain/qorex-types";
import { MsgSend } from "cosmjs-types/cosmos/bank/v1beta1/tx";
import { CHAIN_ID } from "./chain.js";

export { QOREX_DOWNLOAD_URLS };

export type MessageSignature = {
  signatureType: "ml-dsa-87-hybrid" | "secp256k1";
  classical: { keyType: string; publicKey: string; signature: string };
  pq?: { algorithmId: number; signature: string };
};

export class WalletProblem extends Error {
  constructor(
    message: string,
    public kind: "missing" | "network" | "rejected" | "outdated" | "other",
  ) {
    super(message);
  }
}

/** QoreX injects window.qorex shortly after the page starts; give it a moment. */
export async function waitForQorex(ms = 1500): Promise<QorexNativeProvider | undefined> {
  const start = Date.now();
  for (;;) {
    const n = getQorexNative();
    if (n || Date.now() - start > ms) return n;
    await new Promise((r) => setTimeout(r, 100));
  }
}

function explain(err: unknown): WalletProblem {
  const e = err as { code?: number; message?: string };
  const msg = String(e?.message ?? err);
  if (e?.code === 4001 || /reject/i.test(msg)) return new WalletProblem("You declined in QoreX. Nothing was signed.", "rejected");
  if (/chain|network|diana|vladi/i.test(msg))
    return new WalletProblem(
      "QoreX is on mainnet. Switch it to the testnet: open QoreX, click the version number at the bottom seven times to turn on Developer mode, then choose “Switch to testnet (diana)”.",
      "network",
    );
  return new WalletProblem(msg, "other");
}

export async function connect(): Promise<{ address: string; native: QorexNativeProvider }> {
  const native = await waitForQorex();
  if (!native) throw new WalletProblem("QoreX is not installed in this browser.", "missing");
  if (!hasCapability(native, "signArbitrary") && typeof (native as { signArbitrary?: unknown }).signArbitrary !== "function") {
    throw new WalletProblem("This QoreX build cannot sign messages yet. Update QoreX to 0.4 or later.", "outdated");
  }
  try {
    await native.enable(CHAIN_ID);
    const key = await native.getKey(CHAIN_ID);
    return { address: key.bech32Address, native };
  } catch (err) {
    throw explain(err);
  }
}

export async function signText(native: QorexNativeProvider, address: string, text: string): Promise<MessageSignature> {
  try {
    const sig = (await native.signArbitrary(CHAIN_ID, address, text)) as unknown as MessageSignature;
    if (sig?.signatureType !== "ml-dsa-87-hybrid" || !sig.pq?.signature) {
      throw new WalletProblem("QoreX returned a classical-only signature. Your account needs its ML-DSA-87 key registered first.", "other");
    }
    return sig;
  } catch (err) {
    if (err instanceof WalletProblem) throw err;
    throw explain(err);
  }
}

/** A hybrid-signed (secp256k1 + ML-DSA-87) MsgSend through QoreX. */
export async function sendQor(from: string, to: string, uqor: bigint, memo: string) {
  const value = MsgSend.encode(MsgSend.fromPartial({ fromAddress: from, toAddress: to, amount: [{ denom: "uqor", amount: uqor.toString() }] })).finish();
  try {
    const res = await qorexSignAndBroadcast({
      chainId: CHAIN_ID,
      messages: [{ typeUrl: "/cosmos.bank.v1beta1.MsgSend", value }],
      memo,
      gasLimit: 300_000,
    });
    if (res.code !== 0) throw new WalletProblem(`The chain refused the transfer (code ${res.code}).`, "other");
    return res;
  } catch (err) {
    if (err instanceof WalletProblem) throw err;
    throw explain(err);
  }
}
