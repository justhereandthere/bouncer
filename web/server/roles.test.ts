import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { assignableRoles } from "./discord.js";

const GUILD = "1576292141355897148";
const BOT = "1576289587188211844";

type R = { id: string; name: string; position: number; managed?: boolean; permissions?: string };
const role = (id: string, name: string, position: number, managed = false, permissions = "0") => ({ id, name, color: 0, position, managed, permissions });

/** Discord REST stand-in: GET roles, GET /users/@me, GET the bot's member. */
function discord(roles: R[], botRoles: string[]) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => {
      const u = String(url);
      const body = u.endsWith(`/guilds/${GUILD}/roles`)
        ? roles.map((r) => role(r.id, r.name, r.position, r.managed, r.permissions))
        : u.endsWith("/users/@me")
          ? { id: BOT, username: "Bouncer" }
          : u.endsWith(`/members/${BOT}`)
            ? { roles: botRoles }
            : null;
      return new Response(JSON.stringify(body), { status: body ? 200 : 404 });
    }),
  );
}

beforeAll(() => {
  process.env.DISCORD_BOT_TOKEN = "test";
});
afterEach(() => vi.unstubAllGlobals());

describe("roles Bouncer may hand out", () => {
  it("lists roles below the bot's own, highest first, and never @everyone or managed roles", async () => {
    discord(
      [
        { id: GUILD, name: "@everyone", position: 0 },
        { id: "10", name: "Bouncer", position: 3, managed: true },
        { id: "11", name: "admins", position: 4 },
        { id: "12", name: "quantum-safe", position: 2 },
        { id: "13", name: "members", position: 1 },
        { id: "14", name: "Other bot", position: 1, managed: true },
      ],
      ["10"],
    );
    const { roles } = await assignableRoles(GUILD);
    expect(roles.map((r) => r.name)).toEqual(["quantum-safe", "members"]);
  });

  it("breaks position ties like Discord does: the lower id sits higher", async () => {
    // Bouncer and a new role share position 1 (this happened on the demo server).
    discord(
      [
        { id: GUILD, name: "@everyone", position: 0 },
        { id: "1576292297039945952", name: "Bouncer", position: 1, managed: true },
        { id: "1576292388723232849", name: "quantum-safe", position: 1 },
      ],
      ["1576292297039945952"],
    );
    const { roles } = await assignableRoles(GUILD);
    expect(roles.map((r) => r.name)).toEqual(["quantum-safe"]);
  });

  it("offers nothing when the role sits above the bot", async () => {
    discord(
      [
        { id: GUILD, name: "@everyone", position: 0 },
        { id: "10", name: "Bouncer", position: 1, managed: true },
        { id: "12", name: "quantum-safe", position: 2 },
      ],
      ["10"],
    );
    expect((await assignableRoles(GUILD)).roles).toEqual([]);
  });

  it("offers nothing when the bot holds no role at all", async () => {
    discord([{ id: GUILD, name: "@everyone", position: 0 }, { id: "12", name: "quantum-safe", position: 1 }], []);
    expect((await assignableRoles(GUILD)).roles).toEqual([]);
  });

  it.each([
    ["Administrator", 1n << 3n],
    ["Ban Members", 1n << 2n],
    ["Kick Members", 1n << 1n],
    ["Manage Roles", 1n << 28n],
    ["Manage Server", 1n << 5n],
    ["Manage Channels", 1n << 4n],
    ["Manage Messages", 1n << 13n],
    ["Manage Webhooks", 1n << 29n],
    ["Moderate Members", 1n << 40n],
  ])("never offers a role that carries %s, even below the bot", async (_n, bit) => {
    discord(
      [
        { id: GUILD, name: "@everyone", position: 0 },
        { id: "10", name: "Bouncer", position: 5, managed: true },
        { id: "20", name: "mods", position: 3, permissions: String(bit | (1n << 10n)) },
        { id: "21", name: "quantum-safe", position: 2, permissions: String(1n << 10n) },
      ],
      ["10"],
    );
    const { roles } = await assignableRoles(GUILD);
    expect(roles.map((r) => r.name)).toEqual(["quantum-safe"]);
  });
});
