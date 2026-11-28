import { useCallback, useEffect, useState } from "react";
import { REFUSALS, explorerAddress } from "../lib/chain.js";
import { ago, roleColor, short } from "../lib/format.js";
import { gateOf, memberCount, members, standing, toQor, type Gate, type Pass } from "../lib/read.js";
import { Shell } from "../ui/Shell.js";
import { Stamp } from "../ui/Stamp.js";

type Row = { user: bigint; why: number; pass: Pass; checkedAt: number };

export default function Door({ guild }: { guild: string }) {
  const g = BigInt(guild);
  const [gate, setGate] = useState<Gate | null | undefined>(undefined);
  const [info, setInfo] = useState<{ name: string | null; icon: string | null; role: { name: string; color: number } | null } | null>(null);
  const [rows, setRows] = useState<Row[] | null>(null);
  const [checking, setChecking] = useState(false);

  const check = useCallback(async () => {
    setChecking(true);
    try {
      const n = await memberCount(g);
      const users = n ? await members(g, 0n, n > 500n ? 500n : n) : [];
      const out = await Promise.all(
        users.map(async (u) => {
          const [why, pass] = await standing(g, u);
          return { user: u, why, pass, checkedAt: Date.now() };
        }),
      );
      setRows(out.filter((r) => r.why !== 10).sort((a, b) => b.pass.issuedAt - a.pass.issuedAt));
    } finally {
      setChecking(false);
    }
  }, [guild]);

  useEffect(() => {
    gateOf(g)
      .then((x) => setGate(x.admin === "0x0000000000000000000000000000000000000000" ? null : x))
      .catch(() => setGate(null));
    fetch(`/api/door?g=${guild}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => d && setInfo({ name: d.guild?.name ?? null, icon: d.guild?.icon ?? null, role: d.role }))
      .catch(() => {});
    check();
  }, [guild]);

  const standingCount = rows?.filter((r) => r.why === 0).length ?? 0;
  const name = info?.name ?? `Server ${short(guild, 6, 4)}`;

  return (
    <Shell here="doors">
      <section className="wrap" style={{ paddingTop: 56 }}>
        {gate === null ? (
          <>
            <span className="kicker">Door list</span>
            <h1 className="display flow-title">No door here.</h1>
            <p className="lede">The registry has no door for server {guild}.</p>
          </>
        ) : (
          <>
            <div className="door-head">
              <div className="guild">
                {info?.icon ? <img src={info.icon} alt="" /> : <span className="guild-fallback">{name.slice(0, 1)}</span>}
                <div>
                  <span className="kicker">Door list</span>
                  <div className="guild-name">{name}</div>
                </div>
              </div>
              <button className="btn sm" onClick={check} disabled={checking}>
                {checking ? "Asking the registry…" : "Re-check every pass now"}
              </button>
            </div>
            {gate && (
              <dl className="door-facts">
                <div>
                  <dt>Role</dt>
                  <dd>
                    {info?.role ? (
                      <span className="chip" style={{ ["--role" as string]: roleColor(info.role.color) }}>
                        <i />@{info.role.name}
                      </span>
                    ) : (
                      <span className="mono">{gate.roleId.toString()}</span>
                    )}
                  </dd>
                </div>
                <div>
                  <dt>Rule</dt>
                  <dd>proven ML-DSA-87 key{gate.minQor ? ` + ${gate.minQor} QOR` : ""}</dd>
                </div>
                <div>
                  <dt>Standing</dt>
                  <dd>
                    {rows ? standingCount : "–"} of {rows?.length ?? "–"}
                  </dd>
                </div>
                <div>
                  <dt>Door key</dt>
                  <dd>
                    <a className="mono" href={explorerAddress(toQor(gate.admin))} target="_blank" rel="noreferrer">
                      {short(gate.admin, 8, 6)}
                    </a>
                  </dd>
                </div>
              </dl>
            )}
            <p className="small muted" style={{ maxWidth: 720 }}>
              Each row is asked live: <code>standing(server, user)</code> re-reads the account's key from pqcKeyStatus and compares it with the
              key that signed the pass, then checks the balance. This page talks to the chain directly.
            </p>

            <div className="table" role="table" aria-label="Passes">
              <div className="tr th" role="row">
                <span role="columnheader">Discord user</span>
                <span role="columnheader">Account</span>
                <span role="columnheader">Key that signed</span>
                <span role="columnheader">Issued</span>
                <span role="columnheader">Standing now</span>
              </div>
              {rows === null && <div className="tr empty">Reading the registry…</div>}
              {rows?.length === 0 && <div className="tr empty">No passes yet. Members run /verify in the server.</div>}
              {rows?.map((r) => (
                <div className="tr" role="row" key={r.user.toString()}>
                  <span role="cell" className="mono">{short(r.user.toString(), 5, 4)}</span>
                  <span role="cell" className="mono">
                    <a href={explorerAddress(toQor(r.pass.account))} target="_blank" rel="noreferrer">
                      {short(toQor(r.pass.account), 9, 6)}
                    </a>
                  </span>
                  <span role="cell" className="mono key-cell">
                    <Stamp seed={r.pass.keyHash} color="currentColor" size={26} label="ML-DSA-87 · " />
                    {short(r.pass.keyHash, 8, 4)}
                  </span>
                  <span role="cell">{ago(r.pass.issuedAt)}</span>
                  <span role="cell">
                    {r.why === 0 ? (
                      <span className="chip ok">stands</span>
                    ) : (
                      <span className="chip bad" title={REFUSALS[r.why].detail}>
                        {REFUSALS[r.why].title.toLowerCase()}
                      </span>
                    )}
                  </span>
                </div>
              ))}
            </div>
          </>
        )}
      </section>
    </Shell>
  );
}
