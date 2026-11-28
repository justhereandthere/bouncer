// Server-side configuration. Every value comes from the environment (Vercel project settings,
// or web/.env.local when running `vercel dev` / the local server). Nothing secret is in the repo.

function need(name: string): string {
  const v = process.env[name]?.trim();
  if (!v) throw new Error(`Missing environment variable ${name}`);
  return v;
}

export const secret = () => need("BOUNCER_SECRET");
export const relayerMnemonic = () => need("RELAYER_MNEMONIC");
export const discordAppId = () => need("DISCORD_APP_ID");
export const discordPublicKey = () => need("DISCORD_PUBLIC_KEY");
export const discordBotToken = () => need("DISCORD_BOT_TOKEN");
export const cronSecret = () => need("CRON_SECRET");
/** Where the pages live, e.g. https://bouncer-qore.vercel.app (no trailing slash). */
export const publicUrl = () => need("PUBLIC_URL").replace(/\/$/, "");
/** Optional: invite link to the public demo server, shown on the landing page. */
export const demoInvite = () => process.env.DEMO_INVITE?.trim() || "";
