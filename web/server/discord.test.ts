import nacl from "tweetnacl";
import { beforeAll, describe, expect, it } from "vitest";
import { verifyInteraction } from "./discord.js";

// A throwaway Ed25519 key standing in for the Discord application's key.
const keys = nacl.sign.keyPair.fromSeed(new Uint8Array(32).fill(7));
const sign = (ts: string, body: string) => Buffer.from(nacl.sign.detached(Buffer.from(ts + body), keys.secretKey)).toString("hex");

beforeAll(() => {
  process.env.DISCORD_PUBLIC_KEY = Buffer.from(keys.publicKey).toString("hex");
});

describe("Discord interaction signatures", () => {
  const body = JSON.stringify({ type: 2, data: { name: "verify" }, guild_id: "1576292141355897148" });
  const ts = "1795890000";

  it("accepts a request Discord signed", () => {
    expect(verifyInteraction(body, sign(ts, body), ts)).toBe(true);
  });

  it("refuses a body changed after signing", () => {
    expect(verifyInteraction(body.replace("verify", "setup"), sign(ts, body), ts)).toBe(false);
  });

  it("refuses a replayed signature under another timestamp", () => {
    expect(verifyInteraction(body, sign(ts, body), "1795890001")).toBe(false);
  });

  it("refuses missing or malformed headers", () => {
    expect(verifyInteraction(body, null, ts)).toBe(false);
    expect(verifyInteraction(body, sign(ts, body), null)).toBe(false);
    expect(verifyInteraction(body, "zz", ts)).toBe(false);
  });

  it("refuses a request signed by another key", () => {
    const other = nacl.sign.keyPair();
    const sig = Buffer.from(nacl.sign.detached(Buffer.from(ts + body), other.secretKey)).toString("hex");
    expect(verifyInteraction(body, sig, ts)).toBe(false);
  });
});
