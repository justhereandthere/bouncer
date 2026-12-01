import nacl from "tweetnacl";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

// The chain and Discord's REST API are mocked; signatures, tickets and the handler are real.
const chain = vi.hoisted(() => ({
  gate: { admin: "0x0000000000000000000000000000000000000000", roleId: 0n, minQor: 0, passes: 0, updatedAt: 0 },
  standing: [10, { account: "0x0000000000000000000000000000000000000000", keyHash: "0x00", issuedAt: 0 }] as [number, { account: string; keyHash: string; issuedAt: number }],
}));
const roles = vi.hoisted(() => ({ add: vi.fn(async () => {}), remove: vi.fn(async () => {}) }));

vi.mock("../server/reads.js", () => ({
  gateOf: vi.fn(async () => chain.gate),
  standing: vi.fn(async () => chain.standing),
}));
vi.mock("../server/discord.js", async (orig) => ({
  ...(await orig<typeof import("../server/discord.js")>()),
  addRole: roles.add,
  removeRole: roles.remove,
}));

import { POST } from "./discord.js";

const keys = nacl.sign.keyPair.fromSeed(new Uint8Array(32).fill(3));
const ADMIN = "0x68e5bc90e79fdb8a084b20161047939e1104950d";
const OPEN = { admin: ADMIN, roleId: 1576292388723232849n, minQor: 1, passes: 4, updatedAt: 1 };
const CLOSED = { ...chain.gate };

beforeAll(() => {
  process.env.DISCORD_PUBLIC_KEY = Buffer.from(keys.publicKey).toString("hex");
  process.env.BOUNCER_SECRET = "test";
  process.env.PUBLIC_URL = "https://bouncer.test";
});
beforeEach(() => {
  chain.gate = CLOSED;
  chain.standing = [10, { account: "0x0000000000000000000000000000000000000000", keyHash: "0x00", issuedAt: 0 }];
  roles.add.mockClear();
  roles.remove.mockClear();
  roles.add.mockImplementation(async () => {});
});

const MANAGE_GUILD = String(1 << 5);
const MANAGERS = String((1n << 5n) | (1n << 28n));
const ADMIN_BIT = String(1 << 3);
function call(body: object, { sign = true }: { sign?: boolean } = {}) {
  const raw = JSON.stringify(body);
  const ts = String(Math.floor(Date.now() / 1000));
  const sig = sign ? Buffer.from(nacl.sign.detached(Buffer.from(ts + raw), keys.secretKey)).toString("hex") : "00".repeat(64);
  return POST(new Request("https://bouncer.test/api/discord", { method: "POST", body: raw, headers: { "x-signature-ed25519": sig, "x-signature-timestamp": ts } }));
}
const command = (name: string, permissions = "0") => ({
  type: 2,
  data: { name },
  guild_id: "1576292141355897148",
  member: { user: { id: "963498498781753395" }, permissions, roles: [] },
});
const reply = async (r: Response) => ((await r.json()) as { type: number; data: Record<string, any> });

