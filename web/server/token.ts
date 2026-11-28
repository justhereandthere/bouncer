// One-time links the bot hands out. No database: a link carries its own facts and an HMAC,
// and the nonce inside it becomes the on-chain nonce, which the registry burns on first use.
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { secret } from "./env.js";

export type Ticket = {
  /** "pass" for a member's /verify, "setup" for an admin's /setup. */
  k: "pass" | "setup";
  /** Discord server id. */
  g: string;
  /** Discord user id of whoever ran the command. */
  u: string;
  /** 32-byte hex nonce, also the on-chain nonce. */
  n: `0x${string}`;
  /** Unix expiry, also the "valid until" in the signed text. */
  e: number;
};

const LIFETIME = 30 * 60; // seconds; the registry accepts at most one hour

const b64url = (b: Buffer) => b.toString("base64url");
const mac = (body: string) => createHmac("sha256", secret()).update(body).digest();

export function issueTicket(k: Ticket["k"], guild: string, user: string, now = Math.floor(Date.now() / 1000)): string {
  const t: Ticket = { k, g: guild, u: user, n: `0x${randomBytes(32).toString("hex")}`, e: now + LIFETIME };
  const body = b64url(Buffer.from(JSON.stringify(t)));
  return `${body}.${b64url(mac(body))}`;
}

export class TicketError extends Error {}

export function readTicket(token: string | null | undefined, kind: Ticket["k"], now = Math.floor(Date.now() / 1000)): Ticket {
  if (!token || !/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(token)) throw new TicketError("This link is not a Bouncer link.");
  const [body, sig] = token.split(".");
  const want = mac(body);
  const got = Buffer.from(sig, "base64url");
  if (got.length !== want.length || !timingSafeEqual(got, want)) throw new TicketError("This link was not issued by Bouncer.");
  const t = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as Ticket;
  if (t.k !== kind) throw new TicketError(kind === "pass" ? "This is a setup link, not a pass link." : "This is a pass link, not a setup link.");
  if (!/^\d{17,20}$/.test(t.g) || !/^\d{17,20}$/.test(t.u) || !/^0x[0-9a-f]{64}$/.test(t.n)) throw new TicketError("This link is malformed.");
  if (now > t.e) throw new TicketError("This link has expired. Run the command again in Discord for a fresh one.");
  return t;
}
