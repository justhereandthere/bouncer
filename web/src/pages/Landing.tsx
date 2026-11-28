import { useEffect, useState } from "react";
import { DEMO_VIDEO, PQC_STATUS, PQC_VERIFY, REGISTRY, explorerAddress } from "../lib/chain.js";
import { ago, short } from "../lib/format.js";
import { census, type DoorRow, type PassRow } from "../lib/read.js";
import { Shell, REPO } from "../ui/Shell.js";
import { Ticket } from "../ui/Ticket.js";
import { Stamp } from "../ui/Stamp.js";
import { useConfig } from "../ui/useConfig.js";

const SAMPLE_TEXT = `Bouncer door pass

Discord user 801234567890123456 holds this account and asks to enter server 1311850195364745246.

Account: 0x68e5bc90e79fdb8a084b20161047939e1104950d
Pass: 0x9f2c…e41a
Valid until: 1764460800
Registry: ${REGISTRY.toLowerCase()}`;

export function Landing({ notFound = false }: { notFound?: boolean }) {
  const cfg = useConfig();
  const [data, setData] = useState<{ doors: DoorRow[]; passes: PassRow[] } | null>(null);
  const [names, setNames] = useState<Record<string, { name: string | null; role?: { name: string; color: number } | null }>>({});

  useEffect(() => {
    census().then(setData).catch(() => setData({ doors: [], passes: [] }));
  }, []);
  const latest = data?.passes.find((p) => p.why === 0) ?? data?.passes[0];
  useEffect(() => {
    if (!latest) return;
    const g = latest.guild.toString();
    fetch(`/api/door?g=${g}`)
      .then((r) => r.json())
      .then((d) => setNames((n) => ({ ...n, [g]: { name: d.guild?.name ?? null, role: d.role } })))
      .catch(() => {});
  }, [latest?.guild]);

  const standingCount = data?.passes.filter((p) => p.why === 0).length ?? 0;
  const info = latest ? names[latest.guild.toString()] : undefined;

  return (
    <Shell>
      {notFound && (
        <div className="wrap" style={{ paddingTop: 28 }}>
          <div className="notice">That page is not on the list. Here is the front door instead.</div>
        </div>
      )}

      {/* ------------------------------------------------------------ hero */}
      <section className="wrap hero">
        <div className="hero-copy">
          <span className="kicker">Discord roles · QoreChain testnet</span>
          <h1 className="display">
            Roles that
            <br />
            survive <span className="ink">Q-Day.</span>
          </h1>
          <p className="lede">
            Bouncer gives a Discord role only to members who sign with a post-quantum ML-DSA-87 key. The decision is made on
            QoreChain by a contract anyone can call. Not by our server, not by a moderator, and not by someone holding your
            stolen classical key.
          </p>
          <div className="row" style={{ marginTop: 30 }}>
            <a className="btn primary" href={cfg?.invite ?? "#"} aria-disabled={!cfg?.invite}>
              <DiscordGlyph />
              Add Bouncer to Discord
            </a>
            {cfg?.demo ? (
              <a className="btn" href={cfg.demo}>
                Try it in the demo server
              </a>
            ) : (
              <a className="btn" href="/lab">
                Open the forgery lab
              </a>
            )}
            <a className="btn ghost" href={DEMO_VIDEO} target="_blank" rel="noreferrer">
              <PlayGlyph />
              Watch the 2-minute demo
            </a>
          </div>
        </div>
        <div className="hero-ticket">
          {latest ? (
            <>
              <Ticket
                t={{
                  server: info?.name ?? `Server ${short(latest.guild.toString(), 6, 4)}`,
                  role: info?.role ?? null,
                  user: short(latest.user.toString(), 6, 4),
                  account: latest.pass.account,
                  keyHash: latest.pass.keyHash,
                  issued: ago(latest.pass.issuedAt),
                  seed: latest.pass.keyHash,
                }}
              />
              <p className="small muted" style={{ marginTop: 14 }}>
                The latest pass in the registry, read from the chain as this page loaded.{" "}
                <a href={`/door/${latest.guild}`}>See its door list</a>
              </p>
            </>
          ) : (
            <>
              <Ticket
                t={{
                  server: "Your server",
                  role: { name: "quantum-safe", color: 0xd7ff3a },
                  user: "8012…3456",
                  account: "0x68e5bc90e79fdb8a084b20161047939e1104950d",
                  keyHash: "0x18820d25c2302a41d102212248c8ad105e838ceb",
                  issued: "just now",
                  seed: "0x18820d25c2302a41d102212248c8ad105e838cebb553a0c265a0b50c7bf55cca",
                }}
              />
              <p className="small muted" style={{ marginTop: 14 }}>
                {data ? "No pass on chain yet. Yours could be the first." : "Reading the registry…"}
              </p>
            </>
          )}
        </div>
      </section>

      {/* ------------------------------------------------------------ live strip */}
      <section className="wrap">
        <div className="ledger" aria-live="polite">
          <div>
            <b>{data ? data.doors.length : "–"}</b>
            <span>doors open</span>
          </div>
          <div>
            <b>{data ? standingCount : "–"}</b>
            <span>passes standing</span>
          </div>
          <div>
            <b>{latest ? ago(latest.pass.issuedAt) : "–"}</b>
            <span>last pass</span>
          </div>
          <div className="wide">
            <b className="mono">pqcVerify {short(PQC_VERIFY, 4, 4)}</b>
            <span>
              every pass checked on chain by{" "}
              <a href={explorerAddress(REGISTRY)} target="_blank" rel="noreferrer">
                the registry
              </a>
            </span>
          </div>
        </div>
      </section>

      {/* ------------------------------------------------------------ how */}
      <section className="wrap section" id="how">
        <div className="section-head">
          <span className="kicker">At the door</span>
          <h2 className="display">Three moves. One of them is maths.</h2>
        </div>
        <div className="moves">
          <article>
            <span className="num">01</span>
            <h3>Type /verify</h3>
            <p className="muted">
              Bouncer answers privately with a link that only works for you, in this server, for 30 minutes. The link
              carries a fresh nonce that will be burned on chain.
            </p>
          </article>
          <article>
            <span className="num">02</span>
            <h3>Sign in QoreX</h3>
            <p className="muted">
              One message, shown to you in full. QoreX signs it twice: secp256k1, and ML-DSA-87 with your account's
              post-quantum key. No transfer, no gas, nothing to approve but words.
            </p>
          </article>
          <article>
            <span className="num">03</span>
            <h3>The registry decides</h3>
            <p className="muted">
              The contract rebuilds the exact text, reads your key from <code>pqcKeyStatus</code> and checks the
              signature with <code>pqcVerify</code>. Accepted, and the role is yours. Refused, and it says why.
            </p>
          </article>
        </div>
        <div className="split" style={{ marginTop: 40 }}>
          <div>
            <h3>What you sign</h3>
            <p className="muted">
              Your Discord ID, the server, your account, a one-time pass number, an expiry and the registry's address.
              Change one character and the signature stops verifying. Bouncer reads this text from the contract
              itself, so the page and the chain can never disagree.
            </p>
            <p className="muted small">
              QoreX signs <code>"qorechain-msg-v1|qorechain-diana|"</code> + this text (QoreSign message-signing v1).
            </p>
          </div>
          <pre className="letter" aria-label="Example of the signed text">{SAMPLE_TEXT}</pre>
        </div>
      </section>

      {/* ------------------------------------------------------------ q-day */}
      <section className="wrap section">
        <div className="section-head">
          <span className="kicker">Why it matters</span>
          <h2 className="display">A stolen key opens every classical door.</h2>
          <p className="lede">
            Today's role bots trust a wallet signature made with secp256k1. The day a quantum computer recovers that key
            from your public key, the thief signs as you. On QoreChain the account also holds an ML-DSA-87 key that the
            thief cannot sign with and cannot replace.
          </p>
        </div>
        <div className="versus" role="table" aria-label="Classical role bots compared with Bouncer">
          <div className="vrow head" role="row">
            <span role="columnheader" />
            <span role="columnheader">Classical signature bots</span>
            <span role="columnheader">Bouncer</span>
          </div>
          {[
            ["A thief recovers your secp256k1 key", "Signs as you and walks into every gated server.", "Cannot make an ML-DSA-87 signature, and QoreChain will not let it register a new key over yours. Refused: BadSignature."],
            ["Who decides", "The bot operator's server.", "BouncerRegistry, on chain. Anyone can run the same check with a free call."],
            ["A copied signature", "Often works twice.", "Bound to your Discord ID, the server, a one-time nonce, an expiry and the registry. A replay is refused: NonceUsed."],
            ["Key rotated, wallet emptied", "The role stays forever.", "The patrol re-checks every pass on chain and takes the role back."],
            ["Changing the server's rules", "Any moderator with dashboard access.", "Signed by the admin's ML-DSA-87 key. Only that key can change the door."],
          ].map(([q, a, b]) => (
            <div className="vrow" role="row" key={q}>
              <span role="rowheader">{q}</span>
              <span role="cell" className="muted">{a}</span>
              <span role="cell">{b}</span>
            </div>
          ))}
        </div>
      </section>

      {/* ------------------------------------------------------------ trust */}
      <section className="wrap section">
        <div className="section-head">
          <span className="kicker">Who can do what</span>
          <h2 className="display">Even we can't let someone in.</h2>
        </div>
        <div className="cards3">
          <article className="panel card">
            <h3>You</h3>
            <p className="muted">Sign one message. You hold the only key that can make it. Your pass lives on chain and anyone can check it.</p>
          </article>
          <article className="panel card">
            <h3>The relayer (us)</h3>
            <p className="muted">
              Says which Discord user ran <code>/verify</code> and pays the gas. It cannot sign for anyone, so it cannot invent
              a pass. Its EVM window is scoped to the registry alone, so a leak of its classical key reaches nothing else.
            </p>
          </article>
          <article className="panel card">
            <h3>A thief with your classical key</h3>
            <p className="muted">
              Can sign classical messages as you, and that is all. No ML-DSA-87 signature, no pass, and your key cannot be
              swapped for theirs. <a href="/lab">Try it in the lab.</a>
            </p>
          </article>
        </div>
      </section>

      {/* ------------------------------------------------------------ patrol + admins */}
      <section className="wrap section">
        <div className="split">
          <div>
            <span className="kicker">The patrol</span>
            <h2 className="display half" style={{ margin: "18px 0" }}>A pass is not forever.</h2>
            <p className="lede">
              On a schedule, Bouncer asks the registry whether each pass still stands: is the account's ML-DSA-87 key the one
              that signed it, still proven, and does the account still hold enough QOR? When the answer turns, the role goes.
              Members can ask the same question any time with <code>/status</code>.
            </p>
          </div>
          <div>
            <span className="kicker">For admins</span>
            <h2 className="display half" style={{ margin: "18px 0" }}>Set up in two minutes.</h2>
            <ol className="plain">
              <li><span>Add Bouncer to your server and drag its role above the role it should hand out.</span></li>
              <li><span>Run <code>/setup</code>, pick the role and a QOR minimum (or none).</span></li>
              <li><span>Sign the door with QoreX. From now on only your ML-DSA-87 key can change it.</span></li>
              <li><span>Fund the door with 0.5 test QOR, a hybrid-signed transfer that pays the gas for your members' passes.</span></li>
            </ol>
            <a className="btn" href={cfg?.invite ?? "#"} style={{ marginTop: 18 }}>
              <DiscordGlyph />
              Add to a server
            </a>
          </div>
        </div>
      </section>

      {/* ------------------------------------------------------------ lab band */}
      <section className="wrap section">
        <div className="band">
          <div>
            <span className="kicker">Forgery lab</span>
            <h2 className="display" style={{ margin: "16px 0 12px" }}>Bring your best forgery.</h2>
            <p className="lede" style={{ margin: 0 }}>
              Take a real pass from the chain. Flip one bit, change the Discord user, sign it with a thief's own ML-DSA-87 key,
              replay it. Every attempt runs against the live registry, and you see its answer.
            </p>
            <div className="row" style={{ marginTop: 24 }}>
              <a className="btn primary" href="/lab">Open the lab</a>
              <a className="btn ghost" href={`${REPO}#how-it-works`}>Read the contract</a>
            </div>
          </div>
          <Stamp seed="0xd7ff3a5c0ffee000000000000000000000000000000000000000000000000000" color="#d7ff3a" size={180} />
        </div>
        <p className="small muted" style={{ marginTop: 18 }}>
          Precompiles: pqcVerify <span className="mono">{PQC_VERIFY}</span> · pqcKeyStatus <span className="mono">{PQC_STATUS}</span>
        </p>
      </section>
    </Shell>
  );
}

