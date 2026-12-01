import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const S = vi.hoisted(() => ({
  gate: { admin: "0x0000000000000000000000000000000000000000", roleId: 0n, minQor: 0, passes: 0, updatedAt: 0 } as Record<string, unknown>,
  members: [] as bigint[],
  standing: new Map<bigint, number>(),
}));
const D = vi.hoisted(() => ({ add: vi.fn(async () => {}), remove: vi.fn(async () => {}) }));

vi.mock("../server/reads.js", () => ({
  gateOf: vi.fn(async () => S.gate),
  guildCount: vi.fn(async () => (S.gate.admin === "0x0000000000000000000000000000000000000000" ? 0n : 1n)),
  guildAt: vi.fn(async () => 1576292141355897148n),
  memberCount: vi.fn(async () => BigInt(S.members.length)),
  membersPage: vi.fn(async (_g: bigint, off: bigint, lim: bigint) => S.members.slice(Number(off), Number(off + lim))),
  standing: vi.fn(async (_g: bigint, u: bigint) => [S.standing.get(u) ?? 10, {}]),
}));
vi.mock("../server/discord.js", async (orig) => ({
  ...(await orig<typeof import("../server/discord.js")>()),
  getGuild: vi.fn(async (id: string) => ({ id, name: "Q-Day Lounge", icon: "abc", owner_id: "1" })),
  getRoles: vi.fn(async () => [{ id: "1576292388723232849", name: "quantum-safe", color: 0xd7ff3a, position: 1, managed: false, permissions: "0" }]),
  addRole: D.add,
  removeRole: D.remove,
}));

import { GET as config } from "./config.js";
import { GET as door } from "./door.js";
import { GET as recheck } from "./recheck.js";

const OPEN = { admin: "0x68e5bc90e79fdb8a084b20161047939e1104950d", roleId: 1576292388723232849n, minQor: 1, passes: 2, updatedAt: 1 };

beforeAll(() => {
  process.env.DISCORD_APP_ID = "1576289587188211844";
  process.env.DEMO_INVITE = "https://discord.gg/GW8wShTgJv";
  process.env.CRON_SECRET = "patrol-secret";
});
beforeEach(() => {
  S.gate = { admin: "0x0000000000000000000000000000000000000000", roleId: 0n, minQor: 0, passes: 0, updatedAt: 0 };
  S.members = [];
  S.standing = new Map();
  D.add.mockClear();
  D.remove.mockClear();
});

describe("GET /api/config", () => {
  it("invites the bot with Manage Roles only, and names the demo server", async () => {
    const d = await config().json();
    expect(d.invite).toBe("https://discord.com/oauth2/authorize?client_id=1576289587188211844&scope=bot+applications.commands&permissions=268435456");
    expect(d.demo).toBe("https://discord.gg/GW8wShTgJv");
  });
});

describe("GET /api/door", () => {
  it("refuses anything that is not a server id", async () => {
    expect((await door(new Request("https://b.test/api/door?g=abc"))).status).toBe(400);
  });

  it("answers 404 for a server with no door", async () => {
    expect((await door(new Request("https://b.test/api/door?g=1576292141355897148"))).status).toBe(404);
  });

  it("gives the public name, icon and role colour, cacheable", async () => {
    S.gate = OPEN;
    const r = await door(new Request("https://b.test/api/door?g=1576292141355897148"));
    expect(r.headers.get("cache-control")).toContain("s-maxage=60");
    expect(await r.json()).toEqual({
      guild: { id: "1576292141355897148", name: "Q-Day Lounge", icon: "https://cdn.discordapp.com/icons/1576292141355897148/abc.png?size=128" },
      role: { id: "1576292388723232849", name: "quantum-safe", color: 0xd7ff3a },
    });
  });
});

describe("GET /api/recheck (the patrol)", () => {
  const run = (auth?: string) => recheck(new Request("https://b.test/api/recheck", { headers: auth ? { authorization: auth } : {} }));

  it("refuses callers without the cron secret", async () => {
    expect((await run()).status).toBe(401);
    expect((await run("Bearer wrong")).status).toBe(401);
  });

  it("does nothing when there are no doors", async () => {
    const d = await (await run("Bearer patrol-secret")).json();
    expect(d).toMatchObject({ ok: true, servers: 0, checked: 0, changes: [] });
  });

  it("grants standing passes and removes lapsed ones, including passes that moved to another account", async () => {
    S.gate = OPEN;
    S.members = [1n, 2n, 3n];
    S.standing = new Map([
      [1n, 0], // stands
      [2n, 7], // not enough QOR
      [3n, 10], // the pass moved to another user
    ]);
    const d = await (await run("Bearer patrol-secret")).json();
    expect(d.checked).toBe(3);
    expect(D.add).toHaveBeenCalledWith("1576292141355897148", "1", "1576292388723232849");
    expect(D.remove).toHaveBeenCalledTimes(2);
    expect(D.remove).toHaveBeenCalledWith("1576292141355897148", "2", "1576292388723232849");
    expect(D.remove).toHaveBeenCalledWith("1576292141355897148", "3", "1576292388723232849");
    expect(d.changes).toEqual([
      { guild: "1576292141355897148", user: "2", action: "removed", reason: "LowBalance" },
      { guild: "1576292141355897148", user: "3", action: "removed", reason: "NoPass" },
    ]);
  });
  it("keeps patrolling past a member Discord errors on, and reports them", async () => {
    const { DiscordError } = await import("../server/discord.js");
    S.gate = OPEN;
    S.members = [1n, 2n];
    S.standing = new Map([
      [1n, 7],
      [2n, 7],
    ]);
    D.remove.mockImplementationOnce(async () => {
      throw new DiscordError(500, undefined, "Discord is down");
    });
    const d = await (await run("Bearer patrol-secret")).json();
    expect(d.checked).toBe(2);
    expect(D.remove).toHaveBeenCalledTimes(2);
    expect(d.failures).toEqual([{ guild: "1576292141355897148", user: "1", status: 500 }]);
  });

  it("refuses a cron secret of the wrong length or value", async () => {
    expect((await run("Bearer patrol-secreT")).status).toBe(401);
    expect((await run("Bearer patrol")).status).toBe(401);
  });


  it("keeps going when a member has left the server", async () => {
    const { DiscordError } = await import("../server/discord.js");
    S.gate = OPEN;
    S.members = [1n, 2n];
    S.standing = new Map([
      [1n, 0],
      [2n, 0],
    ]);
    D.add.mockImplementationOnce(async () => {
      throw new DiscordError(404, 10007, "Unknown Member");
    });
    const d = await (await run("Bearer patrol-secret")).json();
    expect(d.ok).toBe(true);
    expect(D.add).toHaveBeenCalledTimes(2);
  });
});
