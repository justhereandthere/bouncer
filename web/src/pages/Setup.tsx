import { useEffect, useMemo, useState } from "react";
import type { Hex } from "viem";
import { DOOR_FUND_UQOR, RELAYER_QOR, explorerEvmTx, explorerTx } from "../lib/chain.js";
import { qor, roleColor, short } from "../lib/format.js";
import { WalletProblem, connect, sendQor, signText, type MessageSignature } from "../lib/qorex.js";
import { balance, keyStatus, toEvm } from "../lib/read.js";
import { runSteps, type StepState } from "../lib/steps.js";
import { Shell } from "../ui/Shell.js";
import { Steps } from "../ui/Steps.js";
import type { QorexNativeProvider } from "@qorechain/qorex-types";

type Role = { id: string; name: string; color: number };
type Session = {
  kind: "setup";
  guild: { id: string; name: string; icon: string | null };
  user: string;
  nonce: Hex;
  expiry: number;
  gate: { admin: string; roleId: string; minQor: number; passes: number } | null;
  roles: Role[];
};

const STEPS = [
  { id: "offchain", label: "Your door signature", sub: "secp256k1 and ML-DSA-87, against your registered key" },
  { id: "fund", label: "The door fund", sub: "a committed transfer with a verified ML-DSA-87 layer" },
  { id: "dryrun", label: "pqcVerify, on chain", sub: "every check configureGate will make" },
  { id: "window", label: "The relayer's window", sub: "scoped to the registry alone" },
  { id: "write", label: "Opening the door", sub: "configureGate on BouncerRegistry" },
];

