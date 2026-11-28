// What a pass or setup page needs to render: the server, the door, and (for setup) the roles
// the bot may hand out. The ticket travels in the URL fragment and is posted here, so it never
// shows up in server logs or Referer headers.
import { gateOf } from "../server/reads.js";
import { assignableRoles, getGuild, getRoles, guildIcon } from "../server/discord.js";
import { Refusal, guarded, json } from "../server/http.js";
import { TicketError, readTicket } from "../server/token.js";

export const config = { maxDuration: 15 };

export async function POST(req: Request): Promise<Response> {
  return guarded(async () => {
    const { t, kind } = (await req.json().catch(() => ({}))) as { t?: string; kind?: "pass" | "setup" };
    let ticket;
    try {
      ticket = readTicket(t, kind === "setup" ? "setup" : "pass");
    } catch (e) {
      if (e instanceof TicketError) throw new Refusal(e.message, 400, "ticket");
      throw e;
    }
    const [guild, gate] = await Promise.all([getGuild(ticket.g), gateOf(BigInt(ticket.g))]);
    const open = gate.admin !== "0x0000000000000000000000000000000000000000";
    const base = {
      kind: ticket.k,
      guild: { id: guild.id, name: guild.name, icon: guildIcon(guild) },
      user: ticket.u,
      nonce: ticket.n,
      expiry: ticket.e,
      gate: open ? { admin: gate.admin, roleId: gate.roleId.toString(), minQor: gate.minQor, passes: gate.passes } : null,
    };

    if (ticket.k === "pass") {
      if (!open) throw new Refusal("This server has no door yet. An admin has to run /setup first.", 409, "no-gate");
      const role = (await getRoles(ticket.g)).find((r) => r.id === gate.roleId.toString());
      return json({ ...base, role: role ? { id: role.id, name: role.name, color: role.color } : null });
    }

    const { roles } = await assignableRoles(ticket.g);
    return json({
      ...base,
      roles: roles.map((r) => ({ id: r.id, name: r.name, color: r.color })),
    });
  });
}
