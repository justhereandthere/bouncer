import { useCallback, useEffect, useMemo, useState } from "react";
import type { Hex } from "viem";
import { REFUSALS, explorerEvmTx } from "../lib/chain.js";
import { qor, roleColor, short } from "../lib/format.js";
import { QOREX_DOWNLOAD_URLS, WalletProblem, connect, sendQor, signText, type MessageSignature } from "../lib/qorex.js";
import { balance, keyStatus, passMessage, toEvm, type PassRequest } from "../lib/read.js";
import { runSteps, type StepState } from "../lib/steps.js";
import { Shell } from "../ui/Shell.js";
import { Steps } from "../ui/Steps.js";
import { Ticket } from "../ui/Ticket.js";
import type { QorexNativeProvider } from "@qorechain/qorex-types";

type Session = {
  kind: "pass";
  guild: { id: string; name: string; icon: string | null };
  user: string;
  nonce: Hex;
  expiry: number;
  gate: { admin: string; roleId: string; minQor: number; passes: number };
  role: { id: string; name: string; color: number } | null;
};

type Account = {
  address: string;
  evm: Hex;
  native: QorexNativeProvider;
  key: { registered: boolean; proven: boolean; pubkey: Hex } | null;
  balance: bigint | null;
};

const STEPS = [
  { id: "offchain", label: "Both halves of your signature", sub: "secp256k1 and ML-DSA-87, checked off chain against your registered key" },
  { id: "dryrun", label: "pqcVerify, on chain", sub: "a free dry run of every check the registry will make" },
  { id: "window", label: "The relayer's window", sub: "scoped to the registry alone" },
  { id: "write", label: "Writing your pass", sub: "issuePass on BouncerRegistry" },
  { id: "role", label: "Handing you the role", sub: "Discord" },
];

