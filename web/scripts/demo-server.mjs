// One-off: dress the public demo server (Q-Day Lounge) with a door role, a gated room and a
// welcome post. Run with the bot token:  node --env-file=.env.local scripts/demo-server.mjs <guildId>
const token = process.env.DISCORD_BOT_TOKEN;
const guild = process.argv[2];
const api = async (method, path, body) => {
  const r = await fetch(`https://discord.com/api/v10${path}`, {
    method,
    headers: { Authorization: `Bot ${token}`, "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });
  const t = await r.text();
  if (!r.ok) throw new Error(`${method} ${path} ${r.status} ${t}`);
  return t ? JSON.parse(t) : null;
};

const roles = await api("GET", `/guilds/${guild}/roles`);
let role = roles.find((r) => r.name === "quantum-safe");
role ??= await api("POST", `/guilds/${guild}/roles`, { name: "quantum-safe", color: 0xd7ff3a, hoist: true, mentionable: false, permissions: "0" });
console.log("role", role.id);

const channels = await api("GET", `/guilds/${guild}/channels`);
const VIEW = String(1 << 10), SEND = String(1 << 11);
let start = channels.find((c) => c.name === "start-here");
start ??= await api("POST", `/guilds/${guild}/channels`, {
  name: "start-here",
  type: 0,
  position: 0,
  topic: "Run /verify to get your door pass. Bouncer checks your ML-DSA-87 signature on QoreChain.",
});
let lounge = channels.find((c) => c.name === "quantum-lounge");
lounge ??= await api("POST", `/guilds/${guild}/channels`, {
  name: "quantum-lounge",
  type: 0,
  position: 1,
  topic: "Only members with a standing post-quantum pass can see this room.",
  permission_overwrites: [
    { id: guild, type: 0, deny: VIEW, allow: "0" },
    { id: role.id, type: 0, allow: VIEW, deny: "0" },
  ],
});
console.log("channels", start.id, lounge.id);

await api("POST", `/channels/${start.id}/messages`, {
  embeds: [
    {
      color: 0xd7ff3a,
      title: "Welcome to the Q-Day Lounge",
      description: [
        "This is the demo server for **Bouncer**, a door that only a post-quantum key can open.",
        "",
        "**1.** Switch QoreX to the testnet (click the version number seven times, then *Switch to testnet*).",
        "**2.** Type **/verify** here. Bouncer answers privately with your link.",
        "**3.** Sign one message in QoreX. The registry checks your ML-DSA-87 signature on chain with `pqcVerify`.",
        "",
        "Then <#" + lounge.id + "> opens for you, with the <@&" + role.id + "> role.",
        "",
        "Other commands: **/status** re-checks your pass on chain, **/door** shows this server's rule.",
      ].join("\n"),
    },
  ],
  allowed_mentions: { parse: [] },
});
await api("POST", `/channels/${lounge.id}/messages`, {
  content: "You made it in. Your pass is on chain and anyone can check it: the door list shows every pass and whether it still stands.",
});
const invite = await api("POST", `/channels/${start.id}/invites`, { max_age: 0, max_uses: 0, unique: false });
console.log("invite", `https://discord.gg/${invite.code}`);