export default function Setup() {
  const token = useMemo(() => location.hash.slice(1), []);
  const [session, setSession] = useState<Session | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [acct, setAcct] = useState<{ address: string; evm: Hex; native: QorexNativeProvider; keyOk: boolean; bal: bigint | null } | null>(null);
  const [roleId, setRoleId] = useState<string>("");
  const [minQor, setMinQor] = useState(0);
  const [preview, setPreview] = useState<{ text: string; memo: string } | null>(null);
  const [sig, setSig] = useState<MessageSignature | null>(null);
  const [fund, setFund] = useState<{ hash: string; shield: string } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [progress, setProgress] = useState<Record<string, StepState>>({});
  const [done, setDone] = useState<{ tx: Hex; block: string } | null>(null);

  useEffect(() => {
    if (!token) {
      setLoadError("This page opens from the link Bouncer sends when an admin runs /setup.");
      return;
    }
    history.replaceState(null, "", "/setup");
    fetch("/api/session", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ t: token, kind: "setup" }) })
      .then(async (r) => {
        const d = await r.json();
        if (!r.ok) throw new Error(d.error ?? "This link does not work.");
        const s = d as Session;
        setSession(s);
        if (s.gate) {
          setRoleId(s.gate.roleId);
          setMinQor(s.gate.minQor);
        }
      })
      .catch((e: Error) => setLoadError(e.message));
  }, [token]);

  // Any change to the rule invalidates what was signed.
  useEffect(() => {
    setPreview(null);
    setSig(null);
    setFund(null);
  }, [roleId, minQor, acct?.address]);

  useEffect(() => {
    if (!acct || !roleId) return;
    let live = true;
    fetch("/api/setup", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ t: token, signer: acct.address, roleId, minQor, preview: true }),
    })
      .then(async (r) => {
        const d = await r.json();
        if (!r.ok) throw new Error(d.error);
        if (live) setPreview(d);
      })
      .catch((e: Error) => live && setErr(e.message));
    return () => {
      live = false;
    };
  }, [acct, roleId, minQor, token]);

  const wrap = async (what: string, fn: () => Promise<void>) => {
    setErr(null);
    setBusy(what);
    try {
      await fn();
    } catch (e) {
      setErr(e instanceof WalletProblem ? e.message : (e as Error).message);
    } finally {
      setBusy(null);
    }
  };

  const onConnect = () =>
    wrap("connect", async () => {
      const { address, native } = await connect();
      const evm = toEvm(address);
      const [k, b] = await Promise.all([keyStatus(evm).catch(() => null), balance(evm).catch(() => null)]);
      setAcct({ address, evm, native, keyOk: !!k?.registered && !!k.proven, bal: b });
    });

  const onSign = () => wrap("sign", async () => setSig(await signText(acct!.native, acct!.address, preview!.text)));

  const onFund = () =>
    wrap("fund", async () => {
      const res = await sendQor(acct!.address, RELAYER_QOR, DOOR_FUND_UQOR, preview!.memo);
      setFund({ hash: res.txHash, shield: res.shield });
    });

  const onOpen = () =>
    wrap("open", async () => {
      setProgress({});
      const end = await runSteps("/api/setup", { t: token, signer: acct!.address, signature: sig, roleId, minQor, fundTx: fund!.hash }, setProgress);
      if (end.step === "done") setDone({ tx: end.tx as Hex, block: String(end.block) });
      else throw new Error(String(end.error ?? "Refused."));
    });

  const role = session?.roles.find((r) => r.id === roleId);
  const owned = session?.gate && acct && session.gate.admin.toLowerCase() !== acct.evm.toLowerCase();

  return (
    <Shell>
      <section className="wrap flow">
        <div className="flow-main">
          {loadError && (
            <>
              <span className="kicker">Door setup</span>
              <h1 className="display flow-title">This link won't open the door.</h1>
              <div className="notice bad">{loadError}</div>
            </>
          )}
          {!loadError && !session && <p className="muted">Reading your ticket…</p>}
          {session && (
            <>
              <div className="guild">
                {session.guild.icon ? <img src={session.guild.icon} alt="" /> : <span className="guild-fallback">{session.guild.name.slice(0, 1)}</span>}
                <div>
                  <span className="kicker">{session.gate ? "Change the door" : "Set up the door"}</span>
                  <div className="guild-name">{session.guild.name}</div>
                </div>
              </div>
              <h1 className="display flow-title">{done ? "The door is open." : session.gate ? "Change the rule." : "Hang the door."}</h1>

              {done ? (
                <div className="done">
                  <div className="notice ok">
                    <strong>@{role?.name} now goes only to proven ML-DSA-87 keys{minQor ? ` holding ${minQor} QOR` : ""}.</strong> Members run{" "}
                    <code>/verify</code>. Only your key can change this door.
                  </div>
                  <div className="row" style={{ marginTop: 18 }}>
                    <a className="btn primary" href={`https://discord.com/channels/${session.guild.id}`}>Back to {session.guild.name}</a>
                    <a className="btn" href={explorerEvmTx(done.tx)} target="_blank" rel="noreferrer">See the transaction</a>
                    <a className="btn ghost" href={`/door/${session.guild.id}`}>Door list</a>
                  </div>
                </div>
              ) : (
                <ol className="flow-steps">
                  <li data-done={!!acct}>
                    <div className="fs-head">
                      <span className="fs-n">1</span>
                      <h3>Connect the door key</h3>
                      {acct && <span className="chip ok mono">{short(acct.address, 8, 6)}</span>}
                    </div>
                    {!acct ? (
                      <div className="fs-body">
                        <p className="muted">The QoreX account you connect becomes the door's key: its ML-DSA-87 key alone can change the rule later.</p>
                        <button className="btn primary" onClick={onConnect} disabled={busy === "connect"}>
                          {busy === "connect" ? "Waiting for QoreX…" : "Connect QoreX"}
                        </button>
                      </div>
                    ) : !acct.keyOk ? (
                      <div className="fs-body">
                        <div className="notice bad">This account has no proven ML-DSA-87 key yet. Send any transaction from QoreX once (it registers the key), then reload.</div>
                      </div>
                    ) : owned ? (
                      <div className="fs-body">
                        <div className="notice bad">This door is held by {short(session.gate!.admin, 8, 6)}. Only that account's key can change it.</div>
                      </div>
                    ) : null}
                  </li>

                  <li data-active={!!acct && acct.keyOk && !owned} data-done={!!sig}>
                    <div className="fs-head">
                      <span className="fs-n">2</span>
                      <h3>The rule</h3>
                    </div>
                    {acct && acct.keyOk && !owned && (
                      <div className="fs-body">
                        {session.roles.length === 0 ? (
                          <div className="notice bad">
                            Bouncer cannot hand out any role yet. In Server Settings → Roles, create the role you want and drag Bouncer's own role above
                            it, then reload this page.
                          </div>
                        ) : (
                          <>
                            <div className="roles" role="radiogroup" aria-label="Role to hand out">
                              {session.roles.map((r) => (
                                <button
                                  key={r.id}
                                  role="radio"
                                  aria-checked={roleId === r.id}
                                  className="role-opt"
                                  style={{ ["--role" as string]: roleColor(r.color) }}
                                  onClick={() => setRoleId(r.id)}
                                >
                                  <i />@{r.name}
                                </button>
                              ))}
                            </div>
                            <div className="field" style={{ marginTop: 18, maxWidth: 260 }}>
                              <label htmlFor="min">Minimum QOR in the member's account</label>
                              <input id="min" className="input" type="number" min={0} step={1} value={minQor} onChange={(e) => setMinQor(Math.max(0, Math.floor(Number(e.target.value) || 0)))} />
                            </div>
                          </>
                        )}
                      </div>
                    )}
                  </li>

                  <li data-active={!!preview} data-done={!!sig}>
                    <div className="fs-head">
                      <span className="fs-n">3</span>
                      <h3>Sign the door</h3>
                      {sig && <span className="chip ok">signed</span>}
                    </div>
                    {preview && !sig && (
                      <div className="fs-body">
                        <pre className="letter">{preview.text}</pre>
                        <button className="btn primary" style={{ marginTop: 16 }} onClick={onSign} disabled={busy === "sign"}>
                          {busy === "sign" ? "Waiting for QoreX…" : "Sign with QoreX"}
                        </button>
                      </div>
                    )}
                  </li>

                  <li data-active={!!sig} data-done={!!fund}>
                    <div className="fs-head">
                      <span className="fs-n">4</span>
                      <h3>Fund the door</h3>
                      {fund && <span className="chip ok">{fund.shield === "shielded" ? "hybrid-signed" : fund.shield}</span>}
                    </div>
                    {sig && !fund && (
                      <div className="fs-body">
                        <p className="muted">
                          Send {qor(DOOR_FUND_UQOR * 10n ** 12n)} test QOR to the relayer. It pays the gas for your members' passes. QoreX signs it with secp256k1 and
                          ML-DSA-87; Bouncer checks both layers on chain before the door opens.
                        </p>
                        <p className="small muted mono" style={{ wordBreak: "break-all" }}>
                          to {RELAYER_QOR}
                          <br />
                          memo “{preview!.memo}”
                        </p>
                        {acct?.bal != null && acct.bal < DOOR_FUND_UQOR * 10n ** 12n && (
                          <div className="notice bad" style={{ marginBottom: 12 }}>This account holds {qor(acct.bal)} QOR. Top it up from the faucet first.</div>
                        )}
                        <button className="btn primary" onClick={onFund} disabled={busy === "fund"}>
                          {busy === "fund" ? "Waiting for QoreX…" : "Send 0.5 QOR with QoreX"}
                        </button>
                      </div>
                    )}
                    {fund && (
                      <p className="small mono" style={{ margin: "8px 0 0 40px" }}>
                        <a href={explorerTx(fund.hash)} target="_blank" rel="noreferrer">{short(fund.hash, 10, 8)}</a>
                      </p>
                    )}
                  </li>

                  <li data-active={!!fund}>
                    <div className="fs-head">
                      <span className="fs-n">5</span>
                      <h3>Open the door</h3>
                    </div>
                    {fund && (
                      <div className="fs-body">
                        <button className="btn primary" onClick={onOpen} disabled={busy === "open"}>
                          {busy === "open" ? "Opening…" : "Open the door"}
                        </button>
                        {Object.keys(progress).length > 0 && (
                          <div style={{ marginTop: 20 }}>
                            <Steps steps={STEPS} state={progress} />
                          </div>
                        )}
                      </div>
                    )}
                  </li>
                </ol>
              )}
              {err && (
                <div className="notice bad" role="alert">
                  {err}
                </div>
              )}
            </>
          )}
        </div>
        <aside className="flow-side">
          <div className="panel card">
            <h3>What changes hands</h3>
            <ul className="facts">
              <li><b>Your key holds the door.</b> The registry stores your account; any later change must be signed by its ML-DSA-87 key.</li>
              <li><b>Bouncer holds nothing.</b> The relayer can submit your signed setup; it cannot write one.</li>
              <li><b>The role must sit below Bouncer.</b> Discord lets a bot hand out only roles beneath its own.</li>
              <li><b>Every pass is public.</b> The registry lists each member's Discord ID and account, so anyone can audit the door.</li>
            </ul>
          </div>
        </aside>
      </section>
    </Shell>
  );
}
