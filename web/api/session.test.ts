import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  gate: { admin: "0x0000000000000000000000000000000000000000", roleId: 0n, minQor: 0, passes: 0, updatedAt: 0 } as Record<string, unknown>,
}));
vi.mock("../server/reads.js", () => ({ gateOf: vi.fn(async () => state.gate) }));
vi.mock("../server/discord.js", async (orig) => ({
  ...(await orig<typeof import("../server/discord.js")>()),
  getGuild: vi.fn(async (id: string) => ({ id, name: "Q-Day Lounge", icon: null, owner_id: "1" })),
  getRoles: vi.fn(async () => [{ id: "1576292388723232849", name: "quantum-safe", color: 0xd7ff3a, position: 1, managed: false, permissions: "0" }]),
  assignableRoles: vi.fn(async () => ({ roles: [{ id: "1576292388723232849", name: "quantum-safe", color: 0xd7ff3a, position: 1, managed: false, permissions: "0" }] })),
}));

import { issueTicket } from "../server/token.js";
import { POST } from "./session.js";

const GUILD = "1576292141355897148";
const USER = "963498498781753395";
const OPEN = { admin: "0x68e5bc90e79fdb8a084b20161047939e1104950d", roleId: 1576292388723232849n, minQor: 1, passes: 2, updatedAt: 1 };

beforeAll(() => {
  process.env.BOUNCER_SECRET = "session-test";
});
beforeEach(() => {
  state.gate = { admin: "0x0000000000000000000000000000000000000000", roleId: 0n, minQor: 0, passes: 0, updatedAt: 0 };
});

const ask = (body: object) => POST(new Request("https://bouncer.test/api/session", { method: "POST", body: JSON.stringify(body) }));

describe("session", () => {
  it("refuses a missing or forged ticket", async () => {
    for (const t of [undefined, "nope", "a.b"]) {
      const r = await ask({ t, kind: "pass" });
      expect(r.status).toBe(400);
      expect((await r.json()).code).toBe("ticket");
    }
  });

  it("refuses a pass ticket on a server with no door", async () => {
    const r = await ask({ t: issueTicket("pass", GUILD, USER), kind: "pass" });
    expect(r.status).toBe(409);
    expect((await r.json()).code).toBe("no-gate");
  });

  it("describes the door, the role and the signed facts for a pass", async () => {
    state.gate = OPEN;
    const r = await ask({ t: issueTicket("pass", GUILD, USER), kind: "pass" });
    const d = await r.json();
    expect(r.status).toBe(200);
    expect(d).toMatchObject({ kind: "pass", user: USER, guild: { id: GUILD, name: "Q-Day Lounge" }, role: { name: "quantum-safe" } });
    expect(d.gate).toMatchObject({ roleId: "1576292388723232849", minQor: 1 });
    expect(d.nonce).toMatch(/^0x[0-9a-f]{64}$/);
  });

  it("gives an admin the roles Bouncer may hand out, even before a door exists", async () => {
    const r = await ask({ t: issueTicket("setup", GUILD, USER), kind: "setup" });
    const d = await r.json();
    expect(r.status).toBe(200);
    expect(d.gate).toBeNull();
    expect(d.roles).toEqual([{ id: "1576292388723232849", name: "quantum-safe", color: 0xd7ff3a }]);
  });

  it("will not open the setup page with a pass ticket", async () => {
    const r = await ask({ t: issueTicket("pass", GUILD, USER), kind: "setup" });
    expect(r.status).toBe(400);
  });
});
