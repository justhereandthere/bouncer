// The patrol: for every server and every member who ever held a pass, ask the registry whether the
// pass still stands (same ML-DSA-87 key, still proven, enough QOR) and make Discord agree.
// Runs daily through Vercel Cron, every 10 minutes through GitHub Actions, and on demand with the cron secret.
import { gateOf, guildAt, guildCount, memberCount, membersPage, standing } from "../server/reads.js";
import { DiscordError, addRole, removeRole } from "../server/discord.js";
import { cronSecret } from "../server/env.js";
import { json } from "../server/http.js";
import { timingSafeEqual } from "node:crypto";
import { REFUSALS } from "../src/lib/chain.js";

export const config = { maxDuration: 60 };

export async function GET(req: Request): Promise<Response> {
  const auth = Buffer.from(req.headers.get("authorization") ?? "");
  const want = Buffer.from(`Bearer ${cronSecret()}`);
  if (auth.length !== want.length || !timingSafeEqual(auth, want)) return json({ error: "unauthorised" }, 401);

  const started = Date.now();
  const changes: { guild: string; user: string; action: "granted" | "removed"; reason: string }[] = [];
  const failures: { guild: string; user: string; status?: number }[] = [];
  let checked = 0;
  const servers = Number(await guildCount());
  for (let i = 0; i < servers; i++) {
    const g = await guildAt(BigInt(i));
    const gate = await gateOf(g);
    const total = await memberCount(g);
    for (let off = 0n; off < total; off += 50n) {
      const users = await membersPage(g, off, 50n);
      const results = await Promise.all(users.map(async (u) => [u, (await standing(g, u))[0]] as const));
      for (const [u, why] of results) {
        checked++;
        // Everyone listed here held a pass once. Standing (0) keeps the role; anything else, including a pass
        // that moved to another Discord account (NoPass), loses it: one wallet opens the door for one member.
        try {
          if (why === 0) await addRole(g.toString(), u.toString(), gate.roleId.toString());
          else {
            await removeRole(g.toString(), u.toString(), gate.roleId.toString());
            changes.push({ guild: g.toString(), user: u.toString(), action: "removed", reason: REFUSALS[why].code });
          }
        } catch (e) {
          // One member's error (gone, role above Bouncer, Discord busy) must not stop the patrol for everyone else.
          if (!(e instanceof DiscordError && (e.status === 404 || e.status === 403))) {
            failures.push({ guild: g.toString(), user: u.toString(), status: e instanceof DiscordError ? e.status : undefined });
          }
        }
      }
    }
  }
  return json({ ok: true, servers, checked, changes, failures, ms: Date.now() - started });
}
