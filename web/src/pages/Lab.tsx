import { useEffect, useState } from "react";
import { bytesToHex, decodeFunctionData, hexToBytes, keccak256, toHex, type Hex } from "viem";
import { CHAIN_ID, REFUSALS, REGISTRY, explorerEvmTx } from "../lib/chain.js";
import { short } from "../lib/format.js";
import { registryAbi } from "../lib/registryAbi.js";
import { census, checkPass, client, findPassTx, passMessage, verifyPassSignature, type PassRequest } from "../lib/read.js";
import { Shell } from "../ui/Shell.js";

type Sample = { r: PassRequest; sig: Hex; tx: Hex; block: bigint };
type Result = { code: number; block: bigint; note?: string };

type Experiment = {
  id: string;
  title: string;
  what: string;
  expect: number;
  build: (s: Sample) => Promise<{ r: PassRequest; sig: Hex; call: "verifyPassSignature" | "checkPass"; diff: string; note?: string }>;
};

const flipBit = (sig: Hex, byte: number, bit: number) => {
  const b = hexToBytes(sig);
  b[byte] ^= 1 << bit;
  return bytesToHex(b);
};

const EXPERIMENTS: Experiment[] = [
  {
    id: "original",
    title: "The pass, exactly as it was signed",
    what: "The control. A real ML-DSA-87 signature from the chain, checked against the key its account registered.",
    expect: 0,
    build: async (s) => ({ r: s.r, sig: s.sig, call: "verifyPassSignature", diff: "nothing changed" }),
  },
  {
    id: "bit",
    title: "Flip a single bit",
    what: "One bit out of 37,016 in the 4,627-byte signature.",
    expect: 6,
    build: async (s) => {
      const byte = 1 + Math.floor(Math.random() * 4600);
      const bit = Math.floor(Math.random() * 8);
      return { r: s.r, sig: flipBit(s.sig, byte, bit), call: "verifyPassSignature", diff: `byte ${byte}, bit ${bit} flipped` };
    },
  },
  {
    id: "user",
    title: "Claim it for another Discord user",
    what: "Keep the signature, change whose pass it is. The user ID is inside the signed text.",
    expect: 6,
    build: async (s) => {
      const user = s.r.user + 1n + BigInt(Math.floor(Math.random() * 1e6));
      return { r: { ...s.r, user }, sig: s.sig, call: "verifyPassSignature", diff: `user ${s.r.user} → ${user}` };
    },
  },
  {
    id: "server",
    title: "Take it to another server",
    what: "Same pass, different door.",
    expect: 6,
    build: async (s) => {
      const guild = s.r.guild + 7n;
      return { r: { ...s.r, guild }, sig: s.sig, call: "verifyPassSignature", diff: `server ${s.r.guild} → ${guild}` };
    },
  },
  {
    id: "thief",
    title: "Q-Day: sign it with the thief's own ML-DSA-87 key",
    what: "The thief has your secp256k1 key but not your ML-DSA-87 key, and QoreChain will not let them register a new one over yours. So they sign the exact same text with their own. Your browser generates that key right now.",
    expect: 6,
    build: async (s) => {
      const { mldsa87 } = await import("@qorechain/pqc");
      const seed = crypto.getRandomValues(new Uint8Array(32));
      const thief = mldsa87.keygen(seed);
      const text = await passMessage(s.r);
      const signed = new TextEncoder().encode(`qorechain-msg-v1|${CHAIN_ID}|${text}`);
      const sig = bytesToHex(mldsa87.sign(thief.secretKey, signed));
      return {
        r: s.r,
        sig,
        call: "verifyPassSignature",
        diff: `signed by a fresh key ${short(keccak256(toHex(thief.publicKey)), 8, 6)}`,
        note: "A valid ML-DSA-87 signature, just not by the key on chain.",
      };
    },
  },
  {
    id: "nokey",
    title: "Use an account with no post-quantum key",
    what: "An ordinary address that never registered ML-DSA-87.",
    expect: 4,
    build: async (s) => {
      const account = bytesToHex(crypto.getRandomValues(new Uint8Array(20)));
      return { r: { ...s.r, account }, sig: s.sig, call: "verifyPassSignature", diff: `account → ${short(account, 8, 6)}` };
    },
  },
  {
    id: "replay",
    title: "Replay the pass",
    what: "Submit the untouched pass again, as issuePass would see it.",
    expect: -1,
    build: async (s) => ({ r: s.r, sig: s.sig, call: "checkPass", diff: "the same pass, a second time" }),
  },
];