export function DiscordGlyph() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="currentColor"
        d="M20.3 4.4A19.8 19.8 0 0 0 15.4 3l-.6 1.3a18.4 18.4 0 0 0-5.6 0L8.6 3a19.7 19.7 0 0 0-4.9 1.5C.5 9.1-.3 13.7.1 18.2a19.9 19.9 0 0 0 6 3l1.3-2.1c-.7-.3-1.4-.6-2-1l.5-.4a14.2 14.2 0 0 0 12.2 0l.5.4c-.6.4-1.3.7-2 1l1.3 2.1a19.8 19.8 0 0 0 6-3c.5-5.2-.8-9.8-3.6-13.8ZM8 15.4c-1.2 0-2.2-1.1-2.2-2.4S6.8 10.6 8 10.6s2.2 1.1 2.2 2.4-1 2.4-2.2 2.4Zm8 0c-1.2 0-2.2-1.1-2.2-2.4s1-2.4 2.2-2.4 2.2 1.1 2.2 2.4-1 2.4-2.2 2.4Z"
      />
    </svg>
  );
}

function PlayGlyph() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="12" r="10.5" fill="none" stroke="currentColor" strokeWidth="1.5" />
      <path d="M10 8.2v7.6l6-3.8z" fill="currentColor" />
    </svg>
  );
}
