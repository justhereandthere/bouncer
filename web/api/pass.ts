// A member's signed pass: check it twice (off chain with QoreSign, on chain with pqcVerify),
// relay it to the registry, then hand out the role. Progress streams back step by step.
import { bech32ToHex } from "@qorechain/sdk";
import { verifyMessageWithChain } from "@qorechain/qoresign/network";
import type { MessageSignature } from "@qorechain/qoresign";
import { CHAIN_ID, REFUSALS, REST } from "../src/lib/chain.js";
import { RelayRefused, checkPass, ensureWindow, gateOf, passMessage, relay, type PassRequest } from "../server/chain.js";
import { standing } from "../server/reads.js";
import { DiscordError, addRole } from "../server/discord.js";
import { Refusal } from "../server/http.js";
import { stepStream } from "../server/stream.js";
import { TicketError, readTicket } from "../server/token.js";

export const config = { maxDuration: 60 };

export async function POST(req: Request): Promise<Response> {
  const body = (await req.json().catch(() => ({}))) as { t?: string; signer?: string; signature?: MessageSignature };
  return stepStream(async (emit) => {
    emit("ticket");
    let ticket;
    try {
      ticket = readTicket(body.t, "pass");
    } catch (e) {
      if (e instanceof TicketError) throw new Refusal(e.message, 400, "ticket");
      throw e;
    }
    const signer = body.signer ?? "";
    if (!/^qor1[02-9ac-hj-np-z]{38}$/.test(signer)) throw new Refusal("That is not a qor1 account address.");
    const sig = body.signature;
    if (!sig?.pq?.signature || sig.signatureType !== "ml-dsa-87-hybrid") {
      throw new Refusal("The signature has no ML-DSA-87 half. Sign with QoreX on the testnet.", 400, "no-pq");
    }
    const r: PassRequest = {
      guild: BigInt(ticket.g),
      user: BigInt(ticket.u),
      account: bech32ToHex(signer) as `0x${string}`,
      nonce: ticket.n,
      expiry: BigInt(ticket.e),
    };
    const text = await passMessage(r);

    // 1. Off chain, both halves: secp256k1 (ADR-36) and ML-DSA-87 against the key registered on chain.
    emit("offchain");
    try {
      await verifyMessageWithChain({ rest: REST, chainId: CHAIN_ID, signer, data: text, signature: sig });
    } catch (e) {
      const code = (e as { code?: string }).code;
      if (code === "KEY_NOT_REGISTERED") throw new Refusal(REFUSALS[4].detail, 422, "NoKey");
      throw new Refusal(`The signature does not verify: ${(e as Error).message}`, 422, "BadSignature");
    }

    // 2. On chain, as a free eth_call: exactly the checks issuePass will make, pqcVerify included.
    emit("dryrun");
    const pq = `0x${Buffer.from(sig.pq.signature, "base64").toString("hex")}` as `0x${string}`;
    const why = await checkPass(r, pq);
    if (why !== 0) throw new Refusal(`${REFUSALS[why].title}. ${REFUSALS[why].detail}`, 422, REFUSALS[why].code);

    // 3. The relayer's window (scoped to the registry), then the write. A member who already holds a standing
    // pass for this same account gets the role back without another transaction: repeated /verify costs no gas.
    emit("window");
    const [already, held] = await standing(r.guild, r.user);
    const same = already === 0 && held.account.toLowerCase() === r.account.toLowerCase();
    const win = same ? {} : await ensureWindow();
    emit("write", { windowTx: (win as { opened?: string }).opened });
    let tx: { hash: string; block: bigint; windowTx?: string };
    if (same) tx = { hash: "", block: 0n };
    else
      try {
        tx = await relay("issuePass", [r, pq]);
      } catch (e) {
        if (e instanceof RelayRefused) throw new Refusal(REFUSALS[e.refusal].title, 422, REFUSALS[e.refusal].code);
        throw e;
      }

    // 4. The role.
    emit("role", { tx: tx.hash, block: tx.block });
    const gate = await gateOf(r.guild);
    let role: { granted: boolean; problem?: string } = { granted: true };
    try {
      await addRole(ticket.g, ticket.u, gate.roleId.toString());
    } catch (e) {
      role = {
        granted: false,
        problem:
          e instanceof DiscordError && e.status === 403
            ? "Your pass is on chain, but Bouncer's role sits below the door role, so Discord refused. Ask an admin to drag Bouncer's role above it, then run /status."
            : e instanceof DiscordError && e.status === 404
              ? "Your pass is on chain, but you are no longer in the server."
              : "Your pass is on chain; Discord did not answer. Run /status to get the role.",
      };
    }
    return { tx: tx.hash, block: tx.block, account: r.account, role, already: same, windowTx: (win as { opened?: string }).opened ?? tx.windowTx };
  });
}
