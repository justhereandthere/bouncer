// Registers Bouncer's slash commands with Discord (global). Run once, or after changing them:
//   node --env-file=.env.local scripts/register-commands.mjs
const app = process.env.DISCORD_APP_ID;
const token = process.env.DISCORD_BOT_TOKEN;
if (!app || !token) throw new Error("Set DISCORD_APP_ID and DISCORD_BOT_TOKEN");

const MANAGE_GUILD = String(1 << 5);
const commands = [
  { name: "verify", description: "Get your door pass: sign once with your QoreChain post-quantum key", contexts: [0], integration_types: [0] },
  { name: "status", description: "Check your pass on chain right now, and sync your role", contexts: [0], integration_types: [0] },
  { name: "door", description: "Show this server's door: the role, the rule and how many passes stand", contexts: [0], integration_types: [0] },
  {
    name: "setup",
    description: "Set up or change the door (admins): pick the role and sign it with your ML-DSA-87 key",
    default_member_permissions: MANAGE_GUILD,
    contexts: [0],
    integration_types: [0],
  },
];

const res = await fetch(`https://discord.com/api/v10/applications/${app}/commands`, {
  method: "PUT",
  headers: { Authorization: `Bot ${token}`, "Content-Type": "application/json" },
  body: JSON.stringify(commands),
});
const body = await res.json();
if (!res.ok) {
  console.error(res.status, JSON.stringify(body, null, 2));
  process.exit(1);
}
console.log(`registered: ${body.map((c) => "/" + c.name).join(" ")}`);