describe("Discord interactions", () => {
  it("answers Discord's PING with PONG", async () => {
    expect(await reply(await call({ type: 1 }))).toEqual({ type: 1 });
  });

  it("refuses a request without Discord's signature", async () => {
    expect((await call(command("verify"), { sign: false })).status).toBe(401);
  });

  it("asks to be used inside a server when called from a DM", async () => {
    const r = await reply(await call({ type: 2, data: { name: "verify" }, user: { id: "1" } }));
    expect(r.data.flags).toBe(64);
    expect(r.data.content).toMatch(/inside a server/);
  });

  it("/verify without a door tells the member an admin must run /setup", async () => {
    const r = await reply(await call(command("verify")));
    expect(r.data.flags).toBe(64);
    expect(r.data.embeds[0].title).toBe("No door here yet");
  });

  it("/verify with a door hands out a private one-time pass link", async () => {
    chain.gate = OPEN;
    const r = await reply(await call(command("verify")));
    expect(r.data.flags).toBe(64);
    expect(r.data.embeds[0].description).toContain("<@&1576292388723232849>");
    expect(r.data.embeds[0].description).toContain("at least **1 QOR**");
    const url: string = r.data.components[0].components[0].url;
    expect(url).toMatch(/^https:\/\/bouncer\.test\/pass#[\w-]+\.[\w-]+$/);
  });

  it("/setup refuses members who cannot manage the server", async () => {
    const r = await reply(await call(command("setup", "0")));
    expect(r.data.content).toMatch(/Manage Server/);
    expect(r.data.components).toBeUndefined();
  });

  it("/setup gives managers a private setup link", async () => {
    const r = await reply(await call(command("setup", MANAGERS)));
    expect(r.data.flags).toBe(64);
    expect(r.data.components[0].components[0].url).toMatch(/^https:\/\/bouncer\.test\/setup#/);
  });

  it("/setup refuses Manage Server without Manage Roles: setting up a door hands out a role", async () => {
    const r = await reply(await call(command("setup", MANAGE_GUILD)));
    expect(r.data.content).toMatch(/Manage Roles/);
    expect(r.data.components).toBeUndefined();
  });

  it("/setup lets an Administrator through", async () => {
    const r = await reply(await call(command("setup", ADMIN_BIT)));
    expect(r.data.components[0].components[0].url).toMatch(/\/setup#/);
  });

  it("/status removes the door role from someone whose pass moved to another account", async () => {
    chain.gate = OPEN;
    const r = await reply(await call({ ...command("status"), member: { user: { id: "963498498781753395" }, permissions: "0", roles: ["1576292388723232849"] } }));
    expect(r.data.embeds[0].title).toBe("No pass yet");
    expect(roles.remove).toHaveBeenCalledWith("1576292141355897148", "963498498781753395", "1576292388723232849");
  });

  it("/status with no pass suggests /verify and touches no role", async () => {
    chain.gate = OPEN;
    const r = await reply(await call(command("status")));
    expect(r.data.embeds[0].title).toBe("No pass yet");
    expect(roles.add).not.toHaveBeenCalled();
    expect(roles.remove).not.toHaveBeenCalled();
  });

  it("/status with a standing pass grants the role", async () => {
    chain.gate = OPEN;
    chain.standing = [0, { account: ADMIN, keyHash: "0x39550c4a4a44d709dcc1f909664259565095501", issuedAt: 1795888216 }];
    const r = await reply(await call(command("status")));
    expect(r.data.embeds[0].title).toBe("Your pass stands");
    expect(roles.add).toHaveBeenCalledWith("1576292141355897148", "963498498781753395", "1576292388723232849");
  });

  it.each([
    [7, "not enough QOR"],
    [9, "the key changed"],
    [4, "no post-quantum key on chain"],
  ])("/status with refusal %i removes the role and says %s", async (why, words) => {
    chain.gate = OPEN;
    chain.standing = [why, { account: ADMIN, keyHash: "0x39550c4a4a44d709dcc1f909664259565095501", issuedAt: 1795888216 }];
    const r = await reply(await call(command("status")));
    expect(r.data.embeds[0].title).toBe(`Pass lapsed: ${words}`);
    expect(roles.remove).toHaveBeenCalledOnce();
  });

  it("/status explains Discord's role hierarchy when the bot is below the role", async () => {
    const { DiscordError } = await import("../server/discord.js");
    chain.gate = OPEN;
    chain.standing = [0, { account: ADMIN, keyHash: "0x39550c4a4a44d709dcc1f909664259565095501", issuedAt: 1795888216 }];
    roles.add.mockImplementation(async () => {
      throw new DiscordError(403, 50013, "Missing Permissions");
    });
    const r = await reply(await call(command("status")));
    expect(r.data.embeds[0].description).toMatch(/must sit above it/);
  });

  it("/door is public and shows the rule and the door key", async () => {
    chain.gate = OPEN;
    const r = await reply(await call(command("door")));
    expect(r.data.flags).toBeUndefined();
    expect(r.data.embeds[0].fields[0]).toMatchObject({ name: "Passes issued", value: "4" });
    expect(r.data.components[0].components[0].url).toBe("https://bouncer.test/door/1576292141355897148");
  });

  it("never pings anyone by accident", async () => {
    chain.gate = OPEN;
    for (const name of ["verify", "door", "status"]) {
      const r = await reply(await call(command(name)));
      expect(r.data.allowed_mentions).toEqual({ parse: [] });
    }
  });

  it("answers an unknown command politely", async () => {
    const r = await reply(await call(command("dance")));
    expect(r.data.content).toBe("Unknown command.");
  });
});
