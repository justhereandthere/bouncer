// An admin opens (or changes) the door: a signed setup message plus a hybrid-signed door-fund
// transfer. Both are checked, then the setup is relayed to the registry. `preview: true` only
// returns the exact text to sign. Progress streams back step by step.
import { MsgSend } from "cosmjs-types/cosmos/bank/v1beta1/tx";
import { bech32ToHex } from "@qorechain/sdk";
import { inspectTransaction, verifyMessageWithChain } from "@qorechain/qoresign/network";
import type { MessageSignature } from "@qorechain/qoresign";
import { CHAIN_ID, DOOR_FUND_UQOR, REFUSALS, RELAYER_QOR, REST, RPC, doorFundMemo } from "../src/lib/chain.js";
import { RelayRefused, checkSetup, ensureWindow, relay, setupMessage, type SetupRequest } from "../server/chain.js";
import { assignableRoles } from "../server/discord.js";
import { Refusal, guarded, isSnowflake, json } from "../server/http.js";
import { stepStream } from "../server/stream.js";
import { TicketError, readTicket, type Ticket } from "../server/token.js";

export const config = { maxDuration: 60 };

type Body = { t?: string; signer?: string; signature?: MessageSignature; roleId?: string; minQor?: number; fundTx?: string; preview?: boolean };

async function request(body: Body): Promise<{ ticket: Ticket; s: SetupRequest; text: string; signer: string }> {
  let ticket;
  try {
    ticket = readTicket(body.t, "setup");
  } catch (e) {
    if (e instanceof TicketError) throw new Refusal(e.message, 400, "ticket");
    throw e;
  }
  const signer = body.signer ?? "";
  if (!/^qor1[02-9ac-hj-np-z]{38}$/.test(signer)) throw new Refusal("That is not a qor1 account address.");
  if (!isSnowflake(body.roleId)) throw new Refusal("Pick a role.");
  const minQor = Number(body.minQor ?? 0);
  if (!Number.isInteger(minQor) || minQor < 0 || minQor > 1_000_000) throw new Refusal("The minimum must be a whole number of QOR.");
  const { roles } = await assignableRoles(ticket.g);
  if (!roles.some((r) => r.id === body.roleId)) {
    throw new Refusal("Bouncer cannot hand out that role: drag Bouncer's own role above it in Server Settings → Roles, then reload.", 409, "role");
  }
  const s: SetupRequest = {
    guild: BigInt(ticket.g),
    roleId: BigInt(body.roleId),
    minQor,
    account: bech32ToHex(signer) as `0x${string}`,
    nonce: ticket.n,
    expiry: BigInt(ticket.e),
  };
  return { ticket, s, text: await setupMessage(s), signer };
}

export async function POST(req: Request): Promise<Response> {
  const body = (await req.json().catch(() => ({}))) as Body;
  if (body.preview) {
    return guarded(async () => {
      const { text, ticket } = await request(body);
      return json({ text, memo: doorFundMemo(ticket.g, ticket.n) });
    });
  }
  return stepStream(async (emit) => {
    emit("ticket");
    const { ticket, s, text, signer } = await request(body);
    const sig = body.signature;
    if (!sig?.pq?.signature || sig.signatureType !== "ml-dsa-87-hybrid") throw new Refusal("The signature has no ML-DSA-87 half.", 400, "no-pq");

    emit("offchain");
    try {
      await verifyMessageWithChain({ rest: REST, chainId: CHAIN_ID, signer, data: text, signature: sig });
    } catch (e) {
      throw new Refusal(`The setup signature does not verify: ${(e as Error).message}`, 422, "BadSignature");
    }

    emit("fund");
    await checkDoorFund(body.fundTx, signer, ticket.g, ticket.n);

    emit("dryrun");
    const pq = `0x${Buffer.from(sig.pq.signature, "base64").toString("hex")}` as `0x${string}`;
    const why = await checkSetup(s, pq);
    if (why !== 0) throw new Refusal(`${REFUSALS[why].title}. ${REFUSALS[why].detail}`, 422, REFUSALS[why].code);

    emit("window");
    const win = await ensureWindow();
    emit("write", { windowTx: win.opened });
    try {
      const tx = await relay("configureGate", [s, pq]);
      return { tx: tx.hash, block: tx.block, fundTx: body.fundTx, windowTx: win.opened ?? tx.windowTx };
    } catch (e) {
      if (e instanceof RelayRefused) throw new Refusal(REFUSALS[e.refusal].title, 422, REFUSALS[e.refusal].code);
      throw e;
    }
  });
}

/**
 * The door fund must be a committed, hybrid-signed (secp256k1 + ML-DSA-87) MsgSend from the admin's
 * account to the relayer, of at least DOOR_FUND_UQOR, whose memo names this server and this setup.
 */
async function checkDoorFund(hash: string | undefined, signer: string, guild: string, nonce: string) {
  if (!hash || !/^(0x)?[0-9A-Fa-f]{64}$/.test(hash)) throw new Refusal("The door-fund transaction is missing.", 400, "fund");
  const txhash = hash.replace(/^0x/, "").toUpperCase();
  let tx;
  for (let i = 0; i < 10 && !tx; i++) {
    tx = await inspectTransaction({ rest: REST, rpc: RPC, txhash, chainId: CHAIN_ID }).catch(() => undefined);
    if (!tx) await new Promise((r) => setTimeout(r, 1500));
  }
  if (!tx) throw new Refusal("The door-fund transaction is not on chain yet. Wait a few seconds and try again.", 409, "fund");
  if (tx.code !== 0) throw new Refusal("The door-fund transaction failed on chain.", 422, "fund");
  if (tx.tier !== "pqc" || !tx.pqLayer.present || tx.pqLayer.verified !== true) {
    throw new Refusal("The door-fund transaction does not carry a verified ML-DSA-87 signature.", 422, "fund");
  }
  if (tx.signer?.address !== signer) throw new Refusal("The door fund must come from the account that signs the door.", 422, "fund");
  if (tx.memo !== doorFundMemo(guild, nonce)) throw new Refusal("The door-fund memo does not name this setup.", 422, "fund");
  const paid = tx.messages
    .filter((m) => m.typeUrl === "/cosmos.bank.v1beta1.MsgSend")
    .map((m) => MsgSend.decode(Buffer.from(m.value, "base64")))
    .filter((m) => m.fromAddress === signer && m.toAddress === RELAYER_QOR)
    .flatMap((m) => m.amount)
    .filter((c) => c.denom === "uqor")
    .reduce((sum, c) => sum + BigInt(c.amount), 0n);
  if (paid < DOOR_FUND_UQOR) throw new Refusal("The door fund is smaller than 0.5 QOR.", 422, "fund");
}
