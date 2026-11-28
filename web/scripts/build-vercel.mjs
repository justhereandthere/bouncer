// Builds web/.vercel/output (Vercel Build Output API v3) so every function ships as one
// self-contained ESM bundle. Vercel's own TypeScript step compiles to CommonJS, which cannot
// require() the ESM-only crypto the QoreChain kits depend on; a bundle has no such seam.
//   node scripts/build-vercel.mjs   then   vercel deploy --prebuilt --prod
import { build } from "esbuild";
import { execSync } from "node:child_process";
import { cpSync, mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const out = ".vercel/output";
rmSync(out, { recursive: true, force: true });
execSync("pnpm exec tsc --noEmit && pnpm exec vite build", { stdio: "inherit" });
mkdirSync(`${out}/static`, { recursive: true });
cpSync("dist", `${out}/static`, { recursive: true });

// Each api/<name>.ts exports GET/POST Web handlers; wrap them for the Node launcher.
const adapter = (name) => `
import * as mod from "./api/${name}.ts";
export default async function handler(req, res) {
  const chunks = [];
  for await (const c of req) chunks.push(c);
  const host = req.headers["x-forwarded-host"] ?? req.headers.host ?? "localhost";
  const request = new Request(\`https://\${host}\${req.url}\`, {
    method: req.method,
    headers: Object.fromEntries(Object.entries(req.headers).filter(([, v]) => typeof v === "string")),
    body: req.method === "GET" || req.method === "HEAD" || !chunks.length ? undefined : Buffer.concat(chunks),
  });
  const fn = mod[req.method];
  if (!fn) { res.statusCode = 405; return res.end(); }
  const response = await fn(request);
  res.statusCode = response.status;
  response.headers.forEach((v, k) => res.setHeader(k, v));
  if (!response.body) return res.end();
  const reader = response.body.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    res.write(Buffer.from(value));
  }
  res.end();
}`;

for (const file of readdirSync("api").filter((f) => f.endsWith(".ts"))) {
  const name = file.replace(/\.ts$/, "");
  const dir = `${out}/functions/api/${name}.func`;
  mkdirSync(dir, { recursive: true });
  await build({
    stdin: { contents: adapter(name), resolveDir: process.cwd(), sourcefile: `entry-${name}.ts`, loader: "ts" },
    bundle: true,
    platform: "node",
    format: "esm",
    target: "node22",
    outfile: join(dir, "index.mjs"),
    banner: { js: "import { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url);" },
    minify: true,
    logLevel: "warning",
  });
  writeFileSync(
    join(dir, ".vc-config.json"),
    JSON.stringify({ runtime: "nodejs22.x", handler: "index.mjs", launcherType: "Nodejs", shouldAddHelpers: false, supportsResponseStreaming: true, maxDuration: 60 }),
  );
  console.log(`function /api/${name}`);
}

writeFileSync(
  `${out}/config.json`,
  JSON.stringify(
    {
      version: 3,
      routes: [
        {
          src: "/(.*)",
          headers: { "X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer", "X-Frame-Options": "DENY" },
          continue: true,
        },
        { src: "/(cover|og)\\.png", headers: { "Access-Control-Allow-Origin": "*" }, continue: true },
        { src: "/lcd-testnet/(.*)", dest: "https://api-testnet.qore.host/$1" },
        { handle: "filesystem" },
        { src: "/api/(.*)", status: 404, dest: "/404" },
        { src: "/(.*)", dest: "/index.html" },
      ],
      crons: [{ path: "/api/recheck", schedule: "0 6 * * *" }],
    },
    null,
    2,
  ),
);
console.log("built .vercel/output");