export default function Pass() {
  const token = useMemo(() => location.hash.slice(1), []);
  const [session, setSession] = useState<Session | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [acct, setAcct] = useState<Account | null>(null);
  const [walletErr, setWalletErr] = useState<WalletProblem | null>(null);
  const [busy, setBusy] = useState<"connect" | "register" | "sign" | null>(null);
  const [text, setText] = useState<string | null>(null);
  const [progress, setProgress] = useState<Record<string, StepState>>({});
  const [result, setResult] = useState<{ tx: Hex; block: string; role: { granted: boolean; problem?: string }; seed: string } | null>(null);
  const [failure, setFailure] = useState<{ error: string; code?: string } | null>(null);

  useEffect(() => {
    if (!token) {
      setLoadError("This page opens from the link Bouncer sends you in Discord. Run /verify in your server.");
      return;
    }
    history.replaceState(null, "", "/pass"); // keep the ticket out of history and screenshots
    fetch("/api/session", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ t: token, kind: "pass" }) })
      .then(async (r) => {
        const d = await r.json();
        if (!r.ok) throw new Error(d.error ?? "This link does not work.");
        setSession(d as Session);
      })
      .catch((e: Error) => setLoadError(e.message));
  }, [token]);

  const request: PassRequest | null = useMemo(
    () =>
      session && acct
        ? { guild: BigInt(session.guild.id), user: BigInt(session.user), account: acct.evm, nonce: session.nonce, expiry: BigInt(session.expiry) }
        : null,
    [session, acct],
  );

  useEffect(() => {
    if (!request) return;
    setText(null);
    passMessage(request).then(setText).catch(() => setText(null));
  }, [request]);

  const refresh = useCallback(async (address: string, native: QorexNativeProvider) => {
    const evm = toEvm(address);
    const [k, b] = await Promise.all([keyStatus(evm).catch(() => null), balance(evm).catch(() => null)]);
    setAcct({ address, evm, native, key: k && { registered: k.registered, proven: k.proven, pubkey: k.pubkey }, balance: b });
  }, []);

  async function onConnect() {
    setWalletErr(null);
    setBusy("connect");
    try {
      const { address, native } = await connect();
      await refresh(address, native);
    } catch (e) {
      setWalletErr(e instanceof WalletProblem ? e : new WalletProblem(String(e), "other"));
    } finally {
      setBusy(null);
    }
  }

  async function onRegisterKey() {
    if (!acct) return;
    setWalletErr(null);
    setBusy("register");
    try {
      await sendQor(acct.address, acct.address, 1n, "Bouncer: register my post-quantum key");
      for (let i = 0; i < 10; i++) {
        await new Promise((r) => setTimeout(r, 1500));
        const k = await keyStatus(acct.evm).catch(() => null);
        if (k?.registered) break;
      }
      await refresh(acct.address, acct.native);
    } catch (e) {
      setWalletErr(e instanceof WalletProblem ? e : new WalletProblem(String(e), "other"));
    } finally {
      setBusy(null);
    }
  }

  async function onSign() {
    if (!acct || !text || !session) return;
    setWalletErr(null);
    setFailure(null);
    setBusy("sign");
    let signature: MessageSignature;
    try {
      signature = await signText(acct.native, acct.address, text);
    } catch (e) {
      setWalletErr(e instanceof WalletProblem ? e : new WalletProblem(String(e), "other"));
      setBusy(null);
      return;
    }
    setProgress({});
    const end = await runSteps("/api/pass", { t: token, signer: acct.address, signature }, setProgress);
    setBusy(null);
    if (end.step === "done") {
      setResult({ tx: end.tx as Hex, block: String(end.block), role: end.role as { granted: boolean; problem?: string }, seed: signature.pq!.signature });
    } else {
      setFailure({ error: String(end.error ?? "Refused."), code: end.code as string | undefined });
    }
  }

  const minWei = BigInt(session?.gate.minQor ?? 0) * 10n ** 18n;
  const keyOk = !!acct?.key?.registered && !!acct.key.proven;
  const balOk = acct?.balance != null && acct.balance >= minWei;
  const ready = !!acct && keyOk && balOk && !!text;
  const roleStyle = session?.role ? { ["--role" as string]: roleColor(session.role.color) } : undefined;

  return (
    <Shell>
      <section className="wrap flow">
        {loadError && (
          <div className="flow-main">
            <span className="kicker">Door pass</span>
            <h1 className="display flow-title">This link won't open the door.</h1>
            <div className="notice bad">{loadError}</div>
          </div>
        )}

        {!loadError && !session && <div className="flow-main"><p className="muted">Reading your ticket…</p></div>}

        {session && (
          <>
            <div className="flow-main">
              <div className="guild">
                {session.guild.icon ? <img src={session.guild.icon} alt="" /> : <span className="guild-fallback">{session.guild.name.slice(0, 1)}</span>}
                <div>
                  <span className="kicker">Door pass</span>
                  <div className="guild-name">{session.guild.name}</div>
                </div>
              </div>
              <h1 className="display flow-title">
                {result ? "You're in." : <>Show the door<br />your key.</>}
              </h1>
              <p className="lede" style={{ margin: 0 }}>
                {session.role ? (
                  <>
                    This server gives <span className="chip" style={roleStyle}><i />@{session.role.name}</span> to members whose QoreChain account holds a proven ML-DSA-87 key
                    {session.gate.minQor ? <> and at least <b>{session.gate.minQor} QOR</b></> : null}.
                  </>
                ) : (
                  "This server hands out a role to members whose QoreChain account holds a proven ML-DSA-87 key."
                )}
              </p>

              {!result && (
                <ol className="flow-steps">
                  {/* 1 connect */}
                  <li data-done={!!acct}>
                    <div className="fs-head">
                      <span className="fs-n">1</span>
                      <h3>Connect QoreX</h3>
                      {acct && <span className="chip ok mono">{short(acct.address, 8, 6)}</span>}
                    </div>
                    {!acct && (
                      <div className="fs-body">
                        <p className="muted">QoreX must be on the testnet (diana). Connecting shares your address, nothing else.</p>
                        <button className="btn primary" onClick={onConnect} disabled={busy === "connect"}>
                          {busy === "connect" ? "Waiting for QoreX…" : "Connect QoreX"}
                        </button>
                      </div>
                    )}
                  </li>

                  {/* 2 checks */}
                  <li data-done={ready} data-active={!!acct}>
                    <div className="fs-head">
                      <span className="fs-n">2</span>
                      <h3>Your account, read from the chain</h3>
                    </div>
                    {acct && (
                      <div className="fs-body">
                        <ul className="checks">
                          <li data-ok={keyOk}>
                            <b>ML-DSA-87 key</b>
                            <span>
                              {acct.key == null
                                ? "could not read"
                                : !acct.key.registered
                                  ? "none registered yet"
                                  : !acct.key.proven
                                    ? "registered without proof of possession"
                                    : `registered and proven · ${(acct.key.pubkey.length - 2) / 2} bytes`}
                            </span>
                          </li>
                          <li data-ok={balOk}>
                            <b>Balance</b>
                            <span>
                              {acct.balance == null ? "could not read" : `${qor(acct.balance)} QOR`}
                              {session.gate.minQor ? ` · needs ${session.gate.minQor}` : " · no minimum"}
                            </span>
                          </li>
                        </ul>
                        {acct.key && !acct.key.registered && (
                          <div className="notice" style={{ marginTop: 14 }}>
                            <p style={{ margin: "0 0 12px" }}>
                              QoreX registers your account's ML-DSA-87 key with its first transaction. Send yourself 0.000001 test QOR
                              and it is done; QoreX shows the fee before you approve.
                            </p>
                            <button className="btn" onClick={onRegisterKey} disabled={busy === "register"}>
                              {busy === "register" ? "Waiting for the chain…" : "Register my key"}
                            </button>
                          </div>
                        )}
                        {acct.key?.registered && !balOk && (
                          <div className="notice" style={{ marginTop: 14 }}>
                            Top up from the <a href="https://build.qorechain.io/start" target="_blank" rel="noreferrer">testnet faucet</a>, then{" "}
                            <button className="linkish" onClick={() => refresh(acct.address, acct.native)}>check again</button>.
                          </div>
                        )}
                      </div>
                    )}
                  </li>

                  {/* 3 sign */}
                  <li data-active={ready}>
                    <div className="fs-head">
                      <span className="fs-n">3</span>
                      <h3>Sign your pass</h3>
                    </div>
                    {ready && (
                      <div className="fs-body">
                        <p className="muted">This is the exact text, read from the registry. QoreX will show you the same words.</p>
                        <pre className="letter">{text}</pre>
                        <div className="row" style={{ marginTop: 16 }}>
                          <button className="btn primary" onClick={onSign} disabled={busy === "sign"}>
                            {busy === "sign" ? "Checking…" : "Sign with QoreX"}
                          </button>
                          <span className="small muted">No transfer, no gas. The pass number works once.</span>
                        </div>
                        {(busy === "sign" || Object.keys(progress).length > 0) && (
                          <div style={{ marginTop: 20 }}>
                            <Steps steps={STEPS} state={progress} />
                          </div>
                        )}
                      </div>
                    )}
                  </li>
                </ol>
              )}

              {walletErr && (
                <div className="notice bad" role="alert">
                  {walletErr.message}
                  {walletErr.kind === "missing" && (
                    <>
                      {" "}
                      <a href={QOREX_DOWNLOAD_URLS.chrome} target="_blank" rel="noreferrer">Get QoreX</a>.
                    </>
                  )}
                </div>
              )}
              {failure && (
                <div className="notice bad" role="alert">
                  <strong>The door stayed shut.</strong> {failure.error}
                  {failure.code && REFUSALS.find((r) => r.code === failure.code) && (
                    <span className="mono small" style={{ display: "block", marginTop: 6, color: "var(--muted)" }}>
                      registry refusal: {failure.code}
                    </span>
                  )}
                </div>
              )}

              {result && (
                <div className="done">
                  {result.role.granted ? (
                    <div className="notice ok">
                      <strong>@{session.role?.name ?? "the role"} is yours.</strong> Your pass is on chain, checked by pqcVerify, and the patrol keeps
                      it honest: if your key changes{session.gate.minQor ? " or your balance drops" : ""}, the role goes.
                    </div>
                  ) : (
                    <div className="notice bad">{result.role.problem}</div>
                  )}
                  <div className="row" style={{ marginTop: 18 }}>
                    <a className="btn primary" href={`https://discord.com/channels/${session.guild.id}`}>Back to {session.guild.name}</a>
                    <a className="btn" href={explorerEvmTx(result.tx)} target="_blank" rel="noreferrer">See the transaction</a>
                    <a className="btn ghost" href={`/door/${session.guild.id}`}>Door list</a>
                  </div>
                  <p className="small muted mono" style={{ marginTop: 14 }}>
                    issuePass {short(result.tx, 12, 10)} · block {result.block}
                  </p>
                </div>
              )}
            </div>

            <aside className="flow-side">
              <Ticket
                land={!!result}
                t={{
                  server: session.guild.name,
                  role: session.role,
                  user: short(session.user, 6, 4),
                  account: acct?.evm ?? "not connected",
                  keyHash: acct?.key?.pubkey && acct.key.registered ? acct.key.pubkey : undefined,
                  issued: result ? "just now" : undefined,
                  seed: result?.seed ? b64ToHex(result.seed) : session.nonce,
                }}
              />
              <p className="small muted" style={{ marginTop: 14 }}>
                {result ? "Printed from the chain. The stamp is drawn from your ML-DSA-87 signature." : "Your pass, waiting for its stamp."}
              </p>
            </aside>
          </>
        )}
      </section>
    </Shell>
  );
}

function b64ToHex(b64: string) {
  const bin = atob(b64);
  let out = "0x";
  for (let i = 0; i < Math.min(bin.length, 64); i++) out += bin.charCodeAt(i).toString(16).padStart(2, "0");
  return out;
}
