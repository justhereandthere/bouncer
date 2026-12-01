// The Discord interactions endpoint. Discord POSTs every slash command here (HTTP interactions:
// no gateway connection, nothing to keep alive), signed with Ed25519.
import { REFUSALS } from "../src/lib/chain.js";
import { lowerFirst } from "../src/lib/format.js";
import { gateOf, standing } from "../server/reads.js";
import { ADMINISTRATOR, DiscordError, MANAGE_GUILD, MANAGE_ROLES, addRole, removeRole, verifyInteraction } from "../server/discord.js";
import { publicUrl } from "../server/env.js";
import { json } from "../server/http.js";
import { issueTicket } from "../server/token.js";

export const config = { maxDuration: 15 };

const EPHEMERAL = 1 << 6;
const INK = 0x14130f;
const STAMP = 0xd7ff3a;
const REFUSED = 0xff4a1c;

type Interaction = {
  type: number;
  guild_id?: string;
  member?: { user: { id: string }; permissions: string; roles: string[] };
  user?: { id: string };
  data?: { name: string };
};

const reply = (data: Record<string, unknown>) => json({ type: 4, data: { allowed_mentions: { parse: [] }, ...data } });
const privately = (data: Record<string, unknown>) => reply({ flags: EPHEMERAL, ...data });
const linkButton = (label: string, url: string) => ({ type: 1, components: [{ type: 2, style: 5, label, url }] });
const rule = (minQor: number) =>
  minQor > 0 ? `a proven ML-DSA-87 key and at least **${minQor} QOR**` : "a proven ML-DSA-87 key";

export async function POST(req: Request): Promise<Response> {
  const raw = await req.text();
  if (!verifyInteraction(raw, req.headers.get("x-signature-ed25519"), req.headers.get("x-signature-timestamp"))) {
    return new Response("invalid request signature", { status: 401 });
  }
  const i = JSON.parse(raw) as Interaction;
  if (i.type === 1) return json({ type: 1 }); // PING
  if (i.type !== 2 || !i.data) return json({ type: 1 });

  if (!i.guild_id || !i.member) {
    return privately({ content: "Bouncer works inside a server. Run the command in the server whose door you want to pass." });
  }
  const guild = i.guild_id;
  const user = i.member.user.id;

  try {
    switch (i.data.name) {
      case "verify":
        return await verify(guild, user);
      case "setup":
        return await setup(guild, user, BigInt(i.member.permissions));
      case "status":
        return await status(guild, user, i.member.roles ?? []);
      case "door":
        return await door(guild);
      default:
        return privately({ content: "Unknown command." });
    }
  } catch (err) {
    console.error(err);
    return privately({ content: "Bouncer could not reach the chain just now. Try again in a moment." });
  }
}

async function verify(guild: string, user: string) {
  const gate = await gateOf(BigInt(guild));
  if (gate.admin === "0x0000000000000000000000000000000000000000") {
    return privately({
      embeds: [{ color: INK, title: "No door here yet", description: "A server admin has to run **/setup** before members can get a pass." }],
    });
  }
  const url = `${publicUrl()}/pass#${issueTicket("pass", guild, user)}`;
  return privately({
    embeds: [
      {
        color: STAMP,
        title: "Your door pass",
        description: [
          `This server hands out <@&${gate.roleId}> to members whose QoreChain account holds ${rule(gate.minQor)}.`,
          "",
          "Open the link, connect **QoreX** and sign one message. The registry checks your ML-DSA-87 signature on chain with `pqcVerify`, then the role is yours.",
          "",
          "The link is yours alone and expires in 30 minutes. Signing costs nothing.",
        ].join("\n"),
      },
    ],
    components: [linkButton("Open my pass", url)],
  });
}

async function setup(guild: string, user: string, permissions: bigint) {
  // Setting up a door hands out a role, so it takes what Discord itself asks for that: Manage Server and Manage Roles.
  const admin = (permissions & ADMINISTRATOR) !== 0n;
  if (!admin && ((permissions & MANAGE_GUILD) === 0n || (permissions & MANAGE_ROLES) === 0n)) {
    return privately({ content: "Only members who can **Manage Server** and **Manage Roles** can set up the door." });
  }
  const url = `${publicUrl()}/setup#${issueTicket("setup", guild, user)}`;
  return privately({
    embeds: [
      {
        color: INK,
        title: "Set up the door",
        description: [
          "Pick the role Bouncer hands out and the rule a member's account must meet.",
          "",
          "You sign the door with your **QoreX** account's ML-DSA-87 key. From then on only that key can change it, not a moderator, not us, not a stolen classical key.",
          "",
          "Opening the door also puts 0.5 test QOR in its fund, a hybrid-signed transfer that pays the gas for your members' passes.",
        ].join("\n"),
      },
    ],
    components: [linkButton("Set up the door", url)],
  });
}

async function status(guild: string, user: string, held: string[] = []) {
  const g = BigInt(guild);
  const [gate, [why, pass]] = await Promise.all([gateOf(g), standing(g, BigInt(user))]);
  if (why === 3) return privately({ content: "This server has no door yet. An admin can run **/setup**." });
  const role = gate.roleId.toString();

  let synced = "";
  try {
    if (why === 0) {
      await addRole(guild, user, role);
      synced = `You hold <@&${role}>.`;
    } else if (why !== 10 || held.includes(role)) {
      // No standing pass, including one that moved to another Discord account: the role goes.
      await removeRole(guild, user, role);
      synced = `<@&${role}> was removed until you verify again.`;
    }
  } catch (err) {
    synced = err instanceof DiscordError && err.status === 403
      ? "Bouncer cannot change that role: its own role must sit above it in Server Settings → Roles."
      : "";
  }

  if (why === 10) {
    return privately({
      embeds: [{ color: INK, title: "No pass yet", description: "Run **/verify** to get one." }],
    });
  }
  const r = REFUSALS[why];
  const fields = [
    { name: "Account", value: `\`${pass.account}\``, inline: false },
    { name: "Issued", value: `<t:${pass.issuedAt}:R>`, inline: true },
    { name: "Key", value: `\`${pass.keyHash.slice(0, 18)}…\``, inline: true },
  ];
  return privately({
    embeds: [
      why === 0
        ? { color: STAMP, title: "Your pass stands", description: `Checked on chain just now: your account still holds the key that signed it${gate.minQor ? ` and at least ${gate.minQor} QOR` : ""}.\n${synced}`, fields }
        : { color: REFUSED, title: `Pass lapsed: ${lowerFirst(r.title)}`, description: `${r.detail}\n${synced}`, fields },
    ],
  });
}

async function door(guild: string) {
  const gate = await gateOf(BigInt(guild));
  if (gate.admin === "0x0000000000000000000000000000000000000000") {
    return reply({ content: "This server has no door yet. An admin can run **/setup**." });
  }
  return reply({
    embeds: [
      {
        color: INK,
        title: "The door",
        description: `<@&${gate.roleId}> goes to members whose QoreChain account holds ${rule(gate.minQor)}. Run **/verify** to get yours.`,
        fields: [
          { name: "Passes issued", value: String(gate.passes), inline: true },
          { name: "Door key", value: `\`${gate.admin.slice(0, 10)}…${gate.admin.slice(-6)}\``, inline: true },
        ],
      },
    ],
    components: [linkButton("See the door list", `${publicUrl()}/door/${guild}`)],
  });
}
