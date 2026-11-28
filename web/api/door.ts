// Public facts about a server's door, for the door-list page: the server's name and icon and the
// role's name and colour. Everything else on that page is read straight from the chain.
import { gateOf } from "../server/chain.js";
import { getGuild, getRoles, guildIcon } from "../server/discord.js";
import { Refusal, guarded, isSnowflake, json } from "../server/http.js";

export const config = { maxDuration: 15 };

export async function GET(req: Request): Promise<Response> {
  return guarded(async () => {
    const g = new URL(req.url).searchParams.get("g");
    if (!isSnowflake(g)) throw new Refusal("Not a server id.");
    const gate = await gateOf(BigInt(g));
    if (gate.admin === "0x0000000000000000000000000000000000000000") throw new Refusal("No door for this server.", 404);
    const [guild, roles] = await Promise.all([getGuild(g).catch(() => null), getRoles(g).catch(() => [])]);
    const role = roles.find((r) => r.id === gate.roleId.toString());
    return json(
      {
        guild: guild ? { id: guild.id, name: guild.name, icon: guildIcon(guild) } : { id: g, name: null, icon: null },
        role: role ? { id: role.id, name: role.name, color: role.color } : null,
      },
      200,
      { "cache-control": "public, s-maxage=60, stale-while-revalidate=600" },
    );
  });
}
