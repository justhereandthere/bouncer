import { createHmac } from "node:crypto";
import { beforeAll, describe, expect, it } from "vitest";
import { TicketError, issueTicket, readTicket } from "./token.js";

const GUILD = "1576292141355897148";
const USER = "963498498781753395";
const NOW = 1_795_890_000;

beforeAll(() => {
  process.env.BOUNCER_SECRET = "test-secret-for-tickets";
});

const decode = (t: string) => JSON.parse(Buffer.from(t.split(".")[0], "base64url").toString("utf8"));
const resign = (payload: object) => {
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  return `${body}.${createHmac("sha256", "test-secret-for-tickets").update(body).digest("base64url")}`;
};

describe("one-time tickets", () => {
  it("round-trips a pass ticket with a fresh 32-byte nonce and a 30-minute expiry", () => {
    const t = readTicket(issueTicket("pass", GUILD, USER, NOW), "pass", NOW);
    expect(t).toMatchObject({ k: "pass", g: GUILD, u: USER, e: NOW + 1800 });
    expect(t.n).toMatch(/^0x[0-9a-f]{64}$/);
  });

  it("never issues the same nonce twice", () => {
    const a = decode(issueTicket("pass", GUILD, USER, NOW)).n;
    const b = decode(issueTicket("pass", GUILD, USER, NOW)).n;
    expect(a).not.toEqual(b);
  });

  it("refuses a ticket whose payload was edited (another user)", () => {
    const [, sig] = issueTicket("pass", GUILD, USER, NOW).split(".");
    const forged = Buffer.from(JSON.stringify({ ...decode(issueTicket("pass", GUILD, USER, NOW)), u: "801234567890123456" })).toString("base64url");
    expect(() => readTicket(`${forged}.${sig}`, "pass", NOW)).toThrow(TicketError);
  });

  it("refuses a ticket signed with another secret", () => {
    const body = Buffer.from(JSON.stringify(decode(issueTicket("pass", GUILD, USER, NOW)))).toString("base64url");
    const sig = createHmac("sha256", "someone-elses-secret").update(body).digest("base64url");
    expect(() => readTicket(`${body}.${sig}`, "pass", NOW)).toThrow(/not issued by Bouncer/);
  });

  it("refuses an expired ticket", () => {
    const t = issueTicket("pass", GUILD, USER, NOW);
    expect(() => readTicket(t, "pass", NOW + 1801)).toThrow(/expired/);
  });

  it("will not let a pass ticket open the setup page, or the reverse", () => {
    expect(() => readTicket(issueTicket("pass", GUILD, USER, NOW), "setup", NOW)).toThrow(/pass link/);
    expect(() => readTicket(issueTicket("setup", GUILD, USER, NOW), "pass", NOW)).toThrow(/setup link/);
  });

  it("refuses malformed ids and nonces even when correctly signed", () => {
    const good = decode(issueTicket("pass", GUILD, USER, NOW));
    expect(() => readTicket(resign({ ...good, g: "not-a-snowflake" }), "pass", NOW)).toThrow(/malformed/);
    expect(() => readTicket(resign({ ...good, n: "0x1234" }), "pass", NOW)).toThrow(/malformed/);
  });

  it("refuses garbage", () => {
    for (const t of [undefined, null, "", "abc", "a.b.c", "😀.😀"]) expect(() => readTicket(t, "pass", NOW)).toThrow(TicketError);
  });
});
