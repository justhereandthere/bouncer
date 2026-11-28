// Public, non-secret settings the landing page needs: the bot's invite link and the demo server.
import { MANAGE_ROLES } from "../server/discord.js";
import { demoInvite, discordAppId } from "../server/env.js";
import { json } from "../server/http.js";

export function GET(): Response {
  const invite = `https://discord.com/oauth2/authorize?client_id=${discordAppId()}&scope=bot+applications.commands&permissions=${MANAGE_ROLES}`;
  return json({ invite, demo: demoInvite() }, 200, { "cache-control": "public, s-maxage=300" });
}
