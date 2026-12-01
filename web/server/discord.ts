// The thin slice of the Discord API Bouncer needs: verify interaction requests, read a server,
// its roles and members, and add or remove one role.
import nacl from "tweetnacl";
import { discordBotToken, discordPublicKey } from "./env.js";

const API = "https://discord.com/api/v10";

/** Discord signs every interaction with Ed25519 over timestamp + raw body; a stale timestamp is a replay. */
export function verifyInteraction(rawBody: string, signature: string | null, timestamp: string | null): boolean {
  if (!signature || !timestamp || !/^[0-9a-f]{128}$/i.test(signature) || !/^\d{1,12}$/.test(timestamp)) return false;
  if (Math.abs(Date.now() / 1000 - Number(timestamp)) > 300) return false;
  try {
    return nacl.sign.detached.verify(
      Buffer.from(timestamp + rawBody),
      Buffer.from(signature, "hex"),
      Buffer.from(discordPublicKey(), "hex"),
    );
  } catch {
    return false;
  }
}

export class DiscordError extends Error {
  constructor(
    public status: number,
    public code: number | undefined,
    message: string,
  ) {
    super(message);
  }
}

async function call<T>(method: string, path: string, body?: unknown, attempt = 0): Promise<T> {
  const res = await fetch(`${API}${path}`, {
    method,
    headers: {
      Authorization: `Bot ${discordBotToken()}`,
      "Content-Type": "application/json",
      "User-Agent": "DiscordBot (https://github.com/justhereandthere/bouncer, 1.0)",
      "X-Audit-Log-Reason": "Bouncer: post-quantum door pass",
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (res.status === 429 && attempt < 3) {
    const wait = Number((await res.json().catch(() => ({})) as { retry_after?: number }).retry_after ?? 1);
    await new Promise((r) => setTimeout(r, Math.min(wait, 5) * 1000 + 50));
    return call<T>(method, path, body, attempt + 1);
  }
  if (res.status === 204) return undefined as T;
  const text = await res.text();
  const json = text ? JSON.parse(text) : undefined;
  if (!res.ok) throw new DiscordError(res.status, json?.code, json?.message ?? `Discord answered ${res.status}`);
  return json as T;
}

export type Guild = { id: string; name: string; icon: string | null; owner_id: string };
export type Role = { id: string; name: string; color: number; position: number; managed: boolean; permissions: string };
export type Member = { roles: string[]; user?: { id: string; username: string; global_name: string | null; avatar: string | null } };

export const getGuild = (g: string) => call<Guild>("GET", `/guilds/${g}`);
export const getRoles = (g: string) => call<Role[]>("GET", `/guilds/${g}/roles`);
export const getMember = (g: string, u: string) => call<Member>("GET", `/guilds/${g}/members/${u}`);
export const getMe = () => call<{ id: string; username: string }>("GET", `/users/@me`);
export const addRole = (g: string, u: string, r: string) => call<void>("PUT", `/guilds/${g}/members/${u}/roles/${r}`);
export const removeRole = (g: string, u: string, r: string) => call<void>("DELETE", `/guilds/${g}/members/${u}/roles/${r}`);

export const guildIcon = (g: Guild) =>
  g.icon ? `https://cdn.discordapp.com/icons/${g.id}/${g.icon}.${g.icon.startsWith("a_") ? "gif" : "png"}?size=128` : null;

/**
 * Roles the bot may hand out: not @everyone, not managed by an integration, and below the bot's own
 * highest role (Discord's hierarchy rule), and never a role that carries moderator powers: a door gated
 * on an ML-DSA-87 key is for membership, not for handing out Administrator or Ban Members. Highest first.
 */
export async function assignableRoles(g: string): Promise<{ roles: Role[] }> {
  const [roles, me] = await Promise.all([getRoles(g), getMe()]);
  const mine = await getMember(g, me.id);
  // Discord's order: higher position wins; on a tie the role with the lower id sits higher.
  const above = (a: Role, b: Role) => a.position > b.position || (a.position === b.position && BigInt(a.id) < BigInt(b.id));
  const top = roles.filter((r) => mine.roles.includes(r.id)).reduce<Role | null>((t, r) => (!t || above(r, t) ? r : t), null);
  const usable = roles
    .filter((r) => r.id !== g && !r.managed && top !== null && above(top, r) && (BigInt(r.permissions) & PRIVILEGED) === 0n)
    .sort((a, b) => (above(a, b) ? -1 : 1));
  return { roles: usable };
}

export const MANAGE_GUILD = 1n << 5n;
export const MANAGE_ROLES = 1n << 28n;
export const ADMINISTRATOR = 1n << 3n;
/** Kick, Ban, Administrator, Manage Channels, Manage Server, Manage Messages, Manage Roles, Manage Webhooks, Moderate Members. */
export const PRIVILEGED = (1n << 1n) | (1n << 2n) | (1n << 3n) | (1n << 4n) | (1n << 5n) | (1n << 13n) | (1n << 28n) | (1n << 29n) | (1n << 40n);
