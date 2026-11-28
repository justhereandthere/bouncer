// Dev helper: print a /verify or /setup link exactly as the bot would, for local testing.
//   npx tsx --env-file=.env.local scripts/ticket.ts <pass|setup> <guildId> <userId>
import { issueTicket } from "../server/token.js";
const [kind, guild, user] = process.argv.slice(2) as ["pass" | "setup", string, string];
console.log(`${process.env.PUBLIC_URL}/${kind}#${issueTicket(kind, guild, user)}`);