export default function Lab() {
  const [sample, setSample] = useState<Sample | null | undefined>(undefined);
  const [results, setResults] = useState<Record<string, Result & { diff: string; note?: string; nonceUsed?: boolean }>>({});
  const [running, setRunning] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      const { passes } = await census();
      for (const p of passes.slice(0, 6)) {
        const found = await findPassTx(p.guild, p.user, p.pass.issuedAt);
        if (!found) continue;
        const tx = await client.getTransaction({ hash: found.tx });
        const d = decodeFunctionData({ abi: registryAbi, data: tx.input });
        if (d.functionName !== "issuePass") continue;
        const [r, sig] = d.args as unknown as [PassRequest, Hex];
        setSample({ r, sig, tx: found.tx, block: found.block });
        return;
      }
      setSample(null);
    })().catch(() => setSample(null));
  }, []);

  async function run(e: Experiment) {
    if (!sample) return;
    setRunning(e.id);
    try {
      const built = await e.build(sample);
      const block = await client.getBlockNumber();
      const code = built.call === "checkPass" ? await checkPass(built.r, built.sig) : await verifyPassSignature(built.r, built.sig);
      let nonceUsed: boolean | undefined;
      if (e.id === "replay") {
        nonceUsed = (await client.readContract({ address: REGISTRY, abi: registryAbi, functionName: "nonceUsed", args: [sample.r.nonce] })) as boolean;
      }
      setResults((m) => ({ ...m, [e.id]: { code, block, diff: built.diff, note: built.note, nonceUsed } }));
    } finally {
      setRunning(null);
    }
  }

  async function runAll() {
    for (const e of EXPERIMENTS) await run(e);
  }

  return (
    <Shell here="lab">
      <section className="wrap" style={{ paddingTop: 56 }}>
        <span className="kicker">Forgery lab</span>
        <h1 className="display flow-title">Bring your best forgery.</h1>
        <p className="lede">
          Below is a real door pass, taken from the chain. Each experiment changes one thing and asks the live registry, with a free{" "}
          <code>eth_call</code>, whether it would still open the door. Nothing is simulated in this page: the answers come from{" "}
          <code>pqcVerify</code> on QoreChain.
        </p>

        {sample === undefined && <p className="muted">Finding a real pass on chain…</p>}
        {sample === null && (
          <div className="notice">The lab needs one real pass on chain. Run /verify in the demo server and come back.</div>
        )}

        {sample && (
          <>
            <div className="specimen panel">
              <div>
                <span className="kicker">Specimen</span>
                <dl className="door-facts" style={{ marginTop: 14 }}>
                  <div><dt>Discord user</dt><dd className="mono">{sample.r.user.toString()}</dd></div>
                  <div><dt>Server</dt><dd className="mono">{sample.r.guild.toString()}</dd></div>
                  <div><dt>Account</dt><dd className="mono">{short(sample.r.account, 10, 8)}</dd></div>
                  <div><dt>Signature</dt><dd className="mono">{(sample.sig.length - 2) / 2} bytes ML-DSA-87</dd></div>
                </dl>
                <p className="small muted" style={{ margin: "12px 0 0" }}>
                  From <a className="mono" href={explorerEvmTx(sample.tx)} target="_blank" rel="noreferrer">{short(sample.tx, 10, 8)}</a> at block{" "}
                  {sample.block.toString()}, decoded from the issuePass calldata.
                </p>
              </div>
              <button className="btn primary" onClick={runAll} disabled={!!running}>
                {running ? "Asking the chain…" : "Run every experiment"}
              </button>
            </div>

            <div className="experiments">
              {EXPERIMENTS.map((e) => {
                const res = results[e.id];
                const accepted = res?.code === 0;
                return (
                  <article key={e.id} className="exp panel" data-state={res ? (accepted ? "open" : "shut") : "idle"}>
                    <div className="exp-body">
                      <h3>{e.title}</h3>
                      <p className="muted small">{e.what}</p>
                      {res && <p className="mono small exp-diff">{res.diff}</p>}
                    </div>
                    <div className="exp-answer">
                      {res ? (
                        <>
                          <span className={`verdict ${accepted ? "ok" : "bad"}`}>{accepted ? "Door opens" : "Door stays shut"}</span>
                          <span className="mono small">
                            {REFUSALS[res.code].code} ({res.code})
                          </span>
                          {e.id === "replay" && (
                            <span className="small muted">
                              {res.nonceUsed ? "Its nonce is burned on chain (nonceUsed = true)." : ""}
                              {res.code === 1 ? " It is also past its expiry." : ""}
                            </span>
                          )}
                          {res.note && <span className="small muted">{res.note}</span>}
                          <span className="small muted">block {res.block.toString()}</span>
                        </>
                      ) : (
                        <button className="btn sm" onClick={() => run(e)} disabled={!!running}>
                          {running === e.id ? "Asking…" : "Try it"}
                        </button>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          </>
        )}
      </section>
    </Shell>
  );
}
